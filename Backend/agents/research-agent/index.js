async function execute({ prompt /* context */ }) {
  // Fallback stub while OPENAI_API_KEY isn't configured.
  const fallback = () => ({
    agent: "ResearchAgent",
    research:
      "Stub research. Set LLM_PROVIDER + API key (see README): openai + OPENAI_API_KEY, or gemini + GEMINI_API_KEY.",
    keySources: ["Add real sources when OpenAI is enabled."],
  });

  try {
    const { callOpenAIJSON } = require("../../utils/openai");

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
      "",
      "The research should be specific and include suggested angles, not generic filler.",
    ].join("\n");

    const out = await callOpenAIJSON({ system, user });

    return {
      agent: "ResearchAgent",
      research: String(out.research ?? ""),
      keySources: Array.isArray(out.keySources) ? out.keySources.map(String) : [],
    };
  } catch (e) {
    console.warn("[research-agent] LLM error → stub:", e?.message || e);
    return fallback();
  }
}

module.exports = { execute };

