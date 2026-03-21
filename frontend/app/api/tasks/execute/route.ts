import { NextResponse } from "next/server";

const USE_INLINE = process.env.USE_INLINE_BACKEND === "true";

export async function POST(req: Request) {
  try {
    if (!USE_INLINE) {
      return NextResponse.json(
        {
          error: "Inline backend disabled",
          details:
            "Set USE_INLINE_BACKEND=true in frontend/.env.local (or Vercel env) for same-domain execution.",
        },
        { status: 503 },
      );
    }

    const body = await req.json();

    const mod = await import("@/lib/server/orchestrator.js");
    type OrchestratorModule = {
      executeChainTask: (args: { chainTaskId: number; prompt: string }) => Promise<unknown>;
    };
    const orchestrator = ((mod as unknown as { default?: OrchestratorModule }).default ??
      (mod as unknown as OrchestratorModule)) as OrchestratorModule;
    const result = await orchestrator.executeChainTask({
      chainTaskId: Number(body.chainTaskId),
      prompt: String(body.prompt || ""),
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Backend proxy failed for /api/tasks/execute", details: message },
      { status: 502 },
    );
  }
}
