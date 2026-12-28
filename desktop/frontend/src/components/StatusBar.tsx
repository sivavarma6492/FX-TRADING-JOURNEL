import { Link } from "react-router-dom";
import { Plug, Unplug } from "lucide-react";
import { useAccountState } from "../hooks/useAccount";
import { money } from "../lib/format";
import { timeAgo } from "../utils/time";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className="status-meta-label">{label}</span>
      <span className="font-mono status-emphasis">{children}</span>
    </span>
  );
}

/** VS Code style bar at the bottom of every page. Green = MT5 connected, red = not. */
export default function StatusBar() {
  const { live, backendError, loaded } = useAccountState();
  const connected = !!live?.connected && !backendError;
  const m = live?.metrics;
  const a = live?.account;

  let label = "MT5 Disconnected";
  if (backendError) label = "Backend offline";
  else if (!loaded) label = "Connecting…";
  else if (connected) label = live?.simulated ? "MT5 Connected (SIMULATED)" : "MT5 Connected";

  return (
    <footer className={`glass-panel flex h-9 shrink-0 items-center gap-5 overflow-x-auto border-t px-4 text-xs ${connected ? "border-profit/40 !bg-profit/[0.10]" : "border-loss/40 !bg-loss/[0.10]"}`}>
      <Link to="/mt5" className={`flex items-center gap-1.5 whitespace-nowrap font-semibold ${connected ? "text-profit-soft" : "text-loss-soft"}`}>
        {connected&&!live?.simulated&&<i aria-hidden className="premium-status-dot is-live"/>}{connected ? <Plug className="h-3.5 w-3.5" /> : <Unplug className="h-3.5 w-3.5" />} {label}
      </Link>
      {backendError ? (
        <span className="whitespace-nowrap text-zinc-400">Start it with: npm run backend:dev</span>
      ) : connected && a ? (
        <>
          <Item label="Broker">{a.company}</Item>
          <Item label="Login">{a.login}</Item>
          <Item label="Balance">{money(m?.balance)}</Item>
          <Item label="Equity">{money(m?.equity)}</Item>
          <Item label="Ping">{live?.terminal?.ping_ms != null ? `${live.terminal.ping_ms} ms` : "—"}</Item>
          <Item label="Last sync">{timeAgo(live?.last_sync_at)}</Item>
          <Item label="Auto sync">{live?.auto_sync ? "On" : "Off"}</Item>
        </>
      ) : (
        loaded && (
          <span className="whitespace-nowrap text-zinc-400">
            {live?.user_disconnected ? "You disconnected. Press Connect on the MT5 page to resume." : "Waiting for MetaTrader 5. Reconnects automatically when it is open and logged in."}
            {live?.active_account && <> Journal: {live.active_account.name} (offline)</>}
          </span>
        )
      )}
    </footer>
  );
}
