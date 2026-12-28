import { useRemote } from "../lib/remote";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, BookOpen, Download, ImageIcon, Plus, Search, Filter, TrendingUp, Activity, CheckCircle2, Layers, ChevronRight, RotateCcw } from "lucide-react";
import {RefMetric,fmtMoney,fmtNumber} from "../components/ReferenceWidgets";
import {CategoryHeader,CategorySection,CategoryEmpty} from "../components/CategoryWorkspace";
import { useScope } from "../hooks/useScope";
import { api, type Facets, type Trade, type TradeFilters,type Account } from "../lib/api";
import { dateTime, dayEndIso, dayStartIso, num } from "../lib/format";

const PAGE_SIZE = 25;
type SortKey = "entry_time" | "symbol" | "lot_size" | "net_pl";

interface FilterState {
  q: string;
  account_id: string;
  symbol: string;
  direction: string;
  status: string;
  strategy: string;
  from: string;
  to: string;
}
const EMPTY: FilterState = { q: "", account_id: "", symbol: "", direction: "", status: "", strategy: "", from: "", to: "" };

function toApiFilters(f: FilterState): TradeFilters {
  return {
    q: f.q.trim() || undefined,
    account_id: f.account_id || undefined,
    symbol: f.symbol || undefined,
    direction: f.direction || undefined,
    status: f.status || undefined,
    strategy: f.strategy || undefined,
    date_from: dayStartIso(f.from),
    date_to: dayEndIso(f.to),
  };
}

export default function TradeJournal() {
  const remote = useRemote();
  const navigate = useNavigate();
  const [params] = useSearchParams(); // the top-bar search opens the journal as /journal?q=...
  const [filters, setFilters] = useState<FilterState>({ ...EMPTY, q: params.get("q") ?? "" });
  const [applied, setApplied] = useState<FilterState>({ ...EMPTY, q: params.get("q") ?? "" }); // filters after the typing delay
  useEffect(() => {
    const q = params.get("q");
    if (q !== null) { setFilters((f) => ({ ...f, q })); setApplied((f) => ({ ...f, q })); }
  }, [params]);
  const [sort, setSort] = useState<SortKey>("entry_time");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [total, setTotal] = useState(0);
  const [plTotal, setPlTotal] = useState(0);
  const { scope, accountId,setScope } = useScope(); // "" = every account in one journal
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api.facets().then(setFacets).catch((e: Error) => setError(e.message));
    api.accounts().then(setAccounts).catch((e:Error)=>setError(e.message));
  }, []);

  // Wait briefly after typing before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      setApplied(filters);
      setPage(0);
    }, 250);
    return () => clearTimeout(t);
  }, [filters]);

  useEffect(()=>{setPage(0)},[accountId]);
  useEffect(()=>{
    let active=true;setLoading(true);setError(null);setTrades([]);setTotal(0);setPlTotal(0);
    api.trades({...toApiFilters(applied),account_id:accountId||undefined,sort,order,limit:PAGE_SIZE,offset:page*PAGE_SIZE})
     .then(r=>{if(active){setTrades(r.items);setTotal(r.total);setPlTotal(r.net_pl_total)}})
     .catch((e:Error)=>{if(active)setError(e.message)})
     .finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[applied,accountId,sort,order,page]);

  function toggleSort(key: SortKey) {
    if (sort === key) setOrder(order === "asc" ? "desc" : "asc");
    else {
      setSort(key);
      setOrder(key === "symbol" ? "asc" : "desc");
    }
    setPage(0);
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await fetch(api.csvUrl({ ...toApiFilters(applied), account_id: accountId || undefined }));
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "fx_trading_journal_trades.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    }
    setExporting(false);
  }

  const set = (k: keyof FilterState) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const hasFilters = JSON.stringify(filters) !== JSON.stringify(EMPTY);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function Th({ label, k, right }: { label: string; k?: SortKey; right?: boolean }) {
    const active = k && sort === k;
    return (
      <th className={`px-3 py-2.5 font-medium ${right ? "text-right" : "text-left"}`}>
        {k ? (
          <button onClick={() => toggleSort(k)} className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-title ${active ? "text-profit-soft" : ""}`}>
            {label}
            {active && (order === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
          </button>
        ) : (
          <span className="uppercase tracking-wider">{label}</span>
        )}
      </th>
    );
  }

  const currencies=[...new Set(accounts.filter(a=>!accountId||String(a.id)===accountId).map(a=>a.currency))];
  const currency=currencies.length===1?currencies[0]:undefined;
  const visibleClosed=trades.filter(t=>t.status==="closed").length;
  return <div className="page-enter ref-workspace category-workspace">
      <CategoryHeader title="Trading Journal" subtitle="Search, filter and inspect your recorded trading executions" icon={BookOpen} actions={<><button className="ref-btn" onClick={exportCsv} disabled={exporting||loading||!total}><Download size={16}/>{exporting?"Exporting…":"Export CSV"}</button>{!remote&&<Link className="ref-btn primary" to="/add-trade"><Plus size={17}/> Add trade</Link>}</>}/>
      {error&&<p role="alert" className="category-status error">{error}</p>}
      <div className="ref-metrics">
       <RefMetric label="Matching trades" icon={Layers} tone="blue" value={loading?"—":fmtNumber(total)} detail="All filtered records"/>
       <RefMetric label="Filtered realized P/L" icon={TrendingUp} tone={plTotal<0?"red":"green"} value={loading?"—":fmtMoney(plTotal,currency)} detail={currencies.length>1?"Select a single currency":"Net of recorded costs"}/>
       <RefMetric label="Closed on page" icon={CheckCircle2} tone="purple" value={loading?"—":visibleClosed} detail="Visible rows only"/>
       <RefMetric label="Open on page" icon={Activity} tone="orange" value={loading?"—":trades.length-visibleClosed} detail="Visible rows only"/>
      </div>
      <CategorySection title="Search & filter" icon={Filter} action={hasFilters?<button className="ref-btn" onClick={()=>setFilters({...EMPTY})}><RotateCcw size={14}/> Clear filters</button>:undefined}>
        <div className="category-filter-grid">
         <label className="span2"><span className="ref-label">Search trades</span><div className="relative"><Search size={15} className="absolute left-3 top-2.5 category-quiet"/><input className="ref-input !pl-9" placeholder="Symbol, strategy or notes" value={filters.q} onChange={set("q")}/></div></label>
         <label><span className="ref-label">Account</span><select className="ref-select" value={accountId} onChange={e=>setScope(e.target.value?Number(e.target.value):"all")}><option value="">All accounts</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></label>
         <label><span className="ref-label">Symbol</span><select className="ref-select" value={filters.symbol} onChange={set("symbol")}><option value="">All symbols</option>{facets?.symbols.map(s=><option key={s}>{s}</option>)}</select></label>
         <label><span className="ref-label">Direction</span><select className="ref-select" value={filters.direction} onChange={set("direction")}><option value="">Buy and sell</option><option value="BUY">Buy only</option><option value="SELL">Sell only</option></select></label>
         <label><span className="ref-label">Status</span><select className="ref-select" value={filters.status} onChange={set("status")}><option value="">Open and closed</option><option value="closed">Closed</option><option value="open">Open</option></select></label>
         <label><span className="ref-label">Strategy</span><select className="ref-select" value={filters.strategy} onChange={set("strategy")}><option value="">All strategies</option>{facets?.strategies.map(s=><option key={s}>{s}</option>)}</select></label>
         <div className="ref-actions"><label className="min-w-0 flex-1"><span className="ref-label">Entry from</span><input type="date" className="ref-input" value={filters.from} onChange={set("from")}/></label><label className="min-w-0 flex-1"><span className="ref-label">To</span><input type="date" className="ref-input" value={filters.to} onChange={set("to")}/></label></div>
        </div>
      </CategorySection>
      <CategorySection title="Trade execution ledger" icon={BookOpen} action={<div className="ref-actions"><span className="ref-pill">{loading?"Loading…":total+" trades"}</span><Link className="ref-btn" to="/review">Trade review <ChevronRight size={14}/></Link></div>}>
      {loading?<CategoryEmpty icon={BookOpen} title="Loading trades…"/>:trades.length?<div className="category-table-scroll"><table className="category-table">
       <thead><tr><Th label="Date" k="entry_time"/>{scope==="all"&&<th>Account</th>}<Th label="Symbol" k="symbol"/><th>Side</th><Th label="Lots" k="lot_size" right/><Th label="Entry" right/><Th label="Exit" right/><Th label="Net P/L" k="net_pl" right/><Th label="R:R" right/><th>Strategy</th><th>Review</th></tr></thead>
       <tbody>{trades.map(t=><tr key={t.id} className="cursor-pointer" onClick={()=>navigate("/journal/"+t.id)}>
        <td className="whitespace-nowrap">{dateTime(t.entry_time)}</td>{scope==="all"&&<td className="max-w-[145px] truncate" title={t.account_name}>{t.account_name}</td>}
        <td><Link className="font-bold" onClick={e=>e.stopPropagation()} to={"/journal/"+t.id}>{t.symbol}</Link></td>
        <td><span className={"ref-pill "+(t.direction==="BUY"?"green":"red")}>{t.direction}</span></td>
        <td className="text-right">{num(t.lot_size,2)}</td><td className="text-right">{num(t.entry_price)}</td><td className="text-right">{num(t.exit_price)}</td>
        <td className={"text-right category-money "+((t.net_pl??0)<0?"category-negative":"category-positive")}>{t.status==="open"?<span className="ref-pill">Open</span>:fmtMoney(t.net_pl,accounts.find(a=>a.id===t.account_id)?.currency)}</td>
        <td className="text-right">{t.rr_ratio??"—"}</td><td>{t.strategy??"—"}</td><td><Link className="ref-btn" onClick={e=>e.stopPropagation()} to={"/journal/"+t.id} aria-label={"Review trade "+t.id}>{t.screenshots.length>0&&<ImageIcon size={14}/>}<ChevronRight size={14}/></Link></td>
       </tr>)}</tbody>
      </table></div>:<CategoryEmpty icon={BookOpen} title={hasFilters?"No matching trades":"Your journal is empty"}>{hasFilters?"Try clearing filters or selecting another account.":remote?"Synchronize your desktop journal to view trades.":<Link className="ref-btn primary mt-2" to="/add-trade"><Plus size={15}/> Add first trade</Link>}</CategoryEmpty>}
      <div className="category-pager"><span>{loading?"—":total?Math.min(total,page*PAGE_SIZE+1)+"–"+Math.min(total,(page+1)*PAGE_SIZE)+" of "+total:"0 records"}</span><div className="ref-actions"><button className="ref-btn" disabled={loading||page===0} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page+1} / {pages}</span><button className="ref-btn" disabled={loading||page+1>=pages} onClick={()=>setPage(page+1)}>Next</button></div></div>
      <p className="ref-note">Open trades do not have a realized P/L. Monetary totals are only shown for a single confirmed currency.</p>
      </CategorySection>
    </div>
}
