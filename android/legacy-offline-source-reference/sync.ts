export function completed(deals,positions,name,local){
 const groups=new Map(),seen=new Set(),open=new Set(positions.map(p=>String(p.id)))
 let skipped=0
 for(const d of deals){
 if(!['DEAL_TYPE_BUY','DEAL_TYPE_SELL'].includes(d.type)||seen.has(String(d.id)))continue
 if(!d.id||!d.positionId){skipped++;continue}
 seen.add(String(d.id))
 const key=String(d.positionId)
 if(!groups.has(key))groups.set(key,[])
 groups.get(key).push(d)
 }
 const items=[]
 for(const [key,arr] of groups){
 if(open.has(key))continue
 arr.sort((a,b)=>Date.parse(a.time)-Date.parse(b.time))
 const ins=arr.filter(d=>d.entryType==='DEAL_ENTRY_IN'),outs=arr.filter(d=>['DEAL_ENTRY_OUT','DEAL_ENTRY_OUT_BY'].includes(d.entryType))
 const total=(a,f)=>a.reduce((s,d)=>s+f(d),0)
 const volume=a=>total(a,d=>+d.volume),lots=volume(ins)
 if(!ins.length||!outs.length||arr.length!==ins.length+outs.length||arr[0]!==ins[0]||!lots||Math.abs(lots-volume(outs))>1e-7||arr.some(d=>!d.symbol||d.symbol!==ins[0].symbol||!Number.isFinite(Date.parse(d.time))||!(d.volume>0)||!(d.price>0))||ins.some(d=>d.type!==ins[0].type)||outs.some(d=>d.type===ins[0].type||!Number.isFinite(d.profit))){skipped++;continue}
 const created=Date.parse(outs[outs.length-1].time),avg=a=>Number((total(a,d=>d.volume*d.price)/volume(a)).toFixed(9))
 const pnl=Number(total(arr,d=>Number(d.profit??0)+Number(d.swap??0)+Number(d.commission??0)+Number(d.fee??0)).toFixed(2))
 if(!Number.isFinite(pnl)){skipped++;continue}
 items.push({id:'cloud:'+name+':'+key,account:name,symbol:ins[0].symbol,side:ins[0].type.slice(10),date:local(new Date(created)),created,entry:avg(ins),exit:avg(outs),pnl,lots:Number(lots.toFixed(8)),open:false,source:'MetaApi',strategy:'',notes:''})
 }
 return {items,skipped}
}
