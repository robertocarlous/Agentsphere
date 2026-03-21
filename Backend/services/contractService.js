const { ethers } = require("ethers");

/**
 * AgentSphere on-chain integration (Avalanche Fuji / TaskManager + AgentRegistry)
 * See integration guide: preflightCheck → execute → settleTaskFromBackend
 */

const TASK_MANAGER_ABI = [
  "function orchestrator() view returns (address)",
  "function preflightCheck(uint256 taskId, uint256[] agentIds) view returns (uint256 totalRequiredCost, bool fitsBudget)",
  "function settleTaskFromBackend(uint256 taskId, uint256[] agentIds, uint256[] payouts, uint256[] qualityScoresBps, bool[] successFlags, bytes32[] paymentRefs) external",
];

// AgentRegistry.Agent — must match Solidity struct order (includes completedTasks before reputationScore).
const AGENT_AGENT_TUPLE =
  "tuple(uint256 id, address wallet, string name, string skill, uint256 pricePerTask, uint256 completedTasks, uint256 reputationScore, bool active)";

const AGENT_REGISTRY_ABI = [
  `function getAgent(uint256 agentId) view returns (${AGENT_AGENT_TUPLE})`,
  "function isAgentActive(uint256 agentId) view returns (bool)",
];

function getRpcUrl() {
  return process.env.FUJI_RPC_URL || process.env.RPC_URL || "";
}

function getChainId() {
  return Number(process.env.CHAIN_ID || 43113);
}

function getSigner() {
  const rpcUrl = getRpcUrl();
  const privateKey = process.env.PRIVATE_KEY || "";
  if (!rpcUrl || !privateKey) {
    throw new Error("Missing FUJI_RPC_URL (or RPC_URL) and PRIVATE_KEY");
  }
  const provider = new ethers.JsonRpcProvider(rpcUrl, getChainId());
  return new ethers.Wallet(privateKey, provider);
}

function getTaskManager() {
  const address = process.env.TASK_MANAGER_ADDRESS || "";
  if (!address) {
    throw new Error("Missing TASK_MANAGER_ADDRESS");
  }
  return new ethers.Contract(address, TASK_MANAGER_ABI, getSigner());
}

function getAgentRegistry() {
  const address = process.env.AGENT_REGISTRY_ADDRESS || "";
  if (!address) {
    throw new Error("Missing AGENT_REGISTRY_ADDRESS");
  }
  return new ethers.Contract(address, AGENT_REGISTRY_ABI, getSigner());
}

/**
 * @param {bigint|number|string} taskId
 * @param {bigint[]|number[]} agentIds
 */
async function preflightCheck(taskId, agentIds) {
  const tm = getTaskManager();
  const ids = agentIds.map((id) => BigInt(id));
  const [totalRequiredCost, fitsBudget] = await tm.preflightCheck(BigInt(taskId), ids);
  return { totalRequiredCost, fitsBudget };
}

/**
 * @param {object} params
 * @param {bigint|number|string} params.taskId
 * @param {bigint[]|number[]} params.agentIds
 * @param {bigint[]|number[]} params.payouts
 * @param {bigint[]|number[]} params.qualityScoresBps
 * @param {boolean[]} params.successFlags
 * @param {string[]} params.paymentRefs - hex bytes32 strings
 */
async function settleTaskFromBackend({
  taskId,
  agentIds,
  payouts,
  qualityScoresBps,
  successFlags,
  paymentRefs,
}) {
  const n = agentIds.length;
  if (
    payouts.length !== n ||
    qualityScoresBps.length !== n ||
    successFlags.length !== n ||
    paymentRefs.length !== n
  ) {
    throw new Error("settleTaskFromBackend: array length mismatch");
  }

  const normalizedRefs = paymentRefs.map((r) =>
    typeof r === "string" ? r : ethers.hexlify(r),
  );

  const tm = getTaskManager();
  const tx = await tm.settleTaskFromBackend(
    BigInt(taskId),
    agentIds.map((x) => BigInt(x)),
    payouts.map((x) => BigInt(x)),
    qualityScoresBps.map((x) => BigInt(x)),
    successFlags,
    normalizedRefs,
  );
  const receipt = await tx.wait(1);
  return { txHash: tx.hash, blockNumber: receipt.blockNumber };
}

/**
 * Read on-chain agent price (same units as contract / task budget).
 * @param {bigint|number|string} agentId
 */
async function getAgentOnChain(agentId) {
  const address = (process.env.AGENT_REGISTRY_ADDRESS || "").trim();
  if (!address) {
    throw new Error("Missing AGENT_REGISTRY_ADDRESS");
  }

  const provider = getSigner().provider;

  const code = await provider.getCode(address);
  if (!code || code === "0x") {
    throw new Error(
      `No contract bytecode at AGENT_REGISTRY_ADDRESS=${address}. Wrong CHAIN_ID / RPC (expect Fuji 43113) or wrong address.`,
    );
  }

  // Prefer Contract.staticCall — handles struct/tuple + reverts with clearer errors than raw decode.
  const regRead = new ethers.Contract(address, AGENT_REGISTRY_ABI, provider);
  try {
    const agent = await regRead.getAgent.staticCall(BigInt(agentId));
    let active = Boolean(agent.active);
    try {
      const onchain = await regRead.isAgentActive.staticCall(BigInt(agentId));
      active = Boolean(onchain);
    } catch {
      /* older registry without isAgentActive — use struct.active (needs matching tuple) */
    }
    return {
      wallet: agent.wallet,
      pricePerTask: BigInt(agent.pricePerTask.toString()),
      active,
    };
  } catch (e) {
    const msg = e?.shortMessage || e?.message || String(e);
    throw new Error(
      `getAgent(${agentId}) failed: ${msg}. ` +
        `If reverted: agent id may not exist yet, or ABI fields do not match AgentRegistry.sol.`,
    );
  }
}

/**
 * Deterministic x402 payment ref for on-chain settlement.
 * paymentRef = keccak256("x402:<network>:<paymentId>")
 */
function makeX402PaymentRef(networkLabel, paymentId) {
  const raw = `x402:${networkLabel}:${paymentId}`;
  return ethers.id(raw);
}

/** Optional: ensure backend signer matches TaskManager.orchestrator() */
async function assertSignerIsOrchestrator() {
  const tm = getTaskManager();
  const signer = getSigner();
  let addr;
  try {
    addr = await tm.orchestrator();
  } catch {
    return;
  }
  if (addr.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(
      `PRIVATE_KEY address ${signer.address} must match TaskManager.orchestrator() ${addr}`,
    );
  }
}

module.exports = {
  getRpcUrl,
  getChainId,
  getSigner,
  getTaskManager,
  getAgentRegistry,
  preflightCheck,
  settleTaskFromBackend,
  getAgentOnChain,
  makeX402PaymentRef,
  assertSignerIsOrchestrator,
};
