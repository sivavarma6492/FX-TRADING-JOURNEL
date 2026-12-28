import {type ReactNode} from "react";
import {metricFor} from "../store/clayPalette";
import {usePremiumMotion} from "../hooks/usePremiumMotion";
import {KineticVisual,ChartMotion,visualFor,HudMetricStage,HudIndicator} from "./KineticVisual";
import type {LucideIcon} from "lucide-react";
import {Area,AreaChart,CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import "./reference-workspace.css";

export function RefPanel({title,icon:Icon,tone="purple",action,children,className=""}:{title:string;icon?:LucideIcon;tone?:string;action?:ReactNode;children:ReactNode;className?:string}){
 return <section className={"ref-panel "+className}><header className="ref-panel-head"><h2>{Icon&&<span className={"ref-icon "+tone}><Icon size={21}/></span>}{title}<HudIndicator kind={visualFor(title)}/></h2>{action}</header>{children}</section>
}
export function RefMetric({label,value,detail,icon:Icon,tone="purple",series}:{label:string;value:ReactNode;detail?:ReactNode;icon:LucideIcon;tone?:string;series?:number[]}){
 const motion=usePremiumMotion();
 return <article className={"ref-metric hud-metric "+tone} data-clay-metric={metricFor(label,tone)}><div className="hud-label ref-metric-title"><span className={"ref-icon "+tone}><Icon size={22}/></span>{label}</div><HudMetricStage kind={visualFor(label)}><strong className="hud-value">{value}</strong></HudMetricStage>{detail&&<small className="hud-detail">{detail}</small>}{series&&series.length>1&&<div className="ref-spark hud-spark" aria-label={label+" historical series"}><ResponsiveContainer width="100%" height="100%"><AreaChart data={series.map((v,i)=>({i,v}))}><Area dataKey="v" stroke="currentColor" fill="currentColor" fillOpacity={.14} strokeWidth={2} type="linear" isAnimationActive={motion} animationDuration={850} animationEasing="ease-out"/></AreaChart></ResponsiveContainer></div>}</article>
}
export function RefRing({value,label,note,tone="green"}:{value:number|null;label:ReactNode;note?:ReactNode;tone?:string}){
 return <div className="ref-ring-wrap"><div className={"ref-ring "+tone} style={{"--ring-pct":Math.max(0,Math.min(100,value??0))+"%"} as React.CSSProperties} aria-label={value===null?"No data":value+" percent"}><KineticVisual kind="orbit" className="kinetic-ring-overlay"/><div className="ref-ring-in"><strong>{value===null?"—":label}</strong>{value!==null&&<small>{note}</small>}</div></div></div>
}
export function RefBar({label,value,tone="green",detail}:{label:string;value:number|null;tone?:string;detail?:string}){
 return <div className="ref-bar-row"><span>{label}</span><div className={"ref-meter "+tone} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value===null?undefined:Math.max(0,Math.min(100,value))}><div style={{width:Math.max(0,Math.min(100,value??0))+"%"}}/></div><b>{value===null?"—":detail??Math.round(value)+"%"}</b></div>
}
export function RefChart({rows,lines,unit="",domain,precision=1,empty="No recorded data for this chart yet."}:{rows:Record<string,string|number|null>[];lines:{key:string;label:string;color:string}[];unit?:string;precision?:number;domain?:[number|string,number|string];empty?:string}){
 const motion=usePremiumMotion();
 const hasData=rows.some(r=>lines.some(l=>typeof r[l.key]==="number"));
 return <div className="ref-chart"><div className="ref-legend">{lines.map(l=><span key={l.key}><i style={{background:l.color}}/>{l.label}</span>)}</div>{hasData?<ChartMotion><ResponsiveContainer width="100%" height={165}><LineChart data={rows} margin={{top:7,right:8,left:-12,bottom:1}}><CartesianGrid stroke="var(--ref-border)" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="date" tick={{fontSize:10,fill:"var(--ref-muted)"}} tickLine={false} minTickGap={12}/><YAxis domain={domain??["auto","auto"]} tick={{fontSize:10,fill:"var(--ref-muted)"}} tickLine={false} tickFormatter={v=>v+unit}/><Tooltip contentStyle={{background:"var(--ref-surface)",color:"var(--ref-ink)",border:"1px solid var(--ref-border)",borderRadius:10}} formatter={(v:number,n:string)=>[Number(v).toFixed(precision)+unit,n]}/>{lines.map(l=><Line key={l.key} name={l.label} dataKey={l.key} type="linear" stroke={l.color} strokeWidth={2.5} dot={{r:2.8}} connectNulls={false} isAnimationActive={motion} animationDuration={850} animationEasing="ease-out"/>)}</LineChart></ResponsiveContainer></ChartMotion>:<p className="ref-empty">{empty}</p>}</div>
}
export const fmtPct=(n:number|null|undefined)=>n==null?"—":n.toLocaleString(undefined,{maximumFractionDigits:2})+"%";
export const fmtNumber=(n:number|null|undefined)=>n==null?"—":n.toLocaleString(undefined,{maximumFractionDigits:2});
export const fmtMoney=(n:number|null|undefined,currency:string|undefined)=>{if(n==null||!currency||!Number.isFinite(n))return "—";const code=currency.toUpperCase();if(!/^[A-Z]{3}$/.test(code))return fmtNumber(n)+" "+currency;try{return new Intl.NumberFormat(undefined,{style:"currency",currency:code,currencyDisplay:"code",maximumFractionDigits:2}).format(n)}catch{return fmtNumber(n)+" "+currency}};
export const dayLabel=(day:string)=>{const d=new Date(day.length===10?day+"T12:00:00":day);return Number.isFinite(d.getTime())?d.toLocaleDateString(undefined,{month:"short",day:"numeric"}):day};
