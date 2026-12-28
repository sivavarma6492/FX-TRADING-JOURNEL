import { useCallback, useEffect, useState } from "react";
import { Download, Eye, FileText, Save, Trash2, CalendarDays, Sparkles, Archive, Search, ClipboardList } from "lucide-react";
import {RefMetric} from "../../components/ReferenceWidgets";
import {CategoryHeader,CategorySection,CategoryEmpty} from "../../components/CategoryWorkspace";
import { useScope } from "../../hooks/useScope";
import { API_BASE, api, type ReportBody, type ReportItem, type Account } from "../../lib/api";

const PERIODS: [string, string][] = [["today", "Today"], ["week", "Last 7 days"], ["month", "Last 30 days"], ["quarter", "Last 90 days"], ["year", "Last 12 months"], ["all", "All time"]];

export default function ReportsPage() {
  const { accountId,setScope } = useScope();
  const [period, setPeriod] = useState("week");
  const [withAi, setWithAi] = useState(false);
  const [aiUp, setAiUp] = useState(false);
  const [report, setReport] = useState<ReportBody | null>(null);
  const [list, setList] = useState<ReportItem[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [accounts,setAccounts]=useState<Account[]>([]),[accountsReady,setAccountsReady]=useState(false),[search,setSearch]=useState("");
  useEffect(()=>{let alive=true;api.accounts().then(a=>{if(alive){setAccounts(a);setAccountsReady(true)}}).catch(()=>{});return()=>{alive=false}},[]);
  const currencies=[...new Set(accounts.filter(a=>!accountId||String(a.id)===accountId).map(a=>a.currency))];const mixed=currencies.length>1;
  const body = { period, with_ai: withAi && aiUp, account_id: accountId ? Number(accountId) : null };

  const loadList = useCallback(() => api.reportList().then((r) => setList(r.reports)).catch((e) => setError(e.message)), []);
  useEffect(() => { void loadList(); api.aiStatus().then((s) => setAiUp(s.running && !!s.model)).catch(() => undefined); }, [loadList]);

  async function act(fn: () => Promise<void>) { setBusy(true); setError(""); setNote(""); try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  const preview = () => act(async () => setReport(await api.reportPreview(body)));
  const save = () => act(async () => { setReport(await api.reportSave(body)); setNote("Saved to your report history."); await loadList(); });
  const open = (id: number) => act(async () => setReport(await api.reportGet(id)));
  const remove = (id: number) => {if(window.confirm("Delete this saved report? Journal history is not affected."))return act(async()=>{await api.reportDelete(id);setReport(r=>r?.id===id?null:r);await loadList()})};
  const download = (id: number, title: string) => act(async () => {
    const res = await fetch(`${API_BASE}/api/reports/${id}/html`);
    if (!res.ok) throw new Error("Could not download the report.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a"); a.href = url; a.download = `${title.replace(/[^A-Za-z0-9 ._-]/g, "")}.html`; a.click(); URL.revokeObjectURL(url);
  });

  const visible=list.filter(r=>[r.title,r.period].join(" ").toLowerCase().includes(search.toLowerCase()));
  return <div className="page-enter ref-workspace category-workspace">
  <CategoryHeader title="Trading Reports Studio" subtitle="Build, preview and archive factual journal reports" icon={FileText} actions={<span className={"ref-pill "+(aiUp?"green":"")}>{aiUp?"Local AI ready":"Local AI offline"}</span>}/>
  {error&&<p className="category-status error" role="alert">{error}</p>}{note&&<p className="category-status" role="status">{note}</p>}
  <div className="ref-metrics"><RefMetric label="Saved reports" value={list.length} icon={Archive} tone="purple"/><RefMetric label="With AI commentary" value={list.filter(r=>r.has_ai).length} icon={Sparkles} tone="blue"/><RefMetric label="Selected period" value={PERIODS.find(([v])=>v===period)?.[1]??period} icon={CalendarDays} tone="green"/><RefMetric label="Report preview" value={report?report.id?"Saved":"Draft":"Not generated"} icon={Eye} tone="orange" detail="Actual journal records"/></div>
  <div className="category-report-grid">
   <div className="category-stack">
    <CategorySection title="Report generator" icon={ClipboardList}><div className="category-stack">
     <label><span className="ref-label">Trading account</span><select className="ref-select" value={accountId} disabled={busy} onChange={e=>setScope(e.target.value?Number(e.target.value):"all")}><option value="">All accounts</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></label>
     <label><span className="ref-label">Reporting period</span><select className="ref-select" disabled={busy} value={period} onChange={e=>setPeriod(e.target.value)}>{PERIODS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label className="category-list-item"><span className="category-item-icon"><Sparkles size={19}/></span><div className="flex-1 min-w-0"><div className="category-item-title">Local AI commentary</div><p className="category-item-sub">{aiUp?"Optional journal-based commentary":"Start Ollama and select a model in the AI assistant"}</p></div><input type="checkbox" checked={withAi&&aiUp} disabled={!aiUp||busy} onChange={e=>setWithAi(e.target.checked)}/></label>
     {mixed&&<p className="category-status error">Select one account to generate a report without combining different currencies.</p>}
     <div className="ref-actions"><button className="ref-btn" disabled={busy||mixed||!accountsReady} onClick={()=>void preview()}><Eye size={16}/>{busy?"Working…":"Preview report"}</button><button className="ref-btn primary" disabled={busy||mixed||!accountsReady} onClick={()=>void save()}><Save size={16}/> Save report</button></div>
    </div><p className="ref-note">The journal calculates all numbers. AI commentary is optional and never substitutes for actual market or journal records.</p></CategorySection>
    <CategorySection title="Saved report library" icon={Archive} action={<span className="ref-pill">{visible.length} records</span>}><div className="relative mb-3"><input className="ref-input" aria-label="Search saved reports" placeholder="Search title or period" value={search} onChange={e=>setSearch(e.target.value)}/></div>{visible.length?<div className="category-scroll-list">{visible.map(r=><div className="category-list-item" key={r.id} aria-pressed={report?.id===r.id}><span className="category-item-icon"><FileText size={21}/></span><div className="min-w-0 flex-1"><b className="category-item-title">{r.title}</b><p className="category-item-sub">{new Date(r.created_at).toLocaleString()} · {r.has_ai?"AI commentary":"Journal only"}</p><div className="ref-actions mt-2"><button className="ref-btn" disabled={busy} onClick={()=>void open(r.id)}><Eye size={14}/> View</button><button className="ref-btn" disabled={busy} onClick={()=>void download(r.id,r.title)} aria-label={"Download "+r.title}><Download size={14}/></button><button className="ref-btn" disabled={busy} onClick={()=>void remove(r.id)} aria-label={"Delete "+r.title}><Trash2 size={14}/></button></div></div></div>)}</div>:<CategoryEmpty icon={Search} title="No matching saved reports">Generate a report, then save it to this library.</CategoryEmpty>}</CategorySection>
   </div>
   <CategorySection title="Report preview" icon={FileText} action={report?.id!=null?<button className="ref-btn primary" disabled={busy} onClick={()=>void download(report.id!,report.title)}><Download size={15}/> Download HTML</button>:<span className="ref-pill">{report?"Draft":"Preview"}</span>}>
    {report?<div className="category-document" data-testid="report-text"><div className="category-subtle mb-3">{report.has_ai?"Journal report with local AI commentary":"Journal report · computed data"}</div><ReportText md={report.markdown}/>{report.id!=null&&<p className="ref-note mt-4">Download the report as HTML, open it in a browser and print to PDF if needed.</p>}</div>:<CategoryEmpty icon={FileText} title="Create your first preview">Choose the account and period on the left, then preview the report. Saved reports can also be opened here.</CategoryEmpty>}
   </CategorySection>
  </div></div>
}

/** Shows the report's simple markdown (headings, bullets, paragraphs) as normal text. */
function ReportText({ md }: { md: string }) {
  return (
    <>
      {md.split("\n").map((l, i) => {
        if (l.startsWith("# ")) return <h3 key={i} >{l.slice(2)}</h3>;
        if (l.startsWith("## ")) return <h4 key={i} >{l.slice(3)}</h4>;
        if (l.startsWith("- ")) return <p key={i} className="flex gap-2"><span aria-hidden>•</span><span>{l.slice(2)}</span></p>;
        return l.trim() ? <p key={i} className="whitespace-pre-wrap">{l}</p> : null;
      })}
    </>
  );
}
