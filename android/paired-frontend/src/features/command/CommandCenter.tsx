import {HudMetricStage,HudIndicator,visualFor} from "../../components/KineticVisual";
import {metricFor} from "../../store/clayPalette";
import { useEffect, useState, type ReactNode } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Clock3, Crosshair, Gauge, Layers3, RefreshCw, ShieldCheck, Target, Trophy, Wallet, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { api, type DashboardData, type DeepAnalytics, type FundedProfile, type PortfolioOverview, type Account, type Trade } from "../../lib/api";
import { money } from "../../lib/format";
import { useScope } from "../../hooks/useScope";
import { useAccountState } from "../../hooks/useAccount";
import ScopeSelector from "../../components/ScopeSelector";
import "./command.css";

type Data = { dashboard: DashboardData; analytics: DeepAnalytics | null; profiles: FundedProfile[] | null; portfolio: PortfolioOverview | null; accounts: Account[] | null; trades: Trade[] | null; readAt: Date };
const pct = (n: number | null | undefined) => n == null ? "—" : n.toFixed(1) + "%";
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const share = (n: number, d: number) => d > 0 ? 100 * n / d : null;
const compact = (v: number) => "$" + Intl.NumberFormat(undefined, { notation:"compact", maximumFractionDigits:1 }).format(v);
const empty = (x: unknown) => x === null || x === undefined;
async function history(accountId: string) {
  const items: Trade[] = [];
  let total: number | undefined;
  for (let offset = 0; offset < 20000; offset += 500) {
    const r = await api.trades({account_id:accountId || undefined,status:"closed",sort:"entry_time",order:"desc",limit:500,offset});
    if (total !== undefined && r.total !== total) return null;
    total = r.total;
    items.push(...r.items);
    if (items.length === total) return new Set(items.map(t=>t.id)).size === total ? items : null;
    if (!r.items.length || items.length > total) return null;
  }
  return null;
}
function Panel({title,icon,children,extra,className=""}:{title:string;icon:ReactNode;children:ReactNode;extra?:ReactNode;className?:string}){
 return <section data-clay-metric={metricFor(title)} className={"cc-panel "+className}><header><span className="cc-icon">{icon}</span><h2>{title}</h2><HudIndicator kind={visualFor(title)}/>{extra&&<span className="cc-panel-extra">{extra}</span>}</header>{children}</section>;
}
function Meter({value,caption,tone="mint"}:{value:number|null;caption:string;tone?:string}){
 return <div className="cc-meterrow"><div className="cc-meter" role="meter" aria-label={caption} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value==null?undefined:clamp(value)}><i className={tone} style={{width:(value==null?0:clamp(value))+"%"}}/></div><span>{pct(value)}</span></div>;
}
function Metric({title,value,detail,icon,tone="mint",progress}:{title:string;value:string;detail:string;icon:ReactNode;tone?:string;progress?:number|null}){
 return <article data-clay-metric={metricFor(title)} className={"cc-metric hud-metric cc-"+tone}><div className="hud-label cc-metric-label">{icon}<span>{title}</span></div><HudMetricStage kind={title==="Net trading P/L"?"constellation":title==="Payouts received"?"stream":title==="Average payout"?"dial":"orbit"}><strong className="hud-value">{value}</strong></HudMetricStage><div className="hud-detail cc-metric-bottom"><span>{detail}</span>{progress !== undefined&&<div className="cc-orbit" aria-hidden="true" style={{background:`conic-gradient(var(--cc-tone) ${clamp(progress||0)}%,var(--cc-line) 0)`}}><i/></div>}</div></article>;
}
const sessions = [{name:"Sydney",zone:"Australia/Sydney",from:8,to:17},{name:"Tokyo",zone:"Asia/Tokyo",from:9,to:18},{name:"London",zone:"Europe/London",from:8,to:17},{name:"New York",zone:"America/New_York",from:8,to:17}];
function sessionClock(now:Date,zone:string,from:number,to:number){
 const parts = new Intl.DateTimeFormat("en-US",{timeZone:zone,weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
 const get=(k:string)=>parts.find(p=>p.type===k)?.value||"";
 const hour=Number(get("hour"))+Number(get("minute"))/60;
 return {time:get("hour")+":"+get("minute"),open:!["Sat","Sun"].includes(get("weekday"))&&hour>=from&&hour<to};
}
function nextReset(p:FundedProfile,now:Date){
 const offset=p.rules.utc_offset_minutes*60000;
 const shifted=new Date(now.getTime()+offset);
 const [h,m]=p.rules.daily_reset_time.split(":").map(Number);
 if(!Number.isFinite(h)||!Number.isFinite(m))return "—";
 let t=Date.UTC(shifted.getUTCFullYear(),shifted.getUTCMonth(),shifted.getUTCDate(),h,m)-offset;
 if(t<=now.getTime())t+=86400000;
 const sec=Math.max(0,Math.floor((t-now.getTime())/1000));
 return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,"0")).join(":");
}
export default function CommandCenter(){
 const {accountId}=useScope();
 const {live}=useAccountState();
 const [data,setData]=useState<Data|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [refresh,setRefresh]=useState(0);
 const [now,setNow]=useState(()=>new Date());
 const [goal,setGoal]=useState(()=>{try{return localStorage.getItem("saaho.command.allocationGoal")||""}catch{return ""}});
 useEffect(()=>{const t=setInterval(()=>setNow(new Date()),1000);return ()=>clearInterval(t)},[]);
 useEffect(()=>{setData(null);setError("")},[accountId]);
 useEffect(()=>{
  let cancelled=false,running=false;
  async function load(){
   if(running || document.hidden)return; running=true;setBusy(true);
   try{
    const safe=<T,>(p:Promise<T>)=>p.catch(()=>null);
    const [dashboard,analytics,profiles,portfolio,accounts,trades]=await Promise.all([
     api.dashboard({account_id:accountId||undefined}),safe(api.deepAnalytics(accountId,90)),safe(api.fundedProfiles()),safe(api.portfolioOverview()),safe(api.accounts()),safe(history(accountId))]);
    if(!cancelled){setData({dashboard,analytics,profiles:profiles?.items??null,portfolio,accounts,trades,readAt:new Date()});setError("");}
   }catch(e){if(!cancelled)setError((e as Error).message)}
   finally{running=false;if(!cancelled)setBusy(false)}
  }
  void load(); const t=setInterval(load,30000);
  return ()=>{cancelled=true;clearInterval(t)};
 },[accountId,refresh,live?.last_sync_at]);
 const k=data?.dashboard.kpis;
 const scopedProfiles=data?.profiles?.filter(p=>!accountId||String(p.account_id)===accountId);
 const profiles=scopedProfiles?.filter(p=>["funded","instant funding"].includes(p.account_type.toLowerCase())&&p.currency==="USD");
 const unique=profiles?.filter((p,i,a)=>a.findIndex(x=>x.account_id===p.account_id)===i);
 const alloc=unique?.reduce((s,p)=>s+p.initial_balance,0);
 const firms=Array.from(new Set(unique?.map(p=>p.firm_name)||[])).map(f=>({name:f,value:unique!.filter(p=>p.firm_name===f).reduce((s,p)=>s+p.initial_balance,0)})).sort((a,b)=>b.value-a.value);
 const paid=data?.portfolio && (!accountId||scopedProfiles) ? data.portfolio.payouts.filter(p=>p.status==="paid"&&p.currency==="USD"&&(!accountId||scopedProfiles!.some(f=>f.profile_id===p.profile_id))) : null;
 const rewards=paid?.reduce((s,p)=>s+p.amount,0);
 const average=paid?.length?rewards!/paid.length:null;
 const bestPayout=paid?.length?Math.max(...paid.map(p=>p.amount)):null;
 const accounts=data?.accounts?.filter(a=>!accountId||String(a.id)===accountId);
 const byDir=data?.analytics?.direction||[];
 const buy=byDir.find(b=>b.label.startsWith("Long")),sell=byDir.find(b=>b.label.startsWith("Short"));
 const dirTotal=(buy?.trades||0)+(sell?.trades||0);
 const buyShare=share(buy?.trades||0,dirTotal),sellShare=share(sell?.trades||0,dirTotal);
 const trades=data?.trades;
 const coverage=(key:"stop_loss"|"take_profit")=>trades?share(trades.filter(t=>t[key]!=null&&t[key]!>0).length,trades.length):null;
 const goalNumber=Number(goal)>0&&Number.isFinite(Number(goal))?Number(goal):null;
 const progress=goalNumber&&alloc!=null?100*alloc/goalNumber:null;
 const selectedReset=scopedProfiles?.length===1?scopedProfiles[0]:null;
 const partial=data&&[data.analytics,data.profiles,data.portfolio,data.accounts,data.trades].some(empty);
 return <div className="cc page-enter">
  <div className="cc-top"><div><div className="cc-kicker"><Activity size={16}/> SAAHO / PERFORMANCE</div><h1>Trading command center</h1><p>Portfolio intelligence from your journal.</p></div><div className="cc-top-right"><ScopeSelector/><button className="cc-button" disabled={busy} onClick={()=>setRefresh(x=>x+1)}><RefreshCw size={16} className={busy?"cc-spin":""}/>{busy?"Refreshing":"Refresh"}</button></div></div>
  <div className="cc-status"><span><i className={error?"cc-dot stale":"cc-dot"}/>{error?"Last available reading":data?"Journal reading · "+data.readAt.toLocaleTimeString():"Loading journal…"}</span><span><Clock3 size={14}/> {now.toISOString().slice(11,19)} UTC</span><span>{selectedReset?`Configured reset in ${nextReset(selectedReset,now)}`:"No single funded reset selected"}</span></div>
  {error&&<p role="alert" className="cc-warning">{error} {data?"Showing the last reading.":""}</p>}{partial&&<p className="cc-warning">Some records are unavailable or offline. Missing values are shown as —.</p>}
  <div className="cc-kpis">
   <Metric title="Net trading P/L" icon={<Wallet/>} value={money(k?.total_pl,true)} detail="Closed trades · all time" tone={(k?.total_pl??0)<0?"coral":"mint"} />
   <Metric title="Payouts received" icon={<Trophy/>} value={money(rewards)} detail={paid?paid.length+" paid USD records":"No reading"} tone="violet"/>
   <Metric title="Average payout" icon={<Zap/>} value={money(average)} detail="Per paid USD record" tone="blue"/>
   <Metric title="Win rate" icon={<Gauge/>} value={pct(k?.win_rate)} detail={k?`${k.winning_trades} wins / ${k.total_trades} closed`:"Closed trades"} progress={k?.win_rate} />
  </div>
  <div className="cc-mini">
   {[["Journal accounts",accounts?.length??"—",<Layers3/>],["Tracked funded profiles",unique?.length??"—",<ShieldCheck/>],["Highest paid reward",money(bestPayout),<Trophy/>],["Best closed trade",money(k?.best_trade,true),<Target/>]].map(([title,v,ic])=><div data-clay-metric={metricFor(String(title))} className="cc-mini-card" key={String(title)}>{ic}<div><small>{title}</small><b>{v}</b></div><HudIndicator kind={visualFor(String(title))}/></div>)}
  </div>
  <div className="cc-grid cc-grid-two">
   <Panel title="Directional performance" icon={<Crosshair/>} extra="Last 90 days">
    <div className="cc-direction">
     <div className="cc-side buy"><span><ArrowUpRight size={26}/> LONG / BUY</span><b>{pct(buyShare)}</b><small>{buy?.trades??(data?.analytics?0:"—")} closed trades</small><strong>{money(buy?.net??(data?.analytics?0:null),true)}</strong><small>Net P/L</small></div>
     <div className="cc-side sell"><span><ArrowDownRight size={26}/> SHORT / SELL</span><b>{pct(sellShare)}</b><small>{sell?.trades??(data?.analytics?0:"—")} closed trades</small><strong>{money(sell?.net??(data?.analytics?0:null),true)}</strong><small>Net P/L</small></div>
    </div><div className="cc-split" aria-label="Share of closed BUY versus SELL trades"><i style={{width:(buyShare??0)+"%"}}/><i style={{width:(sellShare??0)+"%"}}/></div><p className="cc-note">Historical trade direction, not a market prediction. {dirTotal?dirTotal+" closed trades":"No directional sample."}</p>
   </Panel>
   <Panel title="Execution overview" icon={<Activity/>} extra="All time">
    <div className="cc-exec"><div><small>Trades recorded</small><b>{k?k.total_trades+k.open_trades:"—"}</b></div><div><small>Open journal trades</small><b>{k?.open_trades??"—"}</b></div><div><small>Profit factor</small><b>{k?.profit_factor??"—"}</b></div><div><small>Max drawdown</small><b>{money(k?.max_drawdown)}</b></div></div>
    <Link className="cc-link" to="/journal">Open trade journal <ArrowUpRight size={15}/></Link>
   </Panel>
  </div>
  <div className="cc-grid cc-grid-three">
   <Panel title="Session win rates" icon={<Clock3/>} extra="90 days">
    {data?.analytics?.session.length?data.analytics.session.map(s=><div className="cc-session" key={s.label}><div><b>{s.label}</b><small>{s.trades} trades</small></div><Meter value={s.win_rate} caption={s.label+" win rate"}/></div>):<p className="cc-note">No session history available.</p>}
    <p className="cc-note">Grouped by trade entry time using existing journal analytics.</p>
   </Panel>
   <Panel title="Market session clocks" icon={<Clock3/>} extra="Local time">
    {sessions.map(s=>{const x=sessionClock(now,s.zone,s.from,s.to);return <div className="cc-clock" key={s.name}><div><b>{s.name}</b><small>{s.from}:00–{s.to}:00</small></div><strong>{x.time}</strong><span className={x.open?"cc-on":"cc-off"}>{x.open?"In session":"Off hours"}</span></div>})}
    <p className="cc-note">Indicative weekday sessions, adjusted for local time zones. Holidays and broker hours are not checked.</p>
   </Panel>
   <Panel title="Trade discipline" icon={<ShieldCheck/>} extra="Recorded fields">
    <div className="cc-session"><div><b>Stop-loss recorded</b><small>Closed trades</small></div><Meter value={coverage("stop_loss")} caption="Stop loss coverage"/></div>
    <div className="cc-session"><div><b>Take-profit recorded</b><small>Closed trades</small></div><Meter value={coverage("take_profit")} caption="Take profit coverage" tone="violet"/></div>
    <div className="cc-session"><div><b>Win rate</b><small>Closed trades</small></div><Meter value={k?.win_rate??null} caption="Win rate" tone="blue"/></div>
    <div className="cc-rr"><small>Average planned reward / risk</small><b>{k?.avg_rr==null?"—":`1 : ${k.avg_rr}`}</b></div>
    <p className="cc-note">Missing SL/TP fields do not prove the order lacked protection.</p>
   </Panel>
  </div>
  <div className="cc-grid cc-grid-two">
   <Panel title="Funded capital tracker" icon={<Layers3/>} extra="USD">
    <div className="cc-alloc"><div><small>Recorded funded allocation</small><strong>{money(alloc)}</strong></div><label>Personal allocation goal<input type="number" inputMode="decimal" min="1" placeholder="Set USD goal" value={goal} onChange={e=>{setGoal(e.target.value);try{localStorage.setItem("saaho.command.allocationGoal",e.target.value)}catch{}}}/></label></div>
    <Meter value={progress} caption="Personal allocation goal progress" tone="violet"/>
    {goalNumber&&alloc!=null&&<div className="cc-steps">{[.25,.5,.75,1].map(f=><div key={f} className={alloc>=goalNumber*f?"reached":""}><i/><small>{compact(goalNumber*f)}</small></div>)}</div>}
    <p className="cc-note">Initial capital of distinct USD profiles marked Funded or Instant funding; not official allocation eligibility. Goal is local to this device.</p>
    <Link className="cc-link" to="/funded">Manage funded profiles <ArrowUpRight size={15}/></Link>
   </Panel>
   <Panel title="Allocation by firm" icon={<Layers3/>} extra="Recorded">
    {firms.length?firms.map(f=><div className="cc-session" key={f.name}><div><b>{f.name}</b><small>{money(f.value)}</small></div><Meter value={share(f.value,alloc||0)} caption={f.name+" allocation share"}/></div>):<p className="cc-note">Add a funded profile to see its recorded capital.</p>}
    <div className="cc-rr"><small>Evaluation / challenge profiles in selection</small><b>{scopedProfiles?.filter(p=>["evaluation","challenge","verification"].includes(p.account_type.toLowerCase())).length??"—"}</b></div>
    <p className="cc-note">A pass rate requires verified evaluation outcomes; no pass rate is inferred from certificates.</p>
   </Panel>
  </div>
  <footer className="cc-note">Refreshes journal records every 30 seconds while open. Broker freshness depends on each connector; the clock is real time, not a live market price feed. Payout and allocation amounts include USD records only.</footer>
 </div>;
}
