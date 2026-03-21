 "use client";

import { useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { AnimatedCard } from "@/components/animated-card";

type AgentView = {
  id: string;
  wallet: string;
  name: string;
  skill: string;
  pricePerTask: string;
  completedTasks: string;
  reputationScore: string;
  active: boolean;
};

const MAX_SCAN_AGENT_ID = 30;

export default function AgentsPage() {
  const [agents, setAgents] = useState<AgentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);

  const activeCount = useMemo(() => agents.filter((a) => a.active).length, [agents]);
  const filteredAgents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents.filter((a) => {
      const matchQuery =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.skill.toLowerCase().includes(q) ||
        a.wallet.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q);
      const matchActive = !activeOnly || a.active;
      return matchQuery && matchActive;
    });
  }, [agents, query, activeOnly]);

  async function loadAgents() {
    setLoading(true);
    setError(null);
    try {
      const ids = Array.from({ length: MAX_SCAN_AGENT_ID }, (_, i) => i + 1);
      const rows = await Promise.all(
        ids.map(async (id) => {
          const res = await fetch(`/api/agents/${id}`, { cache: "no-store" });
          if (!res.ok) return null;
          const data = (await res.json()) as AgentView;
          if (!data?.id) return null;
          return data;
        }),
      );
      const found = rows.filter(Boolean) as AgentView[];
      setAgents(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch agents");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAgents();
  }, []);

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
          <div className="mt-4 flex items-center gap-3 text-sm">
            <span className="rounded-full border border-white/20 px-2.5 py-1 text-slate-200">
              Total: {agents.length}
            </span>
            <span className="rounded-full border border-white/20 px-2.5 py-1 text-emerald-300">
              Active: {activeCount}
            </span>
            <button
              type="button"
              onClick={loadAgents}
              className="rounded-lg border border-white/20 px-3 py-1.5 text-slate-200 transition hover:bg-white/5"
            >
              Refresh
            </button>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by id, name, skill, or wallet..."
              className="w-full rounded-xl border border-white/10 bg-black/20 p-3 text-sm outline-none placeholder:text-slate-400"
            />
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
              />
              Active only
            </label>
          </div>
        </AnimatedCard>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {loading ? (
            <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5 text-sm text-slate-300">
              Loading on-chain agents...
            </AnimatedCard>
          ) : null}
          {error ? (
            <AnimatedCard className="rounded-2xl border border-rose-400/30 bg-card/80 p-5 text-sm text-rose-300">
              Failed to load agents: {error}
            </AnimatedCard>
          ) : null}
          {!loading && !error && agents.length === 0 ? (
            <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5 text-sm text-slate-300">
              No registered agents found yet.
            </AnimatedCard>
          ) : null}
          {!loading && !error && agents.length > 0 && filteredAgents.length === 0 ? (
            <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5 text-sm text-slate-300">
              No agents match your current filter.
            </AnimatedCard>
          ) : null}
          {filteredAgents.map((agent) => (
            <AnimatedCard
              key={agent.id}
              className="rounded-2xl border border-white/10 bg-card/80 p-5 transition hover:border-indigo-300/30"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-lg font-semibold">{agent.name}</p>
                  <p className="text-sm text-slate-400">Skill: {agent.skill}</p>
                  <p className="mt-1 break-all text-xs text-slate-500">Wallet: {agent.wallet}</p>
                </div>
                <span className="rounded-full border border-white/20 px-2.5 py-1 text-xs text-slate-200">
                  ID #{agent.id}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg bg-black/20 p-2.5">
                  <p className="text-slate-400">Reputation</p>
                  <p className="mt-1 font-semibold">{agent.reputationScore}</p>
                </div>
                <div className="rounded-lg bg-black/20 p-2.5">
                  <p className="text-slate-400">Base Price</p>
                  <p className="mt-1 font-semibold">{agent.pricePerTask} units</p>
                </div>
                <div className="rounded-lg bg-black/20 p-2.5">
                  <p className="text-slate-400">Completed Tasks</p>
                  <p className="mt-1 font-semibold">{agent.completedTasks}</p>
                </div>
                <div className="rounded-lg bg-black/20 p-2.5">
                  <p className="text-slate-400">Status</p>
                  <p className={`mt-1 font-semibold ${agent.active ? "text-emerald-300" : "text-amber-300"}`}>
                    {agent.active ? "ACTIVE" : "INACTIVE"}
                  </p>
                </div>
              </div>
            </AnimatedCard>
          ))}
        </div>
      </main>
    </div>
  );
}
