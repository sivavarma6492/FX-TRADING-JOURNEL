import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Cloud, KeyRound, Link2, Loader2, RefreshCw, ServerCog, Trash2, Unplug } from "lucide-react";
import { Section, inputCls } from "../../components/Field";
import { api, type CloudAccount, type CloudStatus } from "../../lib/api";
import { useRemote } from "../../lib/remote";

const STATUS: Record<string, { label: string; tone: string }> = {
  connected: { label: "CLOUD CONNECTED", tone: "text-emerald-300 border-emerald-400/40 bg-emerald-400/10" },
  connecting: { label: "CONNECTING / DEPLOYING", tone: "text-amber-300 border-amber-400/40 bg-amber-400/10" },
  sync_error: { label: "SYNC ERROR", tone: "text-rose-300 border-rose-400/40 bg-rose-400/10" },
  disconnected: { label: "DISCONNECTED", tone: "text-zinc-300 border-white/20 bg-white/5" },
  unknown: { label: "NOT SYNCED YET", tone: "text-zinc-300 border-white/20 bg-white/5" },
};

function ago(iso: string | null): string {
  if (!iso) return "never";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

/** Cloud connection (MetaApi): read-only; the investor password is sent once to MetaApi and never stored by this app. */
export default function CloudPanel() {
  const remote = useRemote() || !!(window as any).JournalFiles;
  const [st, setSt] = useState<CloudStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [token, setToken] = useState("");
  const [form, setForm] = useState({ display_name: "", login: "", broker: "", server: "", investor_password: "" });
  const [hosted, setHosted] = useState<{ configured: boolean; url: string | null; last_pull: string | null } | null>(null);
  const [hUrl, setHUrl] = useState("");
  const [hTok, setHTok] = useState("");

  const load = useCallback(() => {
    api.cloudStatus().then(setSt).catch((e) => setMsg({ ok: false, text: (e as Error).message }));
    if(!remote) api.remoteStatus().then(setHosted).catch(() => undefined);
  }, []);
  useEffect(() => { load(); const t = window.setInterval(load, 15000); return () => window.clearInterval(t); }, [load]);

  async function run(name: string, fn: () => Promise<string | void>) {
    setBusy(name); setMsg(null);
    try { const t = await fn(); if (t) setMsg({ ok: true, text: t }); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null); load();
  }

  if (remote) return <Section title="Cloud connection"><p>Set up MetaApi on Windows. While connected, select an account here to view positions. Saved trades are in Trade Journal.</p>{st?.accounts.map(a=><div className="mt-4" key={a.id}><b>{a.name}</b><p>{a.server} · {a.login}</p><Live id={a.id}/></div>)}{msg&&<p>{msg.text}</p>}</Section>;

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2 rounded-lg border border-sky-400/30 bg-sky-400/10 px-4 py-2.5 text-sm text-sky-100">
        <Cloud className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <b>Cloud connection (premium).</b> MetaApi reads your MT5 account for you, so you do not need MT5 open on this computer. While this journal runs, linked accounts are checked about every 5 minutes. It needs your own MetaApi account
          (provider fees may apply) and your <b>investor (read-only) password</b>. Nothing here can place, change or close a trade.
          <b> Syncing while this computer is switched off</b> needs the optional hosted worker. This page only says "synced" when a sync really happened.
        </span>
      </div>
      {msg && (
        <div role={msg.ok ? "status" : "alert"} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${msg.ok ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-loss/40 bg-loss/10 text-loss-soft"}`}>
          {msg.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}<span>{msg.text}</span>
        </div>
      )}

      <Section title="1. MetaApi token">
        <p className="mb-3 text-sm text-zinc-400">Your own token from <b>app.metaapi.cloud/token</b>. It is kept in the Windows Credential Manager (or the METAAPI_TOKEN environment variable) and is never shown again or sent anywhere except MetaApi.</p>
        {st?.token_configured ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-300"><KeyRound className="h-3.5 w-3.5" /> Token saved ({st.token_source})</span>
            {st.token_source === "credential store" && <button className="rounded-lg border border-white/15 px-3 py-1.5 text-sm font-semibold text-zinc-300" onClick={() => run("tokdel", async () => { await api.cloudClearToken(); return "Token removed."; })}>Remove token</button>}
          </div>
        ) : (
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void run("tok", async () => { await api.cloudSetToken(token.trim()); setToken(""); return "Token saved securely."; }); }}>
            <input aria-label="MetaApi token" type="password" autoComplete="off" className={`${inputCls} min-w-0 flex-1`} placeholder="Paste your MetaApi token" value={token} onChange={(e) => setToken(e.target.value)} />
            <button disabled={busy === "tok" || token.trim().length < 20} className="rounded-xl bg-accent px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">Save token</button>
          </form>
        )}
      </Section>

      <Section title="2. Connected cloud accounts">
        {!st?.accounts.length && <p className="text-sm text-zinc-500">No cloud accounts yet. Add one below.</p>}
        <div className="space-y-3">
          {st?.accounts.map((a: CloudAccount) => {
            const s = STATUS[a.connection_status] ?? STATUS.unknown;
            return (
              <div key={a.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-base font-extrabold text-title">{a.name}</div>
                    <div className="text-xs text-zinc-400">{a.broker || "Broker"} · {a.server} · login {a.login}</div>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-[0.6875rem] font-extrabold tracking-wider ${s.tone}`}>{s.label}</span>
                </div>
                <div className="mt-2 text-xs text-zinc-400">Last synchronized: <b className="text-zinc-200">{ago(a.last_sync_at)}</b>{a.region ? ` · region ${a.region}` : ""}</div>
                <Live id={a.id}/>{a.sync_error && <div role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-loss/40 bg-loss/10 p-2 text-xs text-loss-soft"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{a.sync_error}{a.sync_failures > 1 ? ` (failed ${a.sync_failures} times in a row)` : ""}</div>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button disabled={!!busy} onClick={() => run(`sync${a.id}`, async () => { const r = await api.cloudSync(a.id); return r.ok ? `Synchronized: ${r.imported} new trade${r.imported === 1 ? "" : "s"}, ${r.duplicates_skipped} already in the journal.` : (r.message ?? "Not ready yet."); })} className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy === `sync${a.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Sync now</button>
                  <button disabled={!!busy} onClick={() => run(`re${a.id}`, async () => { await api.cloudReconnect(a.id); return "Reconnect requested. It can take a minute for MetaApi to connect to your broker."; })} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-sm font-semibold text-zinc-200 disabled:opacity-50"><Link2 className="h-4 w-4" /> Reconnect</button>
                  <button disabled={!!busy} onClick={() => run(`st${a.id}`, async () => { const r = await api.cloudState(a.id); return r.ready && r.live ? `Connected. Live balance ${r.live.balance.toFixed(2)} ${r.live.currency}, equity ${r.live.equity.toFixed(2)}, ${r.live.open_positions} open position(s).` : r.message; })} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm font-semibold text-zinc-200 disabled:opacity-50">Check status</button>
                  <button disabled={!!busy} onClick={() => { if (window.confirm(`Disconnect “${a.name}”? Its credentials are deleted at MetaApi. Your journal data stays.`)) void run(`del${a.id}`, async () => { await api.cloudDisconnect(a.id); return "Disconnected. The account was removed at MetaApi; your trades are kept."; }); }} className="inline-flex items-center gap-2 rounded-lg border border-loss/40 px-3 py-1.5 text-sm font-semibold text-loss-soft disabled:opacity-50"><Unplug className="h-4 w-4" /> Disconnect</button>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="3. Add a cloud account">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run("add", async () => { const a = await api.cloudAddAccount({ ...form, login: Number(form.login) }); setForm({ display_name: "", login: "", broker: "", server: "", investor_password: "" }); return `“${a.name}” was added. MetaApi is now connecting to your broker; press Sync now in a minute.`; }); }}>
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">Account display name<input aria-label="Account display name" className={`${inputCls} mt-1`} value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="e.g. Funded 100K" /></label>
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">MT5 login ID<input aria-label="MT5 login ID" inputMode="numeric" className={`${inputCls} mt-1`} value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value.replace(/\D/g, "") })} /></label>
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">Broker name<input aria-label="Broker name" className={`${inputCls} mt-1`} value={form.broker} onChange={(e) => setForm({ ...form, broker: e.target.value })} /></label>
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">Broker server<input aria-label="Broker server" className={`${inputCls} mt-1`} value={form.server} onChange={(e) => setForm({ ...form, server: e.target.value })} placeholder="exactly as in MT5, e.g. BrokerName-Live" /></label>
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 sm:col-span-2">Investor password (read-only)<input aria-label="Investor password" type="password" autoComplete="off" className={`${inputCls} mt-1`} value={form.investor_password} onChange={(e) => setForm({ ...form, investor_password: e.target.value })} /></label>
          <p className="text-xs text-zinc-500 sm:col-span-2">The investor password is sent once, over HTTPS, to MetaApi. This app does not store it or write it to any log. Do not use your master (trading) password.</p>
          <div className="sm:col-span-2"><button disabled={!!busy || !st?.token_configured || !form.login || form.server.length < 2 || !form.investor_password} className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">{busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />} Connect securely</button>{!st?.token_configured && <span className="ml-3 text-xs text-amber-300">Save your MetaApi token first.</span>}</div>
        </form>
      </Section>

      <Section title="Hosted server (optional): get data synced while this computer was off">
        <p className="mb-3 text-sm text-zinc-400">If you run the hosted worker on an always-on server (see the README), pull its data into this computer's database here. Without a deployed server this does nothing.</p>
        {hosted?.configured ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-zinc-300"><ServerCog className="mr-1 inline h-4 w-4" />{hosted.url} · last pull {ago(hosted.last_pull)}</span>
            <button disabled={!!busy} onClick={() => run("pull", async () => { const r = await api.remotePull(); return `Pulled ${r.new_trades} new trade${r.new_trades === 1 ? "" : "s"} (${r.duplicates_skipped} already here).`; })} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">Pull now</button>
            <button disabled={!!busy} onClick={() => run("hclr", async () => { await api.remoteClear(); return "Hosted server removed."; })} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-sm text-zinc-300"><Trash2 className="h-4 w-4" /> Remove</button>
          </div>
        ) : (
          <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run("hsave", async () => { await api.remoteSave(hUrl, hTok); setHTok(""); return "Hosted server saved. Press Pull now."; }); }}>
            <input aria-label="Hosted server address" className={inputCls} placeholder="https://journal.example.com" value={hUrl} onChange={(e) => setHUrl(e.target.value)} />
            <input aria-label="Hosted sync token" type="password" autoComplete="off" className={inputCls} placeholder="Sync token (FXJ_SYNC_TOKEN on the server)" value={hTok} onChange={(e) => setHTok(e.target.value)} />
            <div className="sm:col-span-2"><button disabled={!!busy || !hUrl || hTok.length < 24} className="rounded-xl border border-white/15 px-4 py-2 text-sm font-bold text-zinc-200 disabled:opacity-50">Save hosted server</button></div>
          </form>
        )}
      </Section>
    </div>
  );
}

function Live({id}:{id:number}){
 const [on,toggle]=useState(false),[state,show]=useState<any>(null),[error,report]=useState('')
 useEffect(()=>{
  if(!on)return
  let done=false,t:number
  async function read(){
    try{const r=await api.cloudState(id)
     if(done)return
     if(!r.live) throw Error(r.message)
     show({...r.live,at:new Date().toLocaleTimeString()});report('')
     t=window.setTimeout(read,15000)
    }catch(e){if(!done){report((e as Error).message);show(null);toggle(false)}}
  }
  void read()
  return ()=>{done=true;clearTimeout(t)}
 },[on,id])
 return <div className="mt-3 text-sm"><button className="pill pill-ok" onClick={()=>{show(null);report('');toggle(!on)}}>{on?'Stop live view':'View live positions'}</button>
 <p className="mt-1 text-xs text-zinc-400">Updates about every 15 seconds while active. MetaApi usage fees may apply.</p>
 {error&&<p role="alert">{error}</p>}{on&&(state?<div className="mt-3 space-y-2"><b>{state.at} · {state.currency}</b><p>Balance {state.balance.toFixed(2)} · Equity {state.equity.toFixed(2)}</p><p>{state.open_positions} open positions</p>{state.positions.map((p:any)=><div className="border-t border-white/10 py-2" key={p.id}><strong>{p.symbol}</strong> {String(p.type).replace('POSITION_TYPE_','')} · {p.volume} lots · P/L {p.profit??'—'}</div>)}</div>:<p>Reading positions…</p>)}</div>
}
