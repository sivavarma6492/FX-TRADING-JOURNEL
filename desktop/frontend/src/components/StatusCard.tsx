import {metricFor} from "../store/clayPalette";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface StatusRow {
  label: string;
  value: ReactNode;
  valueClass?: string;
  mono?: boolean;
}

interface Props {
  title: string;
  icon: LucideIcon;
  rows: StatusRow[];
  badge?: ReactNode;
  footer?: ReactNode;
}

/** A titled card with label / value rows. Used for the MT5 account, performance and connection cards. */
export default function StatusCard({ title, icon: Icon, rows, badge, footer }: Props) {
  return (
    <section data-clay-metric={title==="Performance"?"equity":metricFor(title)} className="glass clay-status-card p-5">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          <span className="clay-status-icon"><Icon className="h-4 w-4 text-accent-soft" /></span> {title}
        </h2>
        {badge}
      </header>
      <dl className="divide-y divide-white/[0.05]">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4 py-2 text-sm">
            <dt className="text-zinc-500">{r.label}</dt>
            <dd className={`truncate text-right ${r.mono === false ? "" : "font-mono"} ${r.valueClass ?? "text-zinc-100"}`}>{r.value}</dd>
          </div>
        ))}
      </dl>
      {footer && <div className="mt-3 text-xs text-zinc-500">{footer}</div>}
    </section>
  );
}
