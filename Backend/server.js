const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const { createServer } = require("./app");

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;

const app = createServer();

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[backend] listening on :${PORT}`);
  const llm = String(process.env.LLM_PROVIDER || "openai").toLowerCase().trim();
  if (llm === "gemini") {
    const m = (process.env.GEMINI_MODEL || "").trim() || "gemini-2.5-flash";
    const keyOk = Boolean((process.env.GEMINI_API_KEY || "").trim());
    // eslint-disable-next-line no-console
    console.log(
      `[backend] LLM: gemini model=${m} GEMINI_API_KEY=${keyOk ? "set" : "MISSING"}`,
    );
  } else {
    // eslint-disable-next-line no-console
    console.log(`[backend] LLM: ${llm} (OpenAI-compatible; set OPENAI_API_KEY unless using local/Ollama)`);
  }
});

