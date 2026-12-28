import {useCallback,useEffect,useRef,useState} from "react";
import {Activity,Clock3,RefreshCw,ScanLine,Sparkles,Target,AlertTriangle} from "lucide-react";
import {request} from "../../lib/api";
import {RefChart,RefPanel} from "../../components/ReferenceWidgets";
import type {Provider} from "./ExternalAssistant";

type Reading={ema20:number;ema50:number;atr14:number;rsi14:number;trend:string;support:number;resistance:number};
type Scenario={direction:"LONG"|"SHORT";trigger:number;invalidation:number;objective:number;reward_risk:number;condition:string;expiry:string};
type Snapshot={symbol:string;timeframe:string;confirmation_timeframe:string;source:string;captured_at:string;quote_at:string;quote_age_seconds:number;fresh:boolean;last_closed_at:string;higher_closed_at:string;bid:number;ask:number;spread:number;digits:number;readings:Reading;confirmation:Reading;bars_used:number;higher_bars_used:number;status:"wait"|"candidate";reasons:string[];setup:Scenario|null;series:{time:string;close:number}[];method:string};
type Review={snapshot:Snapshot;answer:string;model:string;provider:string};
const endpoint="/api/market/scan";
const age=(s:Snapshot,now:number)=>s.quote_age_seconds+Math.max(0,(now-Date.parse(s.captured_at))/1000);
const same=(s:Snapshot,now:number)=>s.fresh&&age(s,now)<=120&&now-Date.parse(s.captured_at)>=-5000&&now-Date.parse(s.captured_at)<=120000;
const date=(s:string)=>new Date(s).toLocaleString();

export default function MarketLab({defaultSymbol,interval,account,remote,provider}:{defaultSymbol:string;interval:string;account:number|null;remote:boolean;provider:"local"|Provider}){
 const [symbol,setSymbol]=useState(defaultSymbol),[data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[auto,setAuto]=useState(false),[now,setNow]=useState(Date.now()),[review,setReview]=useState<Review|null>(null),[explaining,setExplaining]=useState(false),[aiError,setAiError]=useState(""),[consent,setConsent]=useState(false);
 const running=useRef<AbortController|null>(null),aiRunning=useRef<AbortController|null>(null);
 const valid=/^[A-Za-z0-9_.#-]{1,30}$/.test(symbol);
 useEffect(()=>{setData(null);setReview(null);setError("");setAiError("");setConsent(false);setBusy(false);setExplaining(false);return()=>{running.current?.abort();running.current=null;aiRunning.current?.abort();aiRunning.current=null}},[account,symbol,interval,provider]);
 const scan=useCallback(async()=>{
  if(!account||!valid||running.current||aiRunning.current)return;
  const ctl=new AbortController();running.current=ctl;setBusy(true);setError("");
  try{
   const d=await request<Snapshot>(endpoint+"?"+new URLSearchParams({account_id:String(account),symbol,timeframe:interval}),{signal:ctl.signal});
   if(!ctl.signal.aborted){setData(d);setNow(Date.now());setReview(null);setConsent(false)}
  }catch(e){if(!ctl.signal.aborted){setData(null);setReview(null);setError((e as Error).message)}}
  finally{if(running.current===ctl){running.current=null;setBusy(false)}}
 },[account,symbol,interval,valid]);
 useEffect(()=>{if(!auto||!account||!valid)return;void scan();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void scan()},30000);return()=>clearInterval(timer)},[auto,account,valid,scan]);
 useEffect(()=>{if(!data)return;const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id)},[data]);
 async function explain(){
  if(!account||!valid||remote||!data||!same(data,Date.now())||running.current||aiRunning.current||(provider!=="local"&&!consent))return;
  let model="";try{model=provider==="local"?"":localStorage.getItem("fxj.ai.model."+provider)?.trim()??""}catch{}
  if(provider!=="local"&&!model){setAiError("Choose the provider model in Chat with SAAHO below.");return}
  const ctl=new AbortController();aiRunning.current=ctl;setExplaining(true);setReview(null);setAiError("");setConsent(false);
  try{const r=await request<Review>("/api/professional/ai/market-explain",{method:"POST",body:JSON.stringify({account_id:account,symbol,timeframe:interval,provider,model,consent:true}),signal:ctl.signal});if(!ctl.signal.aborted){setReview(r);setData(r.snapshot);setNow(Date.now())}}
  catch(e){if(!ctl.signal.aborted)setAiError((e as Error).message)}
  finally{if(aiRunning.current===ctl){aiRunning.current=null;setExplaining(false)}}
 }
 const fresh=!!data&&same(data,now);const scenario=fresh?data?.setup:null;
 const px=(v:number)=>v.toFixed(data?.digits??5);
 return <RefPanel title="Market Setup Engine" icon={ScanLine} action={<span className={"ref-pill "+(fresh?"green":"")}><i className={"premium-status-dot "+(fresh?"is-live":"")}/>{fresh?"Fresh broker data":data?"Stale snapshot":"Not scanned"}</span>}>
  <p className="ref-note">Research using actual closed MT5 candles. No automatic trades.</p>
  <div className="flex gap-2 items-end mt-2"><label className="min-w-0 flex-1"><span className="ref-label">Exact MT5 symbol</span><input className="ref-input" value={symbol} maxLength={30} onChange={e=>{setAuto(false);setSymbol(e.target.value)}} placeholder="XAUUSD or broker suffix" disabled={explaining}/></label><button type="button" className="ref-btn primary" disabled={!account||!valid||busy||explaining} onClick={()=>void scan()}><RefreshCw size={14} className={busy?"premium-spin":""}/>{busy?"Scanning…":"Scan"}</button></div>
  <label className="flex items-center gap-2 mt-2 text-xs"><input type="checkbox" checked={auto} disabled={!account||!valid} onChange={e=>setAuto(e.target.checked)}/> Refresh every 30s while visible</label>
  {!account&&<p className="ref-callout mt-2">Connect the matching, non-simulated MT5 account on your PC. TradingView candles cannot be extracted from its embedded chart.</p>}
  {error&&<p className="ref-note text-red-500" role="alert">{error}</p>}
  {data&&<>
   <div className={"market-scenario mt-3 "+(scenario?.direction==="LONG"?"long":scenario?"short":"wait")}><div className="ref-actions"><Target size={19}/><strong>{scenario?scenario.direction+" scenario":"WAIT · No active setup"}</strong></div><p>{fresh?data.reasons.join(" "):"This snapshot is no longer current. Scan again."}</p>{scenario&&<><dl className="market-levels"><div><dt>Conditional trigger</dt><dd>{px(scenario.trigger)}</dd></div><div><dt>Invalidation</dt><dd>{px(scenario.invalidation)}</dd></div><div><dt>Illustrative target</dt><dd>{px(scenario.objective)}</dd></div><div><dt>Reward : risk</dt><dd>{scenario.reward_risk.toFixed(2)} : 1</dd></div></dl><p>{scenario.condition}</p><p className="ref-note">{scenario.expiry}</p></>}</div>
   <div className="ref-list mt-2"><div><span>Bid / Ask</span><b>{px(data.bid)} / {px(data.ask)}</b></div><div><span>{data.timeframe} / {data.confirmation_timeframe} trend</span><b className="capitalize">{data.readings.trend} / {data.confirmation.trend}</b></div><div><span>RSI · ATR</span><b>{data.readings.rsi14.toFixed(1)} · {px(data.readings.atr14)}</b></div><div><span>20-bar support / resistance</span><b>{px(data.readings.support)} / {px(data.readings.resistance)}</b></div></div>
   <p className="ref-note"><Clock3 size={13} className="inline"/> {data.source} · {date(data.quote_at)} · {Math.floor(age(data,now))}s old. Broker symbol: {data.symbol}.</p>
   <details className="mt-3"><summary className="cursor-pointer font-semibold text-sm">Evidence & strategy rules</summary><RefChart rows={data.series.map(r=>({date:new Date(r.time).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}),close:r.close}))} lines={[{key:"close",label:"Closed-candle prices",color:"#8257e7"}]} precision={data.digits}/><p className="ref-note">{data.bars_used} closed {data.timeframe} candles; {data.higher_bars_used} closed {data.confirmation_timeframe} candles. Latest closed bar: {date(data.last_closed_at)}. {data.method}</p></details>
   <div className="market-ai mt-3"><h3 className="font-bold flex items-center gap-2"><Sparkles size={17}/> AI second opinion</h3>
    {remote?<p className="ref-note">Request provider analysis on Windows; paired devices can scan the connected PC.</p>:<>{provider!=="local"&&<label className="flex gap-2 text-xs mt-2"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={explaining}/><span>Send this market snapshot and computed levels to {provider==="anthropic"?"Claude":"OpenAI"}; provider may charge. No account balances or journal notes are sent.</span></label>}<button className="ref-btn mt-2" disabled={!fresh||busy||explaining||(provider!=="local"&&!consent)} onClick={()=>void explain()}><Sparkles size={14}/>{explaining?"Analysing fresh snapshot…":"Explain with "+(provider==="local"?"Ollama":provider==="anthropic"?"Claude":"OpenAI")}</button></>}
    {aiError&&<p className="ref-note text-red-500" role="alert">{aiError}</p>}
    {review&&<div className="mt-2 ref-callout"><b>{review.model} · unverified AI commentary</b><p className="whitespace-pre-wrap mt-1 text-xs">{review.answer}</p><small>Snapshot {date(review.snapshot.captured_at)}. The rule-based scenario above is the source of levels.</small></div>}
   </div>
  </>}
  <p className="ref-note mt-2 flex gap-1 items-start"><AlertTriangle size={15} className="shrink-0"/> Not backtested; no guarantee. Check economic news, slippage and funded-account restrictions separately. Informational only.</p>
  {!data&&!error&&account&&<p className="ref-note flex items-center gap-1 mt-2"><Activity size={13}/> Scan when the broker market is open.</p>}
 </RefPanel>
}
