import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Activity, AlertTriangle, Clock3, Download, Landmark, PiggyBank, Plus, RefreshCw, Save, Trash2, TrendingUp, Wallet, ShieldCheck, Target, Trophy, SlidersHorizontal, Link2, History, Banknote } from "lucide-react";
import BrokerAccountImport, { providerLabel } from "./BrokerAccountImport";
import { Link } from "react-router-dom";
import { useRemote } from "../../lib/remote";
import {CategoryHeader,CategorySection,CategoryEmpty,CategoryTabs} from "../../components/CategoryWorkspace";
import {RefMetric,RefRing,RefBar,RefChart,dayLabel} from "../../components/ReferenceWidgets";
import { Field, inputCls, Section } from "../../components/Field";
import { api, type Account, type FundedProfile, type FundedRules, type PayoutRecord, type FundedSnapshot, type Mt5DiscoveredAccount } from "../../lib/api";

const EMPTY_RULES: FundedRules = {
  daily_loss_limit_amount: null, daily_loss_limit_pct: null, max_loss_amount: null, max_loss_pct: null,
  drawdown_type: "static", drawdown_basis: "balance", consistency_enabled: false,
  consistency_method: "best_day_pct", consistency_max_pct: null, consistency_min_days: null,
  profit_target_amount: null, minimum_trading_days: null, profit_split_pct: null,
  daily_reset_time: "00:00", utc_offset_minutes: 0,
};

function money(value: number | null | undefined, currency: string) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(value); } catch { return value.toLocaleString()+" "+currency; }
}
function pct(value: number | null | undefined) { return value == null ? "—" : `${value.toFixed(2)}%`; }
function numeric(value: string): number | null { if (value.trim() === "") return null; const n = Number(value); return Number.isFinite(n) ? n : null; }

export default function FundedPage({embedded=false}:{embedded?:boolean}) {
  const remote=useRemote()||Boolean((window as any).JournalFiles);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [profiles, setProfiles] = useState<FundedProfile[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [rules, setRules] = useState<FundedRules>(EMPTY_RULES);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [snapshots, setSnapshots] = useState<FundedSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showBrokerImport, setShowBrokerImport] = useState(false);
  const [brokerAccounts, setBrokerAccounts] = useState<Mt5DiscoveredAccount[]>([]);
  const [brokerLogin, setBrokerLogin] = useState<number | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [importingBroker, setImportingBroker] = useState(false);
  const [newAccountId, setNewAccountId] = useState("");
  const [firm, setFirm] = useState("");
  const [profileName, setProfileName] = useState("");
  const [accountType, setAccountType] = useState("Funded");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutStatus, setPayoutStatus] = useState("requested");
  const [view,setView]=useState<"overview"|"rules"|"history"|"connect">("overview");
  const [detailError,setDetailError]=useState("");
  const [detailBusy,setDetailBusy]=useState(false);

  const selected = useMemo(() => profiles.find((p) => p.profile_id === selectedId) ?? profiles[0] ?? null, [profiles, selectedId]);

  const currentProfile=useRef(selected?.profile_id);currentProfile.current=selected?.profile_id;
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [a, p] = await Promise.all([api.accounts(), api.fundedProfiles()]);
      setAccounts(a); setProfiles(p.items);
      setSelectedId((current) => p.items.some((x) => x.profile_id === current) ? current : p.items[0]?.profile_id ?? null);
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!selected) { setRules(EMPTY_RULES); setPayouts([]); setSnapshots([]); setDetailBusy(false); return; }
    let current=true;setRules({ ...EMPTY_RULES, ...selected.rules });setPayouts([]);setSnapshots([]);setDetailError("");setDetailBusy(true);
    Promise.all([api.fundedPayouts(selected.profile_id),api.fundedSnapshots(selected.profile_id)]).then(([p,s])=>{if(current){setPayouts(p.items);setSnapshots(s.items)}}).catch(e=>{if(current)setDetailError(e.message)}).finally(()=>{if(current)setDetailBusy(false)});
    return()=>{current=false};
  }, [selected]);

  function setRule<K extends keyof FundedRules>(key: K, value: FundedRules[K]) {
    setRules((prev) => ({ ...prev, [key]: value }));
  }

  async function discoverBrokerAccounts() {
    setDiscovering(true); setError(null); setMessage(null); setShowBrokerImport(true);setView("connect");
    try {
      const result = await api.discoverFundedMt5Accounts();
      setBrokerAccounts(result.items);
      setBrokerLogin(result.items[0]?.login ?? null);
      if (!result.connected || result.items.length === 0) setMessage(result.message);
    } catch (e) { setBrokerAccounts([]); setBrokerLogin(null); setError((e as Error).message); }
    finally { setDiscovering(false); }
  }

  async function importSelectedBrokerAccount() {
    if (brokerLogin == null) return;
    setImportingBroker(true); setError(null); setMessage(null);
    try {
      const candidate=brokerAccounts.find(a=>a.login===brokerLogin);
      if(!candidate?.server) throw Error("Refresh and select the broker server and login.");
      const result = await api.importFundedMt5Account(brokerLogin,candidate.server);
      await load();
      setSelectedId(result.profile.profile_id);
      setShowBrokerImport(false);setView("overview");
      setMessage(result.message);
    } catch (e) { setError((e as Error).message); }
    finally { setImportingBroker(false); }
  }

  async function createProfile(e: FormEvent) {
    e.preventDefault(); setSaving(true); setError(null);
    try {
      const account = accounts.find((a) => a.id === Number(newAccountId));
      if (!account) throw new Error("Select a trading account.");
      const result = await api.createFundedProfile({ account_id: account.id, firm_name: firm.trim(), profile_name: profileName.trim(), account_type: accountType, rules: EMPTY_RULES });
      await load(); setSelectedId(result.profile_id); setShowCreate(false);setView("overview"); setFirm(""); setProfileName(""); setMessage("Funded account profile created.");
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }

  async function saveRules(e: FormEvent) {
    e.preventDefault(); if (!selected) return; setSaving(true); setError(null);
    try {
      const result = await api.updateFundedProfile(selected.profile_id, { rules });
      setProfiles((prev) => prev.map((p) => p.profile_id === result.profile_id ? result : p));
      setMessage("Funded account rules saved.");
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }

  async function captureSnapshot() {
    if (!selected) return;
    try { const snap = await api.captureFundedSnapshot(selected.profile_id); if(currentProfile.current===selected.profile_id)setSnapshots((prev) => [snap, ...prev].slice(0, 100)); setMessage("Account snapshot captured."); setError(null); }
    catch (e) { setError((e as Error).message); }
  }

  async function changePayoutStatus(payoutId: number, status: string) {
    if (!selected) return;
    try {
      const updated = await api.updateFundedPayout(selected.profile_id, payoutId, { status });
      if(currentProfile.current===selected.profile_id)setPayouts((prev) => prev.map((p) => p.id === payoutId ? updated : p));
      setMessage("Payout status updated."); setError(null);
    } catch (e) { setError((e as Error).message); }
  }

  async function addPayout(e: FormEvent) {
    e.preventDefault(); if (!selected) return;
    const amount = Number(payoutAmount);
    if (!Number.isFinite(amount) || amount <= 0) { setError("Enter a payout amount greater than zero."); return; }
    try {
      const row = await api.createFundedPayout(selected.profile_id, { amount, currency: selected.currency, status: payoutStatus });
      if(currentProfile.current===selected.profile_id)setPayouts((prev) => [row, ...prev]); setPayoutAmount(""); setMessage("Payout record saved."); setError(null);
    } catch (e) { setError((e as Error).message); }
  }

  async function removeProfile() {
    if (!selected || !window.confirm(`Delete the funded profile “${selected.profile_name}”? Your trading account and journal trades will not be deleted.`)) return;
    try { await api.deleteFundedProfile(selected.profile_id); setSelectedId(null); await load(); setMessage("Funded profile deleted. Trading account and journal data were preserved."); }
    catch (e) { setError((e as Error).message); }
  }

  const currency = selected?.currency || "USD";
  const paidTotal=payouts.filter(p=>p.status==="paid"&&p.currency===currency).reduce((sum,p)=>sum+p.amount,0);
  const requestedTotal=payouts.filter(p=>["requested","approved"].includes(p.status)&&p.currency===currency).reduce((sum,p)=>sum+p.amount,0);
  const snapshotRows=[...snapshots].sort((a,b)=>a.captured_at.localeCompare(b.captured_at)).map(s=>({date:dayLabel(s.captured_at),balance:s.balance,equity:s.equity}));
  const used=(n:number|null,d:number|null)=>n!=null&&d!=null&&d>0?n/d*100:null;
  return (
    <div className="category-stack category-embedded">
      {!embedded&&<CategoryHeader title="Funded Account Tracker" subtitle="Track your configured prop-firm rules and payout estimates" icon={Landmark}/>}
      {error && <div className="rounded-lg border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss-soft">{error}</div>}
      {message && <div className="rounded-lg border border-profit/20 bg-profit/10 px-4 py-3 text-sm text-profit-soft">{message}</div>}
      <CategorySection title="Account selection" icon={Landmark}><div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-zinc-500">Funded profile</span>
          <select className="ref-select max-w-full" value={selected?.profile_id ?? ""} onChange={(e) => {setSelectedId(Number(e.target.value) || null);setView("overview")}}>
            {profiles.length === 0 && <option value="">No profiles yet</option>}
            {profiles.map((p) => <option key={p.profile_id} value={p.profile_id}>{p.firm_name} · {p.profile_name}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="pro-btn" disabled={loading} onClick={()=>void load()}><RefreshCw size={15}/> Refresh tracker</button>
          {!remote&&<button onClick={() => void discoverBrokerAccounts()} className="inline-flex items-center gap-2 rounded-md border border-profit/30 bg-profit/10 px-3 py-2 text-sm font-semibold text-profit-soft hover:bg-profit/15"><Download size={15}/> Import from MT5 Broker</button>}
          {!remote&&<button onClick={() => {setView("connect"); setShowCreate(true); setNewAccountId(accounts[0] ? String(accounts[0].id) : ""); }} className="ref-btn primary"><Plus size={15}/> Add funded profile</button>}
        </div>
      </div></CategorySection>
      <CategoryTabs label="Funded tracker workspace" value={view} onChange={setView} items={[{value:"overview",label:"Account overview",icon:Activity},{value:"rules",label:"Risk & rules",icon:SlidersHorizontal},{value:"history",label:"Payouts & snapshots",icon:History},{value:"connect",label:"Connect account",icon:Link2}]}/>
      <div hidden={view!=="connect"} className="category-stack">
      <BrokerAccountImport onLinked={async(id,msg)=>{await load();setSelectedId(id);setMessage(msg);setView("overview")}} onDiscoverMt5={()=>void discoverBrokerAccounts()}/>

      {!remote&&showBrokerImport && <Section title="Import account from connected MT5 terminal">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-xs text-zinc-400">This app detects the account currently logged in to your connected desktop MT5 terminal. It never asks for or stores your MT5 password.</p>
          <button type="button" onClick={() => void discoverBrokerAccounts()} disabled={discovering} className="inline-flex shrink-0 items-center gap-2 rounded-md border border-white/10 px-3 py-2 text-xs text-zinc-200 disabled:opacity-50"><RefreshCw size={13} className={discovering ? "animate-spin" : ""}/> Refresh</button>
        </div>
        {discovering ? <p className="text-sm text-zinc-400">Detecting connected MT5 account…</p> : brokerAccounts.length === 0 ? <p className="rounded-md border border-amber-400/20 bg-amber-400/[0.06] p-3 text-sm text-amber-200">No connected MT5 account detected. Open MT5, log in, then make sure the MT5 Connection page shows Connected and refresh here.</p> : <div className="space-y-3">
          {brokerAccounts.map((a) => <label key={a.login} className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg border p-4 ${brokerLogin === a.login ? "border-profit/50 bg-profit/10" : "border-white/10 bg-white/[0.02]"}`}>
            <span className="flex min-w-0 items-start gap-3"><input type="radio" name="mt5-broker-account" className="mt-1 accent-emerald-400" checked={brokerLogin === a.login} onChange={() => setBrokerLogin(a.login)}/><span><strong className="block text-sm text-zinc-100">{a.firm_name} · {a.login}</strong><span className="mt-1 block text-xs text-zinc-400">{a.broker} · {a.server} · {a.currency} · {a.terminal_name}</span><span className="mt-1 block text-xs text-zinc-500">Balance {money(a.balance, a.currency)} · Equity {money(a.equity, a.currency)} · Leverage 1:{a.leverage ?? "—"}</span></span></span>
            <span className="rounded-full border border-profit/20 px-2 py-1 text-[0.625rem] uppercase tracking-wider text-profit-soft">{a.simulated ? "Simulated" : "Connected"}</span>
          </label>)}
          <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => void importSelectedBrokerAccount()} disabled={brokerLogin == null || importingBroker} className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-black disabled:opacity-50"><Download size={14}/>{importingBroker ? "Importing…" : "Import selected account"}</button><button type="button" onClick={() => setShowBrokerImport(false)} className="rounded-md border border-white/10 px-4 py-2 text-sm text-zinc-300">Cancel</button></div>
          <p className="text-[0.6875rem] text-zinc-500">Only the currently logged-in MT5 terminal account is discoverable through the MT5 API. Other saved logins and Android-only sessions cannot be enumerated. Import creates a journal account and a funded profile with rules left at defaults; confirm the stage and configure your firm's real rules after import.</p>
        </div>}
      </Section>}

      {showCreate && <Section title="Create funded profile">
        <form onSubmit={createProfile} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Field label="Trading account"><select required className={inputCls} value={newAccountId} onChange={(e) => setNewAccountId(e.target.value)}><option value="">Choose account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></Field>
          <Field label="Firm / broker label"><input required className={inputCls} value={firm} onChange={(e) => setFirm(e.target.value)} placeholder="Enter actual firm name" /></Field>
          <Field label="Profile name"><input required className={inputCls} value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="e.g. 5K funded" /></Field>
          <Field label="Account stage"><select className={inputCls} value={accountType} onChange={(e) => setAccountType(e.target.value)}><option>Funded</option><option>Evaluation</option><option>Challenge</option><option>Verification</option><option>Instant funding</option><option>Custom</option></select></Field>
          <div className="flex items-end gap-2"><button disabled={saving || accounts.length === 0} className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">Create profile</button><button type="button" onClick={() => setShowCreate(false)} className="rounded-md border border-white/10 px-4 py-2 text-sm text-zinc-300">Cancel</button></div>
        </form>
        {accounts.length === 0 && <p className="mt-3 text-xs text-amber-300">Create a trading account in Settings before adding a funded profile.</p>}
      </Section>}

      </div>
      {detailBusy&&<p className="ref-note" role="status">Loading payout and snapshot records…</p>}{detailError&&<p className="category-status error" role="alert">{detailError}</p>}
      {loading && <div className="glass p-8 text-center text-sm text-zinc-500">Loading funded-account data…</div>}
      {!loading&&!selected&&view!=="connect"&&<CategorySection title="Your funded portfolio" icon={Wallet}><CategoryEmpty icon={Landmark} title="No funded accounts configured">Link a broker account or add a funded profile. Configure rules using your actual agreement.<div className="mt-3"><button className="ref-btn primary" onClick={()=>setView("connect")}><Link2 size={15}/> Connect account</button></div></CategoryEmpty></CategorySection>}

      {selected && <>
        <div className="category-hero">
          <div><div className="flex items-center gap-2"><h2 className="text-lg font-semibold text-zinc-100">{selected.firm_name}</h2><span className={`rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold ${selected.status === "breached" ? "bg-loss/15 text-loss-soft" : selected.status === "eligible_estimate" ? "bg-profit/15 text-profit-soft" : "bg-white/10 text-zinc-300"}`}>{selected.status.replace(/_/g, " ").toUpperCase()}</span></div><p className="mt-1 text-sm text-zinc-500">{selected.profile_name} · {selected.account_name} · {selected.account_type}</p><p className="mt-1 text-xs text-zinc-600">Balance source: {providerLabel(selected.balance_source)} · {selected.balance_status==="recent"?"recent reading":selected.balance_status==="saved"?"saved reading (may be outdated)":"journal estimate"}. {selected.last_reading&&new Date(selected.last_reading).toLocaleString()}</p></div>
          <div className="flex flex-wrap gap-2">{!remote&&selected.balance_source!=="journal"&&<Link to={selected.balance_source==="cloud"?"/mt5?connection=cloud":selected.balance_source==="mt5"?"/mt5?connection=local":"/"+selected.balance_source} className="pro-btn">Open broker connection</Link>}
          {!remote&&<button onClick={() => void removeProfile()} className="ref-btn"><Trash2 size={14}/> Delete profile</button>}</div>
        </div>

        <div hidden={view!=="overview"} className="category-stack">
        <div className="ref-metrics"><RefMetric tone="blue" icon={PiggyBank} label="Initial balance" value={money(selected.initial_balance,currency)} detail={selected.initial_balance_estimated?"Inferred · verify allocation":"Linked account"}/><RefMetric tone="green" icon={Wallet} label="Current balance" value={money(selected.current_balance,currency)} detail={selected.balance_status==="recent"?"Recent broker reading":selected.balance_status==="saved"?"Saved broker reading":"Journal estimate"}/><RefMetric tone="purple" icon={Activity} label="Current equity" value={selected.equity_available?money(selected.current_equity,currency):"—"} detail={selected.balance_status==="saved"?"Saved · not live":"Broker data when available"}/><RefMetric tone={selected.total_profit<0?"red":"green"} icon={TrendingUp} label="Total journal profit" value={money(selected.total_profit,currency)} detail={selected.trading_days+" recorded trading days"}/></div>
        <div className="category-two">
         <CategorySection title="Daily loss allowance" icon={ShieldCheck} action={<span className={"ref-pill "+(selected.daily_breached?"red":"")}>{selected.daily_breached?"Limit breached":selected.daily_loss_limit==null?"Not configured":selected.daily_drawdown_remaining==null?"Unavailable":"Recorded estimate"}</span>}><div className="category-big">{money(selected.daily_drawdown_remaining,currency)}</div><p className="ref-note">Remaining daily loss allowance</p><RefBar label="Daily loss used" value={used(selected.daily_loss_used,selected.daily_loss_limit)} tone={selected.daily_breached?"red":"orange"} detail={money(selected.daily_loss_used,currency)}/><div className="ref-list"><div><span>Configured daily limit</span><b>{money(selected.daily_loss_limit,currency)}</b></div><div><span>Today's realized P/L</span><b>{money(selected.daily_profit,currency)}</b></div></div></CategorySection>
         <CategorySection title="Maximum drawdown allowance" icon={ShieldCheck} action={<span className={"ref-pill "+(selected.max_breached?"red":"")}>{selected.max_breached?"Limit breached":selected.max_loss_limit==null?"Not configured":selected.max_drawdown_remaining==null?"Unavailable":"Recorded estimate"}</span>}><div className="category-big">{money(selected.max_drawdown_remaining,currency)}</div><p className="ref-note">Remaining overall allowance</p><RefBar label="Maximum loss used" value={used(selected.max_loss_used,selected.max_loss_limit)} tone={selected.max_breached?"red":"purple"} detail={money(selected.max_loss_used,currency)}/><div className="ref-list"><div><span>Configured maximum</span><b>{money(selected.max_loss_limit,currency)}</b></div><div><span>Drawdown basis</span><b>{selected.drawdown_type} · {selected.drawdown_basis}</b></div></div></CategorySection>
        </div>
        <div className="category-split">
        <CategorySection title="Payout target progress" icon={Trophy} action={<span className={"ref-pill "+(selected.payout_eligible_estimate?"green":"")}>{selected.payout_eligible_estimate?"Estimated eligible":"Not confirmed"}</span>}><div className="ref-ring-flex"><RefRing value={selected.payout_progress_pct} label={pct(selected.payout_progress_pct)} note="Profit target" tone="purple"/><div className="ref-list"><div><span>Profit target</span><b>{money(selected.profit_target,currency)}</b></div><div><span>Recorded profit</span><b>{money(selected.total_profit,currency)}</b></div><div><span>Estimated split payout</span><b>{money(selected.estimated_payout,currency)}</b></div><div><span>Profit split</span><b>{pct(selected.profit_split_pct)}</b></div></div></div><p className="ref-note">Progress and split estimates do not confirm firm eligibility, payout amount or approval.</p><button className="ref-btn mt-3" onClick={()=>setView("history")}>View payout records →</button></CategorySection>
        <CategorySection title="Consistency & objectives" icon={Target}><div className="ref-list"><div><span>Trading days</span><b>{selected.trading_days}{selected.minimum_trading_days!=null?" / "+selected.minimum_trading_days:""}</b></div><div><span>Minimum days rule</span><b>{selected.minimum_trading_days==null?"Not configured":selected.minimum_days_met?"Recorded as met":"Not met"}</b></div><div><span>Best profitable day</span><b>{money(selected.best_day_profit,currency)}</b></div><div><span>Best-day share</span><b>{pct(selected.best_day_pct)}</b></div><div><span>Consistency rule</span><b>{!selected.consistency_enabled?"Not enabled":selected.consistency_ok==null?"Unavailable":selected.consistency_ok?"Recorded as met":"Not met"}</b></div></div><button className="ref-btn primary mt-3" onClick={()=>setView("rules")}><SlidersHorizontal size={15}/> Configure account rules</button></CategorySection></div>
        <CategorySection title="Recorded account snapshots" icon={History} action={<button className="ref-btn" onClick={()=>setView("history")}>View history</button>}><RefChart rows={snapshotRows} lines={[{key:"balance",label:"Balance",color:"#8155e5"},{key:"equity",label:"Equity",color:"#10aa76"}]} unit={" "+currency} empty="Capture a snapshot to build history. No history is fabricated."/></CategorySection></div>
        <div hidden={view!=="rules"} className="category-stack">
        <Section title="Configure this account's actual rules">
          <p className="mb-4 text-xs text-zinc-500">Enter values exactly as stated by your firm. Leave unused limits blank. No prop-firm rules are preloaded or assumed.</p>
          <form onSubmit={saveRules} className="space-y-5"><fieldset disabled={remote||saving} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={"Daily loss limit ("+currency+")"} hint="Use amount or percentage"><input className={inputCls} type="number" min="0" step="0.01" value={rules.daily_loss_limit_amount ?? ""} onChange={(e) => setRule("daily_loss_limit_amount", numeric(e.target.value))} placeholder="Disabled"/></Field>
              <Field label="Daily loss limit (%)"><input className={inputCls} type="number" min="0" max="100" step="0.01" value={rules.daily_loss_limit_pct ?? ""} onChange={(e) => setRule("daily_loss_limit_pct", numeric(e.target.value))} placeholder="Disabled"/></Field>
              <Field label={"Maximum loss amount ("+currency+")"}><input className={inputCls} type="number" min="0" step="0.01" value={rules.max_loss_amount ?? ""} onChange={(e) => setRule("max_loss_amount", numeric(e.target.value))} placeholder="Disabled"/></Field>
              <Field label="Maximum loss (%)"><input className={inputCls} type="number" min="0" max="100" step="0.01" value={rules.max_loss_pct ?? ""} onChange={(e) => setRule("max_loss_pct", numeric(e.target.value))} placeholder="Disabled"/></Field>
              <Field label="Drawdown type"><select className={inputCls} value={rules.drawdown_type} onChange={(e) => setRule("drawdown_type", e.target.value as FundedRules["drawdown_type"])}><option value="static">Static</option><option value="trailing">Trailing from recorded peak</option></select></Field>
              <Field label="Drawdown basis"><select className={inputCls} value={rules.drawdown_basis} onChange={(e) => setRule("drawdown_basis", e.target.value as FundedRules["drawdown_basis"])}><option value="balance">Balance</option><option value="equity">Equity (requires live MT5)</option></select></Field>
              <Field label="Daily reset time"><input className={inputCls} type="time" value={rules.daily_reset_time} onChange={(e) => setRule("daily_reset_time", e.target.value)}/></Field>
              <Field label="UTC offset (minutes)"><input className={inputCls} type="number" min="-840" max="840" step="15" value={rules.utc_offset_minutes} onChange={(e) => setRule("utc_offset_minutes", Number(e.target.value))}/></Field>
            </div>
            <div className="border-t border-white/[0.06] pt-4">
              <label className="mb-3 flex items-center gap-2 text-sm text-zinc-200"><input type="checkbox" checked={rules.consistency_enabled} onChange={(e) => setRule("consistency_enabled", e.target.checked)}/> Enable consistency rule</label>
              {rules.consistency_enabled && <div className="grid gap-4 sm:grid-cols-3"><Field label="Consistency method"><select className={inputCls} value={rules.consistency_method} onChange={(e) => setRule("consistency_method", e.target.value as FundedRules["consistency_method"])}><option value="best_day_pct">Best day % of positive daily P/L</option><option value="min_days">Minimum profitable/trading days</option></select></Field>{rules.consistency_method === "best_day_pct" ? <Field label="Maximum best-day %"><input className={inputCls} type="number" min="0" max="100" step="0.01" value={rules.consistency_max_pct ?? ""} onChange={(e) => setRule("consistency_max_pct", numeric(e.target.value))} placeholder="e.g. 20"/></Field> : <Field label="Required trading days"><input className={inputCls} type="number" min="1" step="1" value={rules.consistency_min_days ?? ""} onChange={(e) => setRule("consistency_min_days", numeric(e.target.value))} placeholder="e.g. 5"/></Field>}</div>}
            </div>
            <div className="grid gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-3"><Field label={"Profit target ("+currency+")"}><input className={inputCls} type="number" min="0" step="0.01" value={rules.profit_target_amount ?? ""} onChange={(e) => setRule("profit_target_amount", numeric(e.target.value))} placeholder="Disabled"/></Field><Field label="Minimum trading days"><input className={inputCls} type="number" min="1" step="1" value={rules.minimum_trading_days ?? ""} onChange={(e) => setRule("minimum_trading_days", numeric(e.target.value))} placeholder="Disabled"/></Field><Field label="Profit split (%)"><input className={inputCls} type="number" min="0" max="100" step="0.01" value={rules.profit_split_pct ?? ""} onChange={(e) => setRule("profit_split_pct", numeric(e.target.value))}/></Field></div>
            {!remote&&<button disabled={saving} className="ref-btn primary"><Save size={15}/> {saving?"Saving…":"Save funded rules"}</button>}</fieldset></form>
        </Section>

        </div>
        <div hidden={view!=="history"} className="category-stack">
        <div className="category-triple"><RefMetric icon={Banknote} label="Recorded paid payouts" value={(detailError||detailBusy)?"—":money(paidTotal,currency)} tone="green" detail="Paid records only"/><RefMetric icon={Clock3} label="Requested / approved" value={(detailError||detailBusy)?"—":money(requestedTotal,currency)} tone="orange"/><RefMetric icon={History} label="Captured snapshots" value={detailError?"—":snapshots.length} tone="purple"/></div>
        <Section title="Account snapshots">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-zinc-500">Capture a timestamped record of the current calculated balance, equity and P/L.</p><button disabled={remote} onClick={() => void captureSnapshot()} className="rounded-md border border-white/10 px-3 py-2 text-xs text-zinc-200 hover:bg-white/5">Capture snapshot</button></div>
          {snapshots.length === 0 ? <p className="text-sm text-zinc-500">{detailBusy?"Loading snapshots…":detailError?"Snapshot history unavailable.":"No snapshots captured yet."}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase tracking-wider text-zinc-500"><tr><th className="py-2">Captured</th><th>Balance</th><th>Equity</th><th>Daily P/L</th><th>Total P/L</th><th>Status</th></tr></thead><tbody>{snapshots.slice(0, 10).map((snap) => <tr key={snap.id} className="border-t border-white/[0.06]"><td className="py-3 text-zinc-400">{new Date(snap.captured_at).toLocaleString()}</td><td className="font-mono text-zinc-200">{money(snap.balance, currency)}</td><td className="font-mono text-zinc-200">{money(snap.equity, currency)}</td><td className="font-mono text-zinc-300">{money(snap.daily_profit, currency)}</td><td className="font-mono text-zinc-300">{money(snap.total_profit, currency)}</td><td className="text-zinc-500">{snap.status}</td></tr>)}</tbody></table></div>}
        </Section>

        <Section title="Payout history">
          {!remote&&<form onSubmit={addPayout} className="mb-4 flex flex-wrap items-end gap-3"><Field label="Amount"><input className={`${inputCls} w-40`} type="number" min="0.01" step="0.01" required value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} placeholder="Amount"/></Field><Field label="Status"><select className={`${inputCls} w-40`} value={payoutStatus} onChange={(e) => setPayoutStatus(e.target.value)}><option value="requested">Requested</option><option value="approved">Approved</option><option value="paid">Paid</option><option value="rejected">Rejected</option></select></Field><button className="rounded-md border border-white/10 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5">Add payout record</button></form>}
          {payouts.length === 0 ? <p className="text-sm text-zinc-500">{detailBusy?"Loading payouts…":detailError?"Payout history unavailable.":"No payout records yet."}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase tracking-wider text-zinc-500"><tr><th className="py-2">Requested</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody>{payouts.map((p) => <tr key={p.id} className="border-t border-white/[0.06]"><td className="py-3 text-zinc-400">{new Date(p.requested_at).toLocaleDateString()}</td><td className="font-mono text-zinc-200">{money(p.amount, p.currency)}</td><td><select disabled={remote} aria-label={`Payout ${p.id} status`} className="rounded border border-white/10 bg-white/[0.05] px-2 py-1 text-xs text-zinc-200" value={p.status} onChange={(e) => void changePayoutStatus(p.id, e.target.value)}><option value="requested">Requested</option><option value="approved">Approved</option><option value="paid">Paid</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></td><td className="text-zinc-500">{p.reference || "—"}</td></tr>)}</tbody></table></div>}
        </Section>

        </div>
        <div className="flex items-start gap-3 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] p-4 text-xs text-amber-200/80"><AlertTriangle size={16} className="mt-0.5 shrink-0"/><p><strong>Important calculation limits:</strong> These results are based on trades saved in your journal. Unimported trades, commissions not recorded, deposits/withdrawals and floating P/L may make the figures differ from the firm's dashboard. Equity-based rules need a recent reading from the exact linked account; saved equity is shown for reference only. Trailing drawdown uses the highest balance recorded in journal trade history, not an official intraday high-water mark. Always verify eligibility and payout approval with your firm.</p></div>
      </>}
    </div>
  );
}
