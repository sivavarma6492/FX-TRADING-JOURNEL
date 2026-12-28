"use strict";
const $=id=>document.getElementById(id),api=window.JournalFiles;
let accounts=[],selected='',busy=false,shown=30,activeRequest=null;
const money=n=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(n);
const date=t=>new Date(t).toLocaleString();
const node=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n};
function call(data){
 if(busy)return;busy=true;for(const id of ['refresh','add','submit','forget'])$(id).disabled=true;
 $('status').textContent=data.action==='status'?'Loading saved accounts…':'Contacting Match-Trader…';
 activeRequest=crypto.randomUUID();api.matchRequest(activeRequest,JSON.stringify(data));
}
window.matchResult=(id,result)=>{
 if(id!==activeRequest)return;busy=false;for(const k of ['refresh','add','submit','forget'])$(k).disabled=false;
 if(result.error){$('status').textContent=result.error;return}
 accounts=result.accounts||[];$('status').textContent='';$('formbox').hidden=accounts.length>0;
 if(!accounts.some(a=>a.id===selected))selected=accounts[accounts.length-1]?.id||'';
 render();
};
function render(){
 const a=accounts.find(a=>a.id===selected);$('account').replaceChildren();
 for(const acc of accounts){const op=node('option',acc.broker+' · '+acc.login);op.value=acc.id;$('account').append(op)}
 $('account').value=selected;$('account').hidden=!accounts.length;$('empty').hidden=!!a;
 $('controls').hidden=$('positions').hidden=$('history').hidden=!a;if(!a)return;
 $('last').textContent='Saved · '+date(a.at);$('range').textContent=a.days+'-day history · '+a.accountType;
 const rows=a.closed||[],net=rows.reduce((s,r)=>s+r.net,0),wins=rows.filter(r=>r.net>0).length;
 $('metrics').replaceChildren();
 for(const [label,v,cls] of [['Balance',money(a.summary.balance),''],['Equity',money(a.summary.equity),''],['Floating P/L',money(a.summary.profit),a.summary.profit>=0?'pos':'neg'],['Net P/L',money(net),net>=0?'pos':'neg'],['Win rate',rows.length?(wins/rows.length*100).toFixed(1)+'%':'—',''],['Open trades',String(a.positions.length),'']]){
  const card=node('div','','metric');card.append(node('small',label),node('strong',v,cls));$('metrics').append(card)
 }
 function trades(container,items,closed){
  container.replaceChildren();if(!items.length){container.append(node('p','No positions in this reading.','muted'));return}
  for(const p of items){const row=node('div','','trade'),left=node('div','');left.append(node('b',p.symbol),node('small',p.side+' · '+p.volume+' lots'),node('small',date(closed?p.closeTime:p.openTime)));row.append(left,node('span',money(p.net),p.net>=0?'pos':'neg'));container.append(row)}
 }
 trades($('open'),a.positions,false);trades($('closed'),rows.slice(0,shown),true);$('count').textContent=rows.length+' trades';$('more').hidden=shown>=rows.length;
}
$('account').onchange=()=>{selected=$('account').value;shown=30;render()};
$('add').onclick=()=>{$('formbox').hidden=!$('formbox').hidden};
$('connect').onsubmit=e=>{e.preventDefault();const token=$('token').value.trim();$('token').value='';call({action:'connect',token,days:Number($('days').value),readOnly:$('consent').checked})};
$('refresh').onclick=()=>{const a=accounts.find(a=>a.id===selected);if(a)call({action:'sync',id:a.id,days:a.days})};
$('forget').onclick=()=>{if(confirm('Remove the saved token and cached Match-Trader data from this phone? Desktop journal data is not affected.'))call({action:'forget',id:selected})};
$('more').onclick=()=>{shown+=30;render()};
$('back').onclick=()=>api.matchExit();
setInterval(()=>{if(!document.hidden&&selected&&!busy&&$('formbox').hidden)$('refresh').click()},120000);
call({action:'status'});
