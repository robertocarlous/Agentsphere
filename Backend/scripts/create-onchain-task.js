/**
 * Submit TaskManager.createTask on Fuji (or whatever CHAIN_ID + RPC you use).
 *
 * From Backend/:
 *   TASK_PROMPT="hello" TASK_BUDGET_USDC=500000 npm run create-task
 *
 * Optional:
 *   CREATE_TASK_PRIVATE_KEY=0x...  — defaults to PRIVATE_KEY (same wallet as orchestrator is fine on testnets)
 *   USDC_ADDRESS=0x...             — if set, approves TaskManager for TASK_BUDGET_USDC before createTask
 *
 * Budget uses the same raw units as AgentRegistry.pricePerTask (your smoke showed 150k+100k+120k = 370k min).
 */
const path = require("path");
const { ethers } = require("ethers");

const envPath = path.join(__dirname, "..", ".env");
if (require("fs").existsSync(envPath)) {
  require("dotenv").config({ path: envPath });
} else {
  require("dotenv").config();
}

const { getRpcUrl, getChainId } = require("../services/contractService");

const TASK_MANAGER_ABI = [
  "function createTask(string prompt, uint256 budgetUsdc) returns (uint256 taskId)",
  "function taskCount() view returns (uint256)",
  "event TaskCreated(uint256 indexed taskId, address indexed creator, string prompt, uint256 budget)",
];

const ERC20_ABI = [
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
];

function walletForCreateTask() {
  const pk = (process.env.CREATE_TASK_PRIVATE_KEY || process.env.PRIVATE_KEY || "").trim();
  if (!pk) {
    throw new Error("Set CREATE_TASK_PRIVATE_KEY or PRIVATE_KEY");
  }
  const rpc = getRpcUrl();
  if (!rpc) {
    throw new Error("Set FUJI_RPC_URL or RPC_URL");
  }
  const provider = new ethers.JsonRpcProvider(rpc, getChainId());
  return new ethers.Wallet(pk, provider);
}

async function main() {
  const tmAddr = (process.env.TASK_MANAGER_ADDRESS || "").trim();
  if (!tmAddr) {
    throw new Error("Set TASK_MANAGER_ADDRESS");
  }

  const prompt = process.env.TASK_PROMPT || "Test task from npm run create-task";
  const budgetStr = process.env.TASK_BUDGET_USDC || "500000";
  const budget = BigInt(budgetStr);

  const wallet = walletForCreateTask();
  const tm = new ethers.Contract(tmAddr, TASK_MANAGER_ABI, wallet);

  const usdcAddr = (process.env.USDC_ADDRESS || "").trim();
  if (usdcAddr) {
    const usdc = new ethers.Contract(usdcAddr, ERC20_ABI, wallet);
    const cur = await usdc.allowance(wallet.address, tmAddr);
    if (cur < budget) {
      console.log("Approving USDC for TaskManager…");
      const approveTx = await usdc.approve(tmAddr, budget);
      await approveTx.wait(1);
      console.log("OK: approve tx", approveTx.hash);
    }
  }

  const before = await tm.taskCount();
  console.log("taskCount (before):", before.toString());
  console.log("createTask from", wallet.address, "budget (raw units):", budget.toString());

  const tx = await tm.createTask(prompt, budget);
  console.log("submitted:", tx.hash);
  const receipt = await tx.wait(1);

  const iface = new ethers.Interface(TASK_MANAGER_ABI);
  let taskId = null;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== tmAddr.toLowerCase()) continue;
    try {
      const parsed = iface.parseLog(log);
      if (parsed && parsed.name === "TaskCreated") {
        taskId = parsed.args.taskId;
        break;
      }
    } catch {
      /* not this log */
    }
  }

  const after = await tm.taskCount();
  console.log("taskCount (after):", after.toString());

  if (taskId == null) {
    console.warn("WARN: TaskCreated not found in receipt; check explorer for tx", tx.hash);
    process.exit(1);
  }

  console.log("\nchainTaskId:", taskId.toString());
  console.log("Next: SMOKE_TASK_ID=" + taskId.toString() + " npm run test:integration");
  console.log('  curl -s -X POST "http://localhost:8080/api/tasks/execute" \\');
  console.log('    -H "Content-Type: application/json" \\');
  console.log(`    -d '{"chainTaskId": ${taskId.toString()}, "prompt": ${JSON.stringify(prompt)}}'`);
}

main().catch((e) => {
  console.error(e.shortMessage || e.message || e);
  if (e.info?.error?.message) console.error(e.info.error.message);
  process.exit(1);
});
