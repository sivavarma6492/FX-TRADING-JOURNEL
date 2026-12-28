import type {DashboardData} from "../lib/api";
export type Daily=DashboardData["daily"][number];
export const localDay=(d:Date)=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
export function monthCells(year:number,month:number,daily:Daily[]){
 const first=new Date(year,month,1),offset=(first.getDay()+6)%7,days=new Date(year,month+1,0).getDate();
 const map=new Map(daily.map(d=>[d.date,d]));
 const cells:Array<{date:string;day:number;data:Daily|undefined}|null>=Array.from({length:offset},()=>null);
 for(let i=1;i<=days;i++){const date=localDay(new Date(year,month,i));cells.push({date,day:i,data:map.get(date)})}
 while(cells.length%7)cells.push(null);
 return cells
}
export function monthSummary(cells:ReturnType<typeof monthCells>){
 const d=cells.flatMap(c=>c?.data?[c.data]:[]);
 const trades=d.reduce((s,x)=>s+x.trades,0),wins=d.reduce((s,x)=>s+x.wins,0);
 return {net:d.reduce((s,x)=>s+x.pl,0),trades,wins,winRate:trades?wins/trades*100:null,active:d.filter(x=>x.trades>0).length,positive:d.filter(x=>x.pl>0).length,negative:d.filter(x=>x.pl<0).length,best:d.length?Math.max(...d.map(x=>x.pl)):null,worst:d.length?Math.min(...d.map(x=>x.pl)):null,hasData:d.length>0}
}
