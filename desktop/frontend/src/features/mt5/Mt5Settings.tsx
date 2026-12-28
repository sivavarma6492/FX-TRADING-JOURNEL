import { useEffect, useState } from "react";
import { Link2, Link2Off } from "lucide-react";
import { Field, Section, inputCls } from "../../components/Field";
import { api, type Account, type Mt5Settings as Settings, type Mt5Status } from "../../lib/api";
import { accountService } from "../../services/accountService";
import { useAccountState } from "../../hooks/useAccount";

interface Props {
  status: Mt5Status | null;
  pathInput: string;
  onSaved: () => void;
}

export default function Mt5Settings({ status, pathInput, onSaved }: Props) {
  const { live } = useAccountState();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [target, setTarget] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setSettings((cur) => cur ?? status?.settings ?? null), [status]);
  useEffect(() => {
    api.accounts().then((a) => { setAccounts(a); setTarget((c) => c || (a[0] ? String(a[0].id) : "")); }).catch(() => undefined);
  }, [live?.active_account?.id]);

  async function run(fn: () => Promise<unknown>, done?: () => void) {
    setError(null);
    try {
      await fn();
      await accountService.refresh();
      onSaved();
      done?.();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!settings) return null;
  const linked = status?.linked_account;
  return (
    <Section title="Settings">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Broker server time (UTC offset, hours)" hint="MT5 reports times in your broker's server time (often UTC+2 in winter, +3 in summer). Compare one imported trade's time with MT5.">
          <input type="number" step="0.5" min={-14} max={14} className={inputCls} value={settings.server_utc_offset_hours} onChange={(e) => setSettings({ ...settings, server_utc_offset_hours: Number(e.target.value) })} />
        </Field>
        <Field label="Live auto-sync">
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
            <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={settings.auto_sync} onChange={(e) => setSettings({ ...settings, auto_sync: e.target.checked })} />
            Import closed trades automatically while the app is open
          </label>
        </Field>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={() => run(() => api.mt5SaveSettings({ ...settings, terminal_path: pathInput.trim() || settings.terminal_path }), () => { setSaved(true); setTimeout(() => setSaved(false), 2500); })}
          className="rounded-md px-4 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/[0.05]"
        >
          Save settings
        </button>
        {saved && <span className="text-sm text-profit-soft">Saved</span>}
      </div>

      {live?.connected && live.account && (
        <details className="mt-6 border-t border-white/[0.06] pt-4">
          <summary className="cursor-pointer text-sm text-zinc-400 hover:text-title">Advanced: journal account link</summary>
          <div className="mt-3 space-y-3 text-sm">
            <p className="text-zinc-500">
              MT5 #{live.account.login} is linked to <b className="text-zinc-200">{live.active_account?.name}</b>. The app does this by itself; only change it if you already keep this account's trades under another name.
            </p>
            <div className="flex flex-wrap gap-3">
              <select className={`${inputCls} max-w-xs`} value={target} onChange={(e) => setTarget(e.target.value)}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <button onClick={() => run(() => api.mt5Link(Number(target)))} disabled={!target} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/[0.05] disabled:opacity-50"><Link2 className="h-4 w-4" /> Link this MT5 login to it</button>
              {linked && <button onClick={() => run(() => api.mt5Unlink(linked.id))} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-300 ring-1 ring-white/10 hover:bg-white/[0.05]"><Link2Off className="h-4 w-4" /> Unlink current</button>}
            </div>
          </div>
        </details>
      )}
      {error && <div className="mt-4 rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss-soft">{error}</div>}
    </Section>
  );
}
