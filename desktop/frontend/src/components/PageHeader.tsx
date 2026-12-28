import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useAccountState } from "../hooks/useAccount";
import ScopeSelector from "./ScopeSelector";

interface Props {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  /** Hide the account picker + connection pill on pages where they make no sense. */
  bare?: boolean;
  actions?: ReactNode;
}

/** Page title block: glowing icon tile, title, one line of context, and on the right the account picker + MT5 state. */
export default function PageHeader({ title, subtitle, icon: Icon, bare, actions }: Props) {
  const { live } = useAccountState();
  return (
    <header className="clay-page-header mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <span className="icon-tile !h-14 !w-14 !rounded-2xl" style={{ ["--tone" as string]: "52 211 153" }}>
          <Icon className="h-7 w-7" />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold tracking-tight text-title">{title}</h1>
          <p className="text-sm font-medium text-zinc-400">{subtitle}</p>
        </div>
      </div>
      {!bare && (
        <div className="flex flex-wrap items-center gap-3">
          {actions}
          <ScopeSelector />
          {live?.connected ? (
            <span className="pill pill-ok"><span className="h-2 w-2 animate-pulse rounded-full bg-current" />{live.simulated ? "Simulated" : "Connected"}</span>
          ) : (
            <span className="pill pill-warn" title="MT5 is not connected. The journal keeps working."><span className="h-2 w-2 rounded-full bg-current" />MT5 offline</span>
          )}
        </div>
      )}
    </header>
  );
}
