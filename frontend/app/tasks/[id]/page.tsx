import { SiteHeader } from "@/components/site-header";
import { TimelineList } from "@/components/timeline-list";
import { AnimatedCard } from "@/components/animated-card";

export default async function TaskDetailPage(props: PageProps<"/tasks/[id]">) {
  const { id } = await props.params;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-6 py-8">
        <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-6">
          <p className="text-sm text-slate-300">Task Detail</p>
          <h1 className="mt-2 text-3xl font-semibold">Task #{id}</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Research and synthesize NFT launch strategy with market sentiment and execution recommendations.
          </p>
        </AnimatedCard>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
            <h2 className="text-sm font-medium text-slate-300">Execution Timeline</h2>
            <div className="mt-4">
              <TimelineList />
            </div>
          </AnimatedCard>

          <div className="space-y-6">
            <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
              <h2 className="text-sm font-medium text-slate-300">x402 Proofs</h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-200">
                <li className="rounded-lg bg-black/20 p-2.5">0x91ad...ee4</li>
                <li className="rounded-lg bg-black/20 p-2.5">0xaa31...c29</li>
                <li className="rounded-lg bg-black/20 p-2.5">0x7f4e...112</li>
              </ul>
            </AnimatedCard>

            <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
              <h2 className="text-sm font-medium text-slate-300">Result Bundle</h2>
              <p className="mt-3 text-sm text-slate-300">
                Aggregated final report is ready. Settlement confirmed by orchestrator, with all agent outcomes
                recorded on-chain.
              </p>
            </AnimatedCard>
          </div>
        </div>
      </main>
    </div>
  );
}
