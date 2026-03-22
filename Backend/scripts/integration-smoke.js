/**
 * Quick integration checks (no HTTP server).
 * Run from backend/: npm run test:integration
 *
 * Optional env:
 *   SMOKE_TASK_ID=1   — if set, runs preflightCheck for that on-chain task id
 */
const path = require("path");
const fs = require("fs");

// Always load backend/.env (works even if npm is run from repo root)
const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  require("dotenv").config({ path: envPath });
} else {
  require("dotenv").config();
}

const { ethers } = require("ethers");
const {
  getRpcUrl,
  getChainId,
  getSigner,
  getTaskManager,
  preflightCheck,
  getAgentOnChain,
  assertSignerIsOrchestrator,
} = require("../services/contractService");

const X402_REGISTRAR_ABI = ["function registrar() view returns (address)"];

async function main() {
  console.log("=== AgentSphere integration smoke ===\n");

  const rpc = getRpcUrl();
  if (!rpc) {
    console.error("FAIL: Set FUJI_RPC_URL or RPC_URL in backend/.env");
    console.error("     Example (Avalanche Fuji C-Chain):");
    console.error(`     FUJI_RPC_URL=https://api.avax-test.network/ext/bc/C/rpc`);
    console.error(`     Loaded env from: ${envPath} (${fs.existsSync(envPath) ? "exists" : "missing"})`);
    process.exit(1);
  }

  const signer = getSigner();
  console.log("OK: RPC + signer");
  console.log("    Chain ID:", getChainId());
  console.log("    Backend wallet:", signer.address);

  const net = await signer.provider.getNetwork();
  if (Number(net.chainId) !== getChainId()) {
    console.warn("WARN: Provider chainId", net.chainId, "!= CHAIN_ID", getChainId());
  } else {
    console.log("OK: Network chainId matches CHAIN_ID");
  }

  const tmAddr = process.env.TASK_MANAGER_ADDRESS;
  const regAddr = process.env.AGENT_REGISTRY_ADDRESS;
  console.log("    TaskManager:", tmAddr || "(missing)");
  console.log("    AgentRegistry:", regAddr || "(missing)");

  const tm = getTaskManager();
  try {
    const orch = await tm.orchestrator();
    console.log("OK: TaskManager.orchestrator() =", orch);
    if (orch.toLowerCase() !== signer.address.toLowerCase()) {
      console.error("FAIL: PRIVATE_KEY address must equal TaskManager.orchestrator()");
      process.exit(1);
    }
    console.log("OK: Signer matches on-chain orchestrator");
  } catch (e) {
    console.warn("WARN: could not read orchestrator():", e.message);
  }

  if (process.env.VERIFY_ORCHESTRATOR === "true") {
    await assertSignerIsOrchestrator();
    console.log("OK: assertSignerIsOrchestrator passed");
  }

  const x402Addr = (process.env.X402_PAYMENT_REGISTRY_ADDRESS || "").trim();
  if (x402Addr) {
    try {
      const x402 = new ethers.Contract(x402Addr, X402_REGISTRAR_ABI, signer);
      const reg = await x402.registrar();
      console.log("OK: X402PaymentRegistry.registrar() =", reg);
      if (reg.toLowerCase() !== signer.address.toLowerCase()) {
        console.error("FAIL: PRIVATE_KEY address must equal X402 registrar() for recordPayments");
        process.exit(1);
      }
      console.log("OK: Signer matches X402 registrar (x402 integration can record)");
    } catch (e) {
      console.error("FAIL: X402 registrar check:", e.message);
      process.exit(1);
    }
  } else {
    console.warn("WARN: X402_PAYMENT_REGISTRY_ADDRESS unset — x402 registry calls are skipped");
  }

  const idMap = {
    research: Number(process.env.AGENT_ID_RESEARCH || 0),
    sentiment: Number(process.env.AGENT_ID_SENTIMENT || 0),
    analysis: Number(process.env.AGENT_ID_ANALYSIS || 0),
  };
  const agentIds = [idMap.research, idMap.sentiment, idMap.analysis];
  if (agentIds.some((id) => !id)) {
    console.warn("WARN: Set AGENT_ID_RESEARCH, AGENT_ID_SENTIMENT, AGENT_ID_ANALYSIS to test registry + preflight");
  } else {
    for (const name of ["research", "sentiment", "analysis"]) {
      const id = idMap[name];
      try {
        const a = await getAgentOnChain(id);
        console.log(`OK: getAgent(${id}) [${name}] price=${a.pricePerTask.toString()} active=${a.active}`);
      } catch (e) {
        console.error(`FAIL: getAgent(${id}) [${name}]:`, e.message);
        console.error("     Fix AGENT_REGISTRY_ABI in contractService.js if your struct differs.");
        process.exit(1);
      }
    }
  }

  const smokeTaskId = process.env.SMOKE_TASK_ID;
  if (smokeTaskId && agentIds.every((id) => id)) {
    try {
      const { totalRequiredCost: cost, fitsBudget: fits } = await preflightCheck(
        smokeTaskId,
        agentIds,
      );
      console.log(`OK: preflightCheck(task=${smokeTaskId}) totalRequiredCost=${cost.toString()} fitsBudget=${fits}`);
      if (!fits) {
        console.warn("WARN: fitsBudget=false — increase on-chain task budget or pick fewer agents");
      }
    } catch (e) {
      console.error("FAIL: preflightCheck:", e.message);
      process.exit(1);
    }
  } else if (smokeTaskId) {
    console.warn("WARN: SMOKE_TASK_ID set but agent IDs incomplete; skip preflightCheck");
  }

  console.log("\n=== Smoke done. Next: create task on-chain, then POST /api/tasks/execute ===");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
