import {completed} from './sync'
import React from 'react'
import {createRoot} from 'react-dom/client'
import {api,readFile} from './db'
"use client"
import {useState,useEffect,useRef} from 'react'
import {Menu,Sun,Moon,Search,TrendingUp,TrendingDown,Briefcase,Gauge,ShieldAlert,Landmark,Trophy,Brain,FileText,Plug,Sparkles,ChartCandlestick,LayoutDashboard,BookOpen,ChartNoAxesCombined,FolderOpen,Plus,ChevronLeft,ChevronRight,Download,Upload,Wallet,Target,Activity,Scale,LockKeyhole,X,Trash2,CalendarDays} from 'lucide-react'
type T={id:string,date:string,symbol:string,side:string,pnl:number,account:string,lots:number,entry:number,exit:number,strategy:string,notes:string,source:string}
const money=(v:number)=>v.toLocaleString('en-US',{style:'currency',currency:'USD'}),sum=(a:T[])=>a.reduce((s,t)=>s+t.pnl,0),tone=(x:number)=>x>0?'up':x<0?'down':''
const pad=(n:number)=>String(n).padStart(2,'0')
const local=(d:Date)=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
export default function Journal({name}:{name:string}){
 const [data,set]=useState<T[]>([]),[page,go]=useState(0),[month,move]=useState(()=>new Date()),[account,select]=useState(''),[day,filter]=useState(''),[msg,say]=useState(''),[busy,wait]=useState(true),[edit,show]=useState<T|null>(null),[search,find]=useState('')
 const file=useRef<HTMLInputElement>(null)
 async function refresh(body?:unknown){wait(true);say('');try{if(body){const r=await api(body);if(r.count!=null)say(r.count+' trade(s) saved.')}set(await api());show(null);return true}catch(e){say(String(e));return false}finally{wait(false)}}
 useEffect(()=>{void refresh()},[])
 const m=month.getMonth(),y=month.getFullYear(),prefix=local(month).slice(0,7),start=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate()
 const [drawer,toggle]=useState(false),[dark,theme]=useState(localStorage.dark==='true'),[prefs,config]=useState(()=>JSON.parse(localStorage.settings||'{}')),[range,change]=useState(0),[symbol,pick]=useState(''),[from,begin]=useState(''),[to,end]=useState('')
 useEffect(()=>{window.journalBack=()=>{if(drawer){toggle(false);return true}if(edit){show(null);return true}if(page){go(0);filter('');return true}return false}},[page,edit,drawer])
 function save(p){localStorage.settings=JSON.stringify(p);config(p)}
 useEffect(()=>{localStorage.dark=String(dark);document.body.classList.toggle('night',dark)},[dark])
 useEffect(()=>{window.scrollTo(0,0)},[page]);useEffect(()=>pick(""),[account])
 const [pcMode,choosePc]=useState(true)
 const bridge=window.JournalFiles
 const [linked,link]=useState(()=>!!bridge?.linked?.()),[pending,working]=useState(false),[live,snapshot]=useState(null),[problem,warn]=useState(''),[clock,now]=useState(Date.now())
 const lock=useRef(false),generation=useRef(0)
 function sync(input=''){
 if(lock.current)return
 if(!bridge?.sync){warn('Install the Android update to connect.');return}
 lock.current=true;working(true);warn('');bridge.sync(input)
 }
 function disconnect(){
 generation.current++;bridge.unlink();link(false);snapshot(null);warn('');lock.current=false;working(false);select('')
 }
 useEffect(()=>{
 window.cloudResult=async result=>{
 const ticket=generation.current
 try{
 link(bridge.linked())
 if(result.error)throw Error(result.error)
 const {account:a,positions,deals}=result
 if(!a?.login||!a.server||(!a.investorMode&&!result.pc)||![a.balance,a.equity].every(Number.isFinite))throw Error('Account data incomplete. Check the connected account.')
 const name='MT5 · '+a.server+' #'+a.login
 const {items,skipped}=completed(deals,positions,name,local);if(result.pc)items.forEach(t=>t.source='MT5 PC')
 const existing=new Set((await api()).map(t=>t.id)),fresh=items.filter(t=>!existing.has(t.id))
 if(ticket!==generation.current)return
 if(fresh.length)await api({items:fresh})
 const stored=await api()
 if(ticket!==generation.current)return
 set(stored);const time=Date.now();now(time)
 snapshot({pc:!!result.pc,a,name,positions,time,skipped,count:fresh.length})
 if(!live)select(name)
 }catch(e){warn(e.message||'Connection failed.')}
 finally{if(ticket===generation.current){lock.current=false;working(false)}}
 }
 })
 useEffect(()=>{
 if(!linked)return
 function tick(){now(Date.now());if(!document.hidden&&!problem&&!lock.current&&(!live||Date.now()-live.time>=60000))sync()}
 tick();const timer=setInterval(tick,10000);document.addEventListener('visibilitychange',tick)
 return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
 },[linked,live,problem])
 const current=live&&!problem&&clock-live.time<120000
 const selected=current&&(account===live.name||!account&&data.every(t=>t.account===live.name)&&Object.keys(prefs).every(n=>n===live.name))
 const names=Array.from(new Set([...(live?[live.name]:[]),...data.map(t=>t.account),...Object.keys(prefs)])),active=account?[account]:names
 const rows=data.filter(t=>!account||t.account===account).sort((a,b)=>b.date.localeCompare(a.date)||Number(b.created||0)-Number(a.created||0))
 const all=rows.filter(t=>!t.open),period=all.filter(t=>t.date.startsWith(prefix)),wins=period.filter(t=>t.pnl>0),loss=period.filter(t=>t.pnl<0)
 const title=['Dashboard','Trade Journal','Analytics','Transfer','Risk Manager','Funded Account','Payouts & Achievements','Trading Psychology','Reports','Accounts','MT5 Connection','Trade insights']
 const icons=[LayoutDashboard,BookOpen,ChartNoAxesCombined,FolderOpen,ShieldAlert,Landmark,Trophy,Brain,FileText,Wallet,Plug,Sparkles]
 function goto(i){go(i);toggle(false);filter('');find('');say('')}
 const today=local(new Date()),cut=new Date();cut.setDate(cut.getDate()-range+1)
 const view=all.filter(t=>(!symbol||symbol===t.symbol)&&(!range||t.date>=local(cut)&&t.date<=today)&&(!from||t.date>=from)&&(!to||t.date<=to))
 const rate=a=>a.length?(100*a.filter(t=>t.pnl>0).length/a.length).toFixed(1)+'%':'—'
 function factor(a){const plus=sum(a.filter(t=>t.pnl>0)),minus=-sum(a.filter(t=>t.pnl<0));return minus?(plus/minus).toFixed(2):plus?'∞':'—'}
 const balance=n=>current&&n===live.name?live.a.balance:prefs[n]?.start!=null?Number(prefs[n].start)+sum(all.filter(t=>t.account===n)):null
 const total=active.length&&active.every(n=>balance(n)!=null)?money(active.reduce((v,n)=>v+balance(n),0)):'—'
 let peak=0,dd=0,v=0
 const curve=[0,...view.slice().reverse().map(t=>{v+=t.pnl;peak=Math.max(peak,v);dd=Math.max(dd,peak-v);return v})]
 const low=Math.min(...curve),high=Math.max(...curve)
 function graph(){return curve.length>1&&<svg className="graph" viewBox="0 0 240 40" preserveAspectRatio="none"><polyline points={curve.map((x,i)=>i*240/(curve.length-1)+','+(37-34*(x-low)/(high-low||1))).join(' ')} fill="none" stroke="currentColor" strokeWidth="2"/></svg>}
 const daily=sum(all.filter(t=>t.date===today))
 const cards=[['Balance',total,Wallet,total==='—'?'Set starting balance':'All closed trades'],['Equity','—',Activity,'Select synced MT5'],["Today’s P/L",money(daily),TrendingUp,all.filter(t=>t.date===today).length+' closed today'],['Open trades',rows.filter(t=>t.open).length,Briefcase,'In the journal'],['Win rate',rate(view),ChartNoAxesCombined,view.filter(t=>t.pnl>0).length+' of '+view.length+' closed'],['Profit factor',factor(view),Scale,'Gross wins / losses'],['Risk','—',Gauge,'Select synced MT5'],['Drawdown',view.length?money(dd):'—',TrendingDown,'Max closed loss from peak']]
 if(selected){cards[0][3]='MT5 snapshot';cards[1][1]=money(live.a.equity);cards[1][3]='MT5 snapshot';cards[3][1]=live.positions.length;cards[3][3]='MT5 positions';cards[6][3]='Not calculated'}
 const [calc,update]=useState({}),[status,setStatus]=useState(false)
 const fields=['Risk budget ($)','Entry price','Stop price','Tick size','Tick value per lot ($)','Lot step','Minimum lot']
 const [budget,entry,stop,tick,value,step,min]=fields.map(k=>Number(calc[k]))
 const lots=Math.floor(budget/(Math.abs(entry-stop)/tick*value)/step)*step
 const chosen=account||names[0],cfg=prefs[chosen]||{},net=sum(all.filter(t=>t.account===chosen))
 const selectOne=<p>{account||names.length===1?chosen:'Select a single account above to continue.'}</p>
 function add(date=local(new Date())){setStatus(false);show({created:Date.now(),id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),symbol:'',date,account:account||names[0]||'Personal',side:'BUY',lots:0,entry:0,exit:0,pnl:0,strategy:'',notes:'',source:'Manual'});say('')}
 async function upload(f:File){try{
 wait(true)
 const rows=await readFile(f),seen=new Set(data.map(t=>t.id))
 const settings=rows.settings;const items=rows.filter(t=>{if(seen.has(t.id))return false;seen.add(t.id);return true})
 if(!items.length&&!settings){say('All matching trades are already saved.');return}
 if(confirm('Add '+items.length+' USD trades? '+(settings?'Import included account settings. Mobile backups replace matching account settings and payouts. ':'')+(rows.length-items.length)+' duplicate IDs skipped.')){if(await refresh({items})){if(settings)save(/\.db$/i.test(f.name)?{...settings,...prefs}:{...prefs,...settings});select('');if(items.length)move(new Date(items.map(t=>t.date).sort().pop()+'T12:00:00'))}}
 }catch(e){say(String(e))}finally{wait(false)}}
 function download(){
 const fields=['id','account','symbol','direction','status','entry_time','exit_time','entry_price','exit_price','lot_size','net_pl','strategy','notes']
 const enc=(x:unknown)=>{let v=String(x??'');if(typeof x==='string'&&/^[=+@\t\r-]/.test(v))v="'"+v; return '"'+v.replace(/"/g,'""')+'"'}
 window.JournalFiles.save([fields.join(','),...all.map(t=>[t.id,t.account,t.symbol,t.side,'closed',t.date,t.date,t.entry,t.exit,t.lots,t.pnl,t.strategy,t.notes].map(enc).join(','))].join('\r\n'),false)}
 function list(rows:T[]){return rows.length?rows.map(t=><button className="trade" key={t.id} onClick={()=>{say('');setStatus(!!t.open);show(t)}}><b>{t.symbol}</b><span>{t.side} · {t.lots} lots<br/>{t.date}</span><strong className={tone(t.pnl)}>{t.open?'Open':money(t.pnl)}</strong></button>):<div className="empty">{busy?'Loading trades…':'No trades here yet.'} {!busy&&<button onClick={()=>add(day||undefined)}>Log a trade</button>}</div>}
 return <><header><div className="wrap"><button aria-label="Menu" onClick={()=>toggle(true)}><Menu/></button><b className="brand"><ChartNoAxesCombined/><span>FX-TRADING<em>JOURNAL</em></span></b><button aria-label="Search trades" onClick={()=>goto(1)}><Search/></button><button aria-label="Switch theme" onClick={()=>theme(!dark)}>{dark?<Sun/>:<Moon/>}</button><button className="ss" aria-label="Accounts" onClick={()=>goto(9)}>SS</button>
 <nav>{[0,1,-1,2,3].map(i=>{const I=icons[i]||Plus;return <button key={i} className={page===i?'on':i<0?'plus':''} onClick={()=>i<0?add():goto(i)}><I/>{i<0?'Add trade':i===1?'Journal':title[i]}</button>})}</nav></div></header>
 {drawer&&<div className="overlay menu" onClick={()=>toggle(false)}><aside onClick={e=>e.stopPropagation()}><h2>FX-TRADING JOURNAL<button onClick={()=>toggle(false)}><X/></button></h2>{[0,1,-1,10,4,5,6,2,7,11,8,9,3].map(i=>{const I=icons[i]||Plus;return <button key={i} className={page===i?'primary':''} onClick={()=>{if(i<0){toggle(false);add()}else goto(i)}}><I/>{title[i]||'Add Trade'}</button>})}<p>Offline journal · USD</p></aside></div>}
 <main className="wrap"><div className="row"><div className={page===0?"hero":""}><h1>{page===0?'FX-TRADING JOURNAL':title[page]}</h1>{!page&&<small>Trade Smarter • Earn Bigger • Achieve More</small>}</div><div className="actions"><div className="chooser"><span aria-hidden="true">{account||'All accounts ('+names.length+')'}</span><ChevronRight/><select aria-label="Account" value={account} onChange={e=>select(e.target.value)}><option value="">All accounts ({names.length})</option>{names.map(a=><option key={a}>{a}</option>)}</select></div><button className={current?"offline connected":"offline"} onClick={()=>goto(10)}>{current?'● MT5 synced':pending?'MT5 syncing':linked?'MT5 paused':'Connect MT5'}</button></div></div>
 {msg&&!edit&&<p role="status">{msg} <button onClick={()=>say('')}>Dismiss</button></p>}
 {page===0&&<><h3>Trading performance</h3>
 <section className="accounts"><h2>Your accounts<button onClick={()=>goto(9)}>{names.length?'Manage':'Add account'}</button></h2>
 {!names.length&&<><p>Set your starting balance or import your desktop journal to see your performance.</p><button onClick={()=>goto(3)}><Upload/>Import trades</button></>}
 {active.map(n=>{const a=all.filter(t=>t.account===n);return <button className="acct" key={n} onClick={()=>{select(n);goto(9)}}><b>{n}</b><strong>{balance(n)==null?'Set balance':money(balance(n))}</strong><small>{a.length} {a.length===1?'trade':'trades'} · {rate(a)} wins</small><b className={tone(sum(a))}>{money(sum(a))}</b></button>})}</section>
 <div className="cards">{cards.map(([label,x,I,h],i)=><section key={label} onClick={()=>i===0?goto(9):i===3?goto(selected?10:1):i===6?goto(4):undefined}><div>{label}<I/></div><strong className={i===2?tone(daily):i===7&&dd?'down':''}>{x}</strong><small>{h}</small></section>)}</div>
 {linked&&<p className="stamp" onClick={()=>goto(10)}>{current?'Updated '+new Date(live.time).toLocaleTimeString():'MT5 paused · '+(problem||'Waiting for data')} · Connection details</p>}
 <section><h2>Closed performance</h2><div className="chips">{[0,30,90].map(r=><button key={r} className={range===r&&!from&&!to?'on':''} onClick={()=>{change(r);begin('');end('')}}>{r?r+' days':'All time'}</button>)}</div><div className="pair"><label>From<input type="date" value={from} onChange={e=>{change(0);begin(e.target.value)}}/></label><label>To<input type="date" value={to} onChange={e=>{change(0);end(e.target.value)}}/></label></div>
 <select aria-label="Instrument" value={symbol} onChange={e=>pick(e.target.value)}><option value="">All instruments</option>{Array.from(new Set(all.map(t=>t.symbol))).map(x=><option key={x}>{x}</option>)}</select><p>Filters apply to win rate, profit factor, drawdown and cumulative P/L.</p><h2>Cumulative P/L <b className={tone(v)}>{money(v)}</b></h2>{graph()}</section></>}
 {page===9&&<><section><h2>Journal accounts</h2><p>Balance equals starting balance plus closed P/L. Use the exact account name from your desktop export.</p>{names.map(n=><button className="acct" key={n} onClick={()=>select(n)}><b>{n}</b><strong>{balance(n)==null?'Set balance':money(balance(n))}</strong></button>)}<button onClick={()=>select('')}><Plus/>New account</button></section>
 <form key={account} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),n=String(f.get('name')).trim();if(!n||!account&&names.includes(n)){say('Select an existing account or enter a unique name.');return}save({...prefs,[n]:{...prefs[n],start:Number(f.get('start'))}});select(n);goto(0)}}><h2>{account?'Edit account':'New account'}</h2><label>Name<input name="name" required readOnly={!!account} defaultValue={account}/></label><label>Starting USD<input name="start" type="number" min="0" step="any" required defaultValue={prefs[account]?.start}/></label><div className="actions"><button className="primary">Save account</button></div></form></>}
 {page===4&&<section><h2>Position size</h2><p>Enter the USD risk budget and broker specifications for your instrument. This estimate excludes fees and slippage.</p><div className="pair">{fields.map(k=><label key={k}>{k}<input type="number" step="any" min="0" value={calc[k]||''} onChange={e=>update({...calc,[k]:e.target.value})}/></label>)}</div><h2>{fields.every(k=>Number(calc[k])>0)&&Number.isFinite(lots)?lots<min?'Below minimum lot':Number(lots.toFixed(8))+' lots':'Enter all values and a distinct stop'}</h2></section>}
 {(page===5||page===6)&&<section key={chosen+page}><h2>{page===5?'Profit target tracker':'Payout history'}</h2>{selectOne}{(account||names.length===1)&&<>
 {page===5?<><p>Enter your profit target in USD. Progress uses closed P/L only. Check official status with your firm.</p><label>Target ($)<input type="number" min="0" value={cfg.target||''} onChange={e=>save({...prefs,[chosen]:{...cfg,target:e.target.value}})}/></label><h2>{money(net)} earned</h2>{+cfg.target>0&&<><progress max={+cfg.target} value={Math.max(0,net)}/><p>{net>=+cfg.target?'Journal target reached':money(cfg.target-net)+' remaining'}</p></>}</>:<>
 <h2>{money((cfg.paid||[]).reduce((s,t)=>s+t.amount,0))} received</h2><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save({...prefs,[chosen]:{...cfg,paid:[...(cfg.paid||[]),{date:f.get('date'),amount:Number(f.get('amount'))}]}});e.currentTarget.reset()}}><label>Date<input type="date" required name="date" defaultValue={today}/></label><label>USD<input type="number" min=".01" step=".01" required name="amount"/></label><button>Log payout</button></form>{(cfg.paid||[]).map((t,i)=><div className="row" key={i}>{t.date} {money(t.amount)}<button aria-label="Remove payout" onClick={()=>confirm('Remove payout?')&&save({...prefs,[chosen]:{...cfg,paid:cfg.paid.filter((_,j)=>j!==i)}})}><Trash2/></button></div>)}<p>Payouts are tracked separately from journal balance.</p></>}
 </>}</section>}
 {(page===7||page===8||page===11)&&<section><h2>{page===7?'Results by emotion':page===8?'Monthly report':'Strategy comparison'}</h2>{!all.length&&<p>Log a closed trade to get started.</p>}{(()=>{const key=t=>page===7?t.emotion||'Unspecified':page===8?t.date.slice(0,7):t.strategy||'Unspecified';return [...new Set(all.map(key))].map(k=>{const a=all.filter(t=>key(t)===k);return <div className="acct" key={k}><b>{k}</b><b className={tone(sum(a))}>{money(sum(a))}</b><small>{a.length} trades</small><small>{rate(a)} wins</small></div>})})()}{page===8&&<button onClick={download}>Export CSV</button>}{page===11&&<p>Historical totals by strategy, calculated on this phone.</p>}</section>}
 {page===10&&<><section><h2><Plug/>MT5 Connection</h2>
 {problem&&<p className="down" role="alert">{problem}</p>}
 {linked||live?<><p>{live?(live.pc?'PC · ':'Cloud · ')+live.name:'Saved connection'} · {pending?'Refreshing…':current?'Read-only':'Paused'}</p>
 {live&&<><small>Last response {new Date(live.time).toLocaleString()} · {live.count} new closed trades · {live.skipped} incomplete or unsupported groups skipped</small><div className="acct"><b>Balance</b><b>{money(live.a.balance)}</b><b>Equity</b><b>{money(live.a.equity)}</b></div><h2>Open positions ({live.positions.length})</h2>{live.positions.map(p=><div className="acct" key={p.id}><b>{p.symbol} · {String(p.type).replace('POSITION_TYPE_','')}</b><b>{Number.isFinite(p.profit)?money(p.profit):'—'}</b><small>{p.volume} lots</small><small>#{p.id}</small></div>)}<button onClick={()=>{select(live.name);goto(0)}}>View dashboard</button></>}
 <p>Refreshes about once a minute while this app is visible. Errors pause sync until you retry.</p><div className="actions"><button className="primary" disabled={pending} onClick={()=>sync()}>Sync now</button><button onClick={()=>{if(confirm('Forget this connection on your phone? Imported trades stay here. This does not stop MetaApi billing.'))disconnect()}}>Disconnect</button></div></>:
 <><div className="chips"><button disabled={pending} className={pcMode?'on':''} onClick={()=>{choosePc(true);warn('')}}>Windows PC</button><button disabled={pending} className={!pcMode?'on':''} onClick={()=>{choosePc(false);warn('')}}>MetaApi cloud</button></div>
 {pcMode?<><p>Use the same private Wi-Fi. Open the same USD account in Windows MT5, then double-click Start MT5 Bridge.exe. Keep the bridge window open.</p>
 <form className="connect" autoComplete="off" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),host=String(f.get('host')).trim(),code=String(f.get('code')).replace(/[\s-]/g,'').toUpperCase();if(!/^[A-Z2-7]{24}$/.test(code)){warn('Enter all six groups of four characters.');return}sync(JSON.stringify({mode:'pc',host,code}))}}>
 <label>PC address<input required name="host" placeholder="192.168.1.20" inputMode="decimal"/></label><label>Pairing code<input required name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Six groups from your bridge"/></label>
 <small>Read-only · No MT5 password needed. A new bridge session needs a new code. Disconnect here to replace a saved connection.</small>
 <button className="primary" disabled={pending}>{pending?'Connecting…':'Pair with PC'}</button></form></>:<><p>1. In MetaApi, deploy your MT5 USD account on G2 with the broker’s investor password. Check pricing and your firm’s rules first. MetaApi receives account access.</p><button onClick={()=>bridge.portal()}>Open MetaApi</button><p>2. Enter the MetaApi region, account ID and API token below. Use a token limited to reading this account. Never enter your MT5 password here.</p>
 <form autoComplete="off" className="connect" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);sync(JSON.stringify({region:String(f.get('region')).trim().toLowerCase(),id:String(f.get('id')).trim(),token:String(f.get('token')).trim()}));e.currentTarget.elements.namedItem('token').value=''}}>
 <label>Region code<input name="region" placeholder="e.g. new-york" autoCapitalize="none" required/></label><label>MetaApi account ID<input autoCapitalize="none" name="id" required placeholder="From MetaApi, not your MT5 login"/></label><label>MetaApi API token<input type="password" autoComplete="off" name="token" required/></label><small>Connecting sends the ID and token to MetaApi. The app encrypts the saved connection using Android Keystore and keeps credentials out of journal backups.</small><button disabled={pending} className="primary">{pending?'Verifying…':'Connect read-only'}</button></form></>}</>}
 </section><section><h2>What gets imported</h2><p>Fully closed positions with all deals in the last 30 days. Partial exits are grouped when the position closes. Reversals and incomplete histories are skipped. Existing IDs are left unchanged. Older imported trades stay on this phone.</p><p>Synced accounts appear separately. Avoid importing the same trades from CSV or counting them twice in All accounts. Disconnecting here does not cancel MetaApi.</p></section></>}

 {(page===0||page===2)&&<>
 <div className="row"><div className="month"><button aria-label="Previous month" onClick={()=>move(new Date(y,m-1,1))}><ChevronLeft/></button><b>{month.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</b><button aria-label="Next month" onClick={()=>move(new Date(y,m+1,1))}><ChevronRight/></button></div><small>Closed trades · USD</small></div>
 {page===2&&<div className="stats">{[Wallet,Target,Activity,Scale].map((I,i)=><section key={i}><div><I/>{['Net P&L','Win rate','Total trades','Profit factor'][i]}</div><strong className={i===0?tone(sum(period)):''}>{[money(sum(period)),period.length?(100*wins.length/period.length).toFixed(1)+'%':'—',period.length,loss.length?(sum(wins)/-sum(loss)).toFixed(2):'—'][i]}</strong></section>)}</div>}
 {page===0?<><section className="cal"><h2><CalendarDays/>Performance calendar</h2><small>Rounded USD · Tap a date for details</small><div className="grid">{'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map(d=><small key={d}>{d}</small>)}{Array.from({length:Math.ceil((days+start)/7)*7},(_,i)=>{const n=i-start+1,date=prefix+'-'+pad(n),a=period.filter(t=>t.date===date),p=sum(a);return n<1||n>days?<div key={i}/>:<button key={i} className={tone(p)} onClick={()=>{filter(date);go(1)}}><span className={date===local(new Date())?'today':''}>{n}</span>{!!a.length&&<><b>{Math.abs(p)>=1000?(p/1000).toFixed(1)+'k':p.toFixed(0)}</b><small>{a.length} trade{a.length===1?'':'s'}</small></>}</button>})}</div></section><section><h2>Recent trades<button onClick={()=>go(1)}>View all</button></h2>{list(all.slice(0,5))}</section></>:<> {(['symbol','strategy','side','session','emotion'] as const).map(k=><section key={k}><h2>Net P&L by {k}</h2>{!period.length&&<p>No closed trades this month.</p>}{Array.from(new Set(period.map(t=>t[k]))).map(v=>{const a=period.filter(t=>t[k]===v);return <div key={v} className="row"><b>{v||'Unspecified'}</b><small>{a.length} trades</small><b className={tone(sum(a))}>{money(sum(a))}</b></div>})}</section>)}</>}
 </>}
 {page===1&&<section><div className="row"><input placeholder="Search trades or notes" value={search} onChange={e=>find(e.target.value)}/><button onClick={download}><Download/>Export CSV</button></div>{day&&<button onClick={()=>filter('')}>{day} · {money(sum(all.filter(t=>t.date===day)))}<X/></button>}{list(rows.filter(t=>(!day||t.date===day)&&[t.symbol,t.strategy,t.notes,t.account].join(' ').toLowerCase().includes(search.toLowerCase())))}</section>}
 {page===3&&<><section><h2>Import trades</h2><p>Choose an FX Journal desktop CSV, a SQLite backup (.db), or a mobile backup (.json). Desktop imports cover closed USD trades. Mobile backups include open trades and settings. Matching IDs are skipped.</p><input ref={file} type="file" hidden onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value=''}}/><button disabled={busy} className="primary" onClick={()=>file.current?.click()}><Upload/>Choose file</button></section>
 <section><h2>Back up this phone</h2><p>Save all {data.length} trades before uninstalling or switching devices. Store this unencrypted file somewhere private.</p><button disabled={busy} onClick={()=>window.JournalFiles.save(JSON.stringify({format:'FXJournalMobile1',trades:data,settings:prefs}),true)}><Download/>Save backup</button></section>
 <section><h2>Desktop & MT5</h2><p>For manual transfer, export trades from Trade Journal on Windows. Transfer the CSV to this phone and import it above. Changes on your phone stay on this device.</p></section></>}
 <footer><LockKeyhole/>Journal saved on this phone</footer></main>
 {edit&&<div className="overlay"><form onSubmit={async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));if(!String(values.account).trim()||!String(values.symbol).trim()){say("Enter an account and symbol");return}const t={ ...edit,...values,account:String(values.account).trim(),open:status,symbol:String(values.symbol).trim().toUpperCase(),pnl:status?0:Number(values.pnl),entry:Number(values.entry),exit:Number(values.exit),lots:Number(values.lots)};if(await refresh({items:[t]})){select('');filter('');move(new Date(t.date+'T12:00:00'))}}}><h2>Trade details<button type="button" aria-label="Close" onClick={()=>show(null)}><X/></button></h2>
 <label>Status<select value={status?"Open":"Closed"} onChange={e=>setStatus(e.target.value==="Open")}><option>Closed</option><option>Open</option></select></label>
 {(['account','symbol','date','side','lots','pnl','entry','exit','sl','tp','session','emotion','strategy','notes'] as const).map((k,i)=>status&&(i===5||i===7)?null:<label key={k}>{['Account','Symbol',status?'Open date':'Close date','Direction','Lots','Net P&L ($)','Entry price','Exit price','Stop loss','Take profit','Session','Emotion','Strategy','Notes'][i]}{k==='side'?<select name={k} defaultValue={edit.side}><option>BUY</option><option>SELL</option></select>:k==='notes'?<textarea name={k} defaultValue={edit.notes}/>:<input name={k} required={i<6} type={k==='date'?'date':i>=4&&i<=9?'number':'text'} min={i===4?0.000001:[6,7,8,9].includes(i)?0:undefined} step="any" defaultValue={edit[k]===0&&!data.some(t=>t.id===edit.id)?undefined:edit[k]}/>}</label>)}
 {msg&&<p>{msg}</p>}<div className="actions">{data.some(t=>t.id===edit.id)&&<button type="button" disabled={busy} onClick={()=>confirm('Delete this trade?')&&refresh({remove:edit.id})}><Trash2/>Delete</button>}<button className="primary" disabled={busy}>Save trade</button></div></form></div>}</>
}

createRoot(document.getElementById('root')!).render(<Journal name="FX"/>)
