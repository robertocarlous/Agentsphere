/**
 * JSON-mode LLM calls for agents. Provider is selected with LLM_PROVIDER:
 * - openai (default) — OpenAI or any OpenAI-compatible HTTP API (Groq, OpenRouter, Together, Ollama, etc.)
 * - gemini — Google Gemini (free tier: https://aistudio.google.com/apikey )
 */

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
    if (m) {
      try {
        return JSON.parse(m[1].trim());
      } catch {
        /* fall through */
      }
    }
    throw new Error("LLM content was not valid JSON");
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Single Gemini HTTP call (no retry). */
async function callGeminiJSONOnce({ system, user, model, temperature = 0.3 }) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY");
  }

  // gemini-1.5-* often 404s on current Generative Language API — prefer 2.5 Flash or -latest aliases.
  let selectedModel =
    model || (process.env.GEMINI_MODEL || "").trim() || "gemini-2.5-flash";
  if (/^gemini-1\.5-/i.test(selectedModel)) {
    console.warn(
      `[llm] GEMINI_MODEL=${selectedModel} is not served on many API versions; using gemini-2.5-flash. Update .env to silence this.`,
    );
    selectedModel = "gemini-2.5-flash";
  }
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
    const hint =
      res.status === 404
        ? " (Model not found — set GEMINI_MODEL to a current id, e.g. gemini-2.5-flash or gemini-flash-latest.)"
        : res.status === 429
          ? " (Rate limit / quota — enable billing or wait; see https://ai.google.dev/gemini-api/docs/rate-limits )"
          : "";
    const err = new Error(`Gemini request failed: ${res.status} ${res.statusText} ${text}${hint}`.trim());
    err.statusCode = res.status;
    throw err;
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts;
  const textOut = parts?.[0]?.text;
  if (!textOut || typeof textOut !== "string") {
    const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
    throw new Error(`Gemini response missing text${reason ? `: ${reason}` : ""}`);
  }

  return parseJsonLoose(textOut);
}

/**
 * Retries on 429 (burst / per-minute). Daily free-tier caps still require billing or waiting until reset.
 */
async function callGeminiJSON(args) {
  const maxAttempts = Math.max(1, Number(process.env.GEMINI_MAX_RETRIES || 5));
  const baseMs = Math.max(500, Number(process.env.GEMINI_RETRY_BASE_MS || 3500));

  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await callGeminiJSONOnce(args);
    } catch (e) {
      lastErr = e;
      const status = e?.statusCode;
      const msg = e?.message || "";
      const isRateLimited =
        status === 429 ||
        msg.includes("429") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("Too Many Requests");
      if (!isRateLimited || attempt === maxAttempts) {
        if (isRateLimited && attempt === maxAttempts) {
          console.warn(
            "[llm] Gemini still rate-limited after retries — check quota/billing: https://ai.google.dev/gemini-api/docs/rate-limits",
          );
        }
        throw e;
      }
      const delayMs = Math.min(90_000, baseMs * 2 ** (attempt - 1));
      console.warn(
        `[llm] Gemini rate limited (attempt ${attempt}/${maxAttempts}), waiting ${delayMs}ms before retry…`,
      );
      await sleep(delayMs);
    }
  }
  throw lastErr;
}

/**
 * @param {{ system: string, user: string, model?: string, temperature?: number }} args
 */
async function callOpenAIJSON(args) {
  const provider = (process.env.LLM_PROVIDER || "openai").toLowerCase().trim();
  if (provider === "gemini") {
    return callGeminiJSON(args);
  }
  return callOpenAICompatibleJSON(args);
}

module.exports = { callOpenAIJSON };
