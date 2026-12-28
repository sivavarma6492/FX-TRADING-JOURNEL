import init from 'sql.js/dist/sql-wasm-browser.js'
import Papa from 'papaparse'
const db=new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('fxmobile',1);r.onupgradeneeded=()=>r.result.createObjectStore('trades',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
export async function api(body?:any){
 const d=await db
 return new Promise((resolve,reject)=>{
 const tx=d.transaction('trades',body?'readwrite':'readonly'),s=tx.objectStore('trades')
 let result:any={count:0}
 tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(Error('Could not save. Check phone storage.'))
 if(!body){const r=s.getAll();r.onsuccess=()=>result=r.result}
 else if(body.remove)s.delete(body.remove)
 else for(const t of body.items){s.put(t);result.count++}
 })
}
export async function readFile(f:File){
 if(f.size>32000000)throw Error('Use a file smaller than 32 MB.')
 let rows:any[],settings:any
 if(/\.db$/i.test(f.name)){
 const SQL=await init({locateFile:()=>'/sql-wasm.wasm'})
 const copy=new SQL.Database(new Uint8Array(await f.arrayBuffer()))
 try{
 if(copy.exec("PRAGMA table_info(accounts)")[0].values.some(c=>c[1]==='starting_balance')){
 const accounts=copy.exec("SELECT name,starting_balance FROM accounts WHERE currency='USD'")[0]?.values||[]
 if(accounts.length)settings=Object.fromEntries(accounts.map(([n,start])=>[n,{start}]))
 }
 const q=copy.exec("SELECT t.id,a.name AS account,a.currency,t.symbol,t.direction,t.exit_time,t.entry_price,t.exit_price,t.lot_size,t.net_pl,t.strategy,t.notes,t.emotion_before,t.session,t.stop_loss,t.take_profit FROM trades t JOIN accounts a ON t.account_id=a.id WHERE t.exit_time IS NOT NULL LIMIT 10001")[0]
 rows=q?q.values.map(r=>Object.fromEntries(q.columns.map((c,i)=>[c,r[i]]))):[]
 }finally{copy.close()}
 }else if(/\.json$/i.test(f.name)){
 const backup=JSON.parse(await f.text())
 if(backup.format!=='FXJournalMobile1'||!Array.isArray(backup.trades))throw Error('Select an FX Journal mobile backup.')
 rows=backup.trades;settings=backup.settings
 }else{
 const result=Papa.parse((await f.text()).replace(/^\uFEFF/,''),{header:true,skipEmptyLines:'greedy'})
 if(result.errors.length||!result.meta.fields?.includes('net_pl'))throw Error('Choose a CSV exported by FX Trading Journal.')
 rows=result.data.filter((r:any)=>r.status!=='open')
 }
 if(!rows.length&&!settings||rows.length>10000)throw Error('Choose 1–10,000 closed trades.')
 const out=rows.map((r,i)=>{
 const str=(s:any)=>String(s??'').trim()
 const t={open:r.open===true,created:Number(r.created)||Date.parse(r.exit_time)||0,id:r.side?str(r.id):'desktop-'+r.account+'-'+r.id,account:str(r.account),date:str(r.date||r.exit_time).slice(0,10),symbol:str(r.symbol),side:str(r.side||r.direction),pnl:Number(r.pnl??r.net_pl),entry:Number(r.entry??r.entry_price),exit:Number(r.exit??r.exit_price),lots:Number(r.lots??r.lot_size),strategy:str(r.strategy),notes:str(r.notes),session:str(r.session),emotion:str(r.emotion??r.emotion_before),sl:str(r.sl??r.stop_loss),tp:str(r.tp??r.take_profit),source:str(r.source||'Desktop')}
 if(r.currency&&r.currency!=='USD')throw Error('Only USD accounts are supported in this edition.')
 if(!str(r.id)||!t.account||!t.symbol||!['BUY','SELL'].includes(t.side)||!str(r.pnl??r.net_pl)||![t.pnl,t.entry,t.exit,t.lots].every(Number.isFinite)||!/^\d{4}-\d\d-\d\d$/.test(t.date)||!Number.isFinite(Date.parse(t.date)))throw Error('Check the details of closed trade '+(i+1)+'. No rows imported.')
 return t
 })
 if(settings){
 for(const [n,c] of Object.entries(settings) as any){
 if(!n.trim()||!c||typeof c!=='object'||(c.start!=null&&!Number.isFinite(c.start))||(c.target!=null&&typeof c.target!=='string')||(c.paid!=null&&(!Array.isArray(c.paid)||c.paid.some(t=>!t||!Number.isFinite(t.amount)||typeof t.date!=='string'))))throw Error('Invalid account settings')
 }
 out.settings=settings
 }
 return out
}
