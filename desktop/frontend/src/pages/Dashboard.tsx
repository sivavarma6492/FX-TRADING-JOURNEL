import DashboardCards from "../components/DashboardCards";
import WelcomeCard from "../components/WelcomeCard";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, BarChart2, BriefcaseBusiness, Gauge, LayoutDashboard, Scale, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import PageHeader from "../components/PageHeader";
import KpiCard from "../components/KpiCard";
import MetricCard from "../components/MetricCard";
import ChartCard from "../components/charts/ChartCard";
import EquityChart from "../components/charts/EquityChart";
import PnlBars from "../components/charts/PnlBars";
import DistributionDonut from "../components/charts/DistributionDonut";
import CalendarHeatmap from "../components/charts/CalendarHeatmap";
import { inputCls } from "../components/Field";
import { api, type DashboardData, type Facets, type AccountSnapshot, type Account, type Trade } from "../lib/api";
import { useAccountState } from "../hooks/useAccount";
import { useScope } from "../hooks/useScope";
import { useBrand } from "../store/brandStore";
import AccountsOverview from "../components/AccountsOverview";
import { runningProfitFactor, runningWinRate } from "../utils/series";
import { dayEndIso, dayStartIso, money as formatMoney, plClass } from "../lib/format";

type Preset = "all" | "30" | "90" | "ytd" | "custom";
const PRESETS: { id: Preset; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
  { id: "ytd", label: "This year" },
];

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function presetRange(p: Preset): { from: string; to: string } {
  const now = new Date();
  if (p === "30" || p === "90") {
    const start = new Date(now);
    start.setDate(start.getDate() - Number(p) + 1);
    return { from: ymd(start), to: ymd(now) };
  }
  if (p === "ytd") return { from: `${now.getFullYear()}-01-01`, to: ymd(now) };
  return { from: "", to: "" };
}

export default function Dashboard() {
  const brand = useBrand();
  const [preset, setPreset] = useState<Preset>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [symbol, setSymbol] = useState("");
  const { live, history } = useAccountState();
  const { scope, accountId } = useScope(); // "" = all accounts together
  const [accounts,setAccounts]=useState<Account[]|null>(null);
  const [recent,setRecent]=useState<Trade[]>([]);
  useEffect(()=>{api.accounts().then(setAccounts).catch(()=>setAccounts(null))},[accountId,live?.last_sync_at]);
  useEffect(()=>{let skip=false;api.trades({account_id:accountId||undefined,limit:6,sort:"entry_time",order:"desc",date_from:dayStartIso(from),date_to:dayEndIso(to),symbol:symbol||undefined}).then(r=>{if(!skip)setRecent(r.items)}).catch(()=>{if(!skip)setRecent([])});return()=>{skip=true}},[accountId,from,to,symbol,live?.last_sync_at]);
  const relevant=accounts?.filter(a=>!accountId||String(a.id)===accountId)??[];
  const currencies=new Set(relevant.map(a=>a.currency.toUpperCase()));
  const mixed=currencies.size>1;
  const currency=relevant[0]?.currency??"USD";
  const money=(v:number|null|undefined,signed=false)=>formatMoney(v,signed,currency);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [data, setData] = useState<DashboardData | null>(null); // previous data stays visible while reloading
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.facets().then(setFacets).catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .dashboard({ account_id: accountId || undefined, symbol: symbol || undefined, date_from: dayStartIso(from), date_to: dayEndIso(to) })
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setError(null);
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [accountId, symbol, from, to, live?.last_sync_at]);

  function choosePreset(p: Preset) {
    setPreset(p);
    const r = presetRange(p);
    setFrom(r.from);
    setTo(r.to);
  }

  const k = data?.kpis;
  const noTrades = !!data && data.kpis.total_trades === 0;
  const fmtMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
  const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  const dailyBars = useMemo(
    () => (data?.daily ?? []).map((d) => ({ key: d.date, title: new Date(`${d.date}T00:00:00`).toDateString(), pl: d.pl, trades: d.trades })),
    [data],
  );
  const monthlyBars = useMemo(
    () => (data?.monthly ?? []).map((m) => ({ key: m.month, title: new Date(`${m.month}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" }), pl: m.pl, trades: m.trades })),
    [data],
  );

  return (
    <div className="page-enter hud-dashboard">
      <WelcomeCard/>
      <PageHeader title={brand.name} subtitle={brand.tagline} icon={LayoutDashboard} actions={<Link to="/command" className="pill pill-ok"><Activity className="h-4 w-4"/> Command center</Link>} />

      <div className="hud-dashboard-heading"><h2>Account performance</h2><span>{scope === "all" ? "All accounts" : "Selected account"}</span></div>

      {accounts===null?<div className="glass p-4">Loading account currencies…</div>:mixed?<div className="glass p-5 mb-3"><strong>Accounts use different currencies.</strong><p className="pro-muted">Select one account to see accurate financial figures, or open Wallet for separate currency totals.</p><Link to="/wallet" className="pro-btn">Wallet</Link></div>:<LiveCards accountId={accountId} live={live} history={history} data={data} currency={currency}/>}
      <div className="hud-dashboard-accounts"><AccountsOverview /></div>
      {accounts!==null&&!mixed&&<>

      {/* One filter row above everything it scopes */}
      <div className="hud-dashboard-heading"><h2>Trading performance</h2><span>Closed trade history</span></div>
      <div className="glass hud-dashboard-filters mb-5 flex flex-wrap items-center gap-3">
        <div className="flex overflow-hidden rounded-md ring-1 ring-white/10">
          {PRESETS.map((p) => (
            <button key={p.id} aria-pressed={preset===p.id} onClick={() => choosePreset(p.id)} className={`px-3 py-2 text-sm ${preset === p.id ? "bg-accent/15 text-accent-soft" : "text-zinc-400 hover:bg-white/[0.05] hover:text-title"}`}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input type="date" className={`${inputCls} !w-40`} value={from} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }} title="From date" />
          <span className="text-zinc-600">–</span>
          <input type="date" className={`${inputCls} !w-40`} value={to} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }} title="To date" />
        </div>
        <select className={`${inputCls} !w-40`} value={symbol} onChange={(e) => setSymbol(e.target.value)}>
          <option value="">All instruments</option>
          {facets?.symbols.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {error && <div className="mb-4 rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss-soft">{error}</div>}

      {noTrades && (
        <div className="glass mb-5 p-4 text-sm text-zinc-300">
          No closed trades in this selection. <Link to="/add-trade" className="text-profit-soft hover:underline">Add a trade</Link> or widen the filters.
          {(k?.open_trades ?? 0) > 0 && ` (${k?.open_trades} open trade${k?.open_trades === 1 ? "" : "s"} are not counted until closed.)`}
        </div>
      )}

      <DashboardCards id="summary" className={`hud-dashboard-grid grid grid-cols-2 gap-4 transition-opacity lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}>
        <KpiCard label="Total P/L" value={k ? money(k.total_pl, true) : "—"} valueClass={plClass(k?.total_pl)} />
        <KpiCard label="Total trades" value={k?.total_trades ?? "—"} sub={k && k.open_trades > 0 ? `+${k.open_trades} still open` : undefined} />
        <KpiCard label="Winning trades" value={k?.winning_trades ?? "—"} valueClass="text-profit-soft" />
        <KpiCard label="Losing trades" value={k?.losing_trades ?? "—"} valueClass="text-loss-soft" />
        <KpiCard label="Avg risk/reward" value={k?.avg_rr == null ? "—" : `1 : ${k.avg_rr}`} sub={k ? (k.rr_trades > 0 ? `planned, from ${k.rr_trades} of ${k.total_trades} trades with SL and TP` : "set SL and TP on trades to see this") : undefined} />
        <KpiCard
          label="Max drawdown"
          value={k && k.total_trades > 0 ? (k.max_drawdown > 0 ? `-${money(k.max_drawdown)}` : money(0)) : "—"}
          valueClass={k && k.max_drawdown > 0 ? "text-loss-soft" : undefined}
          sub={k?.max_drawdown_pct != null && k.max_drawdown > 0 ? `${k.max_drawdown_pct}% from peak equity` : undefined}
        />
        <KpiCard label="Avg winning trade" value={k?.avg_win == null ? "—" : money(k.avg_win, true)} valueClass="text-profit-soft" />
        <KpiCard label="Avg losing trade" value={k?.avg_loss == null ? "—" : money(k.avg_loss)} valueClass="text-loss-soft" />
        <KpiCard label="Best / worst trade" value={k?.best_trade == null ? "—" : <span className="text-lg"><span className="text-profit-soft">{money(k.best_trade, true)}</span> <span className="text-zinc-600">/</span> <span className="text-loss-soft">{money(k.worst_trade)}</span></span>} />
        <KpiCard label="Best trading day" value={data?.daily.length?money(Math.max(...data.daily.map(d=>d.pl)),true):"—"}/>
        <KpiCard label="Worst trading day" value={data?.daily.length?money(Math.min(...data.daily.map(d=>d.pl)),true):"—"}/>
        <KpiCard label="Winning streak" value={data?streak(data.equity.map(p=>p.pl),true):"—"}/>
        <KpiCard label="Losing streak" value={data?streak(data.equity.map(p=>p.pl),false):"—"}/>
      </DashboardCards>

      {data && (
        <><div className="hud-dashboard-heading"><h2>Performance charts</h2><span>Recorded data</span></div><DashboardCards id="charts" className={`mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2 ${loading ? "opacity-60" : ""} transition-opacity`}>
          <ChartCard
            className="xl:col-span-2"
            title={data.mode === "equity" ? "Equity curve" : `Cumulative P/L · ${symbol}`}
            subtitle={data.mode === "equity" ? `Starts at ${money(data.start_equity)}; one point per closed trade` : "Instrument filter on: starts at zero"}
            empty={noTrades ? "No closed trades to plot" : null}
            chart={<EquityChart data={data} currency={currency}/>}
            table={{ headers: ["Closed", "Symbol", "Trade P/L", data.mode === "equity" ? "Equity" : "Cumulative"], rows: data.equity.map((p) => [new Date(p.t).toLocaleString(), p.symbol, money(p.pl, true), money(p.equity)]) }}
          />
          <ChartCard
            title="Daily P/L"
            subtitle="Net result of trades closed each day"
            empty={noTrades ? "No closed trades to plot" : null}
            chart={<PnlBars data={dailyBars} tickFormatter={fmtDay} currency={currency}/>}
            table={{ headers: ["Day", "Trades", "Net P/L"], rows: data.daily.map((d) => [d.date, d.trades, money(d.pl, true)]) }}
          />
          <ChartCard
            title="Monthly performance"
            subtitle="Net P/L per calendar month"
            empty={noTrades ? "No closed trades to plot" : null}
            chart={<PnlBars data={monthlyBars} tickFormatter={fmtMonth} currency={currency}/>}
            table={{ headers: ["Month", "Trades", "Win rate", "Net P/L"], rows: data.monthly.map((m) => [m.month, m.trades, `${Math.round((m.wins / m.trades) * 100)}%`, money(m.pl, true)]) }}
          />
          <ChartCard
            title="Win / loss distribution"
            subtitle="Share of closed trades by result"
            empty={noTrades ? "No closed trades to plot" : null}
            chart={<DistributionDonut data={data} />}
            table={{ headers: ["Result", "Trades"], rows: [["Winning", data.distribution.wins], ["Losing", data.distribution.losses], ["Breakeven", data.distribution.breakeven]] }}
          />
          <ChartCard
            title="Trading activity calendar"
            subtitle="Daily P/L by the day each trade closed"
            chart={<CalendarHeatmap daily={data.daily} currency={currency}/>}
            table={{ headers: ["Day", "Trades", "Net P/L"], rows: data.daily.map((d) => [d.date, d.trades, money(d.pl, true)]) }}
          />
        </DashboardCards></>
      )}
      {!data && !error && <p className="mt-6 text-sm text-zinc-500">Loading…</p>}
      </>}
      <section className="glass pro-card mt-5"><div className="pro-spread"><h2>Recent trades</h2><Link className="pro-btn" to="/journal">Journal</Link></div>{recent.length?recent.map(t=><Link className="pro-spread p-2 border-b border-white/10" key={t.id} to={"/journal/"+t.id}><span>{t.symbol} · {t.direction} <small className="pro-muted">{t.account_name}</small></span><strong>{formatMoney(t.net_pl,true,accounts?.find(a=>a.id===t.account_id)?.currency??"USD")}</strong></Link>):<p className="pro-muted">No records in this selection.</p>}</section>
      <div className="pro-tools mt-4"><Link className="pro-btn" to="/risk">Risk monitoring</Link><Link className="pro-btn" to="/funded">Funded status and estimated payouts</Link></div>
    </div>
  );
}


function streak(pls:number[],win:boolean){let run=0,best=0;for(const p of pls){run=(win?p>0:p<0)?run+1:0;best=Math.max(best,run)}return best}

/** Age of a reading, in words. */
function ago(sec: number | null | undefined): string {
  if (sec == null) return "never";
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ago`;
  return `${Math.floor(sec / 86400)} d ago`;
}

/** Top cards for the SELECTED account (or all together). They never depend on which account MT5 happens to be connected to:
 *  live numbers when MT5 is reading this account right now, otherwise its last saved reading, otherwise the journal. */
function LiveCards({ accountId, live, history, data,currency }: { accountId: string; live: ReturnType<typeof useAccountState>["live"]; history: ReturnType<typeof useAccountState>["history"]; data: DashboardData | null; currency:string }) {
  const money=(v:number|null|undefined,signed=false)=>formatMoney(v,signed,currency);
  const [snap, setSnap] = useState<AccountSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let off = false;
    const go = () => api.accountSnapshot(accountId).then((s) => { if (!off) { setSnap(s); setFailed(false); } }).catch(() => !off && setFailed(true));
    setSnap(null);
    void go();
    const t = window.setInterval(go, 8000);
    return () => { off = true; window.clearInterval(t); };
  }, [accountId]);

  const t = snap?.totals ?? null;
  const single = !!accountId;
  const status = single ? (t?.status ?? "journal") : (t?.live_accounts ?? 0) > 0 ? "live" : "journal";
  const isLive = status === "live";
  const connectedElsewhere = single && !!live?.connected && live.active_account && String(live.active_account.id) !== accountId ? live.active_account.name : null;
  const winRate = t == null ? null : single ? t.win_rate ?? null : (t.closed_trades ?? 0) > 0 ? Math.round(((t.wins ?? 0) / (t.closed_trades ?? 1)) * 1000) / 10 : null;
  const pf = t == null ? null : single ? t.profit_factor ?? null : (t.gross_loss ?? 0) < 0 ? Math.round(((t.gross_profit ?? 0) / -(t.gross_loss ?? 1)) * 100) / 100 : null;
  const pls = (data?.equity ?? []).map((p) => p.pl);
  const equityPoints = data?.mode === "equity" ? data.equity.map((p) => p.equity).slice(-30) : [];
  const useHistory = single && isLive && live?.active_account && String(live.active_account.id) === accountId;

  const badge = failed && !snap ? "Could not reach the app server"
    : !t ? "Loading…"
    : single
      ? isLive ? `LIVE from MT5 · ${snap?.accounts[0]?.account.name ?? ""} · refreshes every few seconds`
        : status === "saved" ? `SAVED DATA · last synced ${ago(t.age_seconds)} · may be outdated (MT5 is not reading this account now)`
        : "JOURNAL ESTIMATE · this account has not been read live yet · values come from your journal"
      : `${t.accounts ?? 0} accounts · ${t.live_accounts ?? 0} live now · others show saved or journal values`;
  const dot = isLive ? "animate-pulse bg-profit" : status === "saved" ? "bg-amber-400" : "bg-zinc-600";

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-zinc-500">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
        <span>{badge}</span>
      </div>
      {connectedElsewhere && <div className="mb-2 text-xs text-zinc-500">MT5 is connected to “{connectedElsewhere}” right now; the numbers below are for the account you selected.</div>}
      {t?.mixed_currencies && <div className="mb-2 text-xs text-amber-300">Your accounts use different currencies, so the combined totals add unlike amounts. Select one account for exact figures.</div>}
      <DashboardCards id="live" className="hud-dashboard-grid grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard tone="green" label="Balance" icon={Wallet} value={t ? money(t.balance) : "—"} sub={t ? (t.balance_source === "live" ? "Broker account balance" : t.balance_source === "last_synced" ? `last synced ${ago(t.age_seconds)}` : single ? "journal estimate" : "mixed sources") : undefined} spark={equityPoints} hint="Live: the official MT5 balance. Otherwise: the last saved reading, or starting balance + closed journal P/L." />
        <MetricCard tone="blue" label="Equity" icon={Activity} value={t?.equity_available && t.equity != null ? money(t.equity) : "—"} sub={t?.equity_available ? (t.floating_profit != null ? `floating ${money(t.floating_profit, true)}${isLive ? "" : ` · ${ago(t.age_seconds)}`}` : undefined) : "not available until MT5 reads this account"} spark={useHistory ? history.equity : undefined} />
        <MetricCard tone={t && (t.today_pl ?? 0) < 0 ? "rose" : "green"} label="Today's P/L" icon={t && (t.today_pl ?? 0) < 0 ? TrendingDown : TrendingUp} value={t ? money(t.today_pl, true) : "—"} valueClass={plClass(t?.today_pl)} sub={t ? `${t.today_trades ?? 0} closed today · week ${money(t.week_pl, true)} · month ${money(t.month_pl, true)}` : undefined} />
        <MetricCard tone="purple" label="Open trades" icon={BriefcaseBusiness} value={t?.open_positions ?? "—"} sub={t ? (single && t.open_positions_source === "broker" ? (isLive ? "open positions in MT5" : `open in MT5 · ${ago(t.age_seconds)}`) : "open in the journal") : undefined} spark={useHistory ? history.openTrades : undefined} />
        <MetricCard tone="cyan" label="Win rate" icon={BarChart2} value={winRate == null ? "—" : `${winRate}%`} sub={t && (t.closed_trades ?? 0) > 0 ? `${t.wins} of ${t.closed_trades} closed trades` : "no closed trades yet"} spark={runningWinRate(pls)} sparkTone="neutral" hint="Wins ÷ all closed trades of this account." />
        <MetricCard tone="amber" label="Profit factor" icon={Scale} value={pf != null ? pf.toFixed(2) : t && (t.gross_profit ?? 0) > 0 ? "∞" : "—"} sub={t && (t.closed_trades ?? 0) > 0 ? `${money(t.gross_profit)} won / ${money(Math.abs(t.gross_loss ?? 0))} lost` : undefined} spark={runningProfitFactor(pls)} sparkTone="neutral" />
        <MetricCard tone="rose" label="Risk" icon={Gauge} value={isLive && t?.open_risk_pct != null ? `${t.open_risk_pct}%` : "—"} sub={isLive && t ? ((t.open_positions ?? 0) === 0 ? "no open positions" : t.positions_without_sl ? `${t.positions_without_sl} without SL not counted` : "to stop loss") : "needs a live MT5 reading"} valueClass={t && (t.positions_without_sl ?? 0) > 0 ? "text-amber-300" : undefined} hint="Money lost if every open stop loss is hit, as a % of balance. Only available while MT5 reads this account." />
        <MetricCard tone="slate" label="Drawdown" icon={TrendingDown} value={t ? `${money(t.max_drawdown)}` : "—"} valueClass={t && (t.max_drawdown ?? 0) > 0 ? "text-loss-soft" : undefined} sub={t ? `max · now ${money(t.current_drawdown)} below peak${single && t.daily_dd_pct != null ? ` · today ${t.daily_dd_pct}%` : ""}` : undefined} hint="Max drawdown from the closed-trade equity curve. Today's % is against the start-of-day balance." />
      </DashboardCards>
    </div>
  );
}
