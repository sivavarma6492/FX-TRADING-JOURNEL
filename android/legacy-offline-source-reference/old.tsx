import React from 'react'
import {createRoot} from 'react-dom/client'
import {api,readFile} from './db'
"use client"
import {useState,useEffect,useRef} from 'react'
import {ChartCandlestick,LayoutDashboard,BookOpen,ChartNoAxesCombined,FolderOpen,Plus,ChevronLeft,ChevronRight,Download,Upload,Wallet,Target,Activity,Scale,LockKeyhole,X,Trash2,CalendarDays} from 'lucide-react'
type T={id:string,date:string,symbol:string,side:string,pnl:number,account:string,lots:number,entry:number,exit:number,strategy:string,notes:string,source:string}
const money=(v:number)=>v.toLocaleString('en-US',{style:'currency',currency:'USD'}),sum=(a:T[])=>a.reduce((s,t)=>s+t.pnl,0),tone=(x:number)=>x>0?'up':x<0?'down':''
const pad=(n:number)=>String(n).padStart(2,'0')
const local=(d:Date)=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
export default function Journal({name}:{name:string}){
 const [data,set]=useState<T[]>([]),[page,go]=useState(0),[month,move]=useState(()=>new Date()),[account,select]=useState(''),[day,filter]=useState(''),[msg,say]=useState(''),[busy,wait]=useState(true),[edit,show]=useState<T|null>(null),[search,find]=useState('')
 const file=useRef<HTMLInputElement>(null)
 async function refresh(body?:unknown){wait(true);say('');try{if(body){const r=await api(body);if(r.count!=null)say(r.count+' trade(s) saved.')}set(await api());show(null);return true}catch(e){say(String(e));return false}finally{wait(false)}}
 useEffect(()=>{void refresh()},[])
 useEffect(()=>{window.journalBack=()=>{if(edit){show(null);return true}if(page){go(0);filter('');return true}return false}},[page,edit])
 const m=month.getMonth(),y=month.getFullYear(),prefix=local(month).slice(0,7),start=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate()
 const all=data.filter(t=>!account||t.account===account).sort((a,b)=>b.date.localeCompare(a.date)),period=all.filter(t=>t.date.startsWith(prefix)),wins=period.filter(t=>t.pnl>0),loss=period.filter(t=>t.pnl<0)
 const title=['Overview','Journal','Analytics','Transfer']
 function add(date=local(new Date())){show({id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),symbol:'',date,account:account||data[0]?.account||'Personal',side:'BUY',lots:0,entry:0,exit:0,pnl:0,strategy:'',notes:'',source:'Manual'});say('')}
 async function upload(f:File){try{
 wait(true)
 const rows=await readFile(f),seen=new Set(data.map(t=>t.id))
 const items=rows.filter(t=>{if(seen.has(t.id))return false;seen.add(t.id);return true})
 if(!items.length){say('All matching trades are already saved.');return}
 if(confirm('Add '+items.length+' closed USD trades? '+(rows.length-items.length)+' duplicate IDs skipped.')){if(await refresh({items})){select('');move(new Date(items.map(t=>t.date).sort().pop()+'T12:00:00'))}}
 }catch(e){say(String(e))}finally{wait(false)}}
 function download(){
 const fields=['id','account','symbol','direction','status','entry_time','exit_time','entry_price','exit_price','lot_size','net_pl','strategy','notes']
 const enc=(x:unknown)=>{let v=String(x??'');if(typeof x==='string'&&/^[=+@\t\r-]/.test(v))v="'"+v; return '"'+v.replace(/"/g,'""')+'"'}
 window.JournalFiles.save([fields.join(','),...all.map(t=>[t.id,t.account,t.symbol,t.side,'closed',t.date,t.date,t.entry,t.exit,t.lots,t.pnl,t.strategy,t.notes].map(enc).join(','))].join('\r\n'),false)}
 function list(rows:T[]){return rows.length?rows.map(t=><button className="trade" key={t.id} onClick={()=>{say('');show(t)}}><b>{t.symbol}</b><span>{t.side} · {t.lots} lots<br/>{t.date}</span><strong className={tone(t.pnl)}>{money(t.pnl)}</strong></button>):<div className="empty">{busy?'Loading trades…':'No trades here yet.'} {!busy&&<button onClick={()=>add(day||undefined)}>Log a trade</button>}</div>}
 return <><header><div className="wrap"><b className="brand"><ChartCandlestick/> SIVAAHO <em>FX Journal</em></b><nav>{[LayoutDashboard,BookOpen,ChartNoAxesCombined,FolderOpen].map((I,i)=><button key={i} className={page===i?'on':''} onClick={()=>{go(i);filter('');find('');say('')}}><I/>{title[i]}</button>)}</nav><LockKeyhole/></div></header>
 <main className="wrap"><div className="row"><h1>{title[page]}</h1><div className="actions"><select aria-label="Account" value={account} onChange={e=>select(e.target.value)}><option value="">All accounts</option>{Array.from(new Set(data.map(t=>t.account))).map(a=><option key={a}>{a}</option>)}</select><button className="primary" disabled={busy} onClick={()=>add(day||undefined)}><Plus/>Add trade</button></div></div>
 {msg&&!edit&&<p role="status">{msg} <button onClick={()=>say('')}>Dismiss</button></p>}
 {(page===0||page===2)&&<>
 <div className="row"><div className="month"><button aria-label="Previous month" onClick={()=>move(new Date(y,m-1,1))}><ChevronLeft/></button><b>{month.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</b><button aria-label="Next month" onClick={()=>move(new Date(y,m+1,1))}><ChevronRight/></button></div><small>Closed trades · USD</small></div>
 <div className="stats">{[Wallet,Target,Activity,Scale].map((I,i)=><section key={i}><div><I/>{['Net P&L','Win rate','Total trades','Profit factor'][i]}</div><strong className={i===0?tone(sum(period)):''}>{[money(sum(period)),period.length?(100*wins.length/period.length).toFixed(1)+'%':'—',period.length,loss.length?(sum(wins)/-sum(loss)).toFixed(2):'—'][i]}</strong></section>)}</div>
 {page===0?<><section className="cal"><h2><CalendarDays/>Performance calendar</h2><small>Rounded USD · Tap a date for details</small><div className="grid">{'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map(d=><small key={d}>{d}</small>)}{Array.from({length:Math.ceil((days+start)/7)*7},(_,i)=>{const n=i-start+1,date=prefix+'-'+pad(n),a=period.filter(t=>t.date===date),p=sum(a);return n<1||n>days?<div key={i}/>:<button key={i} className={tone(p)} onClick={()=>{filter(date);go(1)}}><span className={date===local(new Date())?'today':''}>{n}</span>{!!a.length&&<><b>{Math.abs(p)>=1000?(p/1000).toFixed(1)+'k':p.toFixed(0)}</b><small>{a.length} trade{a.length===1?'':'s'}</small></>}</button>})}</div></section><section><h2>Recent trades<button onClick={()=>go(1)}>View all</button></h2>{list(all.slice(0,5))}</section></>:<> {(['symbol','strategy','side','session','emotion'] as const).map(k=><section key={k}><h2>Net P&L by {k}</h2>{!period.length&&<p>No closed trades this month.</p>}{Array.from(new Set(period.map(t=>t[k]))).map(v=>{const a=period.filter(t=>t[k]===v);return <div key={v} className="row"><b>{v||'Unspecified'}</b><small>{a.length} trades</small><b className={tone(sum(a))}>{money(sum(a))}</b></div>})}</section>)}</>}
 </>}
 {page===1&&<section><div className="row"><input placeholder="Search trades or notes" value={search} onChange={e=>find(e.target.value)}/><button onClick={download}><Download/>Export CSV</button></div>{day&&<button onClick={()=>filter('')}>{day} · {money(sum(all.filter(t=>t.date===day)))}<X/></button>}{list(all.filter(t=>(!day||t.date===day)&&[t.symbol,t.strategy,t.notes,t.account].join(' ').toLowerCase().includes(search.toLowerCase())))}</section>}
 {page===3&&<><section><h2>Import trades</h2><p>Choose an FX Journal desktop CSV, a SQLite backup (.db), or a mobile backup (.json). Only closed USD trades are imported. Matching IDs are skipped.</p><input ref={file} type="file" hidden onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value=''}}/><button disabled={busy} className="primary" onClick={()=>file.current?.click()}><Upload/>Choose file</button></section>
 <section><h2>Back up this phone</h2><p>Save all {data.length} trades before uninstalling or switching devices. Store this unencrypted file somewhere private.</p><button disabled={busy||!data.length} onClick={()=>window.JournalFiles.save(JSON.stringify({format:'FXJournalMobile1',trades:data}),true)}><Download/>Save backup</button></section>
 <section><h2>Desktop & MT5</h2><p>Sync MT5 on your Windows PC, then export trades from Trade Journal. Transfer the CSV to this phone and import it above. Changes on your phone stay on this device.</p></section></>}
 <footer><LockKeyhole/>Stored on this phone</footer></main>
 {edit&&<div className="overlay"><form onSubmit={async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));if(!String(values.account).trim()||!String(values.symbol).trim()){say("Enter an account and symbol");return}const t={...edit,...values,symbol:String(values.symbol).trim().toUpperCase(),pnl:Number(values.pnl),entry:Number(values.entry),exit:Number(values.exit),lots:Number(values.lots)};if(await refresh({items:[t]})){select('');filter('');move(new Date(t.date+'T12:00:00'))}}}><h2>Closed trade<button type="button" aria-label="Close" onClick={()=>show(null)}><X/></button></h2>
 {(['account','symbol','date','side','lots','pnl','entry','exit','sl','tp','session','emotion','strategy','notes'] as const).map((k,i)=><label key={k}>{['Account','Symbol','Close date','Direction','Lots','Net P&L ($)','Entry price','Exit price','Stop loss','Take profit','Session','Emotion','Strategy','Notes'][i]}{k==='side'?<select name={k} defaultValue={edit.side}><option>BUY</option><option>SELL</option></select>:k==='notes'?<textarea name={k} defaultValue={edit.notes}/>:<input name={k} required={i<6} type={k==='date'?'date':i>=4&&i<=9?'number':'text'} min={i===4?0.000001:[6,7,8,9].includes(i)?0:undefined} step="any" defaultValue={edit[k]===0&&!data.some(t=>t.id===edit.id)?undefined:edit[k]}/>}</label>)}
 {msg&&<p>{msg}</p>}<div className="actions">{data.some(t=>t.id===edit.id)&&<button type="button" disabled={busy} onClick={()=>confirm('Delete this trade?')&&refresh({remove:edit.id})}><Trash2/>Delete</button>}<button className="primary" disabled={busy}>Save trade</button></div></form></div>}</>
}

createRoot(document.getElementById('root')!).render(<Journal name="FX"/>)
