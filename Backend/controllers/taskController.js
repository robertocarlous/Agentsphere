const { z } = require("zod");

const orchestrator = require("../services/orchestrator");

const executeChainSchema = z.object({
  chainTaskId: z.coerce.number().int().positive(),
  prompt: z.string().min(1).max(5000),
});

/**
 * Run orchestration + x402-style refs + on-chain settlement (TaskManager).
 * Prerequisite: user already called TaskManager.createTask on-chain with this chainTaskId.
 */
async function executeChainTask(req, res, next) {
  try {
    const parse = executeChainSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten() });
    }

    const { chainTaskId, prompt } = parse.data;

    const result = await orchestrator.executeChainTask({ chainTaskId, prompt });

    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function getChainTaskStatus(req, res, next) {
  try {
    const { chainTaskId } = req.params;
    const task = orchestrator.getChainTask(chainTaskId);

    if (!task) {
      return res.status(404).json({ error: "Task job not found (not started yet or unknown id)" });
    }

    return res.json(task);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  executeChainTask,
  getChainTaskStatus,
};
