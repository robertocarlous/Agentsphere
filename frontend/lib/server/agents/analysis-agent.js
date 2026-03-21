/* eslint-disable @typescript-eslint/no-require-imports */
async function execute({ prompt, context }) {
  const fallback = () => ({
    agent: "AnalysisAgent",
    analysisSummary: "Stub analysis. Configure LLM provider env vars.",
    recommendedStrategy: "Define value proposition | distribution plan | milestones",
  });

  try {
    const { callOpenAIJSON } = require("../openai");
    const research = context?.research?.research ? String(context.research.research) : "";
    const highlights = Array.isArray(context?.sentiment?.highlights) ? context.sentiment.highlights : [];
    const system = [
      "You are AnalysisAgent in AgentSphere.",
      "Synthesize research and sentiment into a concise recommendation.",
      "Return ONLY JSON.",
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
    console.warn("[analysis-agent] LLM error -> stub:", e?.message || e);
    return fallback();
  }
}

module.exports = { execute };
