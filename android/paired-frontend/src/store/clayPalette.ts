/** Component colours are independent of wallpaper and global accent. */
export const CATEGORY_COLORS = {
 dashboard:["Dashboard","#9878d8"], command:["Command Center","#64b3cd"], terminal:["Trading Terminal","#65b8a1"],
 journal:["Trade Journal","#b28cdc"], "add-trade":["Add Trade","#8bbd86"], mt5:["MT5 Connection","#73a9dd"],
 tradelocker:["TradeLocker","#62b9ba"], matchtrader:["Match-Trader","#c49bde"], risk:["Risk Manager","#e48e9f"],
 funded:["Funded Account","#d5ad64"], achievements:["Payout & Achievements","#e7a96e"], analytics:["Analytics","#75a9d0"],
 psychology:["Trading Psychology","#d996c3"], ai:["AI Trading Analyst","#b19ade"], reports:["Reports","#8eb9a0"],
 wallet:["Wallet","#79bda7"], accounts:["Trading Accounts","#87a6d9"], review:["Trade Review","#c898da"], strategies:["Strategy Playbook","#9baed2"], calendar:["Trading Calendar","#d3b37c"], news:["Forex Factory News","#dbb36b"], backup:["Backup and Restore","#99b8c3"],
 appearance:["Appearance","#a28bd4"], settings:["Settings","#a0a9c7"]
} as const;
export const METRIC_COLORS = {
 balance:["Balance","#b38bdc"], equity:["Equity","#e9a397"], pnl:["Profit / loss","#e8c178"], trades:["Trades / positions","#87b6df"],
 winrate:["Win rate","#91c59e"], profitfactor:["Profit factor","#ba9cd9"], risk:["Risk / drawdown","#e4a0b7"],
 connection:["Connection","#82bcca"], account:["Account","#b3a2df"], payout:["Payouts","#e8b38b"], analysis:["Analytics / charts","#8ebbb9"]
} as const;
export type ColorOverrides=Record<string,string>;
export function categoryFor(path:string){const key=path.split("/")[1]||"dashboard";return key in CATEGORY_COLORS?key:"dashboard";}
export function metricFor(label:string,tone?:string){
 const s=label.toLowerCase();
 if(/drawdown|risk|losing trade|loss limit|consecutive|exposure|stop loss/.test(s))return "risk";
 if(/equity|margin/.test(s))return "equity";
 if(/win rate|winning trade|win %|pass rate|accuracy/.test(s))return "winrate";
 if(/profit factor|reward.risk|expectancy/.test(s))return "profitfactor";
 if(/balance|capital|allocation/.test(s))return "balance";
 if(/payout|reward|certificate/.test(s))return "payout";
 if(/connect|sync|ping/.test(s))return "connection";
 if(/account|broker/.test(s))return "account";
 if(/trade|position|order|count/.test(s)&&!/p\/l|profit|loss/.test(s))return "trades";
 if(/p\/l|p&l|profit|loss|earn|return/.test(s))return "pnl";
 return ({green:"winrate",blue:"trades",purple:"profitfactor",amber:"payout",rose:"risk",cyan:"connection"} as Record<string,string>)[tone||""]||"analysis";
}
export function safeColors(value:unknown,keys:object):ColorOverrides {
 const out:ColorOverrides={};
 if(value&&typeof value==="object")for(const k of Object.keys(keys)){const c=(value as ColorOverrides)[k];if(typeof c==="string"&&/^#[0-9a-fA-F]{6}$/.test(c))out[k]=c;}
 return out;
}
export function applyClayPalette(root:HTMLElement,pages:ColorOverrides,metrics:ColorOverrides){
 const tokens=(kind:string,base:Record<string,readonly [string,string]>,overrides:ColorOverrides)=>{
 for(const [key,[,fallback]] of Object.entries(base)){
  const color=safeColors(overrides,base)[key]||fallback;
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const mix=(target:number[],a:number)=>"rgb("+rgb.map((n,i)=>Math.round(n*a+target[i]*(1-a))).join(" ")+")";
  root.style.setProperty("--clay-"+kind+"-"+key,color);
  root.style.setProperty("--clay-"+kind+"-"+key+"-rgb",rgb.join(" "));
  root.style.setProperty("--clay-"+kind+"-"+key+"-fill",mix([255,249,242],.37));
  root.style.setProperty("--clay-"+kind+"-"+key+"-low",mix([255,251,247],.13));
  root.style.setProperty("--clay-"+kind+"-"+key+"-ink",mix([33,25,51],.37));
 }};
 tokens("page",CATEGORY_COLORS,pages);tokens("metric",METRIC_COLORS,metrics);
}
