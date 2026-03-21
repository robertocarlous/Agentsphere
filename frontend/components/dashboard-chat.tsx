"use client";

import { useEffect, useMemo, useState } from "react";
import { agentChat, executeTask, getTaskStatus, type BackendTaskRecord } from "@/lib/api";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { avalancheFuji } from "viem/chains";
import { parseAbi } from "viem";

type ChatMessage = { role: "user" | "assistant"; text: string };

function renderTextWithLinks(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const lines = text.split("\n");
  return lines.map((line, idx) => {
    const parts = line.split(urlRegex);
    return (
      <p key={`line-${idx}`} className="whitespace-pre-wrap">
        {parts.map((part, i) => {
          if (/^https?:\/\//.test(part)) {
            const label = formatLinkLabel(part);
            return (
              <a
                key={`part-${idx}-${i}`}
                href={part}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
              >
                {label}
              </a>
            );
          }
          return <span key={`part-${idx}-${i}`}>{part}</span>;
        })}
      </p>
    );
  });
}

function formatLinkLabel(url: string): string {
  const txMatch = url.match(/\/tx\/(0x[a-fA-F0-9]{64})$/);
  if (txMatch) {
    const h = txMatch[1];
    return `${h.slice(0, 8)}...${h.slice(-6)}`;
  }
  return url;
}

function buildAgentRegistrationMessage(chat: {
  reply?: string;
  intent?: string;
  data?: unknown;
}): string {
  if (chat.intent !== "register_agent" || !chat.data || typeof chat.data !== "object") {
    return chat.reply || "No response.";
  }
  const data = chat.data as {
    ok?: boolean;
    message?: string;
    agentId?: string;
    name?: string;
    skill?: string;
    pricePerTask?: string;
    wallet?: string;
    txHash?: string;
  };
  if (!data.ok) return chat.reply || "Agent registration failed.";
  const txUrl = data.txHash ? `https://testnet.snowtrace.io/tx/${data.txHash}` : null;
  return [
    data.message || "Agent registered on-chain.",
    `Agent ID: ${data.agentId ?? "-"}`,
    `Name: ${data.name ?? "-"}`,
    `Skill: ${data.skill ?? "-"}`,
    `Price per task: ${data.pricePerTask ?? "-"}`,
    `Wallet: ${data.wallet ?? "-"}`,
    txUrl ? `Transaction: ${txUrl}` : "Transaction: -",
  ].join("\n");
}

function buildFinalAnswer(task: BackendTaskRecord): string | null {
  const subtasks = task.subtasks ?? {};
  const research = subtasks.research?.output as { research?: string } | undefined;
  const sentiment = subtasks.sentiment?.output as { sentimentScore?: number; highlights?: string[] } | undefined;
  const analysis = subtasks.analysis?.output as
    | { analysisSummary?: string; recommendedStrategy?: string }
    | undefined;

  const lines: string[] = [];
  if (analysis?.analysisSummary) lines.push(`Analysis: ${analysis.analysisSummary}`);
  if (analysis?.recommendedStrategy) lines.push(`Recommended strategy: ${analysis.recommendedStrategy}`);
  if (typeof sentiment?.sentimentScore === "number") lines.push(`Sentiment score: ${sentiment.sentimentScore}/100`);
  if (Array.isArray(sentiment?.highlights) && sentiment.highlights.length > 0) {
    lines.push(`Sentiment highlights: ${sentiment.highlights.join(" | ")}`);
  }
  if (research?.research) lines.push(`Research: ${research.research}`);

  return lines.length > 0 ? lines.join("\n\n") : null;
}

const TASK_MANAGER_ADDRESS =
  (process.env.NEXT_PUBLIC_TASK_MANAGER_ADDRESS as `0x${string}`) ||
  ("0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b" as const);

const TASK_MANAGER_ABI = parseAbi([
  "function createTask(string prompt, uint256 budget) external returns (uint256)",
  "function taskCount() view returns (uint256)",
]);

export function DashboardChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "I am your AgentSphere orchestrator. Describe your task and I will create the on-chain task, execute specialist agents, and settle outcomes.",
    },
  ]);
  const [prompt, setPrompt] = useState("");
  const [budget, setBudget] = useState("500000");
  const [runOnChainTask, setRunOnChainTask] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [task, setTask] = useState<BackendTaskRecord | null>(null);
  const [x402RegistryTxHash, setX402RegistryTxHash] = useState<string | null>(null);
  const [x402RegistryError, setX402RegistryError] = useState<string | null>(null);
  const [showPreflightModal, setShowPreflightModal] = useState(false);
  const [requiredCost, setRequiredCost] = useState<string | null>(null);

  const { address, chain } = useAccount();
  const publicClient = usePublicClient({ chainId: avalancheFuji.id });
  const { writeContractAsync, isPending } = useWriteContract();

  const timeline = useMemo(() => {
    if (!task?.subtasks) return [];
    return Object.entries(task.subtasks).map(([name, sub]) => ({
      name,
      status: sub.status,
      paymentRef: sub.x402?.paymentRef,
      error: sub.error,
    }));
  }, [task]);

  useEffect(() => {
    if (!activeTaskId) return;
    if (task?.status !== "PREFLIGHT" && task?.status !== "ORCHESTRATING") return;
    const timer = setInterval(async () => {
      try {
        const latest = await getTaskStatus(activeTaskId);
        setTask(latest);
      } catch {
        // ignore transient polling failures
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [activeTaskId, task?.status]);

  // Detect preflight failure and show an actionable modal
  useEffect(() => {
    if (!task) return;
    const isPreflightFail =
      task.status === "FAILED" &&
      typeof task.error === "string" &&
      task.error.toLowerCase().includes("budget too low") &&
      (task as any).preflight?.totalRequiredCost;
    if (isPreflightFail) {
      setRequiredCost(String((task as any).preflight.totalRequiredCost));
      setShowPreflightModal(true);
    }
  }, [task]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;

    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", text: prompt.trim() }]);

    try {
      if (!runOnChainTask) {
        const chat = await agentChat({
          message: prompt.trim(),
          wallet_address: address,
        });
        setMessages((prev) => [...prev, { role: "assistant", text: buildAgentRegistrationMessage(chat) }]);
      } else {
        if (!address) {
          setMessages((prev) => [
            ...prev,
            { role: "assistant", text: "Connect your wallet first to start a task." },
          ]);
          return;
        }
        if (chain?.id !== avalancheFuji.id) {
          setMessages((prev) => [
            ...prev,
            { role: "assistant", text: "Please switch to Avalanche Fuji network." },
          ]);
          return;
        }
        if (!publicClient) {
          setMessages((prev) => [
            ...prev,
            { role: "assistant", text: "Wallet client not ready, try again in a moment." },
          ]);
          return;
        }

        const parsedBudget = BigInt(Number(budget || "0"));
        if (parsedBudget <= BigInt(0)) {
          setMessages((prev) => [...prev, { role: "assistant", text: "Budget must be greater than 0." }]);
          return;
        }

        const txHash = await writeContractAsync({
          address: TASK_MANAGER_ADDRESS,
          abi: TASK_MANAGER_ABI,
          functionName: "createTask",
          args: [prompt.trim(), parsedBudget],
          chainId: avalancheFuji.id,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        const count = await publicClient.readContract({
          address: TASK_MANAGER_ADDRESS,
          abi: TASK_MANAGER_ABI,
          functionName: "taskCount",
        });
        const taskId = Number(count);
        setActiveTaskId(taskId);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: `Created on-chain Task #${taskId}. Running agent workflow...` },
        ]);

        const executed = await executeTask({ chainTaskId: taskId, prompt: prompt.trim() });
        const latest = executed.task ?? (await getTaskStatus(taskId));
        setTask(latest);
        setX402RegistryTxHash(executed.x402RegistryTxHash ?? null);
        setX402RegistryError(executed.x402RegistryError ?? null);
        const finalAnswer = buildFinalAnswer(latest);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text:
              latest.status === "NOT_FOUND"
                ? `Task #${taskId} was created, but runtime status is not available yet. Use Refresh Status in a moment.`
                : `Task #${taskId} status: ${latest.status}`,
          },
          ...(finalAnswer ? [{ role: "assistant" as const, text: finalAnswer }] : []),
        ]);
      }
      setPrompt("");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Execution failed";
      setMessages((prev) => [...prev, { role: "assistant", text: `Error: ${message}` }]);
    } finally {
      setLoading(false);
    }
  }

  async function refreshStatus() {
    if (!activeTaskId) return;
    try {
      const latest = await getTaskStatus(activeTaskId);
      setTask(latest);
    } catch {
      // silent refresh
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
      <section className="rounded-2xl border border-white/10 bg-card/80 p-5">
        <p className="text-xs uppercase tracking-[0.16em] text-slate-300">Orchestrator Chat</p>
        <h2 className="mt-2 text-2xl font-semibold">Talk to AgentSphere</h2>
        <div className="mt-4 h-[380px] space-y-3 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-3">
          {messages.map((m, i) => (
            <div
              key={`${m.role}-${i}`}
              className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${
                m.role === "user" ? "ml-auto bg-indigo-500/30 text-indigo-50" : "bg-white/10 text-slate-100"
              }`}
            >
              {renderTextWithLinks(m.text)}
            </div>
          ))}
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_220px]">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                runOnChainTask
                  ? "Describe the on-chain task to execute..."
                  : "Ask anything (e.g. register my agent, market snapshot, strategy...)"
              }
              className="h-28 w-full resize-none rounded-xl border border-white/10 bg-black/20 p-3 text-sm outline-none placeholder:text-slate-400"
            />
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={runOnChainTask}
                  onChange={(e) => setRunOnChainTask(e.target.checked)}
                />
                Run as on-chain task
              </label>
              <label className="block text-xs uppercase tracking-[0.16em] text-slate-400">Budget</label>
              <input
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="500000"
                disabled={!runOnChainTask}
                className="w-full rounded-xl border border-white/10 bg-black/20 p-3 text-sm outline-none placeholder:text-slate-400"
              />
              <p className="text-xs text-slate-500">
                {runOnChainTask
                  ? "Task policy units for on-chain createTask."
                  : "Budget is only used when on-chain task mode is enabled."}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading || isPending}
              className="rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {loading || isPending ? "Processing..." : runOnChainTask ? "Send Task" : "Send Message"}
            </button>
            <button
              type="button"
              onClick={refreshStatus}
              className="rounded-xl border border-white/20 px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/5"
            >
              Refresh Status
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-6">
        <div className="rounded-2xl border border-white/10 bg-card/80 p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-300">Execution Status</p>
          <h3 className="mt-2 text-xl font-semibold">Transparency Panel</h3>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="rounded-lg bg-black/20 p-2.5">Task: {task?.chainTaskId || activeTaskId || "-"}</li>
            <li className="rounded-lg bg-black/20 p-2.5">Status: {task?.status || "IDLE"}</li>
            <li className="rounded-lg bg-black/20 p-2.5">
              Settlement:{" "}
              {(() => {
                const tx =
                  (task as any)?.settlement?.txHash ||
                  (task as any)?.settlementTxHash ||
                  null;
                if (!tx) return "-";
                const href = `https://testnet.snowtrace.io/tx/${tx}`;
                return (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
                  >
                    {tx}
                  </a>
                );
              })()}
            </li>
            <li className="rounded-lg bg-black/20 p-2.5">
              X402 Registry:{" "}
              {(() => {
                const r =
                  (task as any)?.x402Registry?.txHash ||
                  (task as any)?.x402RegistryTxHash ||
                  x402RegistryTxHash ||
                  null;
                if (!r) return "-";
                const href = `https://testnet.snowtrace.io/tx/${r}`;
                const label = `${String(r).slice(0, 10)}...${String(r).slice(-8)}`;
                return (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
                  >
                    {label}
                  </a>
                );
              })()}
            </li>
            {(() => {
              const err =
                (task as any)?.x402Registry?.error || (task as any)?.x402RegistryError || x402RegistryError;
              if (!err) return null;
              const userErr = String(err).includes("Unauthorized")
                ? "Configuration issue: registry registrar does not match service wallet."
                : "Registry attestation unavailable for this run.";
              return <li className="rounded-lg bg-black/20 p-2.5 text-amber-300">X402 note: {userErr}</li>;
            })()}
          </ul>
        </div>

        <div className="rounded-2xl border border-white/10 bg-card/80 p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-300">Agent Steps</p>
          <div className="mt-3 space-y-2">
            {timeline.length === 0 ? (
              <p className="text-sm text-slate-400">No subtask data yet.</p>
            ) : (
              timeline.map((step) => (
                <div key={step.name} className="rounded-lg bg-black/20 p-2.5 text-sm">
                  <p className="font-medium capitalize">
                    {step.name}: <span className="text-slate-300">{step.status}</span>
                  </p>
                  {step.paymentRef ? (
                    <p className="mt-1 break-all text-xs text-slate-400">x402 ref: {step.paymentRef}</p>
                  ) : null}
                  {step.error ? <p className="mt-1 text-xs text-rose-300">error: {step.error}</p> : null}
                </div>
              ))
            )}
          </div>
        </div>
      </section>
      {/* Preflight modal */}
      {showPreflightModal ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-card/90 p-5 shadow-2xl">
            <h4 className="text-lg font-semibold text-white">Budget too low</h4>
            <p className="mt-2 text-sm text-slate-300">
              Your current task budget is below the minimum required for the selected agent pipeline.
            </p>
            <div className="mt-3 rounded-lg bg-black/30 p-3 text-sm text-slate-200">
              <p>
                Required minimum:{" "}
                <span className="font-mono font-semibold">{requiredCost ?? "-"}</span>
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                className="rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
                onClick={() => {
                  if (requiredCost) setBudget(String(requiredCost));
                  setShowPreflightModal(false);
                }}
              >
                Use minimum budget
              </button>
              <button
                className="rounded-xl border border-white/20 px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/5"
                onClick={() => setShowPreflightModal(false)}
              >
                Close
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Tip: After updating budget, re-send your task. The contract enforces that successful agents
              are paid at least their pricePerTask.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
