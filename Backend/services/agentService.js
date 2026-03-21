const agentExecutors = {
  research: require("../agents/research-agent"),
  sentiment: require("../agents/sentiment-agent"),
  analysis: require("../agents/analysis-agent"),
};

function getAgentExecutor(agentName) {
  const executor = agentExecutors[agentName];
  if (!executor) {
    throw new Error(`Unknown agent: ${agentName}`);
  }
  return executor;
}

async function executeAgent(agentName, { prompt, context }) {
  const executor = getAgentExecutor(agentName);
  return executor.execute({ prompt, context });
}

module.exports = { executeAgent };

