import BrokerReturn from "../funded/BrokerReturn";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, AlertTriangle, CheckCircle2, Link2, Lock, PiggyBank, RefreshCw, Save, ShieldCheck, TrendingUp, Wallet } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/ui/StatCard";
import { Field, Section, inputCls } from "../../components/Field";
import { api, type TlLive, type TlStatus, type TlSymbol, type TlSyncResult } from "../../lib/api";

const money = (v: number | null | undefined, code = "USD") =>
  v == null ? "—" : new Intl.NumberFormat(undefined, { style: "currency", currency: code || "USD" }).format(v);
const flex = "min-w-0 flex-1 !w-auto";

/** TradeLocker (read-only): sign in, watch the account, import closed trades. It cannot place, change or close orders. */
export default function TradeLockerPage() {
  const [status, setStatus] = useState<TlStatus | null>(null);
  const [live, setLive] = useState<TlLive | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadStatus = useCallback(() => api.tlStatus().then((s) => { setStatus(s); if (s.error && !s.connected) setError(s.error); }).catch((e) => setError(e.message)), []);
  useEffect(() => { void loadStatus(); }, [loadStatus]);

  useEffect(() => {
    if (!status?.connected) { setLive(null); return; }
    let stop = false;
    const tick = () => api.tlLive().then((l) => !stop && setLive(l)).catch(() => undefined);
    void tick();
    const id = window.setInterval(tick, 10000);
    return () => { stop = true; window.clearInterval(id); };
  }, [status?.connected, status?.selected?.id]);

  const code = live?.currency ?? status?.selected?.currency ?? "USD";
  const connected = !!status?.connected;

  return (
    <div className="page-enter space-y-5">
      <PageHeader title="TradeLocker" subtitle="Read-only connection. Watch your account and import closed trades." icon={Link2} bare />
      <BrokerReturn/>

      {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm font-semibold text-rose-400"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

      <div className="flex items-start gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.07] p-3 text-sm font-medium text-zinc-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        <span>This app only <b>reads</b> from TradeLocker. It cannot buy, sell, change or close anything: those requests are blocked in the code. Your password is used to sign in and is never saved in the journal database.</span>
      </div>

      {connected && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard tone="cyan" icon={Wallet} label="Balance" value={money(live?.balance, code)} sub={live?.available_funds != null ? `Available ${money(live.available_funds, code)}` : ""} />
          <StatCard tone="purple" icon={Activity} label="Equity" value={money(live?.equity, code)} sub={`Floating ${money(live?.floating_pl, code)}`} />
          <StatCard tone={(live?.today_net ?? 0) < 0 ? "rose" : "green"} icon={TrendingUp} label="Today (net)" value={money(live?.today_net, code)} sub={live?.today_trades != null ? `${live.today_trades} trade(s) today` : ""} />
          <StatCard tone="amber" icon={PiggyBank} label="Open positions" value={String(live?.positions?.length ?? 0)} sub="Live, refreshes every 10 s" />
        </div>
      )}

      <ConnectCard status={status} busy={busy} setBusy={setBusy} setError={setError} onChange={(s) => { setStatus(s); setError(s.error ?? ""); }} />

      {connected && (
        <Section title="Using this for a prop firm account">
          <ol className="list-decimal space-y-1 pl-5 text-sm font-medium text-zinc-400">
            <li>Each TradeLocker account gets its own journal account, so challenge, funded and different firms never mix.</li>
            <li>Open <Link to="/funded" className="font-bold text-accent-soft hover:underline">Funded Account</Link>, create a profile for that journal account and type your firm's rules yourself (nothing is assumed). The account size is the starting balance, so set it to the real account size.</li>
            <li>While this page is connected, the Funded page shows your live TradeLocker balance and equity.</li>
            <li>Daily loss and drawdown are estimates from imported trades. Your firm's dashboard is the official status.</li>
          </ol>
          <StartBalance code={code} setError={setError} />
        </Section>
      )}
      {connected && <PositionsCard live={live} code={code} />}
      {connected && <ImportCard setError={setError} />}
    </div>
  );
}

function ConnectCard({ status, busy, setBusy, setError, onChange }: { status: TlStatus | null; busy: boolean; setBusy: (b: boolean) => void; setError: (e: string) => void; onChange: (s: TlStatus) => void }) {
  const [env, setEnv] = useState<"live" | "demo">("live");
  const [email, setEmail] = useState("");
  const [server, setServer] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [custom, setCustom] = useState("");

  useEffect(() => {
    if (status?.profile) { setEmail(status.profile.email); setServer(status.profile.server); setEnv(status.profile.environment === "demo" ? "demo" : "live"); setRemember(status.profile.remember); }
  }, [status?.profile?.email, status?.profile?.server]);

  async function run(fn: () => Promise<TlStatus>) {
    setBusy(true); setError("");
    try { onChange(await fn()); } catch (e) { setError((e as Error).message); } finally { setBusy(false); setPassword(""); }
  }

  if (status?.signed_in) {
    return (
      <Section title="Connection">
        <div className="flex flex-wrap items-center gap-3">
          <span className="pill pill-ok"><CheckCircle2 className="h-4 w-4" /> Signed in · {status.profile?.server} ({status.profile?.environment})</span>
          {status.accounts.length > 1 && (
            <select className={`${inputCls} !w-auto`} aria-label="TradeLocker account" value={status.selected?.id ?? ""} onChange={(e) => void run(() => api.tlSelect(Number(e.target.value)))}>
              <option value="" disabled>Choose an account…</option>
              {status.accounts.map((a) => <option key={a.id} value={a.id}>{a.name || a.id} · #{a.id} · {a.currency}{a.balance != null ? ` · ${a.balance}` : ""}</option>)}
            </select>
          )}
          {status.journal_account_id && <Link to="/journal" className="text-sm font-bold text-accent-soft hover:underline">Open journal →</Link>}
          <span className="ml-auto flex gap-2">
            <button disabled={busy} onClick={() => void run(() => api.tlDisconnect(false))} className="pill hover:brightness-125">Disconnect</button>
            {status.profile?.remember && <button disabled={busy} onClick={() => void run(() => api.tlDisconnect(true))} className="pill hover:brightness-125" title="Disconnect and delete the saved password from Windows Credential Manager">Forget saved login</button>}
          </span>
        </div>
        {status.accounts.length > 1 && !status.selected && <p className="mt-3 text-sm font-semibold text-amber-300">Your login has {status.accounts.length} accounts. Choose one above to continue.</p>}
      </Section>
    );
  }

  return (
    <Section title="Connect">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(() => api.tlConnect({ email, password, server, environment: env, remember, base_url: custom.trim() || undefined })); }}>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-zinc-500">Environment</span>
            <div className="range-switch" role="group" aria-label="Environment">
              <button type="button" aria-pressed={env === "live"} onClick={() => setEnv("live")}>Live</button>
              <button type="button" aria-pressed={env === "demo"} onClick={() => setEnv("demo")}>Demo</button>
            </div>
          </div>
          <div className="min-w-[200px] flex-1"><Field label="Server" hint="Exactly as on the TradeLocker login page (e.g. your firm's server name)"><input className={inputCls} value={server} onChange={(e) => setServer(e.target.value)} required /></Field></div>
          <div className="min-w-[220px] flex-1"><Field label="Email"><input className={inputCls} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field></div>
          <div className="min-w-[200px] flex-1"><Field label="Password"><input className={inputCls} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field></div>
        </div>
        <label className={`flex items-start gap-3 text-sm ${status && !status.keyring_available ? "opacity-60" : ""}`}>
          <input type="checkbox" className="mt-1 h-4 w-4 accent-emerald-500" checked={remember} disabled={!!status && !status.keyring_available} onChange={(e) => setRemember(e.target.checked)} />
          <span><b className="text-title">Remember on this computer</b> <Lock className="inline h-3.5 w-3.5" />
            <span className="block text-xs text-zinc-400">{status && !status.keyring_available ? "Not available: Windows Credential Manager support (python package “keyring”) is missing. Run npm run backend:setup." : "Saved in Windows Credential Manager, never in the journal database. Leave unticked to type the password each time."}</span></span>
        </label>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-zinc-400">Advanced: custom TradeLocker address</summary>
          <div className="mt-2 max-w-md"><Field label="Address" hint="Only if your firm gave you its own TradeLocker web address. Must start with https://"><input className={inputCls} placeholder="https://…" value={custom} onChange={(e) => setCustom(e.target.value)} /></Field></div>
        </details>
        <button disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-accent/30 hover:brightness-110 disabled:opacity-60">
          <Link2 className="h-4 w-4" /> {busy ? "Connecting…" : "Connect (read-only)"}
        </button>
      </form>
    </Section>
  );
}

function PositionsCard({ live, code }: { live: TlLive | null; code: string }) {
  const rows = live?.positions ?? [];
  return (
    <Section title="Open positions">
      {rows.length === 0 ? <p className="text-sm font-medium text-zinc-400">No active positions.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-400"><tr><th className="pb-2">Symbol</th><th>Side</th><th>Size</th><th>Avg price</th><th className="text-right">Floating P/L</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id} className="border-t border-white/10">
                <td className="py-2.5 font-extrabold">{p.symbol}</td>
                <td className={p.side === "BUY" ? "font-bold text-profit-soft" : "font-bold text-loss-soft"}>{p.side}</td>
                <td className="font-mono">{p.qty}</td><td className="font-mono">{p.avg_price}</td>
                <td className={`text-right font-mono font-bold ${(p.unrealized_pl ?? 0) >= 0 ? "text-profit-soft" : "text-loss-soft"}`}>{money(p.unrealized_pl, code)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function ImportCard({ setError }: { setError: (e: string) => void }) {
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TlSyncResult | null>(null);
  const [symbols, setSymbols] = useState<TlSymbol[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");

  const loadSymbols = useCallback(() => api.tlContracts().then((r) => { setSymbols(r.symbols); setDraft(Object.fromEntries(r.symbols.map((s) => [s.symbol, s.contract_value?.toString() ?? ""]))); }).catch(() => undefined), []);
  useEffect(() => { void loadSymbols(); }, [loadSymbols]);

  async function sync() {
    setBusy(true); setError(""); setNote("");
    try { setResult(await api.tlSync(days)); await loadSymbols(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function save() {
    setError(""); setNote("");
    const values: Record<string, number | null> = {};
    for (const [sym, v] of Object.entries(draft)) {
      const orig = symbols.find((s) => s.symbol === sym)?.contract_value?.toString() ?? "";
      if (v.trim() === orig) continue;
      values[sym] = v.trim() === "" ? null : Number(v);
      if (values[sym] !== null && !(values[sym]! > 0)) { setError(`${sym}: type a number above 0, or leave it empty.`); return; }
    }
    if (!Object.keys(values).length) { setNote("Nothing changed."); return; }
    try { const r = await api.tlSaveContracts(values); setSymbols(r.symbols); setNote(`Saved. Profit filled in for ${r.profit_filled_in} existing trade(s).`); } catch (e) { setError((e as Error).message); }
  }

  const missing = symbols.filter((s) => s.missing_profit > 0).reduce((n, s) => n + s.missing_profit, 0);

  return (
    <>
      <Section title="Import closed trades">
        <p className="mb-3 text-sm font-medium text-zinc-400">TradeLocker gives a list of orders. Each fully closed position becomes one journal trade. Already imported trades are skipped, so you can sync as often as you like.</p>
        <div className="flex flex-wrap items-center gap-3">
          <select className={`${inputCls} !w-auto`} aria-label="Import range" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 30, 90, 180, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </select>
          <button onClick={() => void sync()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-accent/30 hover:brightness-110 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> {busy ? "Importing…" : "Import now"}
          </button>
        </div>
        {result && (
          <div className="mt-4 space-y-2 text-sm font-medium" role="status">
            <div className="text-title"><b>{result.imported}</b> imported · {result.duplicates_skipped} already in the journal · {result.still_open} still open{result.recalculated ? ` · profit filled in on ${result.recalculated}` : ""}</div>
            {result.needs_contract_size.length > 0 && <div className="text-amber-300">Profit is empty for {result.needs_contract_size.join(", ")}. Type the contract value below and save; profit is filled in for you.</div>}
            {result.warnings.map((w) => <div key={w} className="text-amber-300">{w}</div>)}
            {result.skipped.length > 0 && <ul className="list-disc pl-5 text-zinc-400">{result.skipped.slice(0, 6).map((s, i) => <li key={i}>{s.symbol ? `${s.symbol}: ` : ""}{s.reason}</li>)}</ul>}
          </div>
        )}
      </Section>

      <Section title="Contract values (for profit)">
        <p className="mb-3 text-sm font-medium text-zinc-400">
          TradeLocker does not send profit for closed trades or the contract size, and this app never guesses. For each symbol type how much money <b className="text-title">1.00 of price movement pays on 1 lot</b> (check your firm's contract specification).
          Examples: a 100-ounce gold contract = 100, a 100,000 forex lot = 100000, a US30 contract at $1 per point = 1. Profit is then <i>estimated</i> as price move × lots × this value, so compare it with TradeLocker. Commission and swap are not in the history; edit a trade to add them.
        </p>
        {missing > 0 && <p className="mb-3 text-sm font-bold text-amber-300">{missing} trade(s) have no profit yet and are left out of the dashboard statistics until you set a value.</p>}
        {symbols.length === 0 ? <p className="text-sm font-medium text-zinc-400">Symbols appear here after your first import.</p> : (
          <div className="space-y-2">
            {symbols.map((s) => (
              <div key={s.symbol} className="flex items-center gap-3">
                <span className="w-32 shrink-0 font-extrabold">{s.symbol}</span>
                <span className="w-28 shrink-0 text-xs font-medium text-zinc-400">{s.trades} trade(s){s.missing_profit ? ` · ${s.missing_profit} no profit` : ""}</span>
                <input className={`${inputCls} ${flex} max-w-[220px]`} inputMode="decimal" placeholder="money per 1.00 move, 1 lot" aria-label={`${s.symbol} contract value`}
                  value={draft[s.symbol] ?? ""} onChange={(e) => setDraft({ ...draft, [s.symbol]: e.target.value })} />
              </div>
            ))}
            <div className="flex items-center gap-3 pt-2">
              <button onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-extrabold text-white hover:brightness-110"><Save className="h-4 w-4" /> Save and fill in profit</button>
              {note && <span className="text-sm font-semibold text-emerald-400" role="status">{note}</span>}
            </div>
          </div>
        )}
      </Section>
    </>
  );
}

function StartBalance({ code, setError }: { code: string; setError: (e: string) => void }) {
  const [v, setV] = useState("");
  const [msg, setMsg] = useState("");
  async function save() {
    setError(""); setMsg("");
    const n = Number(v);
    if (!v.trim() || !Number.isFinite(n) || n < 0) return setError("Type the account size as a number, for example 50000.");
    try { const r = await api.tlSetStart(n); setMsg(`Saved: starting balance is now ${money(r.starting_balance, code)}.`); } catch (e) { setError((e as Error).message); }
  }
  return (
    <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-white/10 pt-4">
      <div className="min-w-[220px]"><Field label="Account size (starting balance)" hint="The size of this challenge or funded account, e.g. 50000"><input className={inputCls} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} aria-label="Account size" /></Field></div>
      <button type="button" onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-extrabold text-white hover:brightness-110"><Save className="h-4 w-4" /> Save account size</button>
      {msg && <span className="pb-2 text-sm font-semibold text-emerald-400" role="status">{msg}</span>}
    </div>
  );
}
