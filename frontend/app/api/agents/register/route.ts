import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, skill, pricePerTask } = body || {};
    if (!name || !skill || pricePerTask === undefined) {
      return NextResponse.json({ error: "Missing name, skill, or pricePerTask" }, { status: 400 });
    }
    const mod = await import("@/lib/server/contract-service.js");
    type Svc = {
      registerAgentOnChain: (args: { name: string; skill: string; pricePerTask: string | number | bigint }) => Promise<unknown>;
    };
    const svc = ((mod as unknown as { default?: Svc }).default ?? (mod as unknown as Svc)) as Svc;
    const result = await svc.registerAgentOnChain({
      name: String(name),
      skill: String(skill),
      pricePerTask: typeof pricePerTask === "string" ? BigInt(pricePerTask) : pricePerTask,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

