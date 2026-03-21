import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link href="/" className="font-semibold tracking-tight text-white">
          AgentSphere
        </Link>
        <nav className="hidden gap-6 text-sm text-slate-300 md:flex">
          <Link className="transition hover:text-white" href="/dashboard">
            Dashboard
          </Link>
          <Link className="transition hover:text-white" href="/agents">
            Agents
          </Link>
          <Link className="transition hover:text-white" href="/tasks/12">
            Task Detail
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          <div className="hidden rounded-full border border-emerald-300/40 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200 md:block">
            Fuji · x402
          </div>
          <ConnectButton showBalance={false} chainStatus="icon" />
        </div>
      </div>
    </header>
  );
}
