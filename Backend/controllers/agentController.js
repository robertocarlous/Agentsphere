const { z } = require("zod");

const {
  registerAgentOnChain,
  getAgentFullOnChain,
  updateAgentOnChain,
  queryAgentRegistryEvents,
} = require("../services/contractService");

const registerAgentSchema = z.object({
  name: z.string().min(1).max(200),
  skill: z.string().min(1).max(200),
  /** Same raw units as TaskManager budget / registry prices (e.g. 150000). */
  pricePerTask: z.coerce.bigint().positive(),
});

const agentIdParam = z
  .string()
  .regex(/^\d+$/, "agentId must be a positive integer string")
  .transform((s) => BigInt(s));

const updateAgentSchema = z.object({
  name: z.string().min(1).max(200),
  skill: z.string().min(1).max(200),
  pricePerTask: z.coerce.bigint().positive(),
  active: z.boolean(),
});

const eventsQuerySchema = z.object({
  fromBlock: z.coerce.number().int().nonnegative().optional(),
  toBlock: z
    .union([z.coerce.number().int().nonnegative(), z.literal("latest")])
    .optional(),
  types: z.enum(["reputation", "outcome", "all"]).optional().default("all"),
});

/**
 * POST body: { name, skill, pricePerTask }
 * Submits AgentRegistry.registerAgent from REGISTER_AGENT_PRIVATE_KEY or PRIVATE_KEY.
 */
async function registerAgent(req, res, next) {
  try {
    const parse = registerAgentSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten() });
    }

    const { name, skill, pricePerTask } = parse.data;
    const result = await registerAgentOnChain({ name, skill, pricePerTask });
    return res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

/** GET full AgentRegistry.Agent struct (view). */
async function getAgent(req, res, next) {
  try {
    const idParse = agentIdParam.safeParse(req.params.agentId);
    if (!idParse.success) {
      return res.status(400).json({ error: "Invalid agentId" });
    }
    const agent = await getAgentFullOnChain(idParse.data);
    return res.json(agent);
  } catch (err) {
    next(err);
  }
}

/** PUT — AgentRegistry.updateAgent (signer must be allowed by contract, usually agent wallet). */
async function updateAgent(req, res, next) {
  try {
    const idParse = agentIdParam.safeParse(req.params.agentId);
    if (!idParse.success) {
      return res.status(400).json({ error: "Invalid agentId" });
    }
    const parse = updateAgentSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten() });
    }
    const result = await updateAgentOnChain({
      agentId: idParse.data,
      ...parse.data,
    });
    return res.json(result);
  } catch (err) {
    next(err);
  }
}

/** GET — indexed logs: AgentReputationUpdated, AgentTaskOutcomeRecorded for this agentId */
async function getAgentEvents(req, res, next) {
  try {
    const idParse = agentIdParam.safeParse(req.params.agentId);
    if (!idParse.success) {
      return res.status(400).json({ error: "Invalid agentId" });
    }
    const qParse = eventsQuerySchema.safeParse(req.query);
    if (!qParse.success) {
      return res.status(400).json({ error: qParse.error.flatten() });
    }
    const { fromBlock, toBlock, types } = qParse.data;
    const result = await queryAgentRegistryEvents(idParse.data, {
      fromBlock,
      toBlock,
      types,
    });
    return res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  registerAgent,
  getAgent,
  updateAgent,
  getAgentEvents,
};
