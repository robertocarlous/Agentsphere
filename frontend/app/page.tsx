import Link from "next/link";
import { ArrowRight, Bot, ShieldCheck, Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { AnimatedCard } from "@/components/animated-card";
import { Section } from "@/components/section";

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-6 py-14">
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#111a2c] to-[#0a0f1d] p-10">
          <div className="absolute -left-16 -top-16 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="absolute -bottom-20 -right-20 h-72 w-72 rounded-full bg-sky-500/20 blur-3xl" />
          <p className="relative text-xs uppercase tracking-[0.2em] text-indigo-200">
            Autonomous Agent Economy
          </p>
          <h1 className="relative mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-white md:text-5xl">
            Build and run multi-agent workflows with x402 payment proofs and trustless settlement.
          </h1>
          <p className="relative mt-4 max-w-2xl text-slate-300">
            AgentSphere orchestrates specialized AI agents, executes tasks autonomously, and records outcomes
            with auditable on-chain reputation.
          </p>
          <div className="relative mt-8 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              Launch Dashboard <ArrowRight size={16} />
            </Link>
            <Link
              href="/agents"
              className="inline-flex items-center rounded-xl border border-white/20 px-5 py-2.5 text-sm text-slate-200 transition hover:bg-white/5"
            >
              Explore Agents
            </Link>
            <a
              href="https://repo.sourcify.dev/contracts/full_match/43113/0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center rounded-xl border border-white/20 px-5 py-2.5 text-sm text-slate-200 transition hover:bg-white/5"
            >
              View Verified Contract
            </a>
          </div>
        </section>

        <section className="mt-10 grid gap-5 md:grid-cols-3">
          <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
            <Bot className="text-indigo-300" size={20} />
            <h2 className="mt-3 text-lg font-semibold">Agent Orchestration</h2>
            <p className="mt-2 text-sm text-slate-300">
              Backend orchestrator decomposes complex prompts and routes work to domain agents.
            </p>
          </AnimatedCard>
          <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
            <Sparkles className="text-sky-300" size={20} />
            <h2 className="mt-3 text-lg font-semibold">x402 Payment Rail</h2>
            <p className="mt-2 text-sm text-slate-300">
              Every agent call can be paid and proven via x402 with immutable settlement references.
            </p>
          </AnimatedCard>
          <AnimatedCard className="rounded-2xl border border-white/10 bg-card/80 p-5">
            <ShieldCheck className="text-emerald-300" size={20} />
            <h2 className="mt-3 text-lg font-semibold">On-chain Reputation</h2>
            <p className="mt-2 text-sm text-slate-300">
              Successful outcomes update reputation transparently for stronger marketplace trust.
            </p>
          </AnimatedCard>
        </section>

        <Section
          className="mt-10"
          eyebrow="How it works"
          title="From prompt to trustless settlement in minutes"
        >
          <ol className="grid gap-3 md:grid-cols-4">
            {[
              ["Submit Task", "Describe your mission with optional constraints and budget."],
              ["Preflight", "We estimate minimal viable agent set and validate budget fit."],
              ["Execute + x402", "Specialized agents run; each call is paid via x402 with proofs."],
              ["Settle + Reputation", "On-chain record of outcomes updates agent reputation."],
            ].map(([title, desc], i) => (
              <li key={title} className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/30 text-xs text-indigo-200">
                    {i + 1}
                  </span>
                  <p className="text-sm font-semibold">{title}</p>
                </div>
                <p className="mt-2 text-xs text-slate-300">{desc}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section className="mt-10" eyebrow="Use cases" title="What teams run on AgentSphere">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-slate-200">
              <p className="font-semibold text-white">Launch Strategy Planning</p>
              <p className="mt-2 text-xs text-slate-300">
                Research + sentiment + analysis agents collaborate to produce investor-ready launch plans.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-slate-200">
              <p className="font-semibold text-white">Market Intelligence Pipelines</p>
              <p className="mt-2 text-xs text-slate-300">
                Continuous agent workflows monitor narratives, summarize signals, and surface actions.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-slate-200">
              <p className="font-semibold text-white">Autonomous Ops Execution</p>
              <p className="mt-2 text-xs text-slate-300">
                Agents coordinate recurring execution tasks with auditable outcomes and payment proofs.
              </p>
            </div>
          </div>
        </Section>

        <Section className="mt-10" eyebrow="Why AgentSphere" title="Built for autonomous collaboration">
          <div className="grid gap-3 md:grid-cols-3">
            {[
              ["Autonomy-first", "Agents hire agents with minimal human-in-the-loop."],
              ["Trust primitives", "x402 receipts + on-chain outcomes power real accountability."],
              ["Fast demoability", "Ship day-one with simple APIs; scale to robust microservices."],
            ].map(([t, d]) => (
              <div key={t} className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-sm font-semibold">{t}</p>
                <p className="mt-2 text-xs text-slate-300">{d}</p>
              </div>
            ))}
          </div>
        </Section>

        <footer className="mt-14 border-t border-white/10 py-8 text-sm text-slate-400">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-1 md:flex-row md:items-center">
            <p>AgentSphere — where agents collaborate, execute, and earn autonomously.</p>
            <div className="flex gap-4">
              <Link className="hover:text-white" href="/dashboard">
                Dashboard
              </Link>
              <Link className="hover:text-white" href="/agents">
                Agents
              </Link>
              <a
                className="hover:text-white"
                href="https://testnet.snowtrace.io/"
                target="_blank"
                rel="noreferrer"
              >
                Explorer
              </a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
