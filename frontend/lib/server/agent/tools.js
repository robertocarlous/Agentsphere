function getOpenAITools() {
  return [
    {
      type: "function",
      function: {
        name: "get_market_snapshot",
        description: "Get a brief market snapshot for a given topic or asset",
        parameters: {
          type: "object",
          properties: { topic: { type: "string" } },
          required: ["topic"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "register_agent",
        description: "Register a new agent on-chain in AgentRegistry",
        parameters: {
          type: "object",
          properties: {
            name: { type: "string" },
            skill: { type: "string" },
            pricePerTask: { type: "string", description: "Raw on-chain units, e.g. 150000" },
          },
          required: ["name", "skill", "pricePerTask"],
        },
      },
    },
  ];
}

function getGeminiTools() {
  return [
    {
      name: "register_agent",
      description: "Register a new agent on-chain in AgentRegistry",
      parameters: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          skill: { type: "STRING" },
          pricePerTask: { type: "STRING" },
        },
        required: ["name", "skill", "pricePerTask"],
      },
    },
    {
      name: "get_market_snapshot",
      description: "Get a brief market snapshot for a given topic or asset",
      parameters: {
        type: "OBJECT",
        properties: { topic: { type: "STRING" } },
        required: ["topic"],
      },
    },
  ];
}

const AGENT_SYSTEM_PROMPT = [
  "You are AgentSphere Orchestrator.",
  "You coordinate specialist agents and on-chain settlement.",
  "You may call tools to fetch brief market data or register an agent on-chain.",
  "When the user asks to become an agent or register an agent:",
  "- First, if any of name, skill, or pricePerTask are missing, ASK for the missing fields.",
  "- pricePerTask must be a numeric string in raw on-chain units (e.g. 150000).",
  "- After you have all fields, call register_agent with { name, skill, pricePerTask }.",
  "- Confirm success back to the user with agentId and tx hash.",
  "Always return helpful, concise answers.",
].join(" ");

module.exports = { getOpenAITools, getGeminiTools, AGENT_SYSTEM_PROMPT };
