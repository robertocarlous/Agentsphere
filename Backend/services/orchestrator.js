const { nanoid } = require("nanoid");
const { ethers } = require("ethers");

const { executeAgent } = require("./agentService");
const {
  preflightCheck,
  settleTaskFromBackend,
  getAgentOnChain,
  makeX402PaymentRef,
  recordX402PaymentsBatch,
  assertSignerIsOrchestrator,
} = require("./contractService");

/**
 * Maps logical agent names → on-chain AgentRegistry agent IDs.
 * Set in .env: e.g. AGENT_ID_RESEARCH=1 AGENT_ID_SENTIMENT=2 AGENT_ID_ANALYSIS=3
 */
function getAgentIdMap() {
  const research = Number(process.env.AGENT_ID_RESEARCH || 0);
  const sentiment = Number(process.env.AGENT_ID_SENTIMENT || 0);
  const analysis = Number(process.env.AGENT_ID_ANALYSIS || 0);
  if (!research || !sentiment || !analysis) {
    throw new Error(
      "Set AGENT_ID_RESEARCH, AGENT_ID_SENTIMENT, AGENT_ID_ANALYSIS in .env to match AgentRegistry",
    );
  }
  return { research, sentiment, analysis };
}

function parseSubtasksFromPrompt(prompt) {
  // eslint-disable-next-line no-unused-vars
  const _ = prompt;
  return ["research", "sentiment", "analysis"];
}

function agentNameToId(name, idMap) {
  return idMap[name];
}

// In-memory job store for chain tasks (swap with DB later).
const chainTasks = new Map();

/**
 * Main flow per integration guide:
 * 1) preflightCheck(chainTaskId, agentIds)
 * 2) execute agents off-chain (x402 refs recorded as hashes)
 * 3) settleTaskFromBackend(...)
 */
async function executeChainTask({ chainTaskId, prompt }) {
  const idKey = String(chainTaskId);
  const idMap = getAgentIdMap();
  const selectedNames = parseSubtasksFromPrompt(prompt);
  const agentIds = selectedNames.map((n) => agentNameToId(n, idMap));

  const record = {
    chainTaskId: String(chainTaskId),
    prompt,
    status: "PREFLIGHT",
    selectedAgents: selectedNames,
    agentIds,
    createdAt: new Date().toISOString(),
    startedAt: null,
    finishedAt: null,
    subtasks: {},
    aggregation: null,
    settlement: null,
    error: null,
  };

  for (const name of selectedNames) {
    record.subtasks[name] = {
      agent: name,
      agentId: agentNameToId(name, idMap),
      status: "PENDING",
      startedAt: null,
      finishedAt: null,
      output: null,
      error: null,
    };
  }

  chainTasks.set(idKey, record);

  try {
    if (process.env.VERIFY_ORCHESTRATOR === "true") {
      await assertSignerIsOrchestrator();
    }

    const { totalRequiredCost, fitsBudget } = await preflightCheck(chainTaskId, agentIds);
    record.preflight = {
      totalRequiredCost: totalRequiredCost.toString(),
      fitsBudget,
    };

    if (!fitsBudget) {
      record.status = "FAILED";
      record.finishedAt = new Date().toISOString();
      record.error = `Budget too low. Required (wei units): ${totalRequiredCost.toString()}`;
      return { chainTaskId: idKey, status: record.status, error: record.error };
    }

    record.status = "ORCHESTRATING";
    record.startedAt = new Date().toISOString();

    const context = {};
    const payouts = [];
    const qualityScoresBps = [];
    const successFlags = [];
    const paymentRefs = [];
    /** Successful rows only — for X402PaymentRegistry.recordPayments */
    const x402Batch = [];

    const x402Network = process.env.X402_NETWORK_LABEL || "fuji";

    for (let i = 0; i < selectedNames.length; i += 1) {
      const name = selectedNames[i];
      const aid = agentIds[i];
      const sub = record.subtasks[name];
      sub.status = "RUNNING";
      sub.startedAt = new Date().toISOString();

      let onchain;
      try {
        onchain = await getAgentOnChain(aid);
      } catch (e) {
        sub.status = "FAILED";
        sub.error = e?.message || String(e);
        sub.finishedAt = new Date().toISOString();
        payouts.push(0n);
        qualityScoresBps.push(0n);
        successFlags.push(false);
        paymentRefs.push(ethers.ZeroHash);
        continue;
      }

      if (!onchain.active) {
        sub.status = "FAILED";
        sub.error = "Agent inactive on-chain";
        sub.finishedAt = new Date().toISOString();
        payouts.push(0n);
        qualityScoresBps.push(0n);
        successFlags.push(false);
        paymentRefs.push(ethers.ZeroHash);
        continue;
      }

      let output;
      try {
        output = await executeAgent(name, { prompt, context });
        sub.output = output;
        sub.status = "COMPLETED";
        sub.finishedAt = new Date().toISOString();
        context[name] = output;

        const price = onchain.pricePerTask;
        const paymentId = `${idKey}_${name}_${nanoid(8)}`;
        const ref = makeX402PaymentRef(x402Network, paymentId);
        const q = qualityScoreBpsFromOutput(name, output);

        payouts.push(price);
        qualityScoresBps.push(BigInt(q));
        successFlags.push(true);
        paymentRefs.push(ref);

        sub.x402 = { paymentId, paymentRef: ref };
        x402Batch.push({
          paymentRef: ref,
          recipient: onchain.wallet,
          amount: price,
          agentId: aid,
        });
      } catch (err) {
        sub.status = "FAILED";
        sub.error = err?.message || String(err);
        sub.finishedAt = new Date().toISOString();
        payouts.push(0n);
        qualityScoresBps.push(0n);
        successFlags.push(false);
        paymentRefs.push(ethers.ZeroHash);
      }
    }

    const aggregation = {
      final: {
        research: record.subtasks.research?.output || null,
        sentiment: record.subtasks.sentiment?.output || null,
        analysis: record.subtasks.analysis?.output || null,
        riskLevel:
          (record.subtasks.sentiment?.output?.sentimentScore ?? 0) < 40
            ? "HIGH"
            : (record.subtasks.sentiment?.output?.sentimentScore ?? 0) < 70
              ? "MEDIUM"
              : "LOW",
      },
    };
    record.aggregation = aggregation;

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
    record.finishedAt = new Date().toISOString();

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
        console.error("[orchestrator] X402 registry recordPayments failed:", e?.message || e);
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
    };
  } catch (err) {
    record.status = "FAILED";
    record.finishedAt = new Date().toISOString();
    record.error = err?.message || String(err);
    throw err;
  }
}

/**
 * Map agent output to 0..10000 basis points (contract rule).
 */
function qualityScoreBpsFromOutput(agentName, output) {
  if (agentName === "sentiment" && output && typeof output.sentimentScore === "number") {
    const s = Math.max(0, Math.min(100, output.sentimentScore));
    return Math.round(s * 100);
  }
  if (output && output.agent) {
    return 8500;
  }
  return 5000;
}

function getChainTask(chainTaskId) {
  return chainTasks.get(String(chainTaskId));
}

/** @deprecated Legacy off-chain-only flow */
function createTask({ prompt }) {
  const taskId = nanoid(12);
  return {
    taskId,
    message: "Use on-chain createTask + POST /api/tasks/execute with chainTaskId",
  };
}

module.exports = {
  executeChainTask,
  getChainTask,
  createTask,
};
