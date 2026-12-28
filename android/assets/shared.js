(()=>{
const api=window.JournalFiles,original=window.fetch.bind(window)
const encode=async blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.onerror=reject;r.readAsDataURL(blob)})
const back=()=>location.replace('/pair.html')
let banner,offline=false,working=false,saved=null,failure='',checking=false,revision=0,onlineAuth=false
const zone=new Date().getTimezoneOffset()
const tz='tz_offset_minutes='+zone
const db=new Promise((ok,fail)=>{
 const r=indexedDB.open('desktop52',1);r.onupgradeneeded=()=>r.result.createObjectStore('sealed')
 r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)}
 r.onerror=()=>fail(r.error)
})
const secret=crypto.subtle.importKey('raw',Uint8Array.from(atob(api.snapshotKey()),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt'])
async function slot(mode,value){
 const d=await db
 return new Promise((resolve,reject)=>{
 const t=d.transaction('sealed',mode==='get'?'readonly':'readwrite'),s=t.objectStore('sealed')
 const r=mode==='get'?s.get('last'):mode==='put'?s.put(value,'last'):s.clear()
 t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error)
 })
}
async function restore(){
 try{
 const x=await slot('get')
 if(x)saved=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:x.iv},await secret,x.body)))
 }catch(e){failure='Copy unavailable'}
}
function label(){
 if(!banner)return
 banner.classList.toggle('lost',offline||!!failure)
 const date=saved?new Date(saved.time).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):''
 banner.firstChild.textContent=offline?(saved?'Offline · Read only · '+date:'Offline · No saved copy'):failure|| (working?'Saving offline copy…':saved?'Saved · '+date:'Desktop link')
 banner.lastChild.textContent=offline?'Retry':'Refresh ↻'
}
async function read(url){
 const r=await original(url,{cache:'no-store',signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return await r.json()
}
async function syncCopy(){
 if(working||offline||!onlineAuth||document.hidden)return
 const ticket=revision
 working=true;failure='';label()
 try{
 const pages={},items=[]
 async function grab(path,required=false){
  try{const v=await read(path);pages[path]=v;return v}
  catch(e){if(required)throw e}
 }
 const auth=await grab('/api/auth/state',true)
 if(auth.enabled&&!auth.authenticated)throw Error('Sign in')
 const accounts=await grab('/api/accounts',true)
 for(const part of ['phone/session','preferences','preferences/brand','stats/accounts','trades/facets','funded','portfolio/overview','reports']){
  if(ticket!==revision||offline)return
  await grab('/api/'+part,true)
 }
 for(;;){
  if(ticket!==revision||offline)return
  const block=await read('/api/trades?limit=500&offset='+items.length)
  items.push(...block.items)
  if(items.length===block.total)break
  if(items.length>block.total||!block.items.length||items.length>=20000)throw Error('History changed or too large')
 }
 if(new Set(items.map(x=>x.id)).size!==items.length)throw Error('Retry')
 const list=['accounts/active','mt5/live?'+tz,'mt5/status','notifications?limit=50','psychology/options','psychology/checkins?limit=30','risk/limits','alerts/settings']
 for(const a of [null,...accounts]){
  const scope=a?'account_id='+a.id:''
  const q=scope?'&'+scope:''
  list.push('stats/dashboard?'+(scope?scope+'&':'')+tz,'accounts/snapshot?'+tz+q,'analytics/deep?'+tz+q+'&days=90','psychology/insights'+(scope?'?'+scope:''),'psychology/to-review'+(scope?'?'+scope:''),'psychology/tilt?tz_offset_minutes='+(-zone)+q,'psychology/weekly?'+tz+q)
 }
 for(const f of pages['/api/funded'].items||[])list.push('funded/'+f.profile_id+'/payouts','funded/'+f.profile_id+'/snapshots')
 for(const r of (pages['/api/reports'].reports||[]).slice(0,30))list.push('reports/'+r.id)
 for(let i=0;i<list.length;i+=3){
  if(ticket!==revision||offline)return
  await Promise.all(list.slice(i,i+3).map(path=>grab('/api/'+path,path.startsWith('stats/dashboard'))))
 }
 const copy={time:Date.now(),pages,items},iv=crypto.getRandomValues(new Uint8Array(12))
 const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},await secret,new TextEncoder().encode(JSON.stringify(copy)))
 if(ticket!==revision||offline)return
 await slot('put',{iv,body});if(ticket===revision)saved=copy
 }catch(e){failure='Save failed · Retry'}
 finally{working=false;label();if(ticket!==revision&&onlineAuth&&!offline)setTimeout(syncCopy,300)}
}
const dataResponse=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}})
function cached(u,method){
 const path=u.pathname,key=path+u.search,p=u.searchParams
 if(method!=='GET')return dataResponse({detail:'Offline copy is read-only. Reconnect to Windows to make changes.'},409)
 if(!saved)return dataResponse({detail:'Open the Windows journal and connect once to save a copy.'},503)
 if(path==='/api/trades'){
 let rows=saved.items.filter(t=>['account_id','symbol','status','strategy','direction'].every(k=>!p.get(k)||String(t[k])===p.get(k)))
 if(p.get('q'))rows=rows.filter(t=>[t.symbol,t.notes,t.strategy,t.account_name].join(' ').toLowerCase().includes(p.get('q').toLowerCase()))
 if(p.get('date_from'))rows=rows.filter(t=>Date.parse(t.entry_time)>=Date.parse(p.get('date_from')))
 if(p.get('date_to'))rows=rows.filter(t=>Date.parse(t.entry_time)<=Date.parse(p.get('date_to')))
 const k=p.get('sort')||'entry_time',order=p.get('order')==='asc'?1:-1
 rows.sort((a,b)=>a[k]==null?1:b[k]==null?-1:a[k]===b[k]?0:order*(a[k]>b[k]?1:-1))
 const offset=+p.get('offset')||0,limit=+p.get('limit')||50
 return dataResponse({items:rows.slice(offset,offset+limit),total:rows.length,net_pl_total:Math.round(rows.reduce((v,t)=>v+(t.net_pl||0),0)*100)/100})
 }
 if(/^\/api\/trades\/\d+$/.test(path)){
 const trade=saved.items.find(t=>String(t.id)===path.split('/').pop())
 if(trade)return dataResponse(trade)
 }
 const value=saved.pages[key]
 if(value!==undefined){
 if(path==='/api/mt5/live'||path==='/api/mt5/status')return dataResponse({...value,connected:false})
 return dataResponse(value)
 }
 return dataResponse({detail:'This view needs the desktop connection. The saved journal is available offline.'},409)
}
async function probe(){
 try{const r=await original('/api/pair-check',{cache:'no-store',signal:AbortSignal.timeout(4000)});return r.ok&&(await r.json()).connected===true}catch{return false}
}
const ready=Promise.all([restore(),probe()]).then(([,ok])=>{offline=!ok;label()})
async function retry(){
 if(checking||document.hidden)return
 checking=true
 try{if(await probe()){if(offline)location.reload();else await syncCopy()}else{offline=true;label()}}finally{checking=false}
}
setInterval(()=>{if(offline)retry()},15000)
setInterval(()=>{if(!offline)syncCopy()},60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)retry()})
let defer
window.fetch=async(input,options)=>{
 const r=new Request(input,options),u=new URL(r.url)
 if(u.origin!==location.origin||!u.pathname.startsWith('/api/'))return original(r)
 await ready
 if(offline)return cached(u,r.method)
 let dest=r.url
 if(r.method!=='GET'){
  const id=api.queue(u.pathname+u.search,r.method,r.headers.get('content-type')||'',await encode(await r.blob()))
  if(!id)throw Error('Could not send this request.')
  dest='/tx/'+id
 }
 try{
 const res=await original(dest,{cache:'no-store',signal:r.signal})
 if(res.status===503||res.status===502){offline=true;label();return cached(u,r.method)}
 if(res.status===401)onlineAuth=false
 if(res.ok&&u.pathname==='/api/auth/state'){
 const state=await res.clone().json()
 onlineAuth=!state.enabled||state.authenticated
 if(onlineAuth)setTimeout(syncCopy,300)
 }
 if(res.ok&&r.method!=='GET'){
 revision++
 if(u.pathname==='/api/auth/logout'){onlineAuth=false;saved=null;await slot('clear');label()}
 else{clearTimeout(defer);defer=setTimeout(syncCopy,500)}
 }
 return res
 }catch(e){if(r.signal.aborted)throw e;offline=true;label();return cached(u,r.method)}
}
const save=async(url,name)=>{
 const r=await fetch(url);if(!r.ok)throw Error('File unavailable')
 await api.storeDocument(name||'Journal.csv',await encode(await r.blob()))
}
const blobs=new Map(),create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL)
URL.createObjectURL=b=>{const u=create(b);blobs.set(u,b);return u}
URL.revokeObjectURL=u=>{blobs.delete(u);revoke(u)}
const download=async a=>{const blob=blobs.get(a.href);if(blob)api.storeDocument(a.download||'Report.pdf',await encode(blob));else await save(a.href,a.download||'FX-Journal.csv')}
const originalClick=HTMLAnchorElement.prototype.click
HTMLAnchorElement.prototype.click=function(){if(this.download||this.href.startsWith('blob:'))download(this).catch(()=>alert('Use the PC to save this file.'));else originalClick.call(this)}
document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&(a.download||a.href.startsWith(location.origin+'/api/'))){e.preventDefault();download(a).catch(()=>alert('Use the PC to save this file.'))}},true)
window.journalBack=()=>{if(location.hash&&location.hash!=='#/'){location.hash='/'}else back();return true}
document.addEventListener('DOMContentLoaded',()=>{
 banner=document.createElement('div');banner.id='pcbar'
 const pair=document.createElement('button');pair.textContent='Desktop link';pair.onclick=back
 const reload=document.createElement('button');reload.textContent='Refresh ↻';reload.onclick=()=>{if(offline){retry();return}if(!document.querySelector('input:focus,textarea:focus')||confirm('Reload and discard unsaved changes?'))location.reload()}
 banner.append(pair,reload);document.body.prepend(banner);label()
})
})()
