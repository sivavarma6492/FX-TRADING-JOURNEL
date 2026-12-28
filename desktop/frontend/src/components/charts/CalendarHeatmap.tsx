import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DashboardData } from "../../lib/api";
import { CalendarAmount } from "./CalendarAmount";
import { money } from "../../lib/format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n: number) => String(n).padStart(2, "0");

function compact(v: number,currency:string): string {
  const a = Math.abs(v);
  const t = a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a.toFixed(a % 1 === 0 ? 0 : 2);
  return `${v > 0 ? "+" : v < 0 ? "-" : ""}${currency==="USD"?"$":""}${t}`;
}

export default function CalendarHeatmap({ daily,currency="USD" }: { daily: DashboardData["daily"];currency?:string }) {
  const byDate = useMemo(() => new Map(daily.map((d) => [d.date, d])), [daily]);
  const latest = daily.length ? daily[daily.length - 1].date : null;
  const initial = latest ? { y: Number(latest.slice(0, 4)), m: Number(latest.slice(5, 7)) - 1 } : { y: new Date().getFullYear(), m: new Date().getMonth() };
  const [view, setView] = useState(initial);
  const [selected,setSelected]=useState<string|null>(null);
  // jump to the newest month with data when filters change
  useEffect(() => {
    setView(initial); setSelected(latest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  const first = new Date(view.y, view.m, 1);
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7; // Monday first
  const monthDays = Array.from({ length: daysInMonth }, (_, i) => `${view.y}-${pad(view.m + 1)}-${pad(i + 1)}`);
  const maxAbs = Math.max(1, ...monthDays.map((d) => Math.abs(byDate.get(d)?.pl ?? 0)));
  const monthTotal = monthDays.reduce((s, d) => s + (byDate.get(d)?.pl ?? 0), 0);
  const monthTrades = monthDays.reduce((s, d) => s + (byDate.get(d)?.trades ?? 0), 0);

  const shift = (delta: number) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() }); setSelected(null);
  };

  return (
    <div className="dashboard-calendar">
      <div className="calendar-month-head mb-3 flex items-center justify-between">
        <div className="calendar-month-controls flex items-center gap-1">
          <button onClick={() => shift(-1)} aria-label="Previous month" className="rounded-md p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-title"><ChevronLeft className="h-4 w-4" /></button>
          <span className="calendar-month-label w-36 text-center text-sm font-medium text-zinc-200">{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
          <button onClick={() => shift(1)} aria-label="Next month" className="rounded-md p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-title"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="calendar-month-total text-xs text-zinc-500">
          {monthTrades} trade{monthTrades === 1 ? "" : "s"} · <span className="font-mono text-zinc-300">{money(monthTotal, true,currency)}</span>
        </div>
      </div>
      <div className="dashboard-calendar-grid grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((w) => <div key={w} className="calendar-weekday pb-1 text-center text-[0.625rem] uppercase tracking-wider text-zinc-600">{w}</div>)}
        {Array.from({ length: offset }, (_, i) => <div key={`b${i}`} />)}
        {monthDays.map((date) => {
          const d = byDate.get(date);
          const intensity = d ? 0.14 + 0.5 * (Math.abs(d.pl) / maxAbs) : 0;
          const bg = !d ? "rgba(255,255,255,0.025)" : d.pl > 0 ? `rgba(52,211,153,${intensity})` : d.pl < 0 ? `rgba(239,68,68,${intensity})` : "rgba(113,113,122,0.25)";
          return (
            <button
              type="button"
              key={date}
              aria-pressed={selected===date}
              aria-label={d ? `${date}: ${money(d.pl, true,currency)} from ${d.trades} trade${d.trades === 1 ? "" : "s"}` : `${date}: no closed trades`}
              title={d ? `${date}: ${money(d.pl, true,currency)} from ${d.trades} trade${d.trades === 1 ? "" : "s"}` : date}
              onClick={()=>setSelected(date)}
              className="calendar-day-tile flex h-14 flex-col justify-between rounded-md p-1.5 ring-offset-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              style={{ background: bg }}
            >
              <span className="calendar-date text-[0.625rem] font-medium text-zinc-300">{Number(date.slice(8))}</span>
              {d && (
                <span className="calendar-day-data text-right font-mono text-[0.6875rem] font-semibold leading-none text-zinc-100">
                  <CalendarAmount value={d.pl} desktop={compact(d.pl,currency)}/>
                  <span className="calendar-count block pt-0.5 text-[0.5625rem] font-normal text-zinc-400">{d.trades}t</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="calendar-phone-detail" role="status" aria-live="polite">
        {selected&&monthDays.includes(selected)?<><span>{selected} · {byDate.get(selected)?.trades??0} closed trade{byDate.get(selected)?.trades===1?"":"s"}</span><strong>{money(byDate.get(selected)?.pl??0,true,currency)}</strong></>:<span>Tap a day to see exact realized P/L.</span>}
      </div>
      <p className="calendar-desktop-help mt-3 text-[0.6875rem] text-zinc-600">Each day shows net P/L (sign included) and the number of trades closed that day.</p>
      <p className="calendar-phone-help mt-2 text-xs text-zinc-500">{currency} · Cell amounts may be shortened. Tap a day for the exact P/L.</p>
    </div>
  );
}
