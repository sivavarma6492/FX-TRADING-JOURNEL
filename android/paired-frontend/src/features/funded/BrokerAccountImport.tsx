import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Link2, RefreshCw, ShieldCheck } from "lucide-react";
import { api, type FundedBrokerAccount } from "../../lib/api";
import { useRemote } from "../../lib/remote";
import { Field, inputCls, Section } from "../../components/Field";

export const providerLabel = (source: string) => ({ mt5: "MT5 desktop", cloud: "MT5 cloud / MetaApi", tradelocker: "TradeLocker", matchtrader: "Match-Trader", journal: "Journal estimate" }[source] ?? source);
const money = (n:number|null,currency:string) => {if(n==null||!Number.isFinite(n))return "Unavailable";try{return new Intl.NumberFormat(undefined,{style:"currency",currency}).format(n)}catch{return n.toLocaleString()+" "+currency}};
const reading = (status:string) => status==="live" ? "Recent broker reading" : status==="saved" ? "Saved broker reading · may be outdated" : "Journal estimate · no broker reading";
const STAGES = ["Funded","Evaluation","Challenge","Verification","Instant funding","Demo","Custom"];

export default function BrokerAccountImport({onLinked,onDiscoverMt5}:{onLinked:(id:number,message:string)=>Promise<void>;onDiscoverMt5:()=>void}) {
  const remote=useRemote()||Boolean((window as any).JournalFiles);
  const [items,setItems]=useState<FundedBrokerAccount[]>([]);
  const [id,setId]=useState<number|null>(null);
  const [firm,setFirm]=useState("");
  const [name,setName]=useState("");
  const [stage,setStage]=useState("");
  const [busy,setBusy]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const selected=items.find(a=>a.id===id);
  const load=useCallback(async()=>{
    setBusy(true);setError("");
    try{const r=await api.fundedBrokerAccounts();setItems(r.items);setId(v=>r.items.some(a=>a.id===v)?v:null)}
    catch(e){setError((e as Error).message)}finally{setBusy(false)}
  },[]);
  useEffect(()=>{if(!remote)void load()},[load,remote]);
  function select(a:FundedBrokerAccount) {setId(a.id);setFirm(a.firm_name);setName(a.name);setStage(STAGES.includes(a.account_type)?a.account_type:"");setError("")}
  async function link(e:React.FormEvent) {
    e.preventDefault();
    if(!selected)return;
    setSaving(true);setError("");
    try {
      if(selected.profile_id) await onLinked(selected.profile_id,"Existing funded profile opened. Your rules and payouts were preserved.");
      else {const r=await api.linkFundedBroker({account_id:selected.id,firm_name:firm,profile_name:name,account_type:stage});await onLinked(r.profile.profile_id,r.message);await load()}
    }catch(e){setError((e as Error).message)}finally{setSaving(false)}
  }
  if(remote)return <Section title="Broker / prop firm connection"><p className="text-sm text-zinc-400">Manage broker connections and link funded accounts from the Windows journal. Linked account results appear here after synchronization.</p></Section>;
  return <Section title="Connect broker / prop firm account">
    <div className="flex items-start gap-2 mb-3 text-sm text-zinc-400"><ShieldCheck size={18} className="shrink-0 text-profit-soft"/><p>Import a real trading account through its supported platform. Your credentials stay in the existing connector; this tracker only links the journal account and reads its data.</p></div>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <Link to="/mt5?connection=local&from=funded" className="pro-btn"><Link2 size={15}/> MT5 desktop · Free</Link>
      <Link to="/mt5?connection=cloud&from=funded" className="pro-btn"><Link2 size={15}/> MT5 cloud API · Paid provider</Link>
      <Link to="/tradelocker?from=funded" className="pro-btn"><Link2 size={15}/> TradeLocker API</Link>
      <Link to="/matchtrader?from=funded" className="pro-btn"><Link2 size={15}/> Match-Trader API</Link>
    </div>
    <p className="mt-3 text-xs text-zinc-400">Connect on the provider page, select your account and sync its history; return here to link it. For MT5 desktop you can also <button type="button" className="underline text-accent-soft" onClick={onDiscoverMt5}>detect the signed-in terminal</button>. Broker APIs require provider permission. A prop firm's customer portal, challenge rules or payout API is separate and is not automatically available.</p>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-title">Accounts available to link</h3><button type="button" className="pro-btn" disabled={busy||saving} onClick={()=>void load()}><RefreshCw size={15} className={busy?"animate-spin":""}/> Refresh accounts</button></div>
    {error&&<p className="pro-error mt-3" role="alert">{error}</p>}
    {busy?<p className="pro-muted">Loading broker accounts…</p>:items.length===0?<p className="pro-muted">No active broker-linked accounts yet. Connect one above and refresh.</p>:<div className="mt-3 grid gap-2 md:grid-cols-2">
      {items.map(a=><button type="button" key={a.id} onClick={()=>select(a)} aria-pressed={id===a.id} className={"rounded-xl border p-3 text-left "+(id===a.id?"border-profit/60 bg-profit/10":"border-white/10 bg-white/[.03]")} disabled={saving}>
        <div className="flex items-center justify-between gap-2"><strong className="text-title break-words">{a.name}</strong><span className="pro-pill">{a.profile_id?"Linked":"Available"}</span></div>
        <p className="text-xs text-zinc-400 mt-1 break-all">{providerLabel(a.provider)} · {a.server||a.broker}{a.login==null?"":" · "+a.login}</p>
        <p className="mt-2 text-sm text-title">Balance {money(a.balance,a.currency)} · Equity {money(a.equity,a.currency)}</p>
        <p className="mt-1 text-xs text-zinc-500">{reading(a.reading_status)}{a.last_reading?" · "+new Date(a.last_reading).toLocaleString():""}</p>
        <p className="text-xs text-zinc-500">Trade history: {a.last_trade_sync?new Date(a.last_trade_sync).toLocaleString():"No recorded sync"}</p>
      </button>)}
    </div>}
    {selected&&<form className="mt-4 space-y-3" onSubmit={link}>
      {selected.profile_id?<p className="text-sm text-zinc-400">This account is already linked. Open its existing profile instead of creating another.</p>:<div className="grid gap-3 sm:grid-cols-3">
        <Field label="Confirm firm name"><input className={inputCls} required maxLength={120} value={firm} onChange={e=>setFirm(e.target.value)}/></Field>
        <Field label="Funded profile name"><input className={inputCls} required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></Field>
        <Field label="Confirm account stage"><select className={inputCls} required value={stage} onChange={e=>setStage(e.target.value)}><option value="">Choose stage</option>{STAGES.map(s=><option key={s}>{s}</option>)}</select></Field>
      </div>}
      <button className="pro-btn pro-primary" disabled={saving||busy||(!selected.profile_id&&(!stage||!name.trim()||!firm.trim()))}><Download size={16}/>{saving?"Linking…":selected.profile_id?"Open existing profile":"Link funded account"}</button>
      <p className="text-xs text-zinc-500">No duplicate accounts or history are created. The account reading and trade dates depend on the connector's last successful synchronization. Configure firm rules yourself; no official firm approval is inferred.</p>
    </form>}
  </Section>
}
