import {useEffect,useState} from "react";
import {ShieldCheck, ShieldAlert, Calculator, Activity, Wallet, TrendingDown, BarChart3, Bot, SlidersHorizontal, AlertTriangle, CheckCircle2, CircleHelp} from "lucide-react";
import { useAccountState } from "../../hooks/useAccount";
import { accountService } from "../../services/accountService";
import {Link} from "react-router-dom";
import {api,type DashboardData,type CalcResult} from "../../lib/api";
import {RefPanel,RefMetric,RefChart,RefRing,RefBar,fmtNumber,fmtPct,fmtMoney,dayLabel} from "../../components/ReferenceWidgets";
import RiskStatus from "./RiskStatus";
import PositionCalculator from "./PositionCalculator";
import LimitsEditor from "./LimitsEditor";
import "../../workspace-panels.css";

export default function RiskPage() {
 const {live}=useAccountState(), account=live?.active_account;
 const connected=!!(live?.connected&&!live.simulated&&account&&live.account&&account.login===live.account.login&&account.server.toLowerCase()===live.account.server.toLowerCase());
 const [history,setHistory]=useState<DashboardData|null>(null),[period,setPeriod]=useState("30"),[err,setErr]=useState(""),[details,setDetails]=useState<"none"|"limits"|"calculator"|"rules">("none");
 const accountId=account?.id;
 useEffect(()=>{let current=true;setHistory(null);setErr("");if(accountId){const from=new Date();from.setDate(from.getDate()-Number(period)+1);api.dashboard({account_id:String(accountId),date_from:from.toISOString().slice(0,10)}).then(d=>{if(current)setHistory(d)}).catch(e=>{if(current)setErr(e.message)})}return()=>{current=false}},[accountId,period]);
 const rules=live?.risk??[],rule=(key:string)=>rules.find(r=>r.key===key);
 const risk=rule("max_risk_per_trade_pct"),daily=rule("daily_loss_limit_pct"),dd=rule("max_drawdown_pct"),exposure=rule("max_open_risk_pct"),streak=rule("max_consecutive_losses");
 const balance=account?live?.metrics.balance??history?.kpis.balance:null;
 const currency=account?.currency;
 const amount=(v:number|null|undefined,b:number|null|undefined=balance)=>v!=null&&b!=null?fmtMoney(b*v/100,currency):"—";
 const active=rules.filter(r=>r.limit!=null),breached=active.some(r=>r.state==="breached"),warning=active.some(r=>r.state==="warning"),unknown=active.some(r=>r.state==="unknown");
 const state=breached?"Limit reached":warning?"Near limit":!connected?"Live readings unavailable":!active.length?"No limits set":unknown?"Readings incomplete":"Within configured limits";
 let peak=history?.start_equity??0;const historyRows:Record<string,number|string|null>[]=[];
 if(history?.mode==="equity"){for(const p of history.equity){peak=Math.max(peak,p.equity);const drawdown=peak>0?(peak-p.equity)/peak*100:null;const date=dayLabel(p.t);if(historyRows.at(-1)?.date===date){const prior=historyRows.at(-1)!;prior.drawdown=Math.max(typeof prior.drawdown==="number"?prior.drawdown:0,drawdown??0)}else historyRows.push({date,drawdown})}}
 const show=(what:typeof details)=>{setDetails(what);requestAnimationFrame(()=>document.getElementById("risk-details")?.scrollIntoView({behavior:"smooth",block:"start"}))};
 return <div className="page-enter ref-workspace">
  <header className="ref-workspace-header"><div className="ref-head-left"><span className="ref-head-icon" style={{color:"var(--ref-green)"}}><ShieldCheck size={33}/></span><div><h1>Risk Management Dashboard</h1><p>Protect your capital. Manage your risk. · {account?.name??"No selected account"}</p></div></div><div className="ref-actions"><span className={"ref-pill "+(connected?"green":"")}>{connected?"Live MT5 readings":"Journal / offline"}</span><select className="ref-select" style={{width:"auto"}} aria-label="History period" value={period} onChange={e=>setPeriod(e.target.value)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 365 days</option></select></div></header>
  {err&&<p role="alert" className="ref-note">{err}</p>}
  <div className="ref-metrics">
   <RefMetric icon={Wallet} tone="green" label="Account Balance" value={fmtMoney(balance,currency)} detail={connected?"Matched MT5 account":"Saved journal reading"}/>
   <RefMetric icon={ShieldAlert} label="Risk Per Trade" value={fmtPct(risk?.limit)} detail={risk?.limit!=null?amount(risk.limit)+" configured limit":"Set your limit"}/>
   <RefMetric icon={AlertTriangle} tone="orange" label="Daily Loss Limit" value={fmtPct(daily?.limit)} detail={daily?.limit!=null?amount(daily.limit,live?.metrics.start_of_day_balance)+" from day-start balance":"Set your limit"}/>
   <RefMetric icon={TrendingDown} tone="blue" label="Max Drawdown" value={fmtPct(dd?.current)} detail={"Configured limit: "+fmtPct(dd?.limit)}/>
  </div>
  <div className="ref-row ref-risk-main">
   <RefPanel title="Risk Overview" icon={BarChart3}><div className="ref-compact-calculator"><RefRing value={risk?.current!=null&&risk.limit!=null&&risk.limit>0?risk.current/risk.limit*100:null} label={fmtPct(risk?.current)} note="Largest trade risk"/><div className="ref-list"><div><span>Risk per trade limit</span><b>{fmtPct(risk?.limit)}</b></div><div><span>Daily loss limit</span><b>{fmtPct(daily?.limit)}</b></div><div><span>Drawdown limit</span><b>{fmtPct(dd?.limit)}</b></div></div></div><p className="ref-note">Ring shows the portion of your per-trade limit used. Unknown readings are not zero.</p></RefPanel>
   <RefPanel title="Position Size Calculator" icon={Calculator}><QuickCalculator key={accountId??"none"} id={accountId} balance={balance??null} currency={currency} connected={connected} limit={risk?.limit??null}/><button className="ref-btn mt-2" onClick={()=>show("calculator")}>Advanced calculator / manual specs →</button></RefPanel>
   <RefPanel title="Live Risk Monitoring" icon={Activity} action={<span className={"ref-pill "+(breached?"red":connected&&active.length&&!warning&&!unknown?"green":"")}>{state}</span>}><div className="ref-list"><div><span>Open positions</span><b>{connected?live?.metrics.open_positions??"—":"—"}</b></div><div><span>Total open risk</span><b>{connected?fmtPct(live?.metrics.open_risk_pct):"—"}</b></div><div><span>Consecutive losses</span><b>{fmtNumber(streak?.current)}</b></div><div><span>Risk status</span><b>{state}</b></div></div><RefBar label="Open risk limit used" value={connected&&exposure?.current!=null&&exposure.limit!=null&&exposure.limit>0?exposure.current/exposure.limit*100:null}/></RefPanel>
  </div>
  <div className="ref-row ref-risk-bottom">
   <RefPanel title="Risk Rules Status" icon={ShieldCheck} tone="green" action={<button className="ref-btn" onClick={()=>show("limits")}>Configure →</button>}><div className="ref-list">{[risk,daily,dd,exposure].map((r,i)=>{const key=["Trade risk","Daily loss","Overall drawdown","Total open risk"][i];const Icon=r?.state==="ok"?CheckCircle2:r?.state==="warning"||r?.state==="breached"?AlertTriangle:CircleHelp;return <div key={key}><span className="flex items-center gap-2"><Icon size={17} style={{color:r?.state==="ok"?"var(--ref-green)":r?.state==="breached"?"var(--ref-red)":"var(--ref-muted)"}}/>{key}</span><b>{r?.state==="ok"?"Within limit":r?.state==="breached"?"Reached":r?.state==="warning"?"Near limit":r?.state==="off"?"Not set":"Unknown"}</b></div>})}</div><button className="ref-btn mt-2" onClick={()=>show("rules")}>View all limits →</button></RefPanel>
   <RefPanel title="Risk Performance History" icon={BarChart3}><RefChart rows={historyRows} lines={[{key:"drawdown",label:"Realized drawdown",color:"#10aa76"}]} unit="%" empty="Closed-account equity history is needed to chart drawdown."/><p className="ref-note">Realized drawdown from the recorded period's peak; excludes floating losses and is not an official prop-firm measurement.</p></RefPanel>
   <RefPanel title="AI Risk Advisor" icon={Bot}><div className="ref-callout">{breached?"One or more configured risk limits have been reached. Review the readings and your rules.":warning?"At least one limit is approaching its threshold. Review the remaining room.":"Review your risk settings and recorded trade history with SAAHO. AI cannot enforce your limits."}</div><Link to="/ai?task=risk" className="ref-btn primary mt-3">Get Risk Review →</Link></RefPanel>
  </div>
  <div id="risk-details">{details!=="none"&&<RefPanel title={details==="calculator"?"Full position size calculator":details==="limits"?"Configure your risk limits":"Detailed risk readings"} icon={SlidersHorizontal} action={<button className="ref-btn" onClick={()=>setDetails("none")}>Close</button>}>{details==="calculator"?<PositionCalculator key={accountId??"none"}/>:details==="rules"?<RiskStatus rules={rules} accountName={account?.name} connected={connected} hasSnapshot={!!live} onEdit={()=>show("limits")} onCalculate={()=>show("calculator")}/>:account?<LimitsEditor key={account.id} accountId={account.id} accountName={account.name} onSaved={()=>void accountService.refresh()}/>:<p>No active account. <Link to="/accounts">Select an account</Link>.</p>}</RefPanel>}</div>
  <p className="ref-note">Monitoring only. The journal cannot block or close orders. Live readings require a matching MT5 connection; a desktop that is switched off cannot protect mobile trades.</p>
 </div>
}
function QuickCalculator({id,balance,currency,connected,limit}:{id?:number;balance:number|null;currency?:string;connected:boolean;limit:number|null}){
 const [symbol,setSymbol]=useState(""),[direction,setDirection]=useState<"BUY"|"SELL">("BUY"),[entry,setEntry]=useState(""),[stop,setStop]=useState(""),[risk,setRisk]=useState(""),[result,setResult]=useState<CalcResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const change=(fn:(s:string)=>void,v:string)=>{fn(v);setResult(null);setError("")};
 async function calculate(){if(!id||!connected||busy)return;setBusy(true);setError("");setResult(null);try{setResult(await api.riskCalc({account_id:id,symbol:symbol.trim(),direction,entry:Number(entry),stop_loss:Number(stop),risk_mode:"percent",risk_value:Number(risk||limit)}))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <><div className="ref-compact-calculator"><div>
 <label><span className="ref-label">Account balance</span><b>{fmtMoney(balance,currency)}</b></label>
 <label><span className="ref-label">Broker symbol</span><input className="ref-input" placeholder="e.g. XAUUSD" value={symbol} disabled={busy} onChange={e=>change(setSymbol,e.target.value)}/></label>
 <label><span className="ref-label">Direction</span><select className="ref-select" value={direction} disabled={busy} onChange={e=>{setDirection(e.target.value as "BUY"|"SELL");setResult(null)}}><option>BUY</option><option>SELL</option></select></label>
 <label><span className="ref-label">Risk %</span><input className="ref-input" type="number" min="0" placeholder={limit?.toString()??"Enter risk %"} value={risk} disabled={busy} onChange={e=>change(setRisk,e.target.value)}/></label>
 <label><span className="ref-label">Entry price</span><input className="ref-input" type="number" step="any" value={entry} disabled={busy} onChange={e=>change(setEntry,e.target.value)}/></label>
 <label><span className="ref-label">Stop-loss price</span><input className="ref-input" type="number" step="any" value={stop} disabled={busy} onChange={e=>change(setStop,e.target.value)}/></label></div>
 <div><div className="ref-lot-result"><b>Calculated lot size</b><strong>{result?result.can_trade&&result.within_limit?fmtNumber(result.lots):"—":"—"}</strong><p>(Lots)</p>{result&&<p className="ref-note">{result.can_trade&&result.within_limit?"Estimated stop loss: "+fmtMoney(result.actual_risk_amount,currency):"Estimated size exceeds configured or broker minimum limits."}</p>}</div><button className="ref-btn primary mt-2 w-full" disabled={busy||!connected||!symbol.trim()||!(Number(entry)>0)||!(Number(stop)>0)||!(Number(risk||limit)>0)} onClick={()=>void calculate()}><Calculator size={15}/>{busy?"Calculating…":"Calculate"}</button></div></div>{!connected&&<p className="ref-note">Connect matching MT5 or enter broker specifications in the advanced calculator.</p>}{error&&<p role="alert" className="ref-note">{error}</p>}</>
}
