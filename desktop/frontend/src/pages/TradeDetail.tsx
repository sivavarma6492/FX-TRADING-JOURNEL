import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Pencil, Trash2 } from "lucide-react";
import {ProfessionalReview} from "./Professional";
import PageHeader from "../components/PageHeader";
import ConfirmDialog from "../components/ConfirmDialog";
import ScreenshotManager from "../components/ScreenshotManager";
import { api, type Trade } from "../lib/api";
import { dateTime, duration, money, num, plClass } from "../lib/format";

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-zinc-500">{label}</dt>
      <dd className="mt-1 font-mono text-sm text-zinc-100">{children}</dd>
    </div>
  );
}

export default function TradeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const [trade, setTrade] = useState<Trade | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.trade(Number(id)).then(setTrade).catch((e: Error) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);

  async function remove() {
    if (!trade) return;
    setBusy(true);
    try {
      await api.deleteTrade(trade.id);
      navigate("/journal");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      setConfirming(false);
    }
  }

  if (error && !trade) {
    return (
      <div className="page-enter">
        <p className="mb-4 text-sm text-loss-soft">{error}</p>
        <Link to="/journal" className="text-sm text-profit-soft hover:underline">Back to journal</Link>
      </div>
    );
  }
  if (!trade) return <p className="text-sm text-zinc-500">Loading…</p>;

  return (
    <div className="page-enter max-w-4xl">
      <PageHeader title={`${trade.symbol} ${trade.direction}`} subtitle={`Trade #${trade.id} · ${trade.account_name}`} icon={BookOpen} />
      <div className="mb-5 flex items-center justify-between">
        <Link to="/journal" className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-title">
          <ArrowLeft className="h-4 w-4" /> Back to journal
        </Link>
        <div className="flex gap-2">
          <Link to={`/journal/${trade.id}/edit`} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/[0.05]">
            <Pencil className="h-4 w-4" /> Edit
          </Link>
          <button onClick={() => setConfirming(true)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-loss-soft ring-1 ring-loss/30 hover:bg-loss/10">
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>

      {notice && <div className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">{notice}</div>}
      {error && <div className="mb-4 rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss-soft">{error}</div>}

      <div className="glass mb-5 flex flex-wrap items-center gap-x-10 gap-y-3 p-5">
        <div>
          <div className="text-xs uppercase tracking-wider text-zinc-500">Net P/L</div>
          <div className={`font-mono text-3xl font-semibold ${plClass(trade.net_pl)}`}>
            {trade.status === "open" ? "Open" : money(trade.net_pl, true)}
          </div>
        </div>
        <div className="text-sm text-zinc-400">
          Gross <span className="font-mono text-zinc-200">{money(trade.gross_pl)}</span> · Commission{" "}
          <span className="font-mono text-zinc-200">{money(trade.commission)}</span> · Swap{" "}
          <span className="font-mono text-zinc-200">{money(trade.swap)}</span>
        </div>
        {trade.source === "mt5" && <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-zinc-300">Imported from MT5</span>}
      </div>

      <section className="glass mb-5 p-5">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          <Item label="Entry price">{num(trade.entry_price)}</Item>
          <Item label="Exit price">{num(trade.exit_price)}</Item>
          <Item label="Stop loss">{num(trade.stop_loss)}</Item>
          <Item label="Take profit">{num(trade.take_profit)}</Item>
          <Item label="Lot size">{num(trade.lot_size, 2)}</Item>
          <Item label="Risk %">{trade.risk_pct === null ? "—" : `${trade.risk_pct}%`}</Item>
          <Item label="Planned R:R">{trade.rr_ratio === null ? "—" : `1 : ${trade.rr_ratio}`}</Item>
          <Item label="Duration">{duration(trade.entry_time, trade.exit_time)}</Item>
          <Item label="Entry time">{dateTime(trade.entry_time)}</Item>
          <Item label="Exit time">{dateTime(trade.exit_time)}</Item>
          <Item label="Session">{trade.session ?? "—"}</Item>
          <Item label="Strategy">{trade.strategy ?? "—"}</Item>
          <Item label="Setup quality">{trade.setup_quality ? `${trade.setup_quality} / 5` : "—"}</Item>
          <Item label="Emotion before">{trade.emotion_before ?? "—"}</Item>
          <Item label="Emotion during">{trade.emotion_during ?? "—"}</Item>
          <Item label="Emotion after">{trade.emotion_after ?? "—"}</Item>
        </dl>
      </section>

      <section className="glass mb-5 p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">Notes</h2>
        <p className="whitespace-pre-wrap text-sm text-zinc-300">{trade.notes ?? "No notes."}</p>
      </section>

      <section className="glass mb-8 p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">Screenshots</h2>
        <ScreenshotManager tradeId={trade.id} screenshots={trade.screenshots} onChanged={load} />
      </section>

      <ProfessionalReview key={trade.id} id={trade.id}/>
      {confirming && (
        <ConfirmDialog
          title="Delete this trade?"
          message={`Trade #${trade.id} (${trade.symbol} ${trade.direction}) and its screenshots will be permanently deleted. This cannot be undone. Tip: back it up first in Settings.`}
          confirmLabel="Delete trade"
          busy={busy}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
