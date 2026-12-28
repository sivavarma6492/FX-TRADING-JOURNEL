import {useEffect,useState,type FormEvent} from "react";
import {Field,inputCls} from "../../components/Field";
import {api,type RiskLimits} from "../../lib/api";
const FIELDS:{key:keyof RiskLimits;label:string;hint:string;unit:string;whole?:boolean;max:number}[]=[
 {key:"daily_loss_limit_pct",label:"Daily loss limit",hint:"Maximum allowed loss today, as a percentage of the start-of-day balance.",unit:"%",max:100},
 {key:"max_drawdown_pct",label:"Overall drawdown limit",hint:"Maximum allowed drop from the recorded account peak.",unit:"%",max:100},
 {key:"max_risk_per_trade_pct",label:"Risk per trade",hint:"Maximum planned loss if a single trade reaches its stop.",unit:"%",max:100},
 {key:"max_open_risk_pct",label:"Combined open risk",hint:"Maximum estimated loss if all open stops are hit.",unit:"%",max:100},
 {key:"max_open_positions",label:"Open positions",hint:"Maximum positions open at the same time.",unit:"positions",whole:true,max:500},
 {key:"max_daily_closed_trades",label:"Closed trades per day",hint:"Maximum closed journal records today (not new orders).",unit:"trades",whole:true,max:10000},
 {key:"max_consecutive_losses",label:"Consecutive losses",hint:"Number of losing trades in a row before a warning.",unit:"losses",whole:true,max:500},
 {key:"max_lot_size",label:"Maximum lot size",hint:"Largest allowed size of any single open position.",unit:"lots",max:100000},
];
export default function LimitsEditor({accountId,accountName,onSaved}:{accountId:number;accountName:string;onSaved:()=>void}){
 const [vals,setVals]=useState<Record<string,string>>({}),[msg,setMsg]=useState<{ok:boolean;text:string}|null>(null),[loading,setLoading]=useState(true),[ready,setReady]=useState(false),[saving,setSaving]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setReady(false);setMsg(null);api.riskLimits(accountId).then(r=>{if(active&&r.account.id===accountId){setVals(Object.fromEntries(Object.entries(r.limits).map(([k,v])=>[k,v===null?"":String(v)])));setReady(true)}}).catch(e=>active&&setMsg({ok:false,text:e.message})).finally(()=>active&&setLoading(false));return()=>{active=false}},[accountId,reload]);
 async function save(e:FormEvent){e.preventDefault();if(!ready||saving)return;const body:Record<string,number|null>={};
  for(const f of FIELDS){const raw=(vals[f.key]??"").trim();if(!raw){body[f.key]=null;continue}const n=Number(raw);if(!Number.isFinite(n)||n<=0||n>f.max||(f.whole&&!Number.isInteger(n))){setMsg({ok:false,text:f.label+": enter "+(f.whole?"a whole number":"a number")+" greater than 0 and up to "+f.max+"."});return}body[f.key]=n}
  setSaving(true);setMsg(null);try{const r=await api.saveRiskLimits(body as unknown as RiskLimits,accountId);if(r.account.id!==accountId)throw Error("Unexpected account. Reload before trying again.");setMsg({ok:true,text:"Limits saved for "+accountName+"."});onSaved()}catch(err){setMsg({ok:false,text:(err as Error).message})}finally{setSaving(false)}
 }
 function fields(rows:typeof FIELDS){return <div className="workspace-grid">{rows.map(f=><Field key={f.key} label={f.label} hint={f.hint}><div className="flex items-center gap-2"><input className={inputCls} inputMode={f.whole?"numeric":"decimal"} placeholder="No limit" value={vals[f.key]??""} onChange={e=>setVals(v=>({...v,[f.key]:e.target.value}))}/><span className="text-xs text-zinc-400 whitespace-nowrap">{f.unit}</span></div></Field>)}</div>}
 return <section className="glass workspace-card space-y-4"><h2>Your limits · {accountName}</h2><p>Enter your own limits or the rules specified by your funded firm. A blank field disables that warning. These are monitoring settings, not broker-side order controls.</p>
 {loading?<p role="status">Loading saved limits…</p>:!ready?<button className="pro-btn" onClick={()=>setReload(n=>n+1)}>Retry loading limits</button>:<form className="space-y-4" onSubmit={save}><fieldset disabled={saving} className="space-y-4"><h2>Account and trade risk</h2>{fields(FIELDS.slice(0,4))}<h2>Trading activity</h2>{fields(FIELDS.slice(4))}<button className="pro-btn pro-primary" disabled={saving} type="submit">{saving?"Saving…":"Save limits for this account"}</button></fieldset></form>}
 {msg&&<p role="status" className={msg.ok?"text-profit-soft":"text-loss-soft"}>{msg.text}</p>}</section>
}
