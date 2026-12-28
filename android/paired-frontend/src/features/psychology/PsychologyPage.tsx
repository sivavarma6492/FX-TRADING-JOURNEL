import { useCallback, useEffect, useRef, useState } from "react";
import { BarChart3, Trophy, Scale, Wallet, Bot, Activity, AlertTriangle, BookOpen, Rocket, Brain, CheckCircle2, Flame as FlameIcon, Lightbulb, OctagonAlert, Sun, Waves, HeartPulse, ListChecks, Save } from "lucide-react";
import {Link} from "react-router-dom";
import {RefPanel,RefMetric,RefRing,RefChart,RefBar,fmtMoney,fmtNumber,fmtPct,dayLabel} from "../../components/ReferenceWidgets";
import { Field, Section, inputCls } from "../../components/Field";
import { useScope } from "../../hooks/useScope";
import { api, type PsyBucket, type PsyCheckin, type PsyInsights, type PsyReadiness, type PsyTilt, type PsyToReview, type PsyWeekly, type DashboardData, type Account, type Trade } from "../../lib/api";

const money = (v: number | null | undefined) => (v == null ? "—" : `${v < 0 ? "-" : ""}${Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function PsychologyPage() {
  const { accountId } = useScope();
  const [error, setError] = useState("");
  const [insights, setInsights] = useState<PsyInsights | null>(null);
  const [queue, setQueue] = useState<PsyToReview[]>([]);
  const [checkins, setCheckins] = useState<PsyCheckin[]>([]);
  const [options, setOptions] = useState<{ emotions: string[]; mistakes: string[]; biases: Record<string, string>; ready_checks: string[] }>({ emotions: [], mistakes: [], biases: {}, ready_checks: [] });
  const [tilt, setTilt] = useState<PsyTilt | null>(null);
  const [ready, setReady] = useState<PsyReadiness | null>(null);
  const [weekly, setWeekly] = useState<PsyWeekly | null>(null);

  const [dashboard,setDashboard]=useState<DashboardData|null>(null);
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [recent,setRecent]=useState<Trade[]>([]);
  const [question,setQuestion]=useState("");
  const requestId=useRef(0);
  const load = useCallback(() => {
    const mine=++requestId.current;
    setInsights(null);setDashboard(null);setRecent([]);setQueue([]);setTilt(null);setWeekly(null);
    Promise.all([api.psyInsights(accountId), api.psyToReview(accountId), api.psyCheckins(), api.psyOptions(), api.psyTilt(accountId), api.psyReadiness(today()), api.psyWeekly(accountId),api.dashboard({account_id:accountId}),api.accounts(),api.trades({account_id:accountId,status:"closed",sort:"entry_time",order:"desc",limit:5})])
      .then(([i, q, c, o, t, r, w,d,a,tr]) => { if(mine!==requestId.current)return;setInsights(i); setQueue(q.trades); setCheckins(c.checkins); setOptions(o); setTilt(t); setReady(r); setWeekly(w);setDashboard(d);setAccounts(a);setRecent(tr.items); setError(""); })
      .catch((e) => {if(mine===requestId.current)setError((e as Error).message)});
  }, [accountId]);
  useEffect(() => { load(); return()=>{requestId.current++}; }, [load]);
  const currencies=[...new Set(accounts.filter(a=>!accountId||String(a.id)===accountId).map(a=>a.currency))];
  const currency=currencies.length===1?currencies[0]:undefined;
  const k=dashboard?.kpis;
  const plan=insights?.plan, known=plan?plan.followed.trades+plan.broke.trades:0;
  const followed=plan&&known?plan.followed.trades/known*100:null;
  const scores=insights?.discipline??[], rated=scores.reduce((a,x)=>a+x.trades,0);
  const score=rated?Math.round(scores.reduce((a,x)=>a+x.score*x.trades,0)/rated*20):null;
  const ordered=[...checkins].sort((a,b)=>a.day.localeCompare(b.day)).slice(-30);
  const rating=(n:number|null)=>n===null?null:n*20;
  const emotion=ordered.map(c=>({date:dayLabel(c.day),mood:rating(c.mood),focus:rating(c.focus),stress:rating(c.stress)}));
  const avg=(key:"mood"|"focus"|"stress")=>{const values=ordered.map(c=>c[key]).filter((v):v is number=>v!==null);return values.length?values.reduce((a,b)=>a+b,0)/values.length*20:null};
  const days=new Set([...ordered.map(c=>c.day),...(dashboard?.daily??[]).map(d=>d.date)]);
  const comparison=[...days].sort().slice(-30).map(day=>{const d=dashboard?.daily.find(x=>x.date===day),c=ordered.find(x=>x.day===day);return {date:dayLabel(day),win:d&&d.trades?d.wins/d.trades*100:null,focus:c?rating(c.focus):null}});
  const mistakes=[...(insights?.mistakes??[])].sort((a,b)=>b.trades-a.trades);
  return <div className="page-enter ref-workspace">
    <header className="ref-workspace-header"><div className="ref-head-left"><div className="ref-head-icon"><Brain size={31}/></div><div><h1>Trading Psychology</h1><p>Understand your mindset. Improve your discipline.</p></div></div><span className="ref-pill">{accountId?accounts.find(a=>String(a.id)===accountId)?.name??"Selected account":"All journal accounts"}</span></header>
    {error&&<p role="alert" className="ref-callout">{error}</p>}
    <div className="ref-metrics five">
      <RefMetric icon={BarChart3} tone="green" label="Total Trades" value={fmtNumber(k?.total_trades)} detail="Closed journal trades"/>
      <RefMetric icon={Trophy} tone="orange" label="Win Rate" value={fmtPct(k?.win_rate)} detail="Recorded results"/>
      <RefMetric icon={Scale} tone="blue" label="Avg R:R" value={k?.avg_rr==null?"—":fmtNumber(k.avg_rr)+" : 1"} detail={k?.rr_trades? k.rr_trades+" trades with R:R":"No R:R records"}/>
      <RefMetric icon={Wallet} label="Net P/L" value={currency?fmtMoney(k?.total_pl,currency):"—"} detail={currencies.length>1?"Mixed currencies":currency??"No account"}/>
      <RefMetric icon={Brain} tone="green" label="Psychology Score" value={score==null?"—":score+" / 100"} detail={rated? rated+" self-rated reviews":"Complete a trade review"}/>
    </div>
    <div className="ref-row ref-psy-main">
      <RefPanel title="Trading Psychology Insights" icon={Brain} action={<Link className="ref-btn" to="/ai?task=mistakes">AI Analysis →</Link>}>
        <div className="ref-compact-calculator"><RefRing value={score} label={score} note="/100"/><div className="ref-list"><div><span>Plan followed</span><b>{fmtPct(followed)}</b></div><div><span>Trades reviewed</span><b>{insights?.trades_reviewed??"—"}</b></div><div><span>Re-entry after loss</span><b>{insights?.after_loss.within_window.trades??"—"}</b></div><div><span>Waiting for review</span><b>{queue.length>=15?"15+":queue.length}</b></div></div></div>
        <p className="ref-note">Score is the average self-rated discipline in your trade reviews, not a medical assessment.</p>
      </RefPanel>
      <RefPanel title="Emotional State Trend" icon={Activity}><RefChart rows={emotion} lines={[{key:"mood",label:"Mood",color:"#10aa76"},{key:"focus",label:"Focus",color:"#8256d7"},{key:"stress",label:"Stress",color:"#ee9e31"}]} domain={[0,100]} unit="%" empty="Record a daily check-in to see your mood, focus and stress trend."/><p className="ref-note">Last 30 recorded check-ins · personal self-ratings (1–5 scaled to 100%).</p></RefPanel>
    </div>
    <div className="ref-row ref-psy-middle">
      <RefPanel title="Performance vs Psychology" icon={BarChart3}><RefChart rows={comparison} lines={[{key:"win",label:"Daily win rate",color:"#10aa76"},{key:"focus",label:"Self-rated focus",color:"#8256d7"}]} domain={[0,100]} unit="%"/><p className="ref-note">Shows recorded daily values; association is not causation.</p></RefPanel>
      <RefPanel title="Key Psychology Metrics" icon={HeartPulse}><RefBar label="Discipline" value={score}/><RefBar label="Plan adherence" value={followed} tone="blue"/><RefBar label="Mood" value={avg("mood")} tone="purple"/><RefBar label="Focus" value={avg("focus")} tone="orange"/><RefBar label="Stress" value={avg("stress")} tone="red"/><p className="ref-note">Based on your check-ins and reviews.</p></RefPanel>
      <RefPanel title="Common Mistakes" icon={AlertTriangle} tone="red" action={<a className="ref-btn" href="#psychology-details">View all ↓</a>}><div className="ref-list">{mistakes.length?mistakes.slice(0,5).map(m=><div key={m.mistake}><span>{m.mistake}</span><b className="ref-pill red">{m.trades} {m.trades===1?"time":"times"}</b></div>):<p className="ref-empty">No mistakes recorded. Review your trades to identify patterns.</p>}</div></RefPanel>
    </div>
    <div className="ref-row ref-psy-bottom">
      <RefPanel title="Ask SAAHO Anything" icon={Bot}><div className="ref-chat-bubble">Ask about your discipline, repeated mistakes or adherence to your trading plan.</div><div className="ref-actions mt-3"><input aria-label="Psychology question" className="ref-input" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Type your question…" maxLength={500}/><Link className="ref-btn primary" to={"/ai?task=ask&question="+encodeURIComponent(question||"How can I improve my trading discipline?")}>Ask SAAHO →</Link></div></RefPanel>
      <RefPanel title="Recent Trade Journal" icon={BookOpen} action={<Link className="ref-btn" to="/journal">View all →</Link>}>{recent.length?<table className="ref-table"><thead><tr><th>Date</th><th>Trade</th><th>Net P/L</th></tr></thead><tbody>{recent.map(t=><tr key={t.id}><td>{dayLabel(t.exit_time??t.entry_time)}</td><td>{t.symbol} · {t.direction}</td><td>{fmtMoney(t.net_pl,accounts.find(a=>a.id===t.account_id)?.currency)}</td></tr>)}</tbody></table>:<p className="ref-empty">No closed trades yet.</p>}</RefPanel>
      <RefPanel title="Pro Tip from SAAHO" icon={Rocket}><div className="ref-callout">Record why you entered, whether you followed your plan, and what you learned before your next session.</div><a href="#psychology-checkin" className="ref-btn primary mt-3">Daily check-in →</a></RefPanel>
    </div>
    <div id="psychology-checkin"><CheckinCard checkins={checkins} readyChecks={options.ready_checks} onSaved={load} setError={setError}/></div>
    <div id="psychology-details" className="space-y-3"><details><summary>Before you trade and readiness checklist</summary><BeforeYouTrade tilt={currency?tilt:null} ready={ready}/></details><ReviewCard queue={queue} mistakes={options.mistakes} biases={options.biases} onSaved={load} setError={setError}/><details><summary>Weekly reflection and detailed psychology insights</summary><WeeklyCard weekly={weekly}/>{currency?<InsightsCard insights={insights}/>:<p className="ref-note">Select a single-currency account to view monetary comparisons.</p>}</details></div>
    <p className="ref-note">A personal journaling and self-awareness tool, not therapy or diagnosis. Check-ins are personal; trade statistics follow your selected account.</p>
  </div>;
}

function Rating({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-zinc-500">{label}</span>
      <div className="range-switch" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(value === n ? null : n)}>{n}</button>)}
      </div>
    </div>
  );
}

function CheckinCard({ checkins, readyChecks, onSaved, setError }: { checkins: PsyCheckin[]; readyChecks: string[]; onSaved: () => void; setError: (e: string) => void }) {
  const day = today();
  const existing = checkins.find((c) => c.day === day);
  const [f, setF] = useState({ mood: null as number | null, focus: null as number | null, stress: null as number | null, sleep: "", plan: "", reflection: "", checks: [] as string[] });
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (existing) setF({ mood: existing.mood, focus: existing.focus, stress: existing.stress, sleep: existing.sleep_hours?.toString() ?? "", plan: existing.plan ?? "", reflection: existing.reflection ?? "", checks: existing.ready_checks ?? [] });
  }, [existing?.id]);

  async function save() {
    setError(""); setMsg("");
    const sleep = f.sleep.trim() === "" ? null : Number(f.sleep);
    if (sleep !== null && !(sleep >= 0 && sleep <= 24)) return setError("Sleep hours must be a number from 0 to 24.");
    try {
      await api.psySaveCheckin({ day, mood: f.mood, focus: f.focus, stress: f.stress, sleep_hours: sleep, plan: f.plan, reflection: f.reflection, ready_checks: f.checks });
      setMsg("Saved."); onSaved();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Section title={`Daily check-in · ${day}`}>
      <div className="flex flex-wrap items-end gap-5">
        <Rating label="Mood" value={f.mood} onChange={(v) => setF({ ...f, mood: v })} />
        <Rating label="Focus" value={f.focus} onChange={(v) => setF({ ...f, focus: v })} />
        <Rating label="Stress" value={f.stress} onChange={(v) => setF({ ...f, stress: v })} />
        <div className="w-32"><Field label="Sleep (hours)"><input className={inputCls} inputMode="decimal" value={f.sleep} onChange={(e) => setF({ ...f, sleep: e.target.value })} aria-label="Sleep hours" /></Field></div>
      </div>
      <fieldset className="mt-4">
        <legend className="mb-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Before I trade today (tick what is true)</legend>
        <div className="grid gap-1.5 md:grid-cols-2">{readyChecks.map((c) => (
          <label key={c} className="flex items-start gap-2 text-sm font-medium text-zinc-300">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-500" checked={f.checks.includes(c)} onChange={() => setF({ ...f, checks: f.checks.includes(c) ? f.checks.filter((x) => x !== c) : [...f.checks, c] })} />{c}
          </label>))}</div>
      </fieldset>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field label="Today's plan and rules"><textarea className={`${inputCls} min-h-[84px]`} value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} placeholder="Which setups will I take? Max trades? Where do I stop?" /></Field>
        <Field label="End of day reflection"><textarea className={`${inputCls} min-h-[84px]`} value={f.reflection} onChange={(e) => setF({ ...f, reflection: e.target.value })} placeholder="What went well? What will I change tomorrow?" /></Field>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-extrabold text-white hover:brightness-110"><Save className="h-4 w-4" /> Save check-in</button>
        {msg && <span className="text-sm font-semibold text-emerald-400" role="status">{msg}</span>}
      </div>
      {checkins.length > 0 && (
        <div className="mt-5 border-t border-white/10 pt-3 text-sm">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">Recent check-ins</div>
          <ul className="space-y-1">{checkins.slice(0, 6).map((c) => (
            <li key={c.id} className="flex flex-wrap gap-x-4 font-medium text-zinc-300"><b className="w-24 text-title">{c.day}</b><span>Mood {c.mood ?? "—"}</span><span>Focus {c.focus ?? "—"}</span><span>Stress {c.stress ?? "—"}</span><span>Sleep {c.sleep_hours ?? "—"}h</span></li>
          ))}</ul>
        </div>
      )}
    </Section>
  );
}

function ReviewCard({ queue, mistakes, biases, onSaved, setError }: { queue: PsyToReview[]; mistakes: string[]; biases: Record<string, string>; onSaved: () => void; setError: (e: string) => void }) {
  const [open, setOpen] = useState<PsyToReview | null>(null);
  const [plan, setPlan] = useState<boolean | null>(null);
  const [disc, setDisc] = useState<number | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [lesson, setLesson] = useState("");
  const [bias, setBias] = useState<string[]>([]);
  const [thought, setThought] = useState("");
  const [reframe, setReframe] = useState("");

  function start(t: PsyToReview) { setOpen(t); setPlan(null); setDisc(null); setPicked([]); setLesson(""); setBias([]); setThought(""); setReframe(""); }
  async function save() {
    if (!open) return;
    setError("");
    try { await api.psySaveReview(open.id, { followed_plan: plan, discipline: disc, mistakes: picked, lesson, thought, reframe, biases: bias }); setOpen(null); onSaved(); }
    catch (e) { setError((e as Error).message); }
  }
  return (
    <Section title="Post-trade review">
      {queue.length === 0 && <p className="flex items-center gap-2 text-sm font-medium text-zinc-400"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Every closed trade has a review. New trades appear here.</p>}
      {queue.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(260px,340px)_1fr]">
          <ul className="space-y-1.5">
            {queue.map((t) => (
              <li key={t.id}><button onClick={() => start(t)} aria-pressed={open?.id === t.id} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm font-semibold ${open?.id === t.id ? "border-accent bg-accent/15" : "border-white/10 hover:bg-white/5"}`}>
                <span>{t.symbol} <span className="text-zinc-400">{t.direction}</span><span className="block text-xs font-medium text-zinc-500">{new Date(t.exit_time).toLocaleString()}</span></span>
                <span className={`font-mono ${t.net_pl == null ? "text-zinc-400" : t.net_pl >= 0 ? "text-profit-soft" : "text-loss-soft"}`}>{money(t.net_pl)}</span>
              </button></li>
            ))}
          </ul>
          {open ? (
            <div className="space-y-4">
              <div className="text-sm font-bold text-title">Reviewing {open.symbol} {open.direction}{open.emotion_before ? ` · felt ${open.emotion_before} before entry` : ""}</div>
              <div className="flex flex-wrap items-end gap-5">
                <div>
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-zinc-500">Did I follow my plan?</span>
                  <div className="range-switch" role="group" aria-label="Followed plan">
                    <button type="button" aria-pressed={plan === true} onClick={() => setPlan(plan === true ? null : true)}>Yes</button>
                    <button type="button" aria-pressed={plan === false} onClick={() => setPlan(plan === false ? null : false)}>No</button>
                  </div>
                </div>
                <Rating label="Discipline" value={disc} onChange={setDisc} />
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-zinc-500">Mistakes (pick any)</span>
                <div className="flex flex-wrap gap-2">{mistakes.map((m) => (
                  <button key={m} type="button" aria-pressed={picked.includes(m)} onClick={() => setPicked(picked.includes(m) ? picked.filter((x) => x !== m) : [...picked, m])}
                    className={`pill ${picked.includes(m) ? "pill-warn" : ""}`}>{m}</button>
                ))}</div>
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-zinc-500">Thinking traps (hover for meaning)</span>
                <div className="flex flex-wrap gap-2">{Object.entries(biases).map(([b, why]) => (
                  <button key={b} type="button" title={why} aria-pressed={bias.includes(b)} onClick={() => setBias(bias.includes(b) ? bias.filter((x) => x !== b) : [...bias, b])} className={`pill ${bias.includes(b) ? "pill-warn" : ""}`}>{b}</button>
                ))}</div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="What was I telling myself?" hint="The automatic thought in the moment, e.g. “I have to win this back”"><textarea className={`${inputCls} min-h-[72px]`} value={thought} onChange={(e) => setThought(e.target.value)} /></Field>
                <Field label="A more balanced thought" hint="What would I tell a friend? What does my plan say?"><textarea className={`${inputCls} min-h-[72px]`} value={reframe} onChange={(e) => setReframe(e.target.value)} /></Field>
              </div>
              <Field label="What did I learn?"><textarea className={`${inputCls} min-h-[72px]`} value={lesson} onChange={(e) => setLesson(e.target.value)} /></Field>
              <button onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-extrabold text-white hover:brightness-110"><ListChecks className="h-4 w-4" /> Save review</button>
            </div>
          ) : <p className="text-sm font-medium text-zinc-400">Choose a trade on the left to review it.</p>}
        </div>
      )}
    </Section>
  );
}

function Row({ label, b }: { label: string; b: PsyBucket }) {
  return (
    <tr className="border-t border-white/10">
      <td className="py-2 font-bold">{label}{b.small_sample && <span className="ml-2 rounded-full bg-amber-400/15 px-2 py-0.5 text-[0.625rem] font-bold text-amber-300">small sample</span>}</td>
      <td className="font-mono">{b.trades}</td>
      <td className="font-mono">{b.win_rate == null ? "—" : `${b.win_rate}%`}</td>
      <td className="font-mono">{money(b.avg)}</td>
      <td className={`text-right font-mono font-bold ${b.net >= 0 ? "text-profit-soft" : "text-loss-soft"}`}>{b.trades ? money(b.net) : "—"}</td>
    </tr>
  );
}
function Table({ title, rows, empty }: { title: string; rows: [string, PsyBucket][]; empty: string }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-extrabold text-title">{title}</h3>
      {rows.length === 0 ? <p className="text-sm font-medium text-zinc-400">{empty}</p> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-zinc-400"><tr><th className="pb-1" /><th>Trades</th><th>Win rate</th><th>Avg</th><th className="text-right">Net</th></tr></thead>
          <tbody>{rows.map(([l, b]) => <Row key={l} label={l} b={b} />)}</tbody>
        </table></div>
      )}
    </div>
  );
}

function InsightsCard({ insights: i }: { insights: PsyInsights | null }) {
  if (!i) return null;
  return (
    <Section title="What your own trades show">
      <p className="mb-4 text-sm font-medium text-zinc-400">{i.note}</p>
      {i.trades_considered === 0 ? <p className="text-sm font-semibold text-zinc-300">No closed trades with a result yet, so there is nothing to measure.</p> : (
        <div className="grid gap-6 xl:grid-cols-2">
          <Table title="Emotion before entry (sorted worst first)" rows={i.emotions_before.map((e) => [e.emotion, e])} empty="Pick an emotion before entry when you log trades." />
          <Table title="Mistakes (sorted by money lost)" rows={i.mistakes.map((m) => [m.mistake, m])} empty="Tag mistakes in the post-trade review." />
          <Table title="Thinking traps (sorted by money lost)" rows={i.biases.map((b) => [b.bias, b])} empty="Tag thinking traps in the post-trade review." />
          <Table title="Plan" rows={[["Followed plan", i.plan.followed], ["Broke plan", i.plan.broke]]} empty="" />
          <Table title={`Timing after a loss (${i.revenge_window_minutes} min window)`} rows={[["Opened soon after a loss", i.after_loss.within_window], ["Other trades", i.after_loss.other]]} empty="" />
          <Table title="Busy days (over 1.5x your median trades per day)" rows={[["Busy days (daily net)", i.trade_volume_days.busy_days], ["Other days (daily net)", i.trade_volume_days.other_days]]} empty="" />
          <Table title={`Mood days (${i.mood_days.days_with_both} days with a check-in and trades)`} rows={[["Low mood days (1-2)", i.mood_days.low_mood], ["High mood days (4-5)", i.mood_days.high_mood]]} empty="" />
          <Table title="Discipline score" rows={i.discipline.map((d) => [`Score ${d.score}`, d])} empty="Rate discipline in the post-trade review." />
        </div>
      )}
    </Section>
  );
}

const LEVEL = {
  calm: { cls: "border-emerald-400/40 bg-emerald-400/10", icon: Sun, title: "Calm" },
  watch: { cls: "border-amber-400/50 bg-amber-400/10", icon: Waves, title: "Slow down" },
  tilt: { cls: "border-rose-400/60 bg-rose-400/15", icon: OctagonAlert, title: "Tilt warning: pause" },
} as const;
const READY = {
  unknown: { cls: "border-white/15 bg-white/5", title: "Readiness: not checked yet" },
  ready: { cls: "border-emerald-400/40 bg-emerald-400/10", title: "Readiness: ready" },
  caution: { cls: "border-amber-400/50 bg-amber-400/10", title: "Readiness: be careful" },
  stop: { cls: "border-rose-400/60 bg-rose-400/15", title: "Readiness: consider sitting out" },
} as const;

function BeforeYouTrade({ tilt, ready }: { tilt: PsyTilt | null; ready: PsyReadiness | null }) {
  if (!tilt || !ready) return null;
  const L = LEVEL[tilt.level];
  const R = READY[ready.status];
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-label="Before you trade">
      <div role="status" className={`rounded-2xl border p-4 ${L.cls}`}>
        <div className="flex items-center gap-2 text-sm font-extrabold text-title"><L.icon className="h-5 w-5" /> Right now: {L.title}</div>
        {tilt.reasons.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm font-semibold text-zinc-200">{tilt.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        <p className="mt-2 text-sm font-medium text-zinc-200">{tilt.suggestion}</p>
        <p className="mt-2 text-[0.6875rem] font-medium text-zinc-400">{tilt.trades_today} trade(s) today · {tilt.rule}</p>
      </div>
      <div role="status" className={`rounded-2xl border p-4 ${R.cls}`}>
        <div className="flex items-center gap-2 text-sm font-extrabold text-title"><Lightbulb className="h-5 w-5" /> {R.title}</div>
        {ready.flags.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm font-semibold text-zinc-200">{ready.flags.map((r) => <li key={r}>{r}</li>)}</ul>}
        <p className="mt-2 text-sm font-medium text-zinc-200">{ready.message}</p>
        {ready.status !== "unknown" && <p className="mt-2 text-[0.6875rem] font-medium text-zinc-400">{ready.ticked} of {ready.total} pre-trade checks ticked. {ready.note}</p>}
      </div>
    </div>
  );
}

function WeeklyCard({ weekly }: { weekly: PsyWeekly | null }) {
  if (!weekly) return null;
  return (
    <Section title="Your week">
      <ul className="space-y-1.5 text-sm font-medium text-zinc-300">{weekly.summary.map((l) => <li key={l} className="flex gap-2"><FlameIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />{l}</li>)}</ul>
      <p className="mt-3 text-sm font-semibold text-title">Check-in streak: {weekly.checkin_streak_days} day(s){weekly.checkin_streak_days === 0 ? ". A one minute check-in today starts a new one." : ". Keep the habit going; it is the habit that builds awareness."}</p>
    </Section>
  );
}
