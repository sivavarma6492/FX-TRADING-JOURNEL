import {Children,isValidElement,useState,type ReactNode} from "react";
import {themeStore} from "../store/themeStore";
import {useSyncExternalStore} from "react";
import {ArrowUp,ArrowDown,Settings2} from "lucide-react";
type Pref={order:string[];hidden:string[]};
export default function DashboardCards({id,className,children}:{id:string;className:string;children:ReactNode}){
 const a=useSyncExternalStore(themeStore.subscribe,themeStore.get);
 const items=Children.toArray(children).filter(isValidElement).map(el=>({key:String((el.props as {title?:string;label?:string}).label??(el.props as {title?:string}).title??el.key),el}));
 const [prefs,setPrefs]=useState<Pref>(()=>{try{const p=JSON.parse(localStorage.getItem("fxj.dashboard."+id)||"{}");return {order:Array.isArray(p.order)?p.order:[],hidden:Array.isArray(p.hidden)?p.hidden:[]}}catch{return {order:[],hidden:[]}}});
 const [edit,setEdit]=useState(false);
 const order=[...prefs.order.filter(k=>items.some(i=>i.key===k)),...items.map(x=>x.key).filter(k=>!prefs.order.includes(k))];
 function store(p:Pref){setPrefs(p);try{localStorage.setItem("fxj.dashboard."+id,JSON.stringify(p))}catch{}}
 function move(i:number,d:number){const next=[...order];[next[i],next[i+d]]=[next[i+d],next[i]];store({...prefs,order:next})}
 // Other themes retain the previous card arrangement.
 const pro=["premium","pro-light","pro-dark"].includes(a.skin);
 return <>{pro&&<div className="pro-tools mb-2"><button className="pro-btn" onClick={()=>setEdit(!edit)} aria-expanded={edit}><Settings2 size={15}/> {id==="charts"?"Chart layout":id==="summary"?"Performance cards":"Account metrics"}</button>{edit&&<button className="pro-btn" onClick={()=>store({order:[],hidden:[]})}>Restore defaults</button>}</div>}{pro&&edit&&<div className="glass p-3 mb-3 pro-form">{order.map((k,i)=><div className="pro-spread" key={k}><label><input type="checkbox" checked={!prefs.hidden.includes(k)} onChange={e=>store({...prefs,hidden:e.target.checked?prefs.hidden.filter(v=>v!==k):[...prefs.hidden,k]})}/> {k}</label><div className="pro-tools"><button className="pro-btn" aria-label={"Move "+k+" up"} disabled={i===0} onClick={()=>move(i,-1)}><ArrowUp size={15}/></button><button className="pro-btn" aria-label={"Move "+k+" down"} disabled={i===order.length-1} onClick={()=>move(i,1)}><ArrowDown size={15}/></button></div></div>)}</div>}<div className={className}>{pro?order.filter(k=>!prefs.hidden.includes(k)).map(k=>items.find(i=>i.key===k)?.el):children}</div></>
}
