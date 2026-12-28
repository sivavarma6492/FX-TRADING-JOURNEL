import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {themeStore} from "../../store/themeStore";
import {INSTRUMENTS,type SymbolName,type Position} from "./engine";

export default function Chart({prices,symbol,frame,positions,step}:{prices:number[];symbol:SymbolName;frame:number;positions:Position[];step:number}){
 const theme=useSyncExternalStore(themeStore.subscribe,themeStore.get).theme;
 const ref=useRef<HTMLCanvasElement>(null);
 const [pointer,setPointer]=useState<{x:number;y:number}|null>(null);
 useEffect(()=>{
  const el=ref.current;if(!el)return;
  const paint=()=>{
   const dpr=Math.min(window.devicePixelRatio||1,2),w=el.clientWidth,h=el.clientHeight||320;
   if(w<1)return;
   el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);
   const c=el.getContext("2d");if(!c)return;c.scale(dpr,dpr);
   const light=theme==="light",axis=light?"#4c5870":"#c1cadd",grid=light?"#8a93ab40":"#b9c4de25";
   const bars:{o:number;h:number;l:number;c:number;t:number}[]=[];
   const start=step-prices.length+1;
   for(let i=0;i<prices.length;i++){const val=prices[i],t=start+i,bucket=Math.floor(t/frame)*frame;const last=bars[bars.length-1];
    if(last&&last.t===bucket){last.h=Math.max(last.h,val);last.l=Math.min(last.l,val);last.c=val;}
    else {const o=prices[Math.max(i-1,0)];bars.push({o,h:Math.max(o,val),l:Math.min(o,val),c:val,t:bucket});}
   }
   const count=Math.max(18,Math.floor((w-66)/7)),visible=bars.slice(-count),left=12,right=w-70,top=18,bottom=h-27;
   if(right<=left||!visible.length)return;
   const min=Math.min(...visible.map(b=>b.l)),max=Math.max(...visible.map(b=>b.h)),pad=Math.max((max-min)*.12,INSTRUMENTS[symbol].move);
   const lo=min-pad,hi=max+pad,y=(v:number)=>top+(hi-v)/(hi-lo)*(bottom-top);
   const dx=(right-left)/visible.length,x=(i:number)=>left+(i+.5)*dx;
   c.fillStyle=light?"rgba(255,255,255,.26)":"rgba(27,34,53,.25)";c.fillRect(0,0,w,h);c.font="11px system-ui";c.textBaseline="middle";
   for(let j=0;j<=5;j++){const yy=top+(bottom-top)*j/5;c.strokeStyle=grid;c.beginPath();c.moveTo(left,yy);c.lineTo(right,yy);c.stroke();c.fillStyle=axis;c.fillText((hi-(hi-lo)*j/5).toFixed(INSTRUMENTS[symbol].digits),right+7,yy);}
   const labelEvery=Math.max(1,Math.ceil(visible.length/5));
   visible.forEach((bar,i)=>{
    const xx=x(i),up=bar.c>=bar.o,col=up?(light?"#078b74":"#64ddb5"):(light?"#c74a6a":"#f895a9");c.strokeStyle=col;c.fillStyle=col;c.beginPath();c.moveTo(xx,y(bar.h));c.lineTo(xx,y(bar.l));c.stroke();
    const bh=Math.max(1.5,Math.abs(y(bar.o)-y(bar.c)));c.fillRect(xx-Math.min(9,dx*.65)/2,Math.min(y(bar.o),y(bar.c)),Math.min(9,dx*.65),bh);
    if(i%labelEvery===0){c.fillStyle=axis;const n=((bar.t%1440)+1440)%1440;c.fillText(String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0"),Math.max(left,xx-13),h-12);}
   });
   const marker=(v:number,col:string,label:string)=>{
    if(v<lo||v>hi)return;const yy=y(v);c.strokeStyle=col;c.setLineDash([4,4]);c.beginPath();c.moveTo(left,yy);c.lineTo(right,yy);c.stroke();c.setLineDash([]);c.fillStyle=col;c.fillText(label,left+3,yy-8);
   };
   for(const pos of positions.filter(p=>p.symbol===symbol).slice(0,5)){marker(pos.entry,"#98aaff",pos.side+" entry");marker(pos.sl,"#f49e6d","SL");if(pos.tp!==null)marker(pos.tp,"#48dab2","TP");}
   const last=visible[visible.length-1].c;marker(last,light?"#7052c9":"#bca7ff","");c.fillStyle=light?"#7659cb":"#5e4ca4";c.fillRect(right,y(last)-10,w-right,20);c.fillStyle="#e7f2ff";c.fillText(last.toFixed(INSTRUMENTS[symbol].digits),right+4,y(last));
   if(pointer&&pointer.x>=left&&pointer.x<=right&&pointer.y>=top&&pointer.y<=bottom){c.strokeStyle="#718199";c.setLineDash([3,3]);c.beginPath();c.moveTo(pointer.x,top);c.lineTo(pointer.x,bottom);c.moveTo(left,pointer.y);c.lineTo(right,pointer.y);c.stroke();c.setLineDash([]);const i=Math.min(visible.length-1,Math.max(0,Math.floor((pointer.x-left)/dx))),b=visible[i];c.fillStyle=light?"#f3edf9":"#333d55";c.fillRect(12,2,Math.min(w-80,250),19);c.fillStyle=light?"#282941":"#e5ebfc";c.fillText("O "+b.o.toFixed(INSTRUMENTS[symbol].digits)+"  C "+b.c.toFixed(INSTRUMENTS[symbol].digits),18,12);}
  };
  paint();const observer=new ResizeObserver(paint);observer.observe(el);return()=>observer.disconnect();
 },[prices,symbol,frame,positions,step,pointer,theme]);
 return <canvas ref={ref} className="pt-canvas" aria-label={symbol+" simulated candlestick chart"} role="img" onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setPointer({x:e.clientX-r.left,y:e.clientY-r.top})}} onPointerLeave={()=>setPointer(null)}/>;
}
