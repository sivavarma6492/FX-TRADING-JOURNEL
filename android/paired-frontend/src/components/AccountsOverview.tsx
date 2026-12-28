import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Radio } from "lucide-react";
import { api, type AccountSummary } from "../lib/api";
import { useScope } from "../hooks/useScope";
import { useAccountState } from "../hooks/useAccount";
import { money, plClass } from "../lib/format";
import { timeAgo } from "../utils/time";

/** Every account side by side: balance, result, win rate. Click a row to look at just that account. */
export default function AccountsOverview() {
  const { scope, setScope } = useScope();
  const { live } = useAccountState();
  const [rows, setRows] = useState<AccountSummary[] | null>(null);
  useEffect(() => {
    api.accountsOverview().then(setRows).catch(() => setRows([]));
  }, [live?.last_sync_at, live?.active_account?.id]);

  if (!rows) return null;
  if (rows.length === 0) {
    return (
      <div className="glass mb-5 p-6 text-sm text-zinc-300">
        <div className="text-base font-semibold text-title">No accounts yet</div>
        <p className="mt-1 text-zinc-400">Open MetaTrader 5 and log in: each account you log in to is added here automatically. Or <Link to="/settings" className="text-profit-soft hover:underline">create one in Settings</Link> to journal by hand.</p>
      </div>
    );
  }
  const total = rows.reduce((a, r) => a + r.total_pl, 0);
  const currencies=new Set(rows.map(r=>r.currency));
  return (
    <section className="glass mb-5 overflow-x-auto p-5">
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Your accounts</h2><Link to="/accounts" className="text-sm font-semibold text-accent-soft hover:underline">Manage accounts</Link></div>
      <table className="account-breakdown w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-white/[0.07] text-left text-[0.6875rem] uppercase tracking-wider text-zinc-500">
            <th className="py-2 pr-3 font-medium">Account</th>
            <th className="px-3 py-2 text-right font-medium">Balance</th>
            <th className="px-3 py-2 text-right font-medium">Net P/L</th>
            <th className="px-3 py-2 text-right font-medium">Trades</th>
            <th className="px-3 py-2 text-right font-medium">Win rate</th>
            <th className="px-3 py-2 text-right font-medium">Profit factor</th>
            <th className="px-3 py-2 text-right font-medium">Last trade</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onClick={() => setScope(r.id)} className={`cursor-pointer border-b border-white/[0.04] hover:bg-white/[0.03] ${scope === r.id ? "bg-profit/[0.06]" : ""}`}>
              <td className="py-2.5 pr-3">
                <div className="flex items-center gap-2 font-medium text-zinc-100">
                  {r.name}
                  {r.is_active && live?.connected && <span className="flex items-center gap-1 rounded bg-profit/15 px-1.5 py-0.5 text-[0.625rem] font-semibold text-profit-soft"><Radio className="h-3 w-3" /> LIVE</span>}
                </div>
                <div className="text-xs text-zinc-500">{[r.firm_label, r.server, r.login ? `#${r.login}` : "manual"].filter(Boolean).join(" · ")}</div>
              </td>
              <td className="px-3 py-2.5 text-right font-mono">{money(r.balance,false,r.currency)}</td>
              <td className={`px-3 py-2.5 text-right font-mono font-semibold ${plClass(r.total_pl)}`}>{money(r.total_pl, true,r.currency)}</td>
              <td className="px-3 py-2.5 text-right font-mono">{r.closed_trades}{r.open_trades > 0 && <span className="text-zinc-500"> +{r.open_trades}</span>}</td>
              <td className="px-3 py-2.5 text-right font-mono">{r.win_rate == null ? "—" : `${r.win_rate}%`}</td>
              <td className="px-3 py-2.5 text-right font-mono">{r.profit_factor == null ? "—" : r.profit_factor.toFixed(2)}</td>
              <td className="px-3 py-2.5 text-right text-xs text-zinc-500">{timeAgo(r.last_trade_at)}</td>
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr className="text-xs text-zinc-500">
              <td className="py-2 pr-3">All accounts combined</td>
              <td />
              <td className={`px-3 py-2 text-right font-mono font-semibold ${plClass(total)}`}>{currencies.size===1?money(total,true,rows[0].currency):"Different currencies"}</td>
              <td colSpan={4} />
            </tr>
          </tfoot>
        )}
      </table>
    </section>
  );
}
