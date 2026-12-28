import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Award, Banknote, BriefcaseBusiness,
  FileBadge, FileUp, Filter, Medal, Plus, Receipt, Trash2,
  TrendingUp, Trophy, Wallet, X,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import MetricCard from "../../components/MetricCard";
import PayoutPanels, { payoutSums } from "./PayoutPanels";
import PageHeader from "../../components/PageHeader";
import { API_BASE, api, type FundedProfile, type PortfolioOverview } from "../../lib/api";

const currency = (value: number, code: string) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency: code, maximumFractionDigits: 2 }).format(value);
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleDateString() : "—";

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`glass p-5 ${className}`}>{children}</section>;
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-white/15 px-5 py-10 text-center text-sm text-zinc-500">{children}</div>;
}

export default function AchievementsPage() {
  const [data, setData] = useState<PortfolioOverview | null>(null);
  const [profiles, setProfiles] = useState<FundedProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"overview" | "payouts" | "certificates" | "timeline">("overview");
  const [brokerFilter, setBrokerFilter] = useState("all");
  const [showPayout, setShowPayout] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);
  const [showAchievement, setShowAchievement] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [overview, funded] = await Promise.all([api.portfolioOverview(), api.fundedProfiles()]);
      setData(overview); setProfiles(funded.items);
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const filteredPayouts = useMemo(() => (data?.payouts ?? []).filter(p =>
    brokerFilter === "all" || p.broker_name === brokerFilter), [data, brokerFilter]);
  const currencies = Object.entries(data?.received_by_currency ?? {});
  const firstCurrency = currencies[0]?.[0] ?? "USD";
  const sums = data ? payoutSums(data, firstCurrency) : null;

  async function submitPayout(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await api.createPortfolioPayout({
        profile_id: Number(fd.get("profile_id")), amount: Number(fd.get("amount")),
        currency: String(fd.get("currency") || "USD"), status: String(fd.get("status")),
        reference: String(fd.get("reference") || ""), notes: String(fd.get("notes") || ""),
        requested_at: String(fd.get("requested_at") || "") || undefined,
        paid_at: String(fd.get("paid_at") || "") || undefined,
      });
      setShowPayout(false); await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function submitCertificate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const fd = new FormData(form);
    const file = fd.get("file") as File;
    if (!file || !file.size) { setError("Choose a certificate file first."); return; }
    const fields: Record<string, string> = {
      title: String(fd.get("title")), broker_name: String(fd.get("broker_name") || ""),
      category: String(fd.get("category")), description: String(fd.get("description") || ""),
      achievement_date: String(fd.get("achievement_date") || ""),
      profile_id: String(fd.get("profile_id") || ""),
    };
    Object.keys(fields).forEach(k => { if (!fields[k]) delete fields[k]; });
    setBusy(true);
    try { await api.uploadCertificate(file, fields); setShowCertificate(false); form.reset(); await load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function submitAchievement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await api.addAchievement({ title: String(fd.get("title")), broker_name: String(fd.get("broker_name") || ""),
        category: String(fd.get("category")), achieved_at: String(fd.get("achieved_at") || "") || undefined,
        notes: String(fd.get("notes") || ""), profile_id: Number(fd.get("profile_id")) || null });
      setShowAchievement(false); await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return <div className="page-enter space-y-6">
    <PageHeader title="Payout & Achievements" subtitle="Your trading journey, payout history and proof of progress." icon={Trophy}
      actions={<>
        <button onClick={() => setShowPayout(true)} className="pill !bg-emerald-400 !text-emerald-950 !border-emerald-300 font-extrabold shadow-[0_0_20px_-4px_rgba(52,211,153,0.9)] hover:brightness-110"><Plus className="h-4 w-4"/> Record payout</button>
        <button onClick={() => setShowCertificate(true)} className="pill hover:brightness-125"><FileUp className="h-4 w-4"/> Upload certificate</button>
      </>}/>

    {error && <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm font-semibold text-rose-400">{error}<button className="float-right" onClick={() => setError("")}><X className="h-4 w-4"/></button></div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard tone="green" icon={Wallet} label="Total Payouts" value={currency(sums?.paid ?? 0, firstCurrency)} sub={sums?.change != null ? `${sums.change >= 0 ? "▲ +" : "▼ "}${sums.change}% this month vs last` : `${sums?.nPaid ?? 0} paid record${sums?.nPaid === 1 ? "" : "s"} · received only`}/>
      <StatCard tone="blue" icon={Banknote} label="Pending Payouts" value={currency(sums?.pending ?? 0, firstCurrency)} sub={`${sums?.nPending ?? 0} request${sums?.nPending === 1 ? "" : "s"} waiting`}/>
      <StatCard tone="purple" icon={Medal} label="Approved Payouts" value={currency(sums?.approved ?? 0, firstCurrency)} sub={`${sums?.nApproved ?? 0} approved, not yet paid`}/>
      <StatCard tone="amber" icon={BriefcaseBusiness} label="Active Brokers" value={String(data?.active_brokers ?? 0)} sub="Firms with payout history"/>
    </div>
    <div className="grid gap-4 sm:grid-cols-3">
      <MetricCard tone="amber" icon={Trophy} label="Challenges passed" value={String(data?.challenges_passed ?? 0)} sub="From certificates and milestones"/>
      <MetricCard tone="cyan" icon={BriefcaseBusiness} label="Funded accounts" value={String(data?.funded_accounts_count ?? 0)} sub="Profiles in your funded tracker"/>
      <MetricCard tone="purple" icon={Receipt} label="Payout transactions" value={String(data?.total_payout_records ?? 0)} sub={`${data?.total_certificates ?? 0} certificate${data?.total_certificates === 1 ? "" : "s"} uploaded`}/>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="range-switch !p-1" role="tablist">
        {(["overview","payouts","certificates","timeline"] as const).map(t => <button key={t} role="tab" aria-selected={tab===t} aria-pressed={tab===t} onClick={() => setTab(t)} className="!px-4 !py-2 !text-sm capitalize">{t}</button>)}
      </div>
      <div className="flex items-center gap-2">
        <Filter className="h-4 w-4 text-zinc-500"/>
        <select value={brokerFilter} onChange={e => setBrokerFilter(e.target.value)} className="account-scope-select rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
          <option value="all">All brokers</option>{(data?.brokers ?? []).map(b => <option key={b.broker_name} value={b.broker_name}>{b.broker_name}</option>)}
        </select>
      </div>
    </div>

    {loading ? <Card><div className="py-12 text-center text-sm text-zinc-500">Loading your payout portfolio…</div></Card> : !data ? <Empty>Portfolio data could not be loaded.</Empty> : <>
      {tab === "overview" && <>
        <PayoutPanels data={data} code={firstCurrency} onTab={setTab} onUpload={() => setShowCertificate(true)}/>
        <Card><div className="mb-4 flex items-center justify-between"><div><h3 className="font-extrabold text-title">Broker earnings</h3><p className="mt-1 text-xs font-medium text-zinc-400">Individual totals are kept separate by currency.</p></div><TrendingUp className="h-5 w-5 text-emerald-400"/></div>
          {data.brokers.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs uppercase tracking-wider text-zinc-400"><tr><th className="pb-3">Broker / firm</th><th className="pb-3">Paid</th><th className="pb-3">Pending</th><th className="pb-3">Payouts</th></tr></thead><tbody>{data.brokers.map(b=><tr key={b.broker_name} className="border-t border-white/10"><td className="py-3 font-extrabold broker-name-emphasis">{b.broker_name}</td><td className="py-3 font-mono font-bold text-emerald-400">{Object.keys(b.paid).length ? Object.entries(b.paid).map(([c,v])=><div key={c}>{currency(v,c)}</div>) : "—"}</td><td className="py-3 font-mono font-bold text-sky-400">{Object.keys(b.pending).length ? Object.entries(b.pending).map(([c,v])=><div key={c}>{currency(v,c)}</div>) : "—"}</td><td className="py-3 text-zinc-300">{b.count}</td></tr>)}</tbody></table></div> : <Empty>No payout records yet. Record a payout linked to one of your funded profiles.</Empty>}
        </Card>
      </>}

      {tab === "payouts" && <Card><div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-zinc-100">Payout history</h3><p className="text-xs text-zinc-500">All payout records linked to your funded profiles.</p></div><button onClick={()=>setShowPayout(true)} className="rounded-xl bg-emerald-400 px-3 py-2 text-xs font-semibold text-slate-950"><Plus className="mr-1 inline h-4 w-4"/> Add payout</button></div><PayoutTable rows={filteredPayouts} onStatus={async row=>{await api.updateFundedPayout(row.profile_id,row.id,{status:row.status,reference:row.reference ?? undefined,notes:row.notes ?? undefined});await load();}} onDelete={async id=>{if(confirm("Delete this payout record?")){await api.deletePortfolioPayout(id);await load();}}}/></Card>}

      {tab === "certificates" && <Card><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-zinc-100">Certificate vault</h3><p className="text-xs text-zinc-500">Evaluation, funded-account and payout proof in one place.</p></div><button onClick={()=>setShowCertificate(true)} className="rounded-xl bg-emerald-400 px-3 py-2 text-xs font-semibold text-slate-950"><FileUp className="mr-1 inline h-4 w-4"/> Upload certificate</button></div>
        {data.certificates.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{data.certificates.map(c=><div key={c.id} className="rounded-2xl border border-white/10 bg-white/5 p-4"><div className="mb-3 flex items-center justify-between"><div className="rounded-xl bg-violet-400/15 p-2 text-violet-500"><FileBadge className="h-5 w-5"/></div><span className="rounded-full bg-emerald-400/10 px-2 py-1 text-[0.625rem] font-semibold uppercase text-emerald-400">{c.category}</span></div><h4 className="font-semibold text-zinc-100">{c.title}</h4><p className="mt-1 text-xs text-zinc-500">{c.broker_name || "Personal"} · {dateLabel(c.achievement_date)}</p><p className="mt-2 truncate text-xs text-zinc-500">{c.original_filename}</p><div className="mt-4 flex gap-2"><a target="_blank" rel="noreferrer" href={`${API_BASE}/api/portfolio/certificates/${c.id}/file`} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:bg-white/10">Preview / download</a><button onClick={async()=>{if(confirm("Delete this certificate?")){await api.deleteCertificate(c.id);await load();}}} className="rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-400"><Trash2 className="h-3.5 w-3.5"/></button></div></div>)}</div> : <Empty><Award className="mx-auto mb-2 h-8 w-8"/>Your certificate gallery is waiting for its first achievement.</Empty>}
      </Card>}

      {tab === "timeline" && <Card><div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-zinc-100">Achievement timeline</h3><p className="text-xs text-zinc-500">A chronological record of your trading milestones.</p></div><button onClick={()=>setShowAchievement(true)} className="rounded-xl bg-emerald-400 px-3 py-2 text-xs font-semibold text-slate-950"><Plus className="mr-1 inline h-4 w-4"/> Add milestone</button></div>
        {data.achievements.length ? <div className="space-y-4">{data.achievements.map((a,i)=><div key={a.id} className="relative flex gap-4"><div className="flex flex-col items-center"><div className="rounded-full border border-emerald-400/30 bg-emerald-400/10 p-2 text-emerald-400">{a.category==="payout"?<Wallet className="h-4 w-4"/>:<Medal className="h-4 w-4"/>}</div>{i!==data.achievements.length-1&&<div className="mt-2 h-full w-px bg-gradient-to-b from-emerald-400/40 to-transparent"/>}</div><div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold text-zinc-100">{a.title}</h4><span className="text-xs text-zinc-500">{dateLabel(a.achieved_at)}</span></div><p className="mt-1 text-xs text-zinc-500">{a.broker_name || "Personal milestone"} · {a.category}</p>{a.notes&&<p className="mt-2 text-sm text-zinc-400">{a.notes}</p>}</div><button onClick={async()=>{if(confirm("Delete this milestone?")){await api.deleteAchievement(a.id);await load();}}} className="self-start rounded-lg p-2 text-zinc-500 hover:text-rose-400"><Trash2 className="h-4 w-4"/></button></div>)}</div> : <Empty><Trophy className="mx-auto mb-2 h-8 w-8"/>Your journey starts with the first milestone you record.</Empty>}
      </Card>}
    </>}
    {showPayout && <Modal title="Record a payout" onClose={()=>setShowPayout(false)}><form onSubmit={submitPayout} className="space-y-3">
      <label className="block text-xs text-zinc-500">Funded account / broker<select required name="profile_id" className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-white">{profiles.map(p=><option key={p.profile_id} value={p.profile_id}>{p.firm_name} · {p.profile_name}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3"><Field label="Amount" name="amount" type="number" required/><Field label="Currency" name="currency" defaultValue="USD"/></div>
      <div className="grid grid-cols-2 gap-3"><Field label="Request date" name="requested_at" type="date"/><Field label="Received date" name="paid_at" type="date"/></div>
      <label className="block text-xs text-zinc-500">Status<select name="status" className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-white"><option value="requested">Requested</option><option value="approved">Approved</option><option value="paid">Paid / received</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></label>
      <Field label="Transaction reference" name="reference"/><Field label="Notes" name="notes"/>
      <button disabled={busy||profiles.length===0} className="w-full rounded-xl bg-emerald-400 p-3 font-semibold text-slate-950 disabled:opacity-50">{busy?"Saving…":"Save payout record"}</button>{profiles.length===0&&<p className="text-xs text-amber-500">Create a funded account profile first in Funded Account.</p>}
    </form></Modal>}
    {showCertificate && <Modal title="Upload achievement certificate" onClose={()=>setShowCertificate(false)}><form onSubmit={submitCertificate} className="space-y-3">
      <Field label="Certificate title" name="title" required placeholder="e.g. Evaluation Phase 1 Passed"/>
      <div className="grid grid-cols-2 gap-3"><Field label="Broker / firm" name="broker_name" placeholder="Atlas Funded"/><label className="block text-xs text-zinc-500">Category<select name="category" className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-white">{["evaluation","phase1","phase2","funded","verification","payout","receipt","other"].map(x=><option key={x} value={x}>{x}</option>)}</select></label></div>
      <label className="block text-xs text-zinc-500">Link funded profile (optional)<select name="profile_id" className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-white"><option value="">Not linked</option>{profiles.map(p=><option key={p.profile_id} value={p.profile_id}>{p.firm_name} · {p.profile_name}</option>)}</select></label>
      <Field label="Achievement date" name="achievement_date" type="date"/><Field label="Description" name="description"/>
      <input ref={fileRef} required name="file" type="file" accept=".pdf,image/png,image/jpeg,image/webp" className="w-full rounded-xl border border-dashed border-white/20 p-4 text-sm text-zinc-400"/>
      <p className="text-xs text-zinc-500">PDF, PNG, JPG or WEBP · Maximum 15 MB.</p>
      <button disabled={busy} className="w-full rounded-xl bg-emerald-400 p-3 font-semibold text-slate-950">{busy?"Uploading…":"Save certificate"}</button>
    </form></Modal>}
    {showAchievement && <Modal title="Add a milestone" onClose={()=>setShowAchievement(false)}><form onSubmit={submitAchievement} className="space-y-3">
      <Field label="Achievement title" name="title" required placeholder="e.g. First funded account"/>
      <Field label="Broker / firm" name="broker_name"/>
      <label className="block text-xs text-zinc-500">Category<select name="category" className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-white"><option value="milestone">Milestone</option><option value="evaluation">Evaluation passed</option><option value="funded">Funded</option><option value="payout">Payout</option></select></label>
      <label className="block text-xs text-zinc-500">Linked profile<select name="profile_id" className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-white"><option value="">Personal</option>{profiles.map(p=><option key={p.profile_id} value={p.profile_id}>{p.firm_name} · {p.profile_name}</option>)}</select></label>
      <label className="block text-xs text-zinc-500">Attach certificate (optional)<select name="certificate_id" className="mt-1 w-full rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-white"><option value="">No certificate</option>{(data?.certificates ?? []).map(c=><option key={c.id} value={c.id}>{c.title} · {c.broker_name}</option>)}</select></label>
      <Field label="Achievement date" name="achieved_at" type="date"/><Field label="Notes" name="notes"/>
      <button disabled={busy} className="w-full rounded-xl bg-emerald-400 p-3 font-semibold text-slate-950">{busy?"Saving…":"Save milestone"}</button>
    </form></Modal>}
  </div>;
}

function PayoutTable({ rows, onDelete, onStatus }: { rows: PortfolioOverview["payouts"]; onDelete?: (id:number)=>void; onStatus?: (row: PortfolioOverview["payouts"][number])=>void }) {
  if (!rows.length) return <Empty>No payout records match this filter.</Empty>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="text-xs uppercase tracking-wider text-zinc-500"><tr><th className="pb-3">Broker / account</th><th className="pb-3">Amount</th><th className="pb-3">Requested</th><th className="pb-3">Received</th><th className="pb-3">Status</th>{onDelete&&<th/>}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t border-white/10"><td className="py-3"><div className="font-medium text-zinc-100">{r.broker_name}</div><div className="text-xs text-zinc-500">{r.account_name}</div></td><td className="py-3 font-mono text-zinc-200">{currency(r.amount,r.currency)}</td><td className="py-3 text-zinc-400">{dateLabel(r.requested_at)}</td><td className="py-3 text-zinc-400">{dateLabel(r.paid_at)}</td><td className="py-3">{onStatus ? <select value={r.status} onChange={e=>onStatus({...r,status:e.target.value})} className="account-scope-select rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[0.625rem] uppercase"><option value="requested">Requested</option><option value="approved">Approved</option><option value="paid">Paid</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select> : <span className={`rounded-full px-2 py-1 text-[0.625rem] font-semibold uppercase ${r.status==="paid"?"bg-emerald-400/10 text-emerald-400":r.status==="rejected"?"bg-rose-400/10 text-rose-400":"bg-amber-400/10 text-amber-500"}`}>{r.status}</span>}</td>{onDelete&&<td><button onClick={()=>onDelete(r.id)} className="rounded-lg p-2 text-zinc-500 hover:text-rose-400"><Trash2 className="h-4 w-4"/></button></td>}</tr>)}</tbody></table></div>;
}
function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose:()=>void }) {
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md" onMouseDown={onClose}><div className="glass-pop max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6" onMouseDown={e=>e.stopPropagation()}><div className="mb-5 flex items-center justify-between"><h3 className="text-lg font-semibold text-zinc-100">{title}</h3><button onClick={onClose} className="rounded-lg p-2 text-zinc-400 hover:bg-white/10"><X className="h-5 w-5"/></button></div>{children}</div></div>;
}
function Field({label,name,type="text",required=false,defaultValue,placeholder}:{label:string;name:string;type?:string;required?:boolean;defaultValue?:string;placeholder?:string}) {
  return <label className="block text-xs text-zinc-500">{label}<input name={name} type={type} required={required} defaultValue={defaultValue} placeholder={placeholder} step={type==="number"?"0.01":undefined} className="mt-1 w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-zinc-100 placeholder:text-zinc-600"/></label>;
}
