import type { LivePosition } from "../types/live";
import { money, num, plClass } from "../lib/format";
import { timeAgo } from "../utils/time";

/** Open positions straight from the terminal (read-only). Always rendered, empty or not. */
export default function PositionTable({ positions, connected }: { positions: LivePosition[]; connected: boolean }) {
  const total = positions.reduce((a, p) => a + p.profit, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-white/[0.07] text-left text-[0.6875rem] uppercase tracking-wider text-zinc-500">
            {["Symbol", "Side", "Lots", "Open", "Current", "SL", "TP", "Risk", "Opened", "Profit"].map((h, i) => (
              <th key={h} className={`px-3 py-2 font-medium ${i >= 2 && h !== "Opened" ? "text-right" : ""} ${h === "Profit" ? "text-right" : ""}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {positions.length === 0 && (
            <tr>
              <td colSpan={10} className="px-3 py-8 text-center text-zinc-500">
                <div className="font-medium text-zinc-400">No Active Positions</div>
                <div className="mt-0.5 text-xs text-zinc-600">{connected ? "Nothing is open in your MT5 account right now." : "Connect to MT5 to see open positions."}</div>
              </td>
            </tr>
          )}
          {positions.map((p) => (
            <tr key={p.ticket} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
              <td className="px-3 py-2.5 font-medium text-zinc-100">{p.symbol}</td>
              <td className={`px-3 py-2.5 text-xs font-semibold ${p.direction === "BUY" ? "text-profit-soft" : "text-loss-soft"}`}>{p.direction === "BUY" ? "▲ BUY" : "▼ SELL"}</td>
              <td className="px-3 py-2.5 text-right font-mono">{p.volume}</td>
              <td className="px-3 py-2.5 text-right font-mono">{num(p.price_open)}</td>
              <td className="px-3 py-2.5 text-right font-mono">{num(p.price_current)}</td>
              <td className="px-3 py-2.5 text-right font-mono">{p.sl ? num(p.sl) : <span className="text-amber-300" title="No stop loss">none</span>}</td>
              <td className="px-3 py-2.5 text-right font-mono">{p.tp ? num(p.tp) : "—"}</td>
              <td className="px-3 py-2.5 text-right font-mono text-zinc-300">{p.risk_amount === null ? "—" : money(p.risk_amount)}</td>
              <td className="px-3 py-2.5 text-xs text-zinc-500">{timeAgo(p.opened_at)}</td>
              <td className={`px-3 py-2.5 text-right font-mono font-semibold ${plClass(p.profit)}`}>{money(p.profit, true)}</td>
            </tr>
          ))}
        </tbody>
        {positions.length > 1 && (
          <tfoot>
            <tr className="text-xs text-zinc-500">
              <td colSpan={9} className="px-3 py-2 text-right">Floating total</td>
              <td className={`px-3 py-2 text-right font-mono font-semibold ${plClass(total)}`}>{money(total, true)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
