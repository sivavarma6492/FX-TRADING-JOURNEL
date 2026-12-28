import {ArrowUpRight,ArrowDownRight,ArrowLeftRight} from "lucide-react";
import {KineticVisual} from "../../components/KineticVisual";
import {fmtMoney,fmtPct} from "../../components/ReferenceWidgets";
import type {DeepBucket} from "../../lib/api";
import {directionalStats} from "./directionalStats";
import art from "./assets/directionArt";
type Side=NonNullable<ReturnType<typeof directionalStats>>["long"];
function Faction({side,kind,currency}:{side:Side|undefined;kind:"long"|"short";currency?:string}){
 const isLong=kind==="long",Icon=isLong?ArrowUpRight:ArrowDownRight;
 return <div className={"bias-faction bias-"+kind}>
  <div className="bias-emblem"><KineticVisual kind="dial"/><span className="bias-animal" aria-hidden="true" style={{backgroundImage:`url(${art})`}}/><span className="bias-share">{fmtPct(side?.share)}</span></div>
  <div className="bias-label"><b>{isLong?"BULL":"BEAR"}</b><small>{isLong?"Long · Buy":"Short · Sell"}</small></div>
  <div className="bias-detail"><h3><Icon size={20}/>{isLong?"Long trades":"Short trades"}</h3><strong>{fmtMoney(side?.net,currency)}</strong><span className="bias-muted">Net realized P/L</span><div className="bias-detail-row"><span>Closed trades</span><b>{side?.trades??"—"}</b></div><div className="bias-detail-row"><span>Win rate</span><b>{fmtPct(side?.winRate)}</b></div><div className="bias-win-track" role="meter" aria-label={kind+" win rate"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={side?.winRate??undefined}><i style={{width:(side?.winRate??0)+"%"}}/></div></div>
 </div>
}
export default function DirectionalBias({rows,currency,busy}:{rows:DeepBucket[]|null;currency?:string;busy:boolean}){
 const stat=directionalStats(rows);
 return <section className="ref-panel bias-panel" aria-label="Directional Bias">
  <header className="bias-heading"><ArrowLeftRight size={20}/><div><h2>Directional Bias</h2><p>Long vs short · selected journal history</p></div></header>
  <div className="bias-grid">
   <Faction kind="long" side={stat?.long} currency={currency}/>
   <div className="bias-center"><span className="bias-caption">Your trading tendency</span><strong>{stat?.bias??(busy?"Loading history":"History unavailable")}</strong><span className="bias-compare" aria-hidden="true"><KineticVisual kind="orbit"/><b>VS</b></span><div className="bias-proportions"><b>{fmtPct(stat?.long.share)}</b><b>{fmtPct(stat?.short.share)}</b></div><div className="bias-track" aria-label={stat?.total?`Long ${fmtPct(stat.long.share)}, short ${fmtPct(stat.short.share)}`:"No directional sample"}>{!!stat?.total&&<><i style={{width:stat.long.share+"%"}}/><i style={{width:stat.short.share+"%"}}/></>}</div><small>{stat?stat.total+" closed trades":"—"} · Direction mix</small></div>
   <Faction kind="short" side={stat?.short} currency={currency}/>
  </div>
  <p className="bias-note">Based on actual closed trades in the selected account and date range. This measures your trading behavior, not live market pressure or a buy/sell prediction.{!currency?" Monetary results require one confirmed account currency.":""}</p>
 </section>
}
