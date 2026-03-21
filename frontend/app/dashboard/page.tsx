import { SiteHeader } from "@/components/site-header";
import { AnimatedCard } from "@/components/animated-card";
import { DashboardChat } from "@/components/dashboard-chat";

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-6 py-8">
        <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-300">AgentSphere Console</p>
          <h1 className="mt-2 text-3xl font-semibold">Orchestrator Dashboard</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Chat with the orchestrator to execute multi-agent workflows. The system runs specialist agents,
            records x402 payment proofs, and settles outcomes on-chain.
          </p>
        </AnimatedCard>

        <div className="mt-6">
          <DashboardChat />
        </div>
      </main>
    </div>
  );
}
