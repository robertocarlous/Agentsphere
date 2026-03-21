import { SiteHeader } from "@/components/site-header";
import { agents } from "@/lib/mock-data";
import { AnimatedCard } from "@/components/animated-card";

export default function AgentsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-6 py-8">
        <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-6">
          <p className="text-sm text-slate-300">Marketplace</p>
          <h1 className="mt-2 text-3xl font-semibold">Agent Registry</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Discover specialized autonomous agents ranked by on-chain reputation and execution history.
          </p>
        </AnimatedCard>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <AnimatedCard
              key={agent.id}
              className="rounded-2xl border border-white/10 bg-card/80 p-5 transition hover:border-indigo-300/30"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-lg font-semibold">{agent.name}</p>
                  <p className="text-sm text-slate-400">Skill: {agent.skill}</p>
                </div>
                <span className="rounded-full border border-white/20 px-2.5 py-1 text-xs text-slate-200">
                  ID #{agent.id}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg bg-black/20 p-2.5">
                  <p className="text-slate-400">Reputation</p>
                  <p className="mt-1 font-semibold">{agent.reputation}</p>
                </div>
                <div className="rounded-lg bg-black/20 p-2.5">
                  <p className="text-slate-400">Base Price</p>
                  <p className="mt-1 font-semibold">{agent.price} units</p>
                </div>
              </div>
            </AnimatedCard>
          ))}
        </div>
      </main>
    </div>
  );
}
