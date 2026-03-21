import { NextResponse } from "next/server";

type Ctx = { params: Promise<{ agentId: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { agentId } = await ctx.params;
    if (!/^\d+$/.test(agentId)) {
      return NextResponse.json({ error: "Invalid agentId" }, { status: 400 });
    }
    const { searchParams } = new URL(req.url);
    const fromBlock = searchParams.get("fromBlock");
    const toBlock = searchParams.get("toBlock");
    const types = searchParams.get("types") as "reputation" | "outcome" | "all" | null;

    const mod = await import("@/lib/server/contract-service.js");
    type Svc = {
      queryAgentRegistryEvents: (
        agentId: string,
        opts: { fromBlock?: number; toBlock?: number | string; types?: "reputation" | "outcome" | "all" },
      ) => Promise<unknown>;
    };
    const svc = ((mod as unknown as { default?: Svc }).default ?? (mod as unknown as Svc)) as Svc;
    const result = await svc.queryAgentRegistryEvents(agentId, {
      fromBlock: fromBlock !== null ? Number(fromBlock) : undefined,
      toBlock: toBlock !== null ? (/^\d+$/.test(toBlock) ? Number(toBlock) : "latest") : undefined,
      types: types ?? undefined,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

