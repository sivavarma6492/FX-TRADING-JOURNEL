import BrokerReturn from "../funded/BrokerReturn";
import { useEffect, useState } from "react";
import { Link2, ShieldCheck, Wallet, Activity, TrendingUp, Briefcase } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/ui/StatCard";
import { Section, inputCls } from "../../components/Field";
import { request } from "../../lib/api";

type Position = {uid:string;symbol:string;direction:string;lot_size:number;entry_price:number;current_price:number;net_pl:number};
type Account = {id:number;name:string;broker:string;login:string;server:string;status:string;error?:string;at?:string;summary:{balance:number;equity:number;profit:number;freeFunds:number};positions:Position[]};
const money=(n:number|undefined)=>n==null?"—":new Intl.NumberFormat(undefined,{style:"currency",currency:"USD"}).format(n);
const native=()=>Boolean((window as any).JournalFiles);
export default function MatchTraderPage(){
 const [accounts,setAccounts]=useState<Account[]>([]),[token,setToken]=useState(""),[days,setDays]=useState(30),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const load=async()=>{try{setAccounts(await request<Account[]>("/api/matchtrader/status"));}catch(e){setError((e as Error).message)}};
 useEffect(()=>{void load();const i=setInterval(load,30000);return()=>clearInterval(i)},[]);
 async function call(path:string,body:object){
  setBusy(true);setError("");setMessage("");
  try{const result=await request<{imported?:number}>("/api/matchtrader/"+path,{method:"POST",body:JSON.stringify(body)});
   setMessage(result.imported===undefined?"Disconnected. Imported journal data retained.":`${result.imported} new closed trades imported.`);
   setToken("");setConsent(false); await load();window.dispatchEvent(new Event("focus"));
  }catch(e){setError((e as Error).message);await load()}finally{setBusy(false)}
 }
 return <div className="page-enter space-y-5">
 <PageHeader title="Match-Trader" subtitle="Hybrid 7.0.8 · Official Trader API · read-only account sync" icon={Link2} bare/>
      <BrokerReturn/>
 <div className="flex items-start gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm"><ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400"/>No orders are sent. Connect with a read-only account token. Broker API access must be enabled.</div>
 {native()?<Section title="Connect independently on Android"><p className="text-sm text-zinc-400">Direct mode reads broker data without your PC. Desktop journal notes remain in desktop mode.</p><button className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-accent/30 hover:brightness-110 disabled:opacity-60 mt-3" onClick={()=> (window as any).JournalFiles.openMatch()}>Open Match-Trader direct mode</button></Section>:
 <Section title="Add Match-Trader account">
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void call("connect",{token:token.trim(),days,read_only:consent})}}>
 <p className="text-sm text-zinc-400">In your Match-Trader platform, find Trader API tokens in your account settings. Generate a token with read-only permissions. If the option is absent, ask your broker to enable it. USD accounts only in this version.</p>
 <label className="block text-sm">Read-only API token<input className={inputCls+" mt-1 w-full"} type="password" autoComplete="off" spellCheck={false} value={token} onChange={e=>setToken(e.target.value)} required placeholder="Paste account API token"/></label>
 <label className="block text-sm">Initial trade history<select className={inputCls+" mt-1"} value={days} onChange={e=>setDays(Number(e.target.value))}>{[30,90,365].map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>I generated a read-only token. Store it securely in Windows Credential Manager.</label>
 <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-accent/30 hover:brightness-110 disabled:opacity-60" disabled={busy||!token.trim()||!consent}>{busy?"Connecting / syncing…":"Connect and import"}</button>
 </form></Section>}
 {error&&<div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-rose-400 break-words">{error}</div>}
 {message&&<div role="status" className="rounded-xl border border-emerald-400/40 p-3 text-emerald-400">{message}</div>}
 {!accounts.length&&<Section title="Connected accounts"><p className="text-sm text-zinc-400">No Match-Trader accounts yet.</p></Section>}
 {accounts.map(a=><Section key={a.id} title={a.name}>
 <div className="flex flex-wrap items-center gap-2 text-sm"><span className={a.status==="connected"?"text-emerald-400":"text-amber-400"}>{a.status==="connected"?"Auto-sync enabled":a.status==="error"?"Sync stopped — retry":"Disconnected"}</span><span className="text-zinc-400">Last successful sync: {a.at?new Date(a.at.endsWith("Z")||a.at.includes("+")?a.at:a.at+"Z").toLocaleString():"—"}</span></div>
 {a.error&&<p className="text-sm text-rose-400">{a.error}</p>}
 <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
 <StatCard tone="green" icon={Wallet} label="Balance" value={money(a.summary?.balance)} sub="Last broker reading"/>
 <StatCard tone="cyan" icon={Activity} label="Equity" value={money(a.summary?.equity)} sub="Last broker reading"/>
 <StatCard tone="purple" icon={TrendingUp} label="Floating P/L" value={money(a.summary?.profit)} sub="Last broker reading"/>
 <StatCard tone="amber" icon={Briefcase} label="Open positions" value={String(a.positions?.length??0)} sub="Last broker reading"/>
 </div>
 {!native()&&a.status!=="disconnected"&&<div className="flex flex-wrap gap-2 mt-3"><button className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-accent/30 hover:brightness-110 disabled:opacity-60" disabled={busy} onClick={()=>void call(a.id+"/sync",{})}>Sync now</button><button className="pill hover:brightness-125 disabled:opacity-60" disabled={busy} onClick={()=>void call(a.id+"/sync",{days})}>Import {days} days</button><button className="pill hover:brightness-125 disabled:opacity-60" disabled={busy} onClick={()=>{if(confirm("Remove the saved token? Imported trades remain."))void call(a.id+"/disconnect",{})}}>Disconnect</button></div>}
 <h3 className="mt-4 text-sm font-bold">Open positions (last reading)</h3>
 {(a.positions??[]).map(p=><div key={p.uid} className="flex flex-wrap justify-between gap-2 py-2 border-b border-white/10 text-sm"><b>{p.symbol}</b><span>{p.direction} · {p.lot_size} lots</span><span className={p.net_pl>=0?"text-emerald-400":"text-rose-400"}>{money(p.net_pl)}</span></div>)}
 {!a.positions?.length&&<p className="text-sm text-zinc-400">No open positions in the last reading.</p>}
 </Section>)}
 <p className="text-xs text-zinc-400">Desktop sync runs while the journal service is running; Android direct mode refreshes while open. Imported trade history may not include all past trades. Starting balance is estimated at first import; verify funded rules and balances with your broker. No automatic trade protection is provided by this connector.</p>
 </div>
}
