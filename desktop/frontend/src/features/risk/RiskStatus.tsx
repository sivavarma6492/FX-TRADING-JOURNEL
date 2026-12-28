import {AlertOctagon,AlertTriangle,CheckCircle2,CircleHelp,MinusCircle} from "lucide-react";
import type {RiskRule,RiskState} from "../../types/live";
const STATE:Record<RiskState,{label:string;icon:typeof CheckCircle2;text:string;bar:string}>={
 ok:{label:"Within limit",icon:CheckCircle2,text:"text-profit-soft",bar:"bg-profit"},
 warning:{label:"Close to limit",icon:AlertTriangle,text:"text-amber-400",bar:"bg-amber-400"},
 breached:{label:"Limit reached / exceeded",icon:AlertOctagon,text:"text-loss-soft",bar:"bg-loss"},
 unknown:{label:"Reading unavailable",icon:CircleHelp,text:"text-zinc-400",bar:"bg-zinc-600"},
 off:{label:"Not configured",icon:MinusCircle,text:"text-zinc-400",bar:"bg-zinc-700"},
};
const labels:Record<string,[string,string]>={
 daily_loss_limit_pct:["Daily loss","Today's loss against your daily limit."],
 max_drawdown_pct:["Overall drawdown","Drop from recorded peak balance or equity; not the firm's official drawdown."],
 max_open_risk_pct:["Total open risk","Estimated loss if all open positions hit their stops."],
 max_risk_per_trade_pct:["Largest trade risk","Estimated risk of your largest-risk open trade."],
 max_open_positions:["Open positions","Number of positions open right now."],
 max_consecutive_losses:["Losses in a row","Consecutive losing trades in your journal."],
 max_daily_closed_trades:["Closed trades today","Closed journal records today; not new entries."],
 max_lot_size:["Largest position size","Largest lot size among open positions."],
};
const fmt=(v:number|null,unit:string)=>v===null?"—":Number(v.toFixed(2)).toLocaleString()+unit;
function Rule({r}:{r:RiskRule}){
  const s=STATE[r.state],Icon=s.icon,[title,description]=labels[r.key]??[r.label,r.detail];
  const has=r.current!==null&&r.limit!==null&&r.limit>0;
  const pct=has?Math.max(0,Math.min(100,r.current!/r.limit!*100)):0;
  return <article className="workspace-metric" title={r.detail}>
    <div className="workspace-spread"><small>{title}</small><span className={"text-xs font-semibold flex gap-1 items-center "+s.text}><Icon size={14}/>{s.label}</span></div>
    <strong>{fmt(r.current,r.unit)}</strong><p>{r.limit!==null?"Your limit: "+fmt(r.limit,r.unit):"No limit set"}</p>
    {has&&<><div className="my-3 h-2 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-label={title+" used"} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div className={"h-full rounded-full "+s.bar} style={{width:pct+"%"}}/></div><p>{r.current!>r.limit!?"Over by "+fmt(r.current!-r.limit!,r.unit):"Remaining: "+fmt(Math.max(0,r.limit!-r.current!),r.unit)}</p></>}
    <p>{description}</p>
  </article>
}
export default function RiskStatus({rules,accountName,connected=false,hasSnapshot=true,onEdit,onCalculate}:{rules:RiskRule[];accountName?:string;connected?:boolean;hasSnapshot?:boolean;onEdit?:()=>void;onCalculate?:()=>void}){
 const counts={breached:rules.filter(r=>r.state==="breached").length,warning:rules.filter(r=>r.state==="warning").length,unknown:rules.filter(r=>r.state==="unknown").length,on:rules.filter(r=>r.limit!==null).length};
 const primary=["daily_loss_limit_pct","max_drawdown_pct","max_open_risk_pct","max_open_positions"];
 const state=counts.breached?"Your risk limit needs attention":counts.warning?"Approaching a limit":!counts.on?"No limits configured":!connected||counts.unknown?"Some risk readings are unavailable":"Configured limits are within range";
 return <section className="glass workspace-card space-y-4">
    <div className="workspace-spread"><div><h2>{hasSnapshot?state:"Loading account readings…"}</h2><p>{accountName??"No selected account"} · {connected?"Live MT5 + journal readings":"Journal readings only; live risk may be unknown"}</p></div><div className="workspace-actions">{onEdit&&<button className="pro-btn" onClick={onEdit}>Set limits</button>}{onCalculate&&<button className="pro-btn pro-primary" onClick={onCalculate}>Calculate lot size</button>}</div></div>
    <div className="workspace-grid"><div className="workspace-metric"><small>Limits configured</small><strong>{counts.on} / {rules.length||8}</strong></div><div className="workspace-metric"><small>Near limit</small><strong className="text-amber-400">{counts.warning}</strong></div><div className="workspace-metric"><small>Reached / exceeded</small><strong className="text-loss-soft">{counts.breached}</strong></div><div className="workspace-metric"><small>Unknown configured readings</small><strong>{counts.unknown}</strong></div></div>
    {rules.length>0?<><h2>Key limits</h2><div className="workspace-grid">{primary.map(key=>rules.find(r=>r.key===key)).filter((r):r is RiskRule=>!!r).map(r=><Rule key={r.key} r={r}/>)}</div><details><summary>Other limits and trading activity</summary><div className="workspace-grid mt-3">{rules.filter(r=>!primary.includes(r.key)).map(r=><Rule key={r.key} r={r}/>)}</div></details></>:<p className="workspace-empty">Account risk readings are not available yet.</p>}
 </section>
}
