import type { ReactNode } from "react";

export const inputCls =
  "w-full rounded-md border border-white/[0.12] bg-white/[0.05] px-3 py-2 backdrop-blur-sm text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-accent/60";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-zinc-500">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.6875rem] text-zinc-600">{hint}</span>}
    </label>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass clay-section p-5">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-400">{title}</h2>
      {children}
    </section>
  );
}
