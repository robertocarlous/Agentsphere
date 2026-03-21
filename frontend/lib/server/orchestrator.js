/* eslint-disable @typescript-eslint/no-require-imports */
const { executeAgent } = require("./agent-service");
const {
  preflightCheck,
  settleTaskFromBackend,
  getAgentOnChain,
  makeX402PaymentRef,
  recordX402PaymentsBatch,
  assertSignerIsOrchestrator,
} = require("./contract-service");

function randomId(len = 8) {
  return Math.random().toString(36).slice(2, 2 + len);
}

function getAgentIdMap() {
  const research = Number(process.env.AGENT_ID_RESEARCH || 0);
  const sentiment = Number(process.env.AGENT_ID_SENTIMENT || 0);
  const analysis = Number(process.env.AGENT_ID_ANALYSIS || 0);
  if (!research || !sentiment || !analysis) {
    throw new Error("Set AGENT_ID_RESEARCH, AGENT_ID_SENTIMENT, AGENT_ID_ANALYSIS");
  }
  return { research, sentiment, analysis };
}

function parseSubtasksFromPrompt() {
  return ["research", "sentiment", "analysis"];
}

function qualityScoreBpsFromOutput(agentName, output) {
  if (agentName === "sentiment" && output && typeof output.sentimentScore === "number") {
    const s = Math.max(0, Math.min(100, output.sentimentScore));
    return Math.round(s * 100);
  }
  return output && output.agent ? 8500 : 5000;
}

const chainTasks = new Map();

function normalizeErrorMessage(err) {
  if (!err) return "Unknown error";
  if (err instanceof AggregateError) {
    const causes = Array.isArray(err.errors) ? err.errors : [];
    const details = causes
      .map((cause) => {
        if (!cause) return null;
        if (typeof cause === "string") return cause;
        if (cause instanceof Error) return cause.message;
        if (typeof cause.message === "string") return cause.message;
        return String(cause);
      })
      .filter(Boolean);
    return details.length > 0 ? `AggregateError: ${details.join(" | ")}` : "AggregateError";
  }
  if (err instanceof Error) return err.message;
  if (typeof err.message === "string") return err.message;
  return String(err);
}

async function executeChainTask({ chainTaskId, prompt }) {
  const idKey = String(chainTaskId);
  const idMap = getAgentIdMap();
  const selectedNames = parseSubtasksFromPrompt(prompt);
  const agentIds = selectedNames.map((n) => idMap[n]);

  const record = {
    chainTaskId: idKey,
    prompt,
    status: "PREFLIGHT",
    selectedAgents: selectedNames,
    agentIds,
    createdAt: new Date().toISOString(),
    subtasks: {},
    aggregation: null,
    settlement: null,
    error: null,
  };
  for (const name of selectedNames) {
    record.subtasks[name] = { agent: name, agentId: idMap[name], status: "PENDING", output: null, error: null };
  }
  chainTasks.set(idKey, record);

  if (process.env.VERIFY_ORCHESTRATOR === "true") await assertSignerIsOrchestrator();
  const { totalRequiredCost, fitsBudget } = await preflightCheck(chainTaskId, agentIds);
  record.preflight = { totalRequiredCost: totalRequiredCost.toString(), fitsBudget };
  if (!fitsBudget) {
    record.status = "FAILED";
    record.error = `Budget too low. Required: ${totalRequiredCost.toString()}`;
    return { chainTaskId: idKey, status: record.status, error: record.error };
  }

  record.status = "ORCHESTRATING";
  const context = {};
  const payouts = [];
  const qualityScoresBps = [];
  const successFlags = [];
  const paymentRefs = [];
  const x402Batch = [];
  const x402Network = process.env.X402_NETWORK_LABEL || "fuji";

  for (let i = 0; i < selectedNames.length; i += 1) {
    const name = selectedNames[i];
    const aid = agentIds[i];
    const sub = record.subtasks[name];
    sub.status = "RUNNING";
    try {
      const onchain = await getAgentOnChain(aid);
      if (!onchain.active) throw new Error("Agent inactive on-chain");
      const output = await executeAgent(name, { prompt, context });
      sub.output = output;
      sub.status = "COMPLETED";
      context[name] = output;
      const paymentId = `${idKey}_${name}_${randomId()}`;
      const ref = makeX402PaymentRef(x402Network, paymentId);
      sub.x402 = { paymentId, paymentRef: ref };
      payouts.push(onchain.pricePerTask);
      qualityScoresBps.push(BigInt(qualityScoreBpsFromOutput(name, output)));
      successFlags.push(true);
      paymentRefs.push(ref);
      x402Batch.push({
        paymentRef: ref,
        recipient: onchain.wallet,
        amount: onchain.pricePerTask,
        agentId: aid,
      });
    } catch (err) {
      sub.status = "FAILED";
      sub.error = normalizeErrorMessage(err);
      payouts.push(0n);
      qualityScoresBps.push(0n);
      successFlags.push(false);
      paymentRefs.push("0x0000000000000000000000000000000000000000000000000000000000000000");
    }
  }

  record.aggregation = {
    final: {
      research: record.subtasks.research?.output || null,
      sentiment: record.subtasks.sentiment?.output || null,
      analysis: record.subtasks.analysis?.output || null,
    },
  };

  const settle = await settleTaskFromBackend({
    taskId: chainTaskId,
    agentIds,
    payouts,
    qualityScoresBps,
    successFlags,
    paymentRefs,
  });
  record.settlement = settle;
  record.status = "COMPLETED";

  let x402Registry = null;
  if (
    (process.env.X402_PAYMENT_REGISTRY_ADDRESS || "").trim() &&
    process.env.X402_RECORD_PAYMENTS !== "false" &&
    x402Batch.length > 0
  ) {
    try {
      x402Registry = await recordX402PaymentsBatch({
        paymentRefs: x402Batch.map((r) => r.paymentRef),
        recipients: x402Batch.map((r) => r.recipient),
        amounts: x402Batch.map((r) => r.amount),
        taskId: chainTaskId,
        agentIds: x402Batch.map((r) => r.agentId),
        networkLabel: x402Network,
      });
    } catch (e) {
      x402Registry = { error: e?.message || String(e) };
    }
  }
  record.x402Registry = x402Registry;

  return {
    chainTaskId: idKey,
    status: record.status,
    settlementTxHash: settle.txHash,
    x402RegistryTxHash: x402Registry?.txHash ?? null,
    x402RegistryError: x402Registry?.error ?? null,
    task: record,
  };
}

function getChainTask(chainTaskId) {
  return chainTasks.get(String(chainTaskId));
}

module.exports = { executeChainTask, getChainTask };
