async function executeReadTool(name, args) {
  if (name === "get_market_snapshot") {
    const topic = String(args?.topic || "crypto");
    return JSON.stringify({
      topic,
      sentiment: "neutral",
      summary: `Quick snapshot for ${topic}: neutral | mixed narratives.`,
    });
  }
  return JSON.stringify({ error: `Unknown read tool: ${name}` });
}

async function executeWriteTool(name, args) {
  if (name === "register_agent") {
    const nameArg = String(args?.name || "").trim();
    const skillArg = String(args?.skill || "").trim();
    const priceArg = String(args?.pricePerTask || "").trim();
    if (!nameArg || !skillArg || !/^\d+$/.test(priceArg)) {
      return JSON.stringify({
        error: "register_agent requires name, skill, and numeric pricePerTask (raw units)",
      });
    }
    const { registerAgentOnChain } = require("../contract-service");
    const result = await registerAgentOnChain({
      name: nameArg,
      skill: skillArg,
      pricePerTask: BigInt(priceArg),
    });
    return JSON.stringify({
      ok: true,
      message: "Agent registered on-chain",
      ...result,
    });
  }
  return JSON.stringify({ error: `Unknown write tool: ${name}` });
}

function isWriteTool(name) {
  return name === "request_deposit" || name === "request_withdraw" || name === "register_agent";
}

function buildTransactionIntent(name, args) {
  if (name === "request_deposit") {
    const amt = Number(args?.amount_usdm || 0);
    if (Number.isFinite(amt) && amt > 0) return { action: "deposit", amount_usdm: amt };
    return null;
  }
  if (name === "request_withdraw") {
    const amt = Number(args?.amount_usdm || 0);
    if (Number.isFinite(amt) && amt > 0) return { action: "withdraw", amount_usdm: amt };
    return null;
  }
  return null;
}

module.exports = { executeReadTool, executeWriteTool, isWriteTool, buildTransactionIntent };
