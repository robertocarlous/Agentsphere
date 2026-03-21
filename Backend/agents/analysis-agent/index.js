async function execute({ prompt, context }) {
  // Fallback stub while OPENAI_API_KEY isn't configured.
  const fallback = () => ({
    agent: "AnalysisAgent",
    analysisSummary:
      "Stub analysis. Set LLM_PROVIDER + API key (openai + OPENAI_API_KEY or gemini + GEMINI_API_KEY).",
    recommendedStrategy: "Define value proposition + distribution plan + liquidity milestones.",
  });

  try {
    const { callOpenAIJSON } = require("../../utils/openai");

    const research = context?.research?.research ? String(context.research.research) : "";
    const highlights = Array.isArray(context?.sentiment?.highlights) ? context.sentiment.highlights : [];

    const system = [
      "You are AnalysisAgent in AgentSphere.",
      "Goal: synthesize research + sentiment into a concise, actionable final recommendation.",
      "Return ONLY the required JSON object.",
    ].join(" ");

    const user = [
      `User prompt: ${String(prompt)}`,
      research ? `Research output: ${research}` : null,
      highlights.length ? `Sentiment highlights: ${highlights.join("; ")}` : null,
      "",
      "Return JSON with exactly these keys:",
      `{`,
      `"analysisSummary": string,`,
      `"recommendedStrategy": string`,
      `}`,
      "",
      "recommendedStrategy should be a single string with clear steps separated by " +
        "` | `",
    ]
      .filter(Boolean)
      .join("\n");

    const out = await callOpenAIJSON({ system, user });

    return {
      agent: "AnalysisAgent",
      analysisSummary: String(out.analysisSummary ?? ""),
      recommendedStrategy: String(out.recommendedStrategy ?? ""),
    };
  } catch (e) {
    console.warn("[analysis-agent] LLM error → stub:", e?.message || e);
    return fallback();
  }
}

module.exports = { execute };

