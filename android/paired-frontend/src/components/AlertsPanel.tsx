import { useEffect, useState, type FormEvent } from "react";
import { BellRing } from "lucide-react";
import { api } from "../lib/api";
import { Field, inputCls } from "./Field";

/** The one alert available so far. Funded-account rules (Phase 7) will use the same notification center. */
export default function AlertsPanel() {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.alertSettings().then((s) => setValue(s.daily_dd_warn_pct === null ? "" : String(s.daily_dd_warn_pct))).catch(() => undefined);
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const n = value.trim() === "" ? null : Number(value);
    if (n !== null && (!Number.isFinite(n) || n <= 0 || n > 100)) return setError("Enter a percentage between 0 and 100, or leave it empty to turn the alert off.");
    try {
      const r = await api.saveAlertSettings(n);
      setSaved(r.daily_dd_warn_pct === null ? "Alert is off." : `You will be warned at ${r.daily_dd_warn_pct}% daily drawdown.`);
      setTimeout(() => setSaved(null), 3500);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={save} className="glass p-6">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
        <BellRing className="h-4 w-4 text-profit-soft" /> Alerts
      </h2>
      <p className="mb-4 text-sm text-zinc-500">
        Daily drawdown = today's closed P/L plus floating profit (when negative) as a % of the start-of-day balance. You are notified once per day when it reaches your level.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Warn me at daily drawdown (%)" hint="Empty = no alert. Use the limit from your own account rules.">
          <input className={`${inputCls} !w-44`} inputMode="decimal" placeholder="e.g. 2" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <button type="submit" className="rounded-md px-4 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/[0.05]">Save alert</button>
        {saved && <span className="pb-2 text-sm text-profit-soft">{saved}</span>}
      </div>
      {error && <p className="mt-3 text-sm text-loss-soft">{error}</p>}
    </form>
  );
}
