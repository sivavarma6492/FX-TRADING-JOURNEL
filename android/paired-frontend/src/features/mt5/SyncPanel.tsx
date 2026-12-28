import { useState } from "react";
import { RotateCw } from "lucide-react";
import { Field, Section, inputCls } from "../../components/Field";
import { api, type SyncResult } from "../../lib/api";
import { money, plClass } from "../../lib/format";
import { accountService } from "../../services/accountService";

/** Manual import: closed trades are also imported automatically; this is for back-filling older history. */
export default function SyncPanel({ enabled, onDone }: { enabled: boolean; onDone: () => void }) {
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.mt5Sync(from ? new Date(`${from}T00:00:00`).toISOString() : undefined));
      await accountService.refresh();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <Section title="Import older history">
      <p className="mb-4 text-sm text-zinc-500">New closed trades are imported automatically. Use this to pull in history from before a given date.</p>
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Sync from (optional)" hint="Empty = since the last import, or the last 12 months the first time">
          <input type="date" className={`${inputCls} !w-44`} value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <button onClick={run} disabled={busy || !enabled} className="flex items-center gap-2 rounded-md bg-accent/90 px-4 py-2 text-sm font-semibold text-black hover:bg-accent disabled:opacity-50">
          <RotateCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> {busy ? "Syncing…" : "Sync now"}
        </button>
        {!enabled && <span className="pb-2 text-xs text-zinc-500">Connect to MT5 first.</span>}
      </div>
      {error && <div className="mt-4 rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss-soft">{error}</div>}
      {result && (
        <div className="mt-5 rounded-lg bg-white/[0.03] p-4 text-sm">
          <p className="text-zinc-200">
            <b className="text-profit-soft">{result.imported}</b> imported · {result.duplicates_skipped} already in the journal · {result.still_open} still open
            {result.skipped.length > 0 && <> · <span className="text-amber-300">{result.skipped.length} skipped</span></>}
          </p>
          {result.imported_trades.length > 0 && (
            <ul className="mt-2 space-y-0.5 font-mono text-xs text-zinc-400">
              {result.imported_trades.slice(0, 12).map((t) => (
                <li key={t.position_id}>#{t.position_id} {t.symbol} <span className={plClass(t.net_pl)}>{money(t.net_pl, true)}</span></li>
              ))}
              {result.imported_trades.length > 12 && <li>…and {result.imported_trades.length - 12} more</li>}
            </ul>
          )}
          {result.skipped.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-amber-300/90">
              {result.skipped.map((s) => <li key={s.position_id}>#{s.position_id} {s.symbol}: {s.reason}</li>)}
            </ul>
          )}
        </div>
      )}
    </Section>
  );
}
