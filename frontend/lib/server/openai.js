async function callOpenAICompatibleJSON({ system, user, model, temperature = 0.3 }) {
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY");
  }

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com").replace(/\/$/, "");
  const selectedModel = model || process.env.OPENAI_MODEL || "gpt-4o-mini";
  const useJsonObject = process.env.OPENAI_USE_JSON_OBJECT !== "false";

  const body = {
    model: selectedModel,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature,
  };
  if (useJsonObject) {
    body.response_format = { type: "json_object" };
  }

  const res = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`LLM request failed: ${res.status} ${res.statusText} ${text}`.trim());
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("LLM response missing message content");
  }
  return parseJsonLoose(content);
}

function parseJsonLoose(content) {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const m = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (m) return JSON.parse(m[1].trim());
    throw new Error("LLM content was not valid JSON");
  }
}

async function callGeminiJSON({ system, user, model, temperature = 0.3 }) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  const selectedModel = model || process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: {
        temperature,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Gemini request failed: ${res.status} ${res.statusText} ${text}`.trim());
  }
  const data = await res.json();
  const textOut = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!textOut || typeof textOut !== "string") throw new Error("Gemini response missing text");
  return parseJsonLoose(textOut);
}

async function callOpenAIJSON(args) {
  const provider = (process.env.LLM_PROVIDER || "openai").toLowerCase().trim();
  if (provider === "gemini") return callGeminiJSON(args);
  return callOpenAICompatibleJSON(args);
}

module.exports = { callOpenAIJSON };
