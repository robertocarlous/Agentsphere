import { NextResponse } from "next/server";
import { AGENT_SYSTEM_PROMPT } from "@/lib/server/agent/tools";
import {
  executeReadTool,
  executeWriteTool,
  isWriteTool,
  buildTransactionIntent,
} from "@/lib/server/agent/execute-tools";
import { checkRateLimit, pruneRateLimitStore } from "@/lib/server/agent/rate-limit";
import { getConversationHistory, appendToConversation } from "@/lib/server/agent/state";
import { callOpenAIJSON } from "@/lib/server/openai";

function getProvider(): "openai" | "gemini" {
  const force = (process.env.CHAT_PROVIDER || "").toLowerCase();
  if (force === "gemini" && (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY)) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY) return "gemini";
  return "openai";
}

function getChatModel(provider: "openai" | "gemini"): string {
  if (provider === "gemini") {
    return process.env.GEMINI_MODEL || "gemini-2.5-flash";
  }
  return process.env.OPENAI_CHAT_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini";
}

export async function POST(request: Request) {
  try {
    const provider = getProvider();
    if (provider === "openai" && !process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "Set OPENAI_API_KEY in env or switch CHAT_PROVIDER" },
        { status: 503 },
      );
    }
    if (provider === "gemini" && !(process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY)) {
      return NextResponse.json(
        { error: "Set GEMINI_API_KEY (or GOOGLE_AI_API_KEY) in env or switch CHAT_PROVIDER" },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const walletAddress =
      typeof body.wallet_address === "string" ? body.wallet_address.trim() : "";
    const conversationId =
      typeof body.conversation_id === "string" ? body.conversation_id : null;

    if (!message) return NextResponse.json({ error: "message is required" }, { status: 400 });

    const rateId =
      walletAddress ||
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "anon";
    const rate = checkRateLimit(rateId);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests", retryAfterMs: rate.retryAfterMs },
        {
          status: 429,
          headers: rate.retryAfterMs
            ? { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) }
            : undefined,
        },
      );
    }
    pruneRateLimitStore();

    const history = getConversationHistory(conversationId);
    let transactionRequest: { action: "deposit" | "withdraw"; amount_usdm: number } | null = null;
    let lastText = "";

    // Deterministic guardrail: registration requires explicit user-provided fields.
    const regIntent = isRegistrationIntent(message);
    if (regIntent) {
      const extracted = extractRegistrationFields(message);
      if (!extracted.name || !extracted.skill || !extracted.pricePerTask) {
        const missing = [
          !extracted.name ? "name" : null,
          !extracted.skill ? "skill" : null,
          !extracted.pricePerTask ? "pricePerTask" : null,
        ]
          .filter(Boolean)
          .join(", ");
        const reply =
          `Before I register your agent, I need: ${missing}.\n\n` +
          "Send in this format:\n" +
          "name: MyAgent, skill: data analysis, pricePerTask: 150000";
        return NextResponse.json({
          reply,
          intent: "register_agent_requirements",
          data: { missing: missing.split(", ").filter(Boolean) },
        });
      }

      const toolResult = await executeWriteTool("register_agent", extracted);
      return NextResponse.json({
        reply: `Agent registration result: ${toolResult}`,
        intent: "register_agent",
        data: safeParseJson(toolResult),
      });
    }

    const systemPrompt = walletAddress
      ? `${AGENT_SYSTEM_PROMPT}\n\nThe connected user's wallet address is: ${walletAddress}.`
      : AGENT_SYSTEM_PROMPT;

    // Minimal single-shot with optional tool simulation (OpenAI-style)
    const content = await callOpenAIJSON({
      system: systemPrompt,
      user: [
        ...history.map((m: { role: string; content: string }) => `${m.role.toUpperCase()}: ${m.content}`),
        `USER: ${message}`,
        "",
        `If you need data, call this tool in JSON: {"tool":"get_market_snapshot","args":{"topic":"..."}}`,
      ].join("\n"),
      model: getChatModel(provider),
      temperature: 0.2,
    }).catch((e) => {
      throw new Error(`LLM failed: ${e?.message || e}`);
    });

    // Very light “tool call” parsing for demo
    if (content?.tool && content.tool === "get_market_snapshot") {
      const args = content.args || {};
      const toolResult = await executeReadTool("get_market_snapshot", args);
      lastText = `Snapshot: ${toolResult}`;
      return NextResponse.json({
        reply: lastText || "No response.",
        intent: "get_market_snapshot",
        data: safeParseJson(toolResult),
      });
    } else if (content?.tool && content.tool === "register_agent") {
      const args = content.args || {};
      const toolResult = await executeWriteTool("register_agent", args);
      const data = safeParseJson(toolResult) as any;
      if (data && data.error) {
        const ask =
          "To register your agent, please provide:\n" +
          "- name: your agent's display name\n" +
          "- skill: short capability label (e.g., NFT research)\n" +
          "- pricePerTask: numeric raw units (e.g., 150000)\n\n" +
          "Example: Register my agent — name: Alpha Research, skill: NFT research, pricePerTask: 150000";
        lastText = `I need a bit more info to register your agent.\n\n${ask}`;
        return NextResponse.json({
          reply: lastText,
          intent: "register_agent_requirements",
          data,
        });
      } else {
        lastText = `Agent registration result: ${toolResult}`;
        return NextResponse.json({
          reply: lastText || "No response.",
          intent: "register_agent",
          data,
        });
      }
    } else if (content?.tool && isWriteTool(content.tool)) {
      const intent = buildTransactionIntent(content.tool, content.args || {});
      if (isValidTransactionIntent(intent)) transactionRequest = intent;
      lastText = "I prepared a transaction intent; check your wallet or UI to proceed.";
    } else {
      lastText =
        typeof content === "string"
          ? content
          : JSON.stringify(content || { message: "No response." });
    }

    if (conversationId) {
      appendToConversation(conversationId, { role: "user", content: message });
      appendToConversation(conversationId, {
        role: "assistant",
        content: lastText,
        transactionRequest: transactionRequest ?? undefined,
      });
    }

    return NextResponse.json({
      reply: lastText || "No response.",
      ...(transactionRequest && { transactionRequest }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "Agent request failed", details: message }, { status: 500 });
  }
}

function safeParseJson(s: unknown): unknown {
  if (typeof s !== "string") return s;
  try {
    return JSON.parse(s);
  } catch {
    return { raw: s };
  }
}

function isValidTransactionIntent(
  value: unknown,
): value is { action: "deposit" | "withdraw"; amount_usdm: number } {
  if (!value || typeof value !== "object") return false;
  const obj = value as { action?: unknown; amount_usdm?: unknown };
  const actionOk = obj.action === "deposit" || obj.action === "withdraw";
  const amountOk = typeof obj.amount_usdm === "number" && Number.isFinite(obj.amount_usdm);
  return actionOk && amountOk;
}

function isRegistrationIntent(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("register my agent") ||
    m.includes("register agent") ||
    m.includes("become an agent") ||
    m.includes("create agent profile")
  );
}

function extractRegistrationFields(message: string): {
  name?: string;
  skill?: string;
  pricePerTask?: string;
} {
  const out: { name?: string; skill?: string; pricePerTask?: string } = {};

  const nameLabel = message.match(/name\s*:\s*([^,\n]+)/i);
  const skillLabel = message.match(/skill\s*:\s*([^,\n]+)/i);
  const priceLabel = message.match(/price(?:PerTask)?\s*:\s*(\d+)/i);

  if (nameLabel?.[1]) out.name = nameLabel[1].trim();
  if (skillLabel?.[1]) out.skill = skillLabel[1].trim();
  if (priceLabel?.[1]) out.pricePerTask = priceLabel[1].trim();

  if (!out.name || !out.skill || !out.pricePerTask) {
    const inline = message.match(
      /name\s+([^,\n]+?)\s+skill\s+([^,\n]+?)\s+price(?:PerTask)?\s+(\d+)/i,
    );
    if (inline) {
      out.name ||= inline[1].trim();
      out.skill ||= inline[2].trim();
      out.pricePerTask ||= inline[3].trim();
    }
  }

  return out;
}
