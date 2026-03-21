/* eslint-disable @typescript-eslint/no-require-imports */
async function execute({ prompt }) {
  const fallback = () => ({
    agent: "ResearchAgent",
    research:
      "Stub research. Set LLM_PROVIDER + API key (openai + OPENAI_API_KEY, or gemini + GEMINI_API_KEY).",
    keySources: ["Add real sources when LLM provider is configured."],
  });

  try {
    const { callOpenAIJSON } = require("../openai");
    const system = [
      "You are ResearchAgent in AgentSphere.",
      "Goal: produce concise, actionable research for the user's task.",
      "Return ONLY the required JSON object.",
    ].join(" ");

    const user = [
      `User prompt: ${String(prompt)}`,
      "",
      "Return JSON with exactly these keys:",
      `{`,
      `"research": string,`,
      `"keySources": string[]`,
      `}`,
    ].join("\n");

    const out = await callOpenAIJSON({ system, user });
    return {
      agent: "ResearchAgent",
      research: String(out.research ?? ""),
      keySources: Array.isArray(out.keySources) ? out.keySources.map(String) : [],
    };
  } catch (e) {
    console.warn("[research-agent] LLM error -> stub:", e?.message || e);
    return fallback();
  }
}

module.exports = { execute };
