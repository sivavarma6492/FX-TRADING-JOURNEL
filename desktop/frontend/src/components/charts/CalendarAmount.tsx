/** A compact, signed calendar reading; full precision is in the day summary.
 *  Currency is identified in the month summary. No value is used for calculations. */
function concise(value:number, tight:boolean):string {
 const sign=value>0?"+":value<0?"−":"";
 const n=Math.abs(value);
 if(!Number.isFinite(n))return "—";
 const scales:[[number,string],[number,string],[number,string]]=[[1e9,"B"],[1e6,"M"],[1e3,"k"]];
 const scale=scales.find(([s])=>n>=s);
 if(scale)return sign+Number((n/scale[0]).toFixed(tight?0:1))+scale[1];
 if(n===0)return "0";
 if(n<.01)return sign+"<.01";
 if(tight)return sign+Number(n.toFixed(n<10?1:0));
 return sign+Number(n.toFixed(n<100?2:1));
}
export function CalendarAmount({value,desktop}:{value:number;desktop:string}){
 return <span className="calendar-reading"><span className="calendar-desktop-amount">{desktop}</span><span className="calendar-phone-amount">{concise(value,false)}</span><span className="calendar-tiny-amount">{concise(value,true)}</span></span>
}
