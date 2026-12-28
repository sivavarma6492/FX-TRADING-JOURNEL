// Self-contained PAPER simulator. No broker requests or real journal writes.
export const PLATFORMS = ["MT5", "Match-Trader", "TradeLocker"] as const;
export type Platform = typeof PLATFORMS[number];
export const INSTRUMENTS = {
  XAUUSD: {label:"Gold",base:2400, digits:2, spread:0.30,contract:100,move:0.70},
  EURUSD: {label:"Euro / US dollar",base:1.085, digits:5, spread:0.00012,contract:100000,move:0.00028},
  GBPUSD: {label:"Pound / US dollar",base:1.270, digits:5, spread:0.00016,contract:100000,move:0.00032},
  BTCUSD: {label:"Bitcoin",base:62000, digits:2, spread:12,contract:1,move:24},
  US100: {label:"Nasdaq 100 practice",base:18500, digits:2, spread:1.5,contract:1,move:8},
} as const;
export type SymbolName = keyof typeof INSTRUMENTS;
export const SYMBOLS = Object.keys(INSTRUMENTS) as SymbolName[];
export type Side = "BUY" | "SELL";
export type OrderType = "Market" | "Limit" | "Stop";
export type Ticket = {symbol:SymbolName;side:Side;type:OrderType;lots:number;price:number|null;sl:number;tp:number|null};
export type Position = {id:string;symbol:SymbolName;side:Side;lots:number;entry:number;sl:number;tp:number|null;opened:string};
export type Pending = Ticket & {id:string;created:string};
export type Closed = Position & {exit:number;closed:string;pnl:number;reason:string};
export type Book = {balance:number;positions:Position[];pending:Pending[];closed:Closed[];limits:{daily:number;perTrade:number;maxOpen:number};events:string[]};
export type PaperState = {schema:1;revision:number;seed:number;step:number;quotes:Record<SymbolName,number[]>;books:Record<Platform,Book>};

export const INITIAL_BALANCE=10000;
const MAX_HISTORY=1500;
export const round = (v:number,digits=2)=> Number(v.toFixed(digits));
const quoteRound=(s:SymbolName,v:number)=>round(v,INSTRUMENTS[s].digits);
const assert=(cond:unknown,msg:string)=>{if(!cond)throw new Error(msg)};
const finite=(v:number)=>Number.isFinite(v);
function noise(seed:number){const next=(Math.imul(seed,1664525)+1013904223)>>>0;return [next,next/4294967296] as const}
const emptyBook=():Book=>({balance:INITIAL_BALANCE,positions:[],pending:[],closed:[],limits:{daily:500,perTrade:200,maxOpen:5},events:[]});
export function initialState(seed=24332711):PaperState{
 const s:PaperState={schema:1,revision:0,seed,step:0,quotes:Object.fromEntries(SYMBOLS.map(k=>[k,[INSTRUMENTS[k].base]])) as PaperState["quotes"],books:Object.fromEntries(PLATFORMS.map(p=>[p,emptyBook()])) as PaperState["books"]};
 for(let i=0;i<1439;i++)nextQuotes(s);
 return s;
}
export function validState(value:unknown):value is PaperState {
 if(!value || typeof value!=="object")return false;
 const s=value as PaperState;
 return s.schema===1&&Number.isSafeInteger(s.revision)&&s.revision>=0&&Number.isSafeInteger(s.seed)&&Number.isSafeInteger(s.step)&&
 SYMBOLS.every(k=>Array.isArray(s.quotes?.[k])&&s.quotes[k].length>0&&s.quotes[k].length<=1440&&s.quotes[k].every(v=>finite(v)&&v>0))&&
 PLATFORMS.every(p=>{const b=s.books?.[p];return b&&finite(b.balance)&&Array.isArray(b.positions)&&Array.isArray(b.pending)&&Array.isArray(b.closed)&&Array.isArray(b.events)&&b.limits&&finite(b.limits.daily)&&finite(b.limits.perTrade)&&finite(b.limits.maxOpen)});
}
const clone=(s:PaperState):PaperState=>JSON.parse(JSON.stringify(s));
function nextQuotes(s:PaperState){
 s.step++;
 for(const k of SYMBOLS){const m=INSTRUMENTS[k], values=s.quotes[k];const [next,u]=noise(s.seed);s.seed=next;
  const last=values[values.length-1]; const drift=Math.sin(s.step/19)*0.18;
  values.push(quoteRound(k,Math.max(m.base*0.2,last+(2*u-1+drift)*m.move)));
  if(values.length>1440)values.shift();
 }
}
export function quote(s:PaperState,k:SymbolName){const v=s.quotes[k][s.quotes[k].length-1];const spread=INSTRUMENTS[k].spread;return {mid:v,bid:quoteRound(k,v-spread/2),ask:quoteRound(k,v+spread/2)}}
export const entryPrice=(s:PaperState,k:SymbolName,side:Side)=>side==="BUY"?quote(s,k).ask:quote(s,k).bid;
export const exitPrice=(s:PaperState,k:SymbolName,side:Side)=>side==="BUY"?quote(s,k).bid:quote(s,k).ask;
export const pnlFor=(p:Position,price:number)=>round((p.side==="BUY"?1:-1)*(price-p.entry)*INSTRUMENTS[p.symbol].contract*p.lots);
export const marginFor=(k:SymbolName,px:number,lots:number)=>round(INSTRUMENTS[k].contract*px*lots/30);
export function metrics(s:PaperState,platform:Platform,now=new Date().toISOString()){
 const b=s.books[platform],floating=round(b.positions.reduce((n,p)=>n+pnlFor(p,exitPrice(s,p.symbol,p.side)),0));
 const margin=round(b.positions.reduce((n,p)=>n+marginFor(p.symbol,p.entry,p.lots),0));
 const day=round(b.closed.filter(p=>p.closed.slice(0,10)===now.slice(0,10)).reduce((n,p)=>n+p.pnl,0)+floating);
 return {balance:b.balance,floating,equity:round(b.balance+floating),margin,free:round(b.balance+floating-margin),day,blocked:day<=-b.limits.daily};
}
export function validateLevels(side:Side,reference:number,sl:number,tp:number|null){
 assert(finite(sl)&&sl>0,"A positive stop-loss is required in practice mode.");
 assert(side==="BUY"?sl<reference:sl>reference,"Stop-loss must be on the loss side of the entry.");
 if(tp!==null){assert(finite(tp)&&tp>0,"Take-profit must be positive.");assert(side==="BUY"?tp>reference:tp<reference,"Take-profit must be on the profit side of the entry.")}
}
export function estimate(s:PaperState,t:Ticket){
 const px=t.type==="Market"?entryPrice(s,t.symbol,t.side):Number(t.price);
 return {px,risk:round(Math.abs(px-t.sl)*INSTRUMENTS[t.symbol].contract*t.lots),margin:marginFor(t.symbol,px,t.lots)};
}
export function checkTicket(s:PaperState,platform:Platform,t:Ticket,now:string,fill=false){
 assert(SYMBOLS.includes(t.symbol)&&["BUY","SELL"].includes(t.side)&&["Market","Limit","Stop"].includes(t.type),"Invalid ticket.");
 assert(finite(t.lots)&&t.lots>=.01&&t.lots<=10&&Math.abs(t.lots*100-Math.round(t.lots*100))<0.000001,"Enter 0.01–10.00 lots in increments of 0.01.");
 const b=s.books[platform],m=metrics(s,platform,now);
 assert(!m.blocked,"Daily paper loss limit reached. New entries are blocked until the limit or day changes.");
 assert(b.positions.length+(fill?0:b.pending.length)<b.limits.maxOpen,"Maximum open and pending orders reached.");
 assert(b.closed.length+b.positions.length+b.pending.length<MAX_HISTORY,"Practice ledger is full; export your history and use another practice account.");
 const e=estimate(s,t),market=entryPrice(s,t.symbol,t.side);
 assert(finite(e.px)&&e.px>0,"Enter a valid order price.");
 if(t.type!=="Market"){
  const below=t.side==="BUY"?t.type==="Limit":t.type==="Stop";
  assert(below?e.px<market:e.px>market, "Pending price is on the wrong side of the current quote.");
 }
 validateLevels(t.side,e.px,t.sl,t.tp);
 assert(e.risk<=b.limits.perTrade,"Estimated stop-loss risk exceeds the configured practice limit.");
 assert(e.margin<=m.free,"Insufficient simulated free margin.");
 return e;
}
function event(b:Book,m:string){b.events=[m,...b.events].slice(0,30)}
function open(s:PaperState,p:Platform,t:Ticket,id:string,now:string){
 const e=checkTicket(s,p,{...t,type:"Market"},now,true);
 s.books[p].positions.push({id,symbol:t.symbol,side:t.side,lots:t.lots,entry:e.px,sl:t.sl,tp:t.tp,opened:now});
 event(s.books[p],t.side+" "+t.symbol+" filled at "+e.px.toFixed(INSTRUMENTS[t.symbol].digits));
}
function close(s:PaperState,platform:Platform,id:string,reason:string,now:string){
 const b=s.books[platform],p=b.positions.find(x=>x.id===id);assert(p,"Position no longer exists.");
 const pos=p!,price=exitPrice(s,pos.symbol,pos.side),pnl=pnlFor(pos,price);
 b.positions=b.positions.filter(x=>x.id!==id);b.closed.unshift({...pos,exit:price,closed:now,pnl,reason});b.balance=round(b.balance+pnl);
 event(b,pos.symbol+" "+reason+" · P/L "+pnl.toFixed(2)+" USD");
}
export function place(s:PaperState,p:Platform,t:Ticket,now:string):PaperState{
 const n=clone(s); checkTicket(n,p,t,now);const id="P"+(s.revision+1)+"-"+s.step;
 if(t.type==="Market")open(n,p,t,id,now);
 else {n.books[p].pending.push({...t,id,created:now});event(n.books[p],t.symbol+" "+t.type+" order queued");}
 return n;
}
export function closePosition(s:PaperState,p:Platform,id:string,now:string){const n=clone(s);close(n,p,id,"Manual close",now);return n}
export function cancelOrder(s:PaperState,p:Platform,id:string){const n=clone(s),b=n.books[p];assert(b.pending.some(x=>x.id===id),"Order no longer exists.");b.pending=b.pending.filter(x=>x.id!==id);event(b,"Pending order cancelled");return n}
export function modifyPosition(s:PaperState,p:Platform,id:string,sl:number,tp:number|null){
 const n=clone(s),b=n.books[p],pos=b.positions.find(x=>x.id===id);assert(pos,"Position no longer exists.");
 const q=pos!;validateLevels(q.side,exitPrice(n,q.symbol,q.side),sl,tp);
 const risk=Math.max(0,(q.side==="BUY"?q.entry-sl:sl-q.entry)*INSTRUMENTS[q.symbol].contract*q.lots);
 assert(round(risk)<=b.limits.perTrade,"Updated loss risk exceeds the configured practice limit.");q.sl=sl;q.tp=tp;event(b,q.symbol+" stop / target updated");return n;
}
export function setLimits(s:PaperState,p:Platform,limits:Book["limits"]){
 assert(finite(limits.daily)&&limits.daily>=1&&limits.daily<=INITIAL_BALANCE,"Daily loss limit must be $1–$10,000.");
 assert(finite(limits.perTrade)&&limits.perTrade>=1&&limits.perTrade<=INITIAL_BALANCE,"Order risk limit must be $1–$10,000.");
 assert(Number.isInteger(limits.maxOpen)&&limits.maxOpen>=1&&limits.maxOpen<=25,"Enter 1–25 maximum positions and pending.");
 const n=clone(s);n.books[p].limits=limits;event(n.books[p],"Practice risk limits updated");return n;
}
export function tick(s:PaperState,now:string):PaperState {
 const n=clone(s); nextQuotes(n);
 for(const p of PLATFORMS){const b=n.books[p];
  for(const pos of [...b.positions]){const px=exitPrice(n,pos.symbol,pos.side);
   if(pos.side==="BUY"?px<=pos.sl:px>=pos.sl)close(n,p,pos.id,"Stop-loss",now);
   else if(pos.tp!==null&&(pos.side==="BUY"?px>=pos.tp:px<=pos.tp))close(n,p,pos.id,"Take-profit",now);
  }
  for(const order of [...b.pending]){const px=entryPrice(n,order.symbol,order.side),target=order.price!;
   const below=order.side==="BUY"?order.type==="Limit":order.type==="Stop";
   if(below?px>target:px<target)continue;
   b.pending=b.pending.filter(x=>x.id!==order.id);
   try {open(n,p,order,order.id,now)} catch(e){event(b,order.symbol+" pending cancelled: "+(e instanceof Error?e.message:"risk check rejected"))}
  }
 }
 return n;
}
export function nextRevision(s:PaperState,previous:PaperState){return {...s,revision:previous.revision+1}}
