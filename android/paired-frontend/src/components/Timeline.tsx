import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { AppNotification, NotificationLevel } from "../types/live";
import { clock, dayLabel } from "../utils/time";

const STYLE: Record<NotificationLevel, { icon: typeof Info; cls: string }> = {
  success: { icon: CheckCircle2, cls: "text-profit-soft bg-profit/10 ring-profit/30" },
  info: { icon: Info, cls: "text-sky-300 bg-sky-400/10 ring-sky-400/30" },
  warning: { icon: AlertTriangle, cls: "text-amber-300 bg-amber-400/10 ring-amber-400/30" },
  error: { icon: XCircle, cls: "text-loss-soft bg-loss/10 ring-loss/30" },
};

export function LevelIcon({ level }: { level: NotificationLevel }) {
  const { icon: Icon, cls } = STYLE[level];
  return (
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ${cls}`}>
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

/** Vertical activity list: "09:17  Imported 5 trades". Events come from the backend, none are invented. */
export default function Timeline({ items, empty }: { items: AppNotification[]; empty: string }) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-zinc-600">{empty}</p>;
  return (
    <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-white/[0.07]">
      {items.map((n, i) => {
        const newDay = i === 0 || dayLabel(items[i - 1].created_at) !== dayLabel(n.created_at);
        return (
          <li key={n.id}>
            {newDay && <div className="mb-2 pl-10 text-[0.6875rem] font-semibold uppercase tracking-wider text-zinc-600">{dayLabel(n.created_at)}</div>}
            <div className="relative flex items-start gap-3">
              <LevelIcon level={n.level} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-xs text-zinc-500">{clock(n.created_at)}</span>
                  <span className="text-sm font-medium text-zinc-100">{n.title}</span>
                </div>
                {n.message && <p className="mt-0.5 text-xs text-zinc-500">{n.message}</p>}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
