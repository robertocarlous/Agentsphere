import { NextResponse } from "next/server";

const USE_INLINE = process.env.USE_INLINE_BACKEND === "true";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ chainTaskId: string }> },
) {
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

    const { chainTaskId } = await ctx.params;

    const mod = await import("@/lib/server/orchestrator.js");
    type OrchestratorModule = {
      getChainTask: (chainTaskId: string) => unknown;
    };
    const orchestrator = ((mod as unknown as { default?: OrchestratorModule }).default ??
      (mod as unknown as OrchestratorModule)) as OrchestratorModule;
    const task = orchestrator.getChainTask(chainTaskId);
    if (!task) {
      return NextResponse.json(
        {
          chainTaskId,
          status: "NOT_FOUND",
          error:
            "Task record not found in inline server memory. This usually happens after a dev server restart or new deployment.",
        },
        { status: 200 },
      );
    }
    return NextResponse.json(task, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Backend proxy failed for /api/tasks/execute/:chainTaskId", details: message },
      { status: 502 },
    );
  }
}
