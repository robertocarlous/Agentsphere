async function execute({ prompt, context }) {
  // Fallback stub while OPENAI_API_KEY isn't configured.
  const fallback = () => ({
    agent: "SentimentAgent",
    sentimentScore: 55,
    highlights: [
      "Stub sentiment. Set LLM_PROVIDER + API key (openai + OPENAI_API_KEY or gemini + GEMINI_API_KEY).",
    ],
  });

  try {
    const { callOpenAIJSON } = require("../../utils/openai");

    const research = context?.research?.research ? String(context.research.research) : "";

    const system = [
      "You are SentimentAgent in AgentSphere.",
      "Goal: estimate sentiment/market tone and provide brief highlights.",
      "Return ONLY the required JSON object.",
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
      "",
      "sentimentScore must be an integer from 0 to 100.",
      "highlights should be 2-4 short phrases.",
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
    console.warn("[sentiment-agent] LLM error → stub:", e?.message || e);
    return fallback();
  }
}

module.exports = { execute };

