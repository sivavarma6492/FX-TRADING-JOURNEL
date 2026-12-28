import type { ReactNode } from "react";

/** Values lead (bright), labels follow (dim) - the reader already knows the series, they want the number. */
export function TipBox({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="glass-pop rounded-lg px-3 py-2 text-xs">
      {title && <div className="mb-1 text-zinc-400">{title}</div>}
      {children}
    </div>
  );
}

export function TipRow({ label, value, valueClass = "text-zinc-100" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <span className="font-mono text-sm font-semibold">
        <span className={valueClass}>{value}</span>
      </span>
      <span className="text-zinc-500">{label}</span>
    </div>
  );
}
