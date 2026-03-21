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

/** X402PaymentRegistry — attestation-only; registrar must equal PRIVATE_KEY (orchestrator). */
const X402_REGISTRY_ABI = [
  "function recordPayments(bytes32[] paymentRefs, address[] recipients, uint256[] amounts, uint256 taskId, uint256[] agentIds, string networkLabel) external",
  "function recordPayment(bytes32 paymentRef, address recipient, uint256 amount, uint256 taskId, uint256 agentId, string networkLabel) external",
  "function registrar() view returns (address)",
];

// AgentRegistry.Agent — must match Solidity struct order (includes completedTasks before reputationScore).
const AGENT_AGENT_TUPLE =
  "tuple(uint256 id, address wallet, string name, string skill, uint256 pricePerTask, uint256 completedTasks, uint256 reputationScore, bool active)";

const AGENT_REGISTRY_ABI = [
  `function getAgent(uint256 agentId) view returns (${AGENT_AGENT_TUPLE})`,
  "function isAgentActive(uint256 agentId) view returns (bool)",
  "function registerAgent(string name, string skill, uint256 pricePerTask) returns (uint256 agentId)",
  "function updateAgent(uint256 agentId, string name, string skill, uint256 pricePerTask, bool active) external",
  "event AgentReputationUpdated(uint256 indexed agentId, uint256 reputationScore)",
  "event AgentTaskOutcomeRecorded(uint256 indexed agentId, bool successful, uint256 payoutAmount, uint256 qualityScoreBps, uint256 updatedReputationScore)",
];

const AGENT_REGISTERED_EVENT = [
  "event AgentRegistered(uint256 indexed agentId, address indexed wallet, string name, string skill, uint256 pricePerTask)",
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

/** Wallet that will own new agents on-chain (msg.sender for registerAgent). Defaults to PRIVATE_KEY. */
function getRegistrationSigner() {
  const rpcUrl = getRpcUrl();
  const privateKey = (
    process.env.REGISTER_AGENT_PRIVATE_KEY ||
    process.env.PRIVATE_KEY ||
    ""
  ).trim();
  if (!rpcUrl || !privateKey) {
    throw new Error(
      "Missing FUJI_RPC_URL (or RPC_URL) and REGISTER_AGENT_PRIVATE_KEY or PRIVATE_KEY",
    );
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

function getAgentRegistryForRegistration() {
  const address = process.env.AGENT_REGISTRY_ADDRESS || "";
  if (!address) {
    throw new Error("Missing AGENT_REGISTRY_ADDRESS");
  }
  return new ethers.Contract(address, AGENT_REGISTRY_ABI, getRegistrationSigner());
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

/**
 * Register a new agent on AgentRegistry. The signing wallet becomes the agent's on-chain `wallet`.
 * @param {{ name: string, skill: string, pricePerTask: bigint|number|string }} params
 */
async function registerAgentOnChain({ name, skill, pricePerTask }) {
  const reg = getAgentRegistryForRegistration();
  const signer = getRegistrationSigner();
  const price = BigInt(pricePerTask);
  if (price <= 0n) {
    throw new Error("pricePerTask must be positive");
  }

  const tx = await reg.registerAgent(name, skill, price);
  const receipt = await tx.wait(1);
  const addr = (process.env.AGENT_REGISTRY_ADDRESS || "").trim().toLowerCase();

  const iface = new ethers.Interface(AGENT_REGISTERED_EVENT);
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== addr) continue;
    try {
      const parsed = iface.parseLog(log);
      if (parsed && parsed.name === "AgentRegistered") {
        return {
          agentId: parsed.args.agentId.toString(),
          wallet: parsed.args.wallet,
          name: parsed.args.name,
          skill: parsed.args.skill,
          pricePerTask: parsed.args.pricePerTask.toString(),
          signerAddress: signer.address,
          txHash: tx.hash,
          blockNumber: receipt.blockNumber,
        };
      }
    } catch {
      /* not this log */
    }
  }

  throw new Error("registerAgent: AgentRegistered event not found in receipt");
}

function formatParsedLog(parsed) {
  const row = { event: parsed.name };
  for (const input of parsed.fragment.inputs) {
    const key = input.name;
    let v = parsed.args[key];
    if (typeof v === "bigint") v = v.toString();
    row[key] = v;
  }
  return row;
}

/**
 * Full Agent struct + reliable `active` (via isAgentActive when available).
 * @param {bigint|number|string} agentId
 */
async function getAgentFullOnChain(agentId) {
  const address = (process.env.AGENT_REGISTRY_ADDRESS || "").trim();
  if (!address) {
    throw new Error("Missing AGENT_REGISTRY_ADDRESS");
  }
  const provider = getSigner().provider;
  const code = await provider.getCode(address);
  if (!code || code === "0x") {
    throw new Error(`No contract bytecode at AGENT_REGISTRY_ADDRESS=${address}`);
  }

  const regRead = new ethers.Contract(address, AGENT_REGISTRY_ABI, provider);
  const agent = await regRead.getAgent.staticCall(BigInt(agentId));
  let active = Boolean(agent.active);
  try {
    active = Boolean(await regRead.isAgentActive.staticCall(BigInt(agentId)));
  } catch {
    /* use struct */
  }

  return {
    id: agent.id.toString(),
    wallet: agent.wallet,
    name: agent.name,
    skill: agent.skill,
    pricePerTask: agent.pricePerTask.toString(),
    completedTasks: agent.completedTasks.toString(),
    reputationScore: agent.reputationScore.toString(),
    active,
  };
}

/**
 * @param {{ agentId: bigint|number|string, name: string, skill: string, pricePerTask: bigint|number|string, active: boolean }} params
 */
async function updateAgentOnChain({ agentId, name, skill, pricePerTask, active }) {
  const reg = getAgentRegistryForRegistration();
  const signer = getRegistrationSigner();
  const price = BigInt(pricePerTask);
  if (price <= 0n) {
    throw new Error("pricePerTask must be positive");
  }

  const tx = await reg.updateAgent(BigInt(agentId), name, skill, price, Boolean(active));
  const receipt = await tx.wait(1);
  return {
    agentId: String(agentId),
    signerAddress: signer.address,
    txHash: tx.hash,
    blockNumber: receipt.blockNumber,
  };
}

const DEFAULT_EVENT_LOG_RANGE = 50_000;

/**
 * Query AgentReputationUpdated / AgentTaskOutcomeRecorded for one agent (indexed by agentId).
 * @param {bigint|number|string} agentId
 * @param {{ fromBlock?: number, toBlock?: number|string, types?: 'reputation'|'outcome'|'all' }} opts
 */
async function queryAgentRegistryEvents(agentId, opts = {}) {
  const address = (process.env.AGENT_REGISTRY_ADDRESS || "").trim();
  if (!address) {
    throw new Error("Missing AGENT_REGISTRY_ADDRESS");
  }

  const provider = getSigner().provider;
  const reg = new ethers.Contract(address, AGENT_REGISTRY_ABI, provider);
  const id = BigInt(agentId);
  const types = opts.types || "all";

  const latest = await provider.getBlockNumber();
  let toBlock = opts.toBlock;
  if (toBlock === undefined || toBlock === "latest") {
    toBlock = latest;
  } else {
    toBlock = Number(toBlock);
  }

  const maxRange = Number(process.env.AGENT_EVENT_LOG_MAX_RANGE || DEFAULT_EVENT_LOG_RANGE);
  let fromBlock = opts.fromBlock !== undefined ? Number(opts.fromBlock) : Math.max(0, toBlock - maxRange);
  if (toBlock - fromBlock > maxRange) {
    fromBlock = Math.max(0, toBlock - maxRange);
  }

  const iface = reg.interface;
  const out = { reputationUpdated: [], taskOutcomeRecorded: [] };

  if (types === "all" || types === "reputation") {
    const filter = reg.filters.AgentReputationUpdated(id);
    const logs = await reg.queryFilter(filter, fromBlock, toBlock);
    for (const log of logs) {
      const parsed = iface.parseLog(log);
      out.reputationUpdated.push({
        ...formatParsedLog(parsed),
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash,
        logIndex: log.index,
      });
    }
  }

  if (types === "all" || types === "outcome") {
    const filter = reg.filters.AgentTaskOutcomeRecorded(id);
    const logs = await reg.queryFilter(filter, fromBlock, toBlock);
    for (const log of logs) {
      const parsed = iface.parseLog(log);
      out.taskOutcomeRecorded.push({
        ...formatParsedLog(parsed),
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash,
        logIndex: log.index,
      });
    }
  }

  return {
    agentId: id.toString(),
    fromBlock,
    toBlock,
    ...out,
  };
}

/**
 * Emit PaymentRecorded events on the optional X402 registry (same refs as TaskManager settlement).
 * No-op if X402_PAYMENT_REGISTRY_ADDRESS is unset or rows empty.
 * @param {{ paymentRefs: string[], recipients: string[], amounts: (bigint|number|string)[], taskId: bigint|number|string, agentIds: (number|string)[], networkLabel: string }} p
 */
async function recordX402PaymentsBatch(p) {
  const address = (process.env.X402_PAYMENT_REGISTRY_ADDRESS || "").trim();
  if (!address || p.paymentRefs.length === 0) {
    return null;
  }

  const reg = new ethers.Contract(address, X402_REGISTRY_ABI, getSigner());
  const tx = await reg.recordPayments(
    p.paymentRefs.map((r) => (typeof r === "string" ? r : ethers.hexlify(r))),
    p.recipients,
    p.amounts.map((a) => BigInt(a)),
    BigInt(p.taskId),
    p.agentIds.map((id) => BigInt(id)),
    p.networkLabel,
  );
  const receipt = await tx.wait(1);
  return { txHash: tx.hash, blockNumber: receipt.blockNumber };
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
  getRegistrationSigner,
  getTaskManager,
  getAgentRegistry,
  getAgentRegistryForRegistration,
  preflightCheck,
  settleTaskFromBackend,
  getAgentOnChain,
  getAgentFullOnChain,
  registerAgentOnChain,
  updateAgentOnChain,
  queryAgentRegistryEvents,
  makeX402PaymentRef,
  recordX402PaymentsBatch,
  assertSignerIsOrchestrator,
};
