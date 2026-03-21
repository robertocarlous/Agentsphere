/* eslint-disable @typescript-eslint/no-require-imports */
async function execute({ prompt, context }) {
  const fallback = () => ({
    agent: "SentimentAgent",
    sentimentScore: 55,
    highlights: ["Stub sentiment. Configure LLM provider env vars."],
  });

  try {
    const { callOpenAIJSON } = require("../openai");
    const research = context?.research?.research ? String(context.research.research) : "";
    const system = [
      "You are SentimentAgent in AgentSphere.",
      "Estimate market sentiment and provide concise highlights.",
      "Return ONLY JSON.",
    ].join(" ");
    const user = [
      `User prompt: ${String(prompt)}`,
      research ? `Related research context: ${research}` : null,
      "",
      "Return JSON with exactly these keys:",
      `{`,
      `"sentimentScore": number,`,
      `"highlights": string[]`,
      `}`,
      "sentimentScore must be an integer from 0 to 100.",
    ]
      .filter(Boolean)
      .join("\n");

    const out = await callOpenAIJSON({ system, user });
    return {
      agent: "SentimentAgent",
      sentimentScore: Math.max(0, Math.min(100, Number(out.sentimentScore))),
      highlights: Array.isArray(out.highlights) ? out.highlights.map(String) : [],
    };
  } catch (e) {
    console.warn("[sentiment-agent] LLM error -> stub:", e?.message || e);
    return fallback();
  }
}

module.exports = { execute };
