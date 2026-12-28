const el=id=>document.getElementById(id),api=window.JournalFiles
const start=()=>location.replace('/desktop/index.html')
function render(){
 const active=api.paired()
 const reverse=active&&api.savedHost()==='receive'
 el('classic').hidden=reverse
 el('receive').hidden=active
 if(reverse)el('addr').textContent=api.receivePC()
 el('resume').hidden=el('leave').hidden=!active
 el('link').hidden=active;el('change').hidden=!active;if(active)el('change').elements.address.value=api.savedHost()
}
el('resume').onclick=start
el('leave').onclick=()=>{if(!confirm('Erase the offline desktop copy and saved pairing from this phone? Your Windows data and previous phone journal stay intact.'))return;api.leave();indexedDB.deleteDatabase('desktop52');location.reload()}
el('change').onsubmit=e=>{e.preventDefault();el('error').textContent='Checking address…';api.updateAddress(e.target.elements.address.value.trim())}
el('old').onclick=()=>location.replace('/index.html')
el('check').onclick=()=>{
 const host=el('link').elements.host.value.trim()
 if(!host){el('probe').textContent='Enter the PC address first.';return}
 el('error').textContent='';el('probe').textContent='Checking the PC…'
 el('check').disabled=el('join').disabled=true
 api.checkDesktop(host)
}
window.onPair=msg=>{
 if(el('check').disabled){
  el('probe').style.color=msg.startsWith('Ready')?'#086949':'#a21b39'
  el('probe').textContent=msg;el('check').disabled=el('join').disabled=false;return
 }
 el('join').disabled=false;el('join').textContent='Open shared journal'
 el('error').textContent=msg
}
el('link').onsubmit=e=>{
 e.preventDefault()
 const f=new FormData(e.target),host=f.get('host').trim(),key=f.get('key').toUpperCase().replace(/[\s-]/g,'')
 if(!/^[A-Z2-7]{24}$/.test(key)){el('error').textContent='Enter all six groups of the code.';return}
 el('error').textContent='';el('join').disabled=true;el('join').textContent='Connecting…';el('probe').textContent='';api.pair(host,key)
}
render()

el('receive').onclick=()=>{
 const text=api.receivePC()
 el('addr').textContent=text
 if(text.startsWith('Phone address')){
  el('receive').hidden=el('classic').hidden=el('old').hidden=true
  el('cancel').hidden=el('secret').hidden=false
 }
}
el('cancel').onclick=()=>{api.cancelReceive();location.reload()}

el('match').onclick=()=>api.openMatch()

