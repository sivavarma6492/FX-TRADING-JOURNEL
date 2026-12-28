import {useEffect,useRef,useState} from "react";
import {ChartCandlestick, RefreshCw, Maximize2, ExternalLink} from "lucide-react";
import "./live-chart.css";

function chartTheme() {return document.documentElement.dataset.theme === "light" ? "light" : "dark";}

export default function TradingTerminal({standalone=false,compact=false,symbol="OANDA:XAUUSD",interval="15"}: {standalone?:boolean;compact?:boolean;symbol?:string;interval?:string; mode?: "desktop"|"device"}) {
  const [theme,setTheme] = useState(chartTheme);
  const [revision,setRevision] = useState(0);
  const [expanded,setExpanded] = useState(false);
  const [opened,setOpened] = useState(false);
  const [origin,setOrigin] = useState<string|null>(null);
  const [error,setError] = useState("");
  const [readySrc,setReadySrc] = useState("");
  const [failedSrc,setFailedSrc] = useState("");
  const frame=useRef<HTMLIFrameElement>(null);
  const native=(window as unknown as {JournalFiles?: {openMarketChart?: (theme:string)=>void}}).JournalFiles;
  const openedOnce=useRef(false);
  const openChart=()=>{if(native?.openMarketChart){native.openMarketChart(theme);setOpened(true)}};
  const reload=()=>{setOrigin(null);setError("");setReadySrc("");setFailedSrc("");setRevision(p=>p+1)};
  useEffect(()=>{const observer=new MutationObserver(()=>setTheme(chartTheme()));observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});return ()=>observer.disconnect()},[]);
  useEffect(()=>{if(native?.openMarketChart&&!compact&&!openedOnce.current){openedOnce.current=true;openChart()}},[]);
  useEffect(()=>{if(!expanded)return;const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")setExpanded(false)};window.addEventListener("keydown",escape);return ()=>window.removeEventListener("keydown",escape)},[expanded]);
  useEffect(()=>{
    // Only accept the non-sensitive readiness signal from the active local frame.
    const onMessage=(event:MessageEvent)=>{
      const active=frame.current;
      if(active&&active.contentWindow===event.source&&event.origin===new URL(active.src).origin&&event.data?.type==="fxj-chart-shell-ready"){
        setReadySrc(active.src);
        setFailedSrc("");
      }
    };
    window.addEventListener("message",onMessage);
    return ()=>window.removeEventListener("message",onMessage);
  },[]);
  useEffect(()=>{
    if(native)return;
    const controller=new AbortController();
    let cancelled=false;
    const timeout=window.setTimeout(()=>controller.abort(),8000);
    (async()=>{
      try{
        const response=await fetch("/chart-origin",{signal:controller.signal,cache:"no-store",credentials:"same-origin"});
        if(!response.ok)throw new Error("Chart service unavailable");
        const result=await response.json();
        const url=new URL(result.origin);
        if(url.protocol!=="http:"||url.hostname!=="127.0.0.1"||!url.port||url.origin!==result.origin)throw new Error("Unexpected chart address");
        if(!cancelled)setOrigin(url.origin);
      }catch{
        if(!cancelled)setError("The local chart service is unavailable. Reload, or close and reopen the upgraded journal.");
      }finally{window.clearTimeout(timeout)}
    })();
    return ()=>{cancelled=true;window.clearTimeout(timeout);controller.abort()};
  },[native,revision]);
  const src=origin?origin+"/terminal-chart.html?theme="+theme+"&v="+revision+"&symbol="+encodeURIComponent(symbol)+"&interval="+encodeURIComponent(interval):"";
  useEffect(()=>{
    if(!src||readySrc===src)return;
    const timer=window.setTimeout(()=>setFailedSrc(src),10000);
    return ()=>window.clearTimeout(timer);
  },[src,readySrc]);
  const connectionError=error||(src&&failedSrc===src&&readySrc!==src?"The chart frame could not reach the local chart service. Reload or reopen the journal.":"");
  return <section className={"live-terminal "+(compact?"live-terminal-compact ":"")+(expanded?"live-terminal-full":"")} data-clay-category="terminal">
    {standalone&&<a className="live-chart-back" href="./pair.html">‹ Journal home</a>}
    <header className="live-terminal-header">
      {!compact&&<div className="live-terminal-title"><span className="live-terminal-icon"><ChartCandlestick size={23}/></span><div><h1>Trading Terminal</h1><p>Market charts powered by TradingView</p></div></div>}
      {!native&&<div className="live-terminal-controls">
        <button className="live-chart-button" onClick={reload} title="Reload chart"><RefreshCw size={16}/><span>Reload</span></button>
        <button className="live-chart-button" onClick={()=>setExpanded(!expanded)} title={expanded?"Exit expanded chart":"Expand chart"}><Maximize2 size={16}/><span>{expanded?"Exit expanded":"Expand"}</span></button>
      </div>}
    </header>
    {native?<div className="live-chart-native"><ChartCandlestick size={44}/><h2>TradingView market chart</h2>
      <p>{opened?"Reopen the interactive chart whenever you need it.":"Open the interactive chart inside your journal."}</p>
      <button className="live-chart-button primary" onClick={openChart} disabled={!native.openMarketChart}><ExternalLink size={17}/>Open chart</button>
      {!native.openMarketChart&&<p>Install the latest Android update to open this chart.</p>}
    </div>:<div className="live-chart-stage">
      {src&&<iframe ref={frame} key={src} className="live-chart-frame" src={src} title="TradingView advanced market chart" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-downloads" referrerPolicy="no-referrer" allow="fullscreen" allowFullScreen/>}
      {(!src||readySrc!==src)&&<div className="live-chart-status" role="status">
        <ChartCandlestick size={32}/><h2>{connectionError?"Chart unavailable":"Connecting to chart…"}</h2>
        <p>{connectionError||"Starting the isolated chart window."}</p>
        {connectionError&&<button className="live-chart-button" onClick={reload}><RefreshCw size={16}/>Retry chart</button>}
      </div>}
    </div>}
    <footer className="live-terminal-footer"><span>Market data may be real-time or delayed depending on the instrument and exchange.</span><span>No broker login · No orders · No simulated prices</span></footer>
  </section>;
}
