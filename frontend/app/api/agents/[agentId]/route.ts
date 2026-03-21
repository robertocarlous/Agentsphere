import { NextResponse } from "next/server";

type Ctx = { params: Promise<{ agentId: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const { agentId } = await ctx.params;
    if (!/^\d+$/.test(agentId)) {
      return NextResponse.json({ error: "Invalid agentId" }, { status: 400 });
    }
    const mod = await import("@/lib/server/contract-service.js");
    type Svc = { getAgentFullOnChain: (agentId: string) => Promise<unknown> };
    const svc = ((mod as unknown as { default?: Svc }).default ?? (mod as unknown as Svc)) as Svc;
    const result = await svc.getAgentFullOnChain(agentId);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: Request, ctx: Ctx) {
  try {
    const { agentId } = await ctx.params;
    if (!/^\d+$/.test(agentId)) {
      return NextResponse.json({ error: "Invalid agentId" }, { status: 400 });
    }
    const body = await req.json();
    const { name, skill, pricePerTask, active } = body || {};
    if (!name || !skill || pricePerTask === undefined || typeof active !== "boolean") {
      return NextResponse.json({ error: "Missing name, skill, pricePerTask, or active" }, { status: 400 });
    }
    const mod = await import("@/lib/server/contract-service.js");
    type Svc = {
      updateAgentOnChain: (args: {
        agentId: string | number | bigint;
        name: string;
        skill: string;
        pricePerTask: string | number | bigint;
        active: boolean;
      }) => Promise<unknown>;
    };
    const svc = ((mod as unknown as { default?: Svc }).default ?? (mod as unknown as Svc)) as Svc;
    const result = await svc.updateAgentOnChain({
      agentId,
      name: String(name),
      skill: String(skill),
      pricePerTask: typeof pricePerTask === "string" ? BigInt(pricePerTask) : pricePerTask,
      active: Boolean(active),
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

