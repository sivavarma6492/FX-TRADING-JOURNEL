import {useEffect,useRef,isValidElement,type ReactNode,type CSSProperties} from "react";
import "./kinetic-motion.css";
export type KineticKind="constellation"|"stream"|"dial"|"orbit";
export function visualFor(label:string):KineticKind{
 return /win rate|win %|pass rate|accuracy/i.test(label)?"orbit":/risk|ratio|factor|drawdown|duration|loss limit/i.test(label)?"dial":/payout|reward|profit|p\/l|result|earn/i.test(label)?"stream":/trade|equity|balance|capital|allocation/i.test(label)?"constellation":"orbit";
}
// One observer for all mounted HUD visuals and chart effects. It pauses
// offscreen effects without polling or causing React re-renders.
let observer:IntersectionObserver|undefined;
function observeMotion(el:HTMLElement){
 if(typeof IntersectionObserver==="undefined")return ()=>{};
 if(!observer)observer=new IntersectionObserver(entries=>{for(const e of entries)(e.target as HTMLElement).dataset.offscreen=String(!e.isIntersecting)});
 observer.observe(el);
 return ()=>{observer?.unobserve(el);delete el.dataset.offscreen};
}
function useVisibleMotion<T extends HTMLElement>(){
 const ref=useRef<T>(null);
 useEffect(()=>{if(ref.current)return observeMotion(ref.current)},[]);
 return ref;
}
/** Decorative only: these elements never represent prices or computed data. */
export function KineticVisual({kind="orbit",className=""}:{kind?:KineticKind;className?:string}){
 const ref=useVisibleMotion<HTMLSpanElement>();
 return <span ref={ref} aria-hidden="true" className={"kinetic-visual kinetic-"+kind+" "+className}>
   <i className="kinetic-ring"/><i className="kinetic-a"/><i className="kinetic-b"/><i className="kinetic-c"/>
   {kind==="stream"&&Array.from({length:7},(_,i)=><i key={i} className="kinetic-particle" style={{left:12+i*12+"%",animationDelay:-i*.79+"s"}}/>)}
 </span>
}
/** The same instrument display used by Dashboard, Command Center and workspace cards.
 * Its decoration is independent of the number and never changes it. */
function readingText(node:ReactNode):string{
 if(typeof node==="string"||typeof node==="number")return String(node);
 if(Array.isArray(node))return node.map(readingText).join("");
 if(isValidElement<{children?:ReactNode}>(node))return readingText(node.props.children);
 return "";
}
export function HudMetricStage({children,kind,className=""}:{children:ReactNode;kind:KineticKind;className?:string}){
 const text=readingText(children);
 const longest=Math.max(1,...text.split(/\s+/).map(w=>w.length));
 return <div className={"hud-stage "+className} data-long-reading={text.length>=15||longest>=13} style={{"--hud-word-width":Math.max(5,longest*.68)} as CSSProperties}><KineticVisual kind={kind} className="hud-art"/><div className="hud-reading">{children}</div></div>;
}
/** Small decorative instrument for panel title areas; does not claim live data. */
export function HudIndicator({kind="orbit"}:{kind?:KineticKind}){
 return <KineticVisual kind={kind} className="hud-indicator"/>;
}
export function ChartMotion({children,kind="plot",className=""}:{children:ReactNode;kind?:"plot"|"donut";className?:string}){
 const ref=useVisibleMotion<HTMLDivElement>();
 return <div ref={ref} className={"kinetic-chart kinetic-chart-"+kind+" "+className}>{children}<span className="kinetic-chart-effect" aria-hidden="true"/></div>;
}
export function installMotionVisibility(){
 const update=()=>{document.documentElement.dataset.motionPaused=String(document.hidden)};
 update();document.addEventListener("visibilitychange",update);
}
