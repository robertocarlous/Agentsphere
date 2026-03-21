import { ReactNode } from "react";
import { AnimatedCard } from "./animated-card";

export function Section({
  title,
  eyebrow,
  children,
  className,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <AnimatedCard className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#0c1324] to-[#0a1020] p-8">
        {eyebrow ? (
          <p className="text-xs uppercase tracking-[0.2em] text-indigo-200">{eyebrow}</p>
        ) : null}
        <h2 className="mt-2 text-2xl font-semibold text-white md:text-3xl">{title}</h2>
        <div className="mt-5">{children}</div>
      </AnimatedCard>
    </section>
  );
}
