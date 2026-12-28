import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Check, CheckCircle2, ClipboardCopy, Database, FilePlus2, Keyboard, XCircle } from "lucide-react";
import type { CalcResult } from "../../lib/api";
import type { LiveSnapshot } from "../../types/live";
import { money as formatMoney, num } from "../../lib/format";

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-white/[0.035] px-3 py-2.5 ring-1 ring-white/[0.06]">
      <div className="text-[0.6875rem] uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={`mt-0.5 font-mono text-lg font-semibold ${tone ?? "text-zinc-100"}`}>{value}</div>
      {sub && <div className="text-[0.6875rem] text-zinc-500">{sub}</div>}
    </div>
  );
}

function Check1({ ok, warn, children }: { ok: boolean; warn?: boolean; children: React.ReactNode }) {
  const Icon = ok ? CheckCircle2 : warn ? AlertTriangle : XCircle;
  const cls = ok ? "text-profit-soft" : warn ? "text-amber-300" : "text-loss-soft";
  return <li className={`flex items-start gap-2 text-sm ${cls}`}><Icon className="mt-0.5 h-4 w-4 shrink-0" /><span className="text-zinc-300">{children}</span></li>;
}

/** What taking this trade would do to your open risk and limits, from the live feed. */
function AfterTrade({ r, live }: { r: CalcResult; live: LiveSnapshot | null }) {
  if (!live?.connected || !live.active_account || !live.account || live.active_account.login!==live.account.login || live.active_account.server.toLowerCase()!==live.account.server.toLowerCase()) return <p className="text-sm text-zinc-500">Connect MT5 to see how this trade changes your open risk and position count.</p>;
  const m = live.metrics;
  const rule = (key: string) => live.risk.find((x) => x.key === key);
  const openLimit = rule("max_open_risk_pct")?.limit ?? null;
  const posLimit = rule("max_open_positions")?.limit ?? null;
  const perTrade = rule("max_risk_per_trade_pct")?.limit ?? null;
  const missingRisk=m.open_risk_pct===null||m.positions_without_sl>0||m.positions_risk_unknown>0;
  const newOpen = missingRisk?null:Math.round((m.open_risk_pct! + r.actual_risk_pct) * 100) / 100;
  const newPos = m.open_positions + 1;
  const unprotected = m.positions_without_sl > 0;
  return (
    <ul className="space-y-2">
      <Check1 ok={perTrade === null || r.actual_risk_pct <= perTrade} warn={perTrade === null}>
        {perTrade === null ? `This trade risks ${r.actual_risk_pct}% (no per-trade limit set).` : `This trade risks ${r.actual_risk_pct}% against your ${perTrade}% per-trade limit.`}
      </Check1>
      <Check1 ok={newOpen!==null&&(openLimit === null || newOpen <= openLimit)} warn={openLimit === null || newOpen===null}>
        {newOpen===null?"Combined open risk cannot be calculated reliably until every open position has a known stop risk.":`Combined risk: ${newOpen}% (now ${m.open_risk_pct}%)${openLimit===null?", no limit set.":` against your ${openLimit}% limit.`}`}
      </Check1>
      <Check1 ok={posLimit === null || newPos <= posLimit} warn={posLimit === null}>
        You would have <b>{newPos}</b> open position{newPos === 1 ? "" : "s"}{posLimit === null ? ", no limit set." : ` against your limit of ${posLimit}.`}
      </Check1>
      {unprotected && <Check1 ok={false} warn>{m.positions_without_sl} open position{m.positions_without_sl === 1 ? " has" : "s have"} no stop loss, so current open risk is understated.</Check1>}
    </ul>
  );
}

export default function CalcResultPanel({ r, live, entry, sl, tp }: { r: CalcResult; live: LiveSnapshot | null; entry: string; sl: string; tp: string }) {
  const navigate = useNavigate();
  const currency=live?.active_account?.currency??"USD";
  const money=(v:number|null|undefined,signed=false)=>formatMoney(v,signed,currency);
  const [copied, setCopied] = useState(false);
  const places = r.digits ?? 5;
  const pips = r.stop_points!==null&&(r.digits === 3 || r.digits === 5) ? r.stop_points / 10 : null; // 5/3-digit quotes: 1 pip = 10 points

  async function copy() {
    try {
      await navigator.clipboard.writeText(String(r.lots));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the number is on screen */
    }
  }
  function toJournal() {
    const q = new URLSearchParams({ from: "calculator", symbol: r.symbol, direction: r.direction, lot: String(r.lots), entry, sl });
    if (tp) q.set("tp", tp);
    navigate(`/add-trade?${q.toString()}`);
  }

  return (
    <div className="space-y-4" aria-live="polite">
      <div className="rounded-xl bg-gradient-to-br from-accent/[0.12] to-transparent p-5 ring-1 ring-accent/25">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-zinc-400">{r.direction} {r.symbol} · lot size</div>
            <div className={`mt-1 font-mono text-4xl font-semibold leading-none ${r.can_trade ? "text-accent-soft" : "text-loss-soft"}`}>{r.can_trade ? r.lots : "—"}</div>
          </div>
          {r.can_trade && (
            <div className="flex flex-col gap-2">
              <button onClick={copy} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-zinc-200 ring-1 ring-white/15 hover:bg-white/[0.06]">
                {copied ? <Check className="h-3.5 w-3.5 text-profit-soft" /> : <ClipboardCopy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy lots"}
              </button>
              <button onClick={toJournal} className="flex items-center gap-1.5 rounded-md bg-accent/90 px-3 py-1.5 text-xs font-semibold text-black hover:bg-accent">
                <FilePlus2 className="h-3.5 w-3.5" /> Add to journal
              </button>
            </div>
          )}
        </div>
        {r.notes.map((t) => (
          <p key={t} className="mt-3 rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-200">{t}</p>
        ))}
      </div>

      {r.can_trade && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Estimated loss at stop" value={money(r.actual_risk_amount)} sub={`${r.actual_risk_pct}% of ${money(r.balance)}`} tone="text-loss-soft" />
            <Tile label="Estimated gain at target" value={r.reward_amount === null ? "—" : money(r.reward_amount)} sub={r.reward_risk === null ? "no take profit" : `1 : ${r.reward_risk} reward/risk`} tone={r.reward_amount === null ? undefined : "text-profit-soft"} />
            <Tile label="Stop distance" value={r.stop_points !== null ? `${num(r.stop_points, 1)} pts` : num(r.stop_distance)} sub={pips !== null ? `≈ ${num(pips, 1)} pips` : `${num(r.stop_distance, places)} in price`} />
            <Tile label="Balance used" value={money(r.balance)} sub={r.balance_source==="mt5"?"MT5 balance":r.balance_source==="typed"?"Your typed balance":"Journal balance"}/>
          </div>

          <section className="rounded-lg bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Risk limit check for this planned position</h3>
            <AfterTrade r={r} live={live} />
          </section>

          <details className="rounded-lg bg-white/[0.03] p-4 ring-1 ring-white/[0.06]"><summary className="cursor-pointer font-semibold">Alternative targets and risk sizes</summary><div className="mt-3 grid gap-4 lg:grid-cols-2">
            <section className="rounded-lg bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Take-profit ladder</h3>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[0.6875rem] uppercase tracking-wider text-zinc-500"><th className="pb-1 font-medium">Target</th><th className="pb-1 text-right font-medium">Price</th><th className="pb-1 text-right font-medium">Profit</th></tr></thead>
                <tbody className="font-mono">
                  {r.ladder.map((l) => (
                    <tr key={l.r} className="border-t border-white/[0.05]"><td className="py-1.5 text-zinc-300">{l.r}R</td><td className="py-1.5 text-right">{num(l.price, places)}</td><td className="py-1.5 text-right text-profit-soft">{money(l.reward_amount, true)}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="rounded-lg bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Same trade at other risk levels</h3>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[0.6875rem] uppercase tracking-wider text-zinc-500"><th className="pb-1 font-medium">Risk</th><th className="pb-1 text-right font-medium">Lots</th><th className="pb-1 text-right font-medium">You risk</th></tr></thead>
                <tbody className="font-mono">
                  {r.presets.map((p) => (
                    <tr key={p.pct} className="border-t border-white/[0.05]"><td className="py-1.5 text-zinc-300">{p.pct}%</td><td className="py-1.5 text-right">{p.can_trade ? p.lots : "too small"}</td><td className="py-1.5 text-right text-zinc-400">{p.can_trade ? money(p.actual_risk_amount) : "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div></details>
        </>
      )}

      <details className="rounded-lg bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-zinc-400">How this was calculated</summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-zinc-400">
          <li>Distance to stop = |{entry} − {sl}| = <b className="text-zinc-200">{num(r.stop_distance, places)}</b> = {num(r.ticks_to_stop, 2)} ticks (tick size {String(r.spec.trade_tick_size)}).</li>
          <li>Estimated loss per 1.00 lot at the stop = {num(r.ticks_to_stop, 2)} ticks × tick value {String(r.spec.trade_tick_value)} = <b className="text-zinc-200">{money(r.risk_per_lot)}</b>.</li>
          <li>Risk you asked for = <b className="text-zinc-200">{money(r.requested_risk_amount)}</b> → {money(r.requested_risk_amount)} ÷ {money(r.risk_per_lot)} = <b className="text-zinc-200">{num(r.unrounded_lots, 4)}</b> lots.</li>
          <li>Rounded <b>down</b> to the lot step {String(r.spec.volume_step)} (limits {String(r.spec.volume_min)} to {String(r.spec.volume_max)}) = <b className="text-zinc-200">{r.lots}</b> lots, so the estimated stop-loss risk is {money(r.actual_risk_amount)}.</li>
        </ol>
        <p className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
          {r.spec_source === "mt5" ? <Database className="h-3.5 w-3.5 text-profit-soft" /> : <Keyboard className="h-3.5 w-3.5 text-amber-300" />}
          Contract data from {r.spec_source === "mt5" ? "your MT5 terminal" : "what you typed"} · balance {money(r.balance)} ({r.balance_source})
        </p>
      </details>
    </div>
  );
}
