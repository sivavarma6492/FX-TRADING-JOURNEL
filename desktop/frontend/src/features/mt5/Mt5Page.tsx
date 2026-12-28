import BrokerReturn from "../funded/BrokerReturn";
import { useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Layers, Lock, PlugZap, History } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import PositionTable from "../../components/PositionTable";
import Timeline from "../../components/Timeline";
import { Section } from "../../components/Field";
import { api, type Mt5Status } from "../../lib/api";
import type { AppNotification } from "../../types/live";
import { accountService } from "../../services/accountService";
import { useAccountState } from "../../hooks/useAccount";
import CloudPanel from "./CloudPanel";
import ConnectionPanel from "./ConnectionPanel";
import Mt5Cards from "./Mt5Cards";
import SyncPanel from "./SyncPanel";
import Mt5Settings from "./Mt5Settings";
import Diagnostics from "./Diagnostics";

export default function Mt5Page() {
  const { live, backendError } = useAccountState();
  const [status, setStatus] = useState<Mt5Status | null>(null);
  const [timeline, setTimeline] = useState<AppNotification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pathInput, setPathInput] = useState("");
  const [params]=useSearchParams();
  const [tab, setTab] = useState<"local" | "cloud">(() => { if(params.get("connection")==="cloud")return "cloud"; if(params.get("connection")==="local")return "local"; try { return localStorage.getItem("fxjournal.mt5tab") === "cloud" ? "cloud" : "local"; } catch { return "local"; } });
  const pick = (t: "local" | "cloud") => { setTab(t); try { localStorage.setItem("fxjournal.mt5tab", t); } catch { /* ignore */ } };

  // Setup details (detected terminals, hints, saved settings) change rarely: reload on connect / disconnect.
  const loadStatus = useCallback(() => {
    api.mt5Status().then((s) => { setStatus(s); setPathInput((c) => c || s.settings.terminal_path || ""); }).catch(() => undefined);
  }, []);
  const loadTimeline = useCallback(() => {
    api.mt5Timeline(30).then(setTimeline).catch(() => undefined);
  }, []);

  useEffect(loadStatus, [loadStatus, live?.connected]);
  useEffect(loadTimeline, [loadTimeline, live?.unread_notifications, live?.last_sync_at, live?.connected]);

  async function act(name: string, fn: () => Promise<unknown>) {
    setBusy(name);
    setError(null);
    try {
      await fn();
      await accountService.refresh();
      loadStatus();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  }

  const connected = !!live?.connected;
  return (
    <div className="page-enter max-w-6xl space-y-5 pb-10">
      <PageHeader title="MT5 Connection" subtitle="Hybrid 5.4 · Choose a read-only connection. No orders are placed." icon={PlugZap} />
      <BrokerReturn/>

      <div role="tablist" aria-label="Connection type" className="range-switch hybrid-tabs">
        <button role="tab" aria-selected={tab === "local"} aria-pressed={tab === "local"} className={tab === "local" ? "active" : ""} onClick={() => pick("local")}>Local connection · Free</button>
        <button role="tab" aria-selected={tab === "cloud"} aria-pressed={tab === "cloud"} className={tab === "cloud" ? "active" : ""} onClick={() => pick("cloud")}>Cloud connection · Premium</button>
      </div>
      {tab === "cloud" ? <CloudPanel /> : (<>
      <div className="flex items-center gap-2 rounded-lg border border-profit/30 bg-profit/10 px-4 py-2.5 text-sm text-profit-soft">
        <Lock className="h-4 w-4 shrink-0" />
        Read-only: this app can read your history, balance and open positions, but it cannot place, change or close any trade. The local connection never asks for or stores your MT5 password.
      </div>
      {live?.simulated && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-400/15 px-4 py-3 text-sm font-semibold text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          SIMULATED TERMINAL: every MT5 number on this page is fake test data, not your real account.
        </div>
      )}
      {(error || backendError) && <div className="rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss-soft">{error ?? backendError}</div>}

      <ConnectionPanel
        live={live} status={status} busy={busy} pathInput={pathInput} setPathInput={setPathInput}
        onConnect={() => act("connect", () => api.mt5Connect(pathInput.trim() || undefined))}
        onDisconnect={() => act("disconnect", api.mt5Disconnect)}
      />

      <Mt5Cards />

      <Section title="Open positions">
        <div className="-mx-2 -mb-2">
          <PositionTable positions={live?.positions ?? []} connected={connected} />
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="glass p-6">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-400"><History className="h-4 w-4 text-profit-soft" /> Import history</h2>
          <Timeline items={timeline} empty="No MT5 activity yet. Connect to MetaTrader 5 and it will appear here." />
        </section>
        <div className="space-y-5">
          <SyncPanel enabled={connected} onDone={() => { loadTimeline(); }} />
          <Mt5Settings status={status} pathInput={pathInput} onSaved={loadStatus} />
        </div>
      </div>

      <Diagnostics />
      <p className="flex items-center gap-2 text-xs text-zinc-600"><Layers className="h-3.5 w-3.5" /> Open positions and balances refresh every 5 seconds while the app is open.</p>
      </>)}
    </div>
  );
}
