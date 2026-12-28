import { CircleDot, PlugZap, Unplug } from "lucide-react";
import { Section, inputCls } from "../../components/Field";
import type { Mt5State, Mt5Status } from "../../lib/api";
import type { LiveSnapshot } from "../../types/live";

const STATE_LABEL: Record<Mt5State, string> = {
  connected: "Connected",
  connected_no_account: "Connected, not logged in",
  disconnected: "Not connected",
  no_terminal: "Terminal not found",
  package_missing: "MT5 package not installed",
  unsupported_platform: "Needs Windows",
};

interface Props {
  live: LiveSnapshot | null;
  status: Mt5Status | null;
  busy: string | null;
  pathInput: string;
  setPathInput: (v: string) => void;
  onConnect: () => void;
  onDisconnect: () => void;
}

export default function ConnectionPanel({ live, status, busy, pathInput, setPathInput, onConnect, onDisconnect }: Props) {
  const connected = !!live?.connected;
  const blocked = status?.state === "package_missing" || status?.state === "unsupported_platform";
  const tone = connected ? "text-profit-soft" : "text-loss-soft";
  return (
    <Section title="Connection">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className={`flex items-center gap-2 text-base font-semibold ${tone}`}>
            <CircleDot className="h-4 w-4" />
            {connected ? "Connected" : status ? STATE_LABEL[status.state] : "Checking…"}
          </div>
          {!connected && status?.hint && <p className="mt-1 max-w-xl text-sm text-zinc-400">{status.hint}</p>}
          {!connected && live?.error && <p className="mt-1 max-w-xl text-sm text-amber-300">{live.error}</p>}
          {!connected && !live?.user_disconnected && !blocked && (
            <p className="mt-1 text-xs text-zinc-500">Reconnects automatically as soon as MetaTrader 5 is open and logged in.</p>
          )}
          {connected && live?.terminal && <p className="mt-1 text-xs text-zinc-500">{live.terminal.name} · build {live.terminal.build} · {live.terminal.company}</p>}
        </div>
        {connected ? (
          <button onClick={onDisconnect} disabled={!!busy} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/[0.05] disabled:opacity-50">
            <Unplug className="h-4 w-4" /> Disconnect
          </button>
        ) : (
          <button onClick={onConnect} disabled={!!busy || blocked} className="flex items-center gap-2 rounded-md bg-accent/90 px-4 py-2 text-sm font-semibold text-black hover:bg-accent disabled:opacity-50">
            <PlugZap className="h-4 w-4" /> {busy === "connect" ? "Connecting…" : "Connect"}
          </button>
        )}
      </div>
      {!connected && status && status.state !== "unsupported_platform" && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-zinc-400 hover:text-title">Terminal location (only needed if Connect cannot find MT5)</summary>
          <div className="mt-3 space-y-2">
            {status.terminals_found.length > 0 && (
              <select className={inputCls} value="" onChange={(e) => e.target.value && setPathInput(e.target.value)}>
                <option value="">Detected terminals…</option>
                {status.terminals_found.map((p) => <option key={p}>{p}</option>)}
              </select>
            )}
            <input className={inputCls} placeholder="C:\Program Files\MetaTrader 5\terminal64.exe" value={pathInput} onChange={(e) => setPathInput(e.target.value)} />
          </div>
        </details>
      )}
    </Section>
  );
}
