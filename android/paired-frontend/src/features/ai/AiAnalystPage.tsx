import {useCallback,useEffect,useRef,useState} from "react";
import {Bot,BarChart3,ChartCandlestick,Scale,Layers,BookOpen,Brain,Rocket,Star,Wrench,CalendarDays,Lock,RefreshCw,Send,Settings2,ClipboardCheck,Activity,MessageSquare} from "lucide-react";
import {Link,useSearchParams} from "react-router-dom";
import {RefPanel,fmtPct} from "../../components/ReferenceWidgets";
import MarketLab from "./MarketLab";
import TradingTerminal from "../terminal/TradingTerminal";
import {useAccountState} from "../../hooks/useAccount";
import { Field,inputCls } from "../../components/Field";
import {useScope} from "../../hooks/useScope";
import {useRemote} from "../../lib/remote";
import {api,type AiAnswer,type AiStatus,type Account,type SymbolData,type DashboardData,type PsyInsights} from "../../lib/api";
import ExternalAssistant,{type Provider} from "./ExternalAssistant";
import "../../workspace-panels.css";

import {PERIODS,AnalysisAnswer} from "./AnalysisResult";
const TASKS=[{id:"weekly",title:"Performance review",text:"Summarize my recent trade results and lessons.",icon:ClipboardCheck},{id:"mistakes",title:"Repeated mistakes",text:"Identify patterns in my trading decisions and journal.",icon:Activity},{id:"risk",title:"Risk review",text:"Explain loss size, drawdown and risk behaviour.",icon:Lock},{id:"ask",title:"Ask my own question",text:"Ask a question about my trading journal.",icon:MessageSquare}];
const MARKETS={Forex:[["OANDA:EURUSD","EURUSD"],["OANDA:GBPUSD","GBPUSD"],["OANDA:USDJPY","USDJPY"],["OANDA:AUDUSD","AUDUSD"]],Gold:[["OANDA:XAUUSD","XAUUSD"],["OANDA:XAGUSD","XAGUSD"]],Indices:[["OANDA:SPX500USD","SPX500USD"],["OANDA:NAS100USD","NAS100USD"],["OANDA:US30USD","US30USD"]],Crypto:[["BINANCE:BTCUSDT","BTCUSDT"],["BINANCE:ETHUSDT","ETHUSDT"]]} as const;
export default function AiAnalystPage(){
 const remote=useRemote() || (typeof window!=="undefined"&&"JournalFiles" in window);
 const [params]=useSearchParams(), task=params.get("task")??"weekly", initialQuestion=(params.get("question")??"").slice(0,500);
 const [provider,setProvider]=useState<"local"|Provider>("local");
 const {accountId}=useScope(),{live}=useAccountState();
 const active=live?.active_account,matched=!!(active&&live?.connected&&!live.simulated&&live.account&&active.login===live.account.login&&active.server.toLowerCase()===live.account.server.toLowerCase());
 const [market,setMarket]=useState<keyof typeof MARKETS>("Gold"),[symbol,setSymbol]=useState("OANDA:XAUUSD"),[interval,setInterval]=useState("60");
 const quoteScope=String(active?.id??"none")+":"+market+":"+matched;const quoteScopeRef=useRef(quoteScope);quoteScopeRef.current=quoteScope;const [loadedScope,setLoadedScope]=useState("");
 const [quotes,setQuotes]=useState<Record<string,SymbolData>>({}),[loading,setLoading]=useState(false),[quoteNote,setQuoteNote]=useState("");
 const [dash,setDash]=useState<DashboardData|null>(null),[psy,setPsy]=useState<PsyInsights|null>(null),[dataError,setDataError]=useState("");
 useEffect(()=>{let alive=true;setDash(null);setPsy(null);setDataError("");Promise.all([api.dashboard({account_id:accountId}),api.psyInsights(accountId)]).then(([d,p])=>{if(alive){setDash(d);setPsy(p)}}).catch(e=>{if(alive)setDataError(e.message)});return()=>{alive=false}},[accountId]);
 useEffect(()=>{setQuotes({});setQuoteNote("")},[active?.id,matched,market]);
 async function refresh(){if(!matched||!active||loading)return;const requestedScope=quoteScope;setLoading(true);setQuoteNote(""); const items=await Promise.all(MARKETS[market].map(async ([_,s])=>{try{return [s,await api.riskSymbol(s,active.id)] as const}catch{return null}}));if(quoteScopeRef.current!==requestedScope){setLoading(false);return}setLoadedScope(requestedScope);setQuotes(Object.fromEntries(items.filter((x):x is NonNullable<typeof x>=>x!==null)));setQuoteNote(items.every(x=>!x)?"No matching symbols returned by this broker. Check broker symbol suffixes in MT5.":"Broker quote timestamps shown below. Prices may be stale when markets close.");setLoading(false)}
 const plan=psy?.plan,known=plan?plan.followed.trades+plan.broke.trades:0,planPct=plan&&known?plan.followed.trades/known*100:null;
 const tools=[{label:"Risk / reward calculator",icon:Scale,to:"/risk"},{label:"Multi-timeframe charts",icon:Layers,to:"/terminal"},{label:"Trade review",icon:ChartCandlestick,to:"/review"},{label:"Strategy playbook",icon:BookOpen,to:"/strategies"},{label:"Psychology insights",icon:Brain,to:"/psychology"},{label:"Economic calendar",icon:CalendarDays,to:"/news"}];
 return <div className="page-enter ref-workspace">
  <header className="ref-workspace-header"><div className="ref-head-left"><span className="ref-head-icon"><Bot size={35}/></span><div><h1>Your Personal Trading Coach</h1><p>Analyze. Plan. Improve.</p></div></div><div className="ref-actions"><span className="ref-pill">Journal analysis · No automatic orders</span><select className="ref-select" style={{width:"auto"}} aria-label="Chart timeframe" value={interval} onChange={e=>setInterval(e.target.value)}>{[["5","M5"],["15","M15"],["60","H1"],["240","H4"],["D","D1"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div></header>
  <div className="ref-row ref-ai-top">
   <RefPanel title="Market Overview" icon={BarChart3} action={<button className="ref-btn" disabled={!matched||loading} onClick={()=>void refresh()}><RefreshCw size={13}/>{loading?"Loading…":"Quotes"}</button>}>
    <div className="ref-actions mb-2">{Object.keys(MARKETS).map(m=><button key={m} className={"ref-btn "+(m===market?"primary":"")} disabled={loading} onClick={()=>{const k=m as keyof typeof MARKETS;setMarket(k);setSymbol(MARKETS[k][0][0])}}>{m}</button>)}</div>
    <table className="ref-table"><thead><tr><th>Symbol</th><th>Bid</th><th>Ask</th></tr></thead><tbody>{MARKETS[market].map(([tv,s])=>{const q=matched&&loadedScope===quoteScope?quotes[s]:null;return <tr key={s}><td><button className="font-bold" style={{color:"var(--ref-purple)"}} onClick={()=>setSymbol(tv)}>{s}</button>{q?.tick?.time?<div className="ref-note">{new Date(q.tick.time*1000).toLocaleString()}</div>:null}</td><td className="ref-quote">{q?.tick?Number(q.tick.bid).toFixed(q.spec.digits??5):"—"}</td><td className="ref-quote">{q?.tick?Number(q.tick.ask).toFixed(q.spec.digits??5):"—"}</td></tr>})}</tbody></table>
    <p className="ref-note">{matched?(quoteNote||"Select Quotes to request current broker ticks."):"Connect matching MT5 for bid / ask readings. TradingView chart works independently."}</p>
   </RefPanel>
   <MarketLab key={symbol+":"+interval} defaultSymbol={symbol.split(":")[1]} interval={interval} account={matched&&active&&(!accountId||String(active.id)===accountId)?active.id:null} remote={remote} provider={provider}/>
   <RefPanel title="Live Chart Analysis" icon={ChartCandlestick} className="ref-ai-chart"><TradingTerminal compact symbol={symbol} interval={interval}/><p className="ref-note">TradingView · exchange-dependent delays. No fabricated market prices.</p></RefPanel>
  </div>
  <div className="ref-row ref-ai-bottom">
   <RefPanel title="Trading Tools" icon={Wrench}><div className="ref-tools">{tools.map(t=><Link key={t.to} className="ref-tool" to={t.to}><t.icon size={25}/>{t.label}</Link>)}</div><h3 className="font-bold mt-4 mb-2">Quick Actions</h3><div className="ref-actions">{[["weekly","Analyze my trades"],["risk","Check my risk"],["ask","Ask a question"]].map(([id,label])=><Link className="ref-btn" key={id} to={"/ai?task="+id}>{label}</Link>)}</div></RefPanel>
   <RefPanel title="Chat with SAAHO" icon={MessageSquare}><div className="ref-actions mb-2">{[["local","Ollama"],["anthropic","Claude"],["openai","OpenAI"]].map(([v,l])=><button key={v} className={"ref-btn "+(provider===v?"primary":"")} disabled={remote&&v!=="local"} onClick={()=>setProvider(v as typeof provider)}>{l}</button>)}</div>{remote&&<p className="ref-note">External credentials are configured on Windows. Local analysis uses the paired computer's Ollama service.</p>}{provider==="local"?<LocalAssistant key={"local:"+task+initialQuestion} initialTask={task} initialQuestion={initialQuestion}/>:<ExternalAssistant key={provider+task+initialQuestion} provider={provider} initialQuestion={initialQuestion||TASKS.find(t=>t.id===task)?.text}/>}</RefPanel>
   <div className="grid gap-3 content-start min-w-0"><RefPanel title="Your Trading Insights" icon={Star} tone="orange" action={<Link className="ref-btn" to="/psychology">View all →</Link>}><div className="ref-list"><div><span>Plan followed</span><b>{fmtPct(planPct)}</b></div><div><span>Win rate</span><b>{fmtPct(dash?.kpis.win_rate)}</b></div><div><span>Trades reviewed</span><b>{psy?.trades_reviewed??"—"}</b></div><div><span>Re-entry after loss</span><b>{psy?.after_loss.within_window.trades??"—"}</b></div></div>{dataError&&<p role="alert" className="ref-note">{dataError}</p>}<p className="ref-note">From your selected journal scope, not the market feed.</p></RefPanel><RefPanel title="Pro Tips from SAAHO" icon={Rocket}><div className="ref-callout">Wait for a setup that matches your strategy checklist. Review your risk and planned exit before trading.</div><Link className="ref-btn primary mt-3" to="/strategies">Review playbook →</Link></RefPanel></div>
  </div>
 </div>
}
function LocalAssistant({initialTask,initialQuestion}:{initialTask:string;initialQuestion:string}){
 const {accountId}=useScope(),[st,setSt]=useState<AiStatus|null>(null),[accounts,setAccounts]=useState<Account[]>([]),[account,setAccount]=useState(accountId),[error,setError]=useState(""),[mode,setMode]=useState(TASKS.some(t=>t.id===initialTask)?initialTask:"weekly"),[period,setPeriod]=useState("month"),[question,setQuestion]=useState(initialQuestion),[busy,setBusy]=useState(false),[checking,setChecking]=useState(true),[answer,setAnswer]=useState<AiAnswer|null>(null),[context,setContext]=useState(""),[sent,setSent]=useState("");
 const check=useCallback(async()=>{setChecking(true);setError("");try{setSt(await api.aiStatus())}catch(e){setSt(null);setError((e as Error).message)}finally{setChecking(false)}},[]);
 useEffect(()=>{void check();void api.accounts().then(a=>{setAccounts(a);setAccount(id=>id&&a.some(x=>String(x.id)===id)?id:"")}).catch(e=>setError(e.message))},[check]);
 async function run(){
  if(busy||!st?.running||!st.models.includes(st.model)||mode==="ask"&&!question.trim())return;
  setBusy(true);setError("");setAnswer(null);setSent(mode==="ask"?question:TASKS.find(t=>t.id===mode)?.text??"Journal review");
  const label=(account?accounts.find(a=>String(a.id)===account)?.name:"All journal accounts")??"Selected account";
  const detail=label+" · "+PERIODS.find(([k])=>k===period)?.[1]+" · "+new Date().toLocaleString();
  try{const a=await api.aiAnalyze({mode,question:mode==="ask"?question:"",period,account_id:account?Number(account):null});setAnswer(a);setContext(detail)}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 const online=!!(st?.running&&st.models.includes(st.model));
 return <><section className="space-y-2">
  <div className="workspace-spread"><div><h2>Local model connection</h2><p>Runs on the journal computer. Journal summaries are sent to local Ollama only.</p></div><span className={"workspace-chip "+(online?"text-profit-soft":"text-amber-400")}>{checking?"Checking…":online?"Ready":st?.running?"Select installed model":"Not connected"}</span><button className="pro-btn" disabled={checking||busy} onClick={()=>void check()}><RefreshCw size={16}/> Check connection</button></div>
  <details><summary className="flex items-center gap-2"><Settings2 size={17}/> Model setup</summary><div className="mt-3 space-y-3">
    {st?.running&&st.models.length>0?<Field label="Installed Ollama model"><select aria-label="Installed Ollama model" className={inputCls} value={st.model} disabled={busy} onChange={async e=>{try{setSt(await api.aiSetModel(e.target.value))}catch(err){setError((err as Error).message)}}}>{!st.models.includes(st.model)&&<option value={st.model} disabled>Choose installed model</option>}{st.models.map(m=><option key={m}>{m}</option>)}</select></Field>:<p>Install and start Ollama on the PC, then download a model through Ollama. Return here and check the connection. No model is downloaded automatically.</p>}{st?.message&&<p>{st.message}</p>}
  </div></details>
 </section>
 <section className="space-y-2"><Field label="Review type"><select className="ref-select" value={mode} onChange={e=>setMode(e.target.value)} disabled={busy}>{TASKS.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>
 <div className="workspace-grid"><Field label="Journal account"><select value={account} className={inputCls} disabled={busy} onChange={e=>setAccount(e.target.value)}><option value="">All journal accounts</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></Field><Field label="Period"><select className={inputCls} value={period} disabled={busy} onChange={e=>setPeriod(e.target.value)}>{PERIODS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field></div>
 {mode==="ask"&&<Field label="Your question"><textarea className={inputCls} rows={3} value={question} disabled={busy} maxLength={500} onChange={e=>setQuestion(e.target.value)} placeholder="What patterns appear in my losing trades?"/></Field>}
 <div className="workspace-spread"><p>Review uses stored trades, not live charts.</p><button className="pro-btn pro-primary" disabled={busy||!online||(mode==="ask"&&!question.trim())} onClick={()=>void run()}><Send size={16}/>{busy?"Analysing…":"Run analysis"}</button></div>
 {busy&&<p role="status">Waiting for your local model. This can take a minute.</p>}{error&&<p role="alert" className="pro-error">{error}</p>}</section>
 {sent&&<div className="ref-user-bubble">{sent}</div>}{answer&&<><AnalysisAnswer answer={answer} context={context}/><button className="ref-btn mt-2" onClick={()=>{setAnswer(null);setSent("")}}>Clear chat</button></>}</>
}
