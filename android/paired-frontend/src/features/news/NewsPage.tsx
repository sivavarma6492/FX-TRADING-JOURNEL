import {useEffect,useMemo,useState} from "react";
import {CalendarClock, ExternalLink, RefreshCw, FileUp, Newspaper, Globe2, Copy} from "lucide-react";
import PageHeader from "../../components/PageHeader";
import {parseCalendar,filterCalendar,type CalendarEvent} from "./calendar";
import "../../workspace-panels.css";
const CALENDAR="https://www.forexfactory.com/calendar";
const NEWS="https://www.forexfactory.com/news";
const EMBED=CALENDAR+"?embed=true";
const impacts=[["all","All impact levels"],["high","High impact"],["medium","Medium impact"],["low","Low impact"],["holiday","Holiday"],["non-economic","Non-economic"]];
const native=()=>typeof window!=="undefined"&&"JournalFiles" in window;
export default function NewsPage(){
 const mobile=native(),[mode,setMode]=useState<"official"|"file">(mobile?"file":"official"),[revision,setRevision]=useState(0),[events,setEvents]=useState<CalendarEvent[]|null>(null),[filename,setFilename]=useState(""),[loadedAt,setLoadedAt]=useState(0),[notice,setNotice]=useState(""),[currency,setCurrency]=useState("all"),[impact,setImpact]=useState("all"),[upcoming,setUpcoming]=useState(false),[zone,setZone]=useState("Asia/Kolkata"),[now,setNow]=useState(Date.now());
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(t)},[]);
 const currencies=useMemo(()=>Array.from(new Set((events??[]).map(e=>e.currency))).sort(),[events]);
 const shown=useMemo(()=>filterCalendar(events??[],currency,impact,upcoming,now),[events,currency,impact,upcoming,now]);
 const date=new Intl.DateTimeFormat(undefined,{timeZone:zone==="local"?undefined:zone,weekday:"short",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZoneName:"short"});
 async function load(file:File|undefined){if(!file)return;setNotice("");try{if(file.size>4_000_000)throw Error("Choose a weekly JSON file under 4 MB.");const items=parseCalendar(await file.text());setEvents(items);setFilename(file.name);setLoadedAt(Date.now());setCurrency("all");setImpact("all");setMode("file")}catch(e){setNotice((e as Error).message)}}
 async function copy(){try{await navigator.clipboard.writeText(CALENDAR);setNotice("Calendar link copied. Open it in your browser.")}catch{setNotice("Visit www.forexfactory.com/calendar in your browser.")}}
 return <div className="page-enter workspace-page">
   <PageHeader title="Forex Factory News" subtitle="Economic releases, event impact and market headlines" icon={CalendarClock} bare/>
   <div className="workspace-banner glass"><div><h2>Economic calendar</h2><p>See scheduled releases and their impact. Release times, forecasts and figures can change. Verify the official release and your funded firm's news restrictions.</p></div><span className="workspace-chip"><Globe2 size={16}/> Forex Factory</span></div>
   <div className="workspace-tabs" role="group" aria-label="Calendar source">{!mobile&&<button type="button" aria-pressed={mode==="official"} onClick={()=>setMode("official")}><CalendarClock size={17}/> Official calendar</button>}<button type="button" aria-pressed={mode==="file"} onClick={()=>setMode("file")}><FileUp size={17}/> Weekly JSON export</button></div>
   {mode==="official"&&!mobile&&<section className="glass workspace-card space-y-3">
      <div className="workspace-spread"><div><h2>Forex Factory calendar</h2><p>Direct provider view. Set the timezone and event filters on Forex Factory.</p></div><div className="workspace-actions"><button className="pro-btn" onClick={()=>setRevision(r=>r+1)}><RefreshCw size={15}/> Reload</button><a className="pro-btn" target="_blank" rel="noopener noreferrer" href={CALENDAR}><ExternalLink size={15}/> Open original</a><a className="pro-btn" target="_blank" rel="noopener noreferrer" href={NEWS}><Newspaper size={15}/> Market news</a></div></div>
      <iframe key={revision} src={EMBED} title="Official Forex Factory economic calendar" className="news-calendar-frame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"/>
      <p className="workspace-note">If Forex Factory blocks embedding or your internet connection fails, use Open original, or download its weekly JSON export and load it under the other tab. No results are fabricated.</p>
   </section>}
   {mode==="file"&&<section className="glass workspace-card space-y-4">
      <div className="workspace-spread"><div><h2>View your downloaded calendar</h2><p>Open Forex Factory's calendar, choose Weekly Export → JSON, then select the downloaded file. Data stays in this view; no upload or automatic scraping.</p></div><div className="workspace-actions">{mobile?<button className="pro-btn" onClick={copy}><Copy size={15}/> Copy calendar link</button>:<a className="pro-btn" href={CALENDAR} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/> Open Forex Factory</a>}<label className="pro-btn cursor-pointer"><FileUp size={16}/> Select JSON <input className="sr-only" type="file" accept=".json,application/json" onChange={e=>{void load(e.currentTarget.files?.[0]);e.currentTarget.value=""}}/></label></div></div>
      {notice&&<p role="status" className="workspace-note">{notice}</p>}
      {events!==null&&<><div className="workspace-spread"><p className="workspace-note">Imported {filename} · {new Date(loadedAt).toLocaleString()} · saved export only, not live data</p><button className="pro-btn" onClick={()=>{setEvents(null);setFilename("");setNotice("")}}>Clear export</button></div>
      <div className="workspace-actions news-filters"><label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}><option value="all">All currencies</option>{currencies.map(c=><option key={c}>{c}</option>)}</select></label><label>Impact<select value={impact} onChange={e=>setImpact(e.target.value)}>{[...impacts,...Array.from(new Set(events.map(e=>e.impact.toLowerCase()))).filter(i=>!impacts.some(([k])=>k===i)).map(i=>[i,i])].map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><label>Timezone<select value={zone} onChange={e=>setZone(e.target.value)}><option value="Asia/Kolkata">India (IST)</option><option value="local">Device local</option><option value="UTC">UTC</option></select></label><label className="news-check"><input type="checkbox" checked={upcoming} onChange={e=>setUpcoming(e.target.checked)}/> Upcoming only</label></div>
      <p className="workspace-note">{shown.length} of {events.length} events · blank figures were not included in the export.</p><div className="pro-table"><table><thead><tr><th>Date / time</th><th>Currency</th><th>Impact</th><th>Event</th><th>Actual</th><th>Forecast</th><th>Previous</th></tr></thead><tbody>{shown.map((e,i)=><tr key={e.date+"-"+i}><td>{date.format(e.date)}</td><td>{e.currency}</td><td><span className={"news-impact "+e.impact.toLowerCase()}>{e.impact}</span></td><td>{e.title}</td><td>{e.actual||"—"}</td><td>{e.forecast||"—"}</td><td>{e.previous||"—"}</td></tr>)}</tbody></table>{!shown.length&&<p className="workspace-note">No events match these filters.</p>}</div></>}
      {events===null&&<p className="workspace-empty">No calendar file selected. Import an official weekly export to see its events, currencies and impact ratings.</p>}
   </section>}
 </div>;
}
