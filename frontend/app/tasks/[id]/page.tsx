"use client";

import { useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { AnimatedCard } from "@/components/animated-card";
import type { BackendTaskRecord } from "@/lib/api";

type TaskPageProps = { params: Promise<{ id: string }> };

function shortHash(h: string) {
  return `${h.slice(0, 10)}...${h.slice(-8)}`;
}

export default function TaskDetailPage(props: TaskPageProps) {
  const [taskId, setTaskId] = useState<string>("-");
  const [task, setTask] = useState<BackendTaskRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const { id } = await props.params;
        if (!mounted) return;
        setTaskId(id);
        const res = await fetch(`/api/tasks/execute/${id}`, { cache: "no-store" });
        const data = await res.json();
        if (!mounted) return;
        if (!res.ok) {
          throw new Error(data?.error || `Failed to load task ${id}`);
        }
        setTask(data);
      } catch (e) {
        if (!mounted) return;
        setError(e instanceof Error ? e.message : "Failed to load task");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [props.params]);

  const subtaskEntries = useMemo(() => Object.entries(task?.subtasks ?? {}), [task]);
  const proofs = useMemo(
    () =>
      subtaskEntries
        .map(([name, st]) => ({ name, paymentRef: st.x402?.paymentRef }))
        .filter((x) => Boolean(x.paymentRef)),
    [subtaskEntries],
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-6 py-8">
        <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-6">
          <p className="text-sm text-slate-300">Task Detail</p>
          <h1 className="mt-2 text-3xl font-semibold">Task #{taskId}</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Live view of orchestration state, subtask outputs, and x402 payment proofs.
          </p>
        </AnimatedCard>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
            <h2 className="text-sm font-medium text-slate-300">Execution Timeline</h2>
            {loading ? <p className="mt-4 text-sm text-slate-400">Loading task state...</p> : null}
            {error ? <p className="mt-4 text-sm text-rose-300">Error: {error}</p> : null}
            {!loading && !error ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-lg bg-black/20 p-3 text-sm">
                  <p className="text-slate-400">Overall Status</p>
                  <p className="mt-1 font-semibold">{task?.status || "UNKNOWN"}</p>
                </div>
                {subtaskEntries.length === 0 ? (
                  <p className="text-sm text-slate-400">No subtask data found for this task.</p>
                ) : (
                  subtaskEntries.map(([name, st]) => (
                    <div key={name} className="rounded-lg bg-black/20 p-3 text-sm">
                      <p className="font-medium capitalize">
                        {name}: <span className="text-slate-300">{st.status}</span>
                      </p>
                      {st.error ? <p className="mt-1 text-xs text-rose-300">error: {st.error}</p> : null}
                      {st.output ? (
                        <pre className="mt-2 max-h-52 overflow-auto rounded bg-black/30 p-2 text-xs text-slate-300">
                          {JSON.stringify(st.output, null, 2)}
                        </pre>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </AnimatedCard>

          <div className="space-y-6">
            <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
              <h2 className="text-sm font-medium text-slate-300">x402 Proofs</h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-200">
                {proofs.length === 0 ? (
                  <li className="rounded-lg bg-black/20 p-2.5 text-slate-400">No proofs recorded yet.</li>
                ) : (
                  proofs.map((p) => (
                    <li key={`${p.name}-${p.paymentRef}`} className="rounded-lg bg-black/20 p-2.5">
                      <span className="mr-2 capitalize text-slate-400">{p.name}:</span>
                      {p.paymentRef}
                    </li>
                  ))
                )}
              </ul>
            </AnimatedCard>

            <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
              <h2 className="text-sm font-medium text-slate-300">Settlement</h2>
              <p className="mt-3 text-sm text-slate-300">
                {task?.settlement?.txHash ? (
                  <a
                    href={`https://testnet.snowtrace.io/tx/${task.settlement.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
                  >
                    {shortHash(task.settlement.txHash)}
                  </a>
                ) : (
                  "No settlement tx recorded yet."
                )}
              </p>
            </AnimatedCard>
          </div>
        </div>
      </main>
    </div>
  );
}
