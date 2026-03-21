/* eslint-disable @typescript-eslint/no-require-imports */
const research = require("./agents/research-agent");
const sentiment = require("./agents/sentiment-agent");
const analysis = require("./agents/analysis-agent");

const agentExecutors = { research, sentiment, analysis };

function getAgentExecutor(agentName) {
  const executor = agentExecutors[agentName];
  if (!executor) throw new Error(`Unknown agent: ${agentName}`);
  return executor;
}

async function executeAgent(agentName, { prompt, context }) {
  return getAgentExecutor(agentName).execute({ prompt, context });
}

module.exports = { executeAgent };
