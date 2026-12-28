import {ChartMotion} from "../../components/KineticVisual";
import {usePremiumMotion} from "../../hooks/usePremiumMotion";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Award, CalendarDays, Crown, FileBadge, Medal, Plus, Trophy, Wallet } from "lucide-react";
import { API_BASE, type PortfolioOverview } from "../../lib/api";
import { AXIS, GRID, axisProps } from "../../components/charts/theme";

export const BROKER_COLORS = ["#22c55e", "#38bdf8", "#a855f7", "#fbbf24", "#fb7185", "#22d3ee"];
export const money = (v: number, code = "USD") => new Intl.NumberFormat(undefined, { style: "currency", currency: code, maximumFractionDigits: 2 }).format(v);
const dateLabel = (v: string | null) => (v ? new Date(v).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—");
const colorFor = (name: string) => BROKER_COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % BROKER_COLORS.length];

/** Letter tile instead of a firm logo (no trademarks, works for any firm you type in). */
export function FirmTile({ name }: { name: string }) {
  const c = colorFor(name);
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black" style={{ color: c, background: `${c}22`, border: `1px solid ${c}88`, boxShadow: `0 0 14px -4px ${c}` }}>
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

export function Panel({ title, icon, right, children, className = "" }: { title: string; icon?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`glass p-5 ${className}`}>
      <div className="mb-4 flex min-h-[36px] items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-[0.9375rem] font-extrabold text-title">{icon}{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Cumulative received payouts per month. Real paid records only; months with no payout stay flat. */
function EarningsChart({ data, code }: { data: PortfolioOverview; code: string }) {
  const [range, setRange] = useState<"6M" | "1Y" | "All">("6M");
  const motion=usePremiumMotion();
  const rows = useMemo(() => {
    const per = new Map<string, number>();
    data.monthly.forEach((m) => per.set(m.month, m.totals[code] ?? 0));
    const keys = [...per.keys()].sort();
    const now = new Date();
    const last = keys.length && keys[keys.length - 1] > monthKey(now) ? keys[keys.length - 1] : monthKey(now);
    const [ly, lm] = last.split("-").map(Number);
    const want = range === "6M" ? 6 : range === "1Y" ? 12 : Math.max(2, keys.length ? (ly - Number(keys[0].slice(0, 4))) * 12 + (lm - Number(keys[0].slice(5))) + 1 : 6);
    const out: { key: string; label: string; month: number; total: number }[] = [];
    let running = [...per.entries()].filter(([k]) => k < monthKey(new Date(ly, lm - want, 1))).reduce((n, [, v]) => n + v, 0);
    for (let i = want - 1; i >= 0; i--) {
      const d = new Date(ly, lm - 1 - i, 1);
      const k = monthKey(d);
      const m = per.get(k) ?? 0;
      running = Math.round((running + m) * 100) / 100;
      out.push({ key: k, label: d.toLocaleDateString(undefined, { month: "short" }), month: m, total: running });
    }
    return out;
  }, [data, code, range]);

  return (
    <Panel title="Payout Earnings Overview" icon={<Wallet className="h-4 w-4 text-emerald-400" />}
      right={<div className="flex items-center gap-2">
        <div className="range-switch" role="group" aria-label="Range">
          {(["6M", "1Y", "All"] as const).map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r === "All" ? "All Time" : r}</button>)}
        </div>
        <CalendarDays className="h-4 w-4 text-muted" />
      </div>} className="min-w-0">
      {data.monthly.length === 0 ? (
        <div className="flex h-60 items-center justify-center rounded-2xl border border-dashed border-white/15 text-center text-sm font-medium text-zinc-400">No received payouts yet.<br />Record a payout when it arrives and your earnings curve appears here.</div>
      ) : (
        <ChartMotion className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="earn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22c55e" stopOpacity="0.55" /><stop offset="1" stopColor="#22c55e" stopOpacity="0.02" /></linearGradient>
              </defs>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} width={46} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
              <Tooltip cursor={{ stroke: AXIS, strokeDasharray: "3 3" }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as (typeof rows)[number];
                return (
                  <div className="glass-pop px-3 py-2 text-xs">
                    <div className="font-bold text-zinc-400">{new Date(`${p.key}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-title">{money(p.total, code)}</div>
                    <div className="font-medium text-emerald-400">{p.month > 0 ? `+${money(p.month, code)} this month` : "no payout this month"}</div>
                  </div>
                );
              }} />
              <Area isAnimationActive={motion} animationDuration={850} type="linear" dataKey="total" stroke="#4ade80" strokeWidth={2.5} fill="url(#earn)" dot={{ r: 4, fill: "#4ade80", stroke: "#052e16", strokeWidth: 2 }} activeDot={{ r: 6 }} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartMotion>
      )}
      <p className="mt-2 text-[0.6875rem] font-medium text-zinc-500">Running total of payouts marked paid, by the date received · {code}</p>
    </Panel>
  );
}

function BrokerDonut({ data, code }: { data: PortfolioOverview; code: string }) {
  const motion=usePremiumMotion();
  const rows = data.brokers.map((b) => ({ name: b.broker_name, value: b.paid[code] ?? 0 })).filter((r) => r.value > 0);
  const total = rows.reduce((n, r) => n + r.value, 0);
  return (
    <Panel title="Broker-wise Earnings" icon={<Trophy className="h-4 w-4 text-amber-400" />} className="min-w-0">
      {rows.length === 0 ? (
        <div className="flex h-60 items-center justify-center rounded-2xl border border-dashed border-white/15 text-center text-sm font-medium text-zinc-400">No paid payouts by broker yet.</div>
      ) : (
        <div className="flex h-60 items-center gap-4">
          <ChartMotion kind="donut" className="relative h-full w-[55%] min-w-[150px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie isAnimationActive={motion} animationDuration={850} data={rows} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="92%" paddingAngle={3} stroke="none">
                  {rows.map((_, i) => <Cell key={i} fill={BROKER_COLORS[i % BROKER_COLORS.length]} />)}
                </Pie>
                <Tooltip content={({ active, payload }) => active && payload?.length ? (
                  <div className="glass-pop px-3 py-2 text-xs"><div className="font-bold text-title">{String(payload[0].name)}</div><div className="font-mono text-sm font-bold text-emerald-400">{money(Number(payload[0].value), code)}</div></div>
                ) : null} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="font-mono text-lg font-black text-title">{money(total, code)}</div>
              <div className="text-[0.6875rem] font-bold text-zinc-400">Total</div>
            </div>
          </ChartMotion>
          <ul className="min-w-0 flex-1 space-y-2.5 text-sm">
            {rows.map((r, i) => (
              <li key={r.name} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: BROKER_COLORS[i % BROKER_COLORS.length], boxShadow: `0 0 8px ${BROKER_COLORS[i % BROKER_COLORS.length]}` }} />
                <span className="min-w-0 flex-1 truncate font-bold broker-name-emphasis">{r.name}</span>
                <span className="font-mono text-xs font-bold text-zinc-300">{Math.round((r.value / total) * 1000) / 10}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function ViewAll({ to, onClick }: { to?: string; onClick?: () => void }) {
  const cls = "text-xs font-extrabold text-emerald-400 hover:underline";
  return to ? <Link to={to} className={cls}>View All →</Link> : <button onClick={onClick} className={cls}>View All →</button>;
}

interface Props {
  data: PortfolioOverview;
  code: string;
  /** On the Achievements page these open the matching tab / upload form; on the Dashboard they link to that page. */
  onTab?: (tab: "payouts" | "certificates" | "timeline") => void;
  onUpload?: () => void;
}

/** Everything under the four coloured cards in the app design: earnings curve, broker donut, certificates, payouts, timeline. */
export default function PayoutPanels({ data, code, onTab, onUpload }: Props) {
  const recent = data.payouts.slice(0, 4);
  const certs = data.certificates.slice(0, 3);
  const timeline = data.achievements.slice(0, 4);
  const link = (t: "payouts" | "certificates" | "timeline") => (onTab ? { onClick: () => onTab(t) } : { to: "/achievements" });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <EarningsChart data={data} code={code} />
        <BrokerDonut data={data} code={code} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr_1fr]">
        <Panel title="My Certificates & Achievements" icon={<Award className="h-4 w-4 text-violet-400" />} right={<ViewAll {...link("certificates")} />}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {certs.map((c) => (
              <a key={c.id} href={`${API_BASE}/api/portfolio/certificates/${c.id}/file`} target="_blank" rel="noreferrer"
                className="group flex flex-col items-center rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.07] p-3 text-center transition hover:-translate-y-0.5 hover:border-emerald-400/70" title="Open certificate">
                <FileBadge className="h-8 w-8 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]" />
                <span className="mt-2 line-clamp-2 text-[0.6875rem] font-extrabold leading-tight text-title">{c.title}</span>
                <span className="mt-1 text-[0.625rem] font-medium text-zinc-400">{dateLabel(c.achievement_date)}</span>
              </a>
            ))}
            {onUpload ? (
              <button onClick={onUpload} className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sky-400/60 bg-sky-400/[0.06] p-3 text-center transition hover:bg-sky-400/15">
                <Plus className="h-7 w-7 text-sky-400" /><span className="mt-1 text-[0.6875rem] font-extrabold text-sky-300">Upload Certificate</span>
              </button>
            ) : (
              <Link to="/achievements" className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sky-400/60 bg-sky-400/[0.06] p-3 text-center transition hover:bg-sky-400/15">
                <Plus className="h-7 w-7 text-sky-400" /><span className="mt-1 text-[0.6875rem] font-extrabold text-sky-300">Upload Certificate</span>
              </Link>
            )}
          </div>
          {certs.length === 0 && <p className="mt-3 text-xs font-medium text-zinc-400">No certificates yet. Upload a PDF or image to keep your proof in one place.</p>}
        </Panel>

        <Panel title="Recent Payouts" icon={<Wallet className="h-4 w-4 text-emerald-400" />} right={<ViewAll {...link("payouts")} />}>
          {recent.length === 0 ? <p className="text-sm font-medium text-zinc-400">No payouts recorded yet.</p> : (
            <ul className="space-y-3">
              {recent.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <FirmTile name={p.broker_name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-extrabold broker-name-emphasis">{p.broker_name}</span>
                    <span className="block text-[0.6875rem] font-medium text-zinc-400">{dateLabel(p.paid_at ?? p.requested_at)} · <span className="uppercase">{p.status}</span></span>
                  </span>
                  <span className={`font-mono text-sm font-extrabold ${p.status === "paid" ? "text-emerald-400" : "text-amber-300"}`}>{money(p.amount, p.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Achievement Timeline" icon={<Crown className="h-4 w-4 text-amber-400" />} right={<ViewAll {...link("timeline")} />}>
          {timeline.length === 0 ? <p className="text-sm font-medium text-zinc-400">Your first milestone will appear here.</p> : (
            <ol className="relative space-y-4 pl-1">
              {timeline.map((a, i) => (
                <li key={a.id} className="relative flex items-start gap-3">
                  <span className="relative flex flex-col items-center">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-400/60 bg-emerald-400/15 text-emerald-300 shadow-[0_0_12px_-2px_rgba(52,211,153,0.8)]">
                      {a.category === "payout" ? <Wallet className="h-4 w-4" /> : <Medal className="h-4 w-4" />}
                    </span>
                    {i < timeline.length - 1 && <span className="absolute top-8 h-5 w-px bg-gradient-to-b from-emerald-400/60 to-transparent" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-extrabold text-title">{a.title}</span>
                    <span className="block text-[0.6875rem] font-medium text-zinc-400">{dateLabel(a.achieved_at)}{a.broker_name ? ` · ${a.broker_name}` : ""}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}

/** Real totals for the four headline cards. Nothing is estimated: only payouts you recorded, split by status. */
export function payoutSums(data: PortfolioOverview, code: string) {
  const sum = (status: string) => Math.round(data.payouts.filter((p) => p.status === status && p.currency === code).reduce((n, p) => n + p.amount, 0) * 100) / 100;
  const count = (status: string) => data.payouts.filter((p) => p.status === status && p.currency === code).length;
  const now = new Date();
  const thisM = data.monthly.find((m) => m.month === monthKey(now))?.totals[code] ?? 0;
  const prevM = data.monthly.find((m) => m.month === monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)))?.totals[code] ?? 0;
  const change = prevM > 0 ? Math.round(((thisM - prevM) / prevM) * 1000) / 10 : null;
  return { paid: sum("paid"), pending: sum("requested"), approved: sum("approved"), nPaid: count("paid"), nPending: count("requested"), nApproved: count("approved"), change };
}
