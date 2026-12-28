import { useEffect, useState } from "react";
import { CheckCircle2, Gauge, Wallet } from "lucide-react";
import AccountCard from "../../components/AccountCard";
import StatusCard from "../../components/StatusCard";
import { api } from "../../lib/api";
import { money, plClass } from "../../lib/format";
import { useAccountState } from "../../hooks/useAccount";
import { timeAgo } from "../../utils/time";

function PerformanceCard() {
  const { live } = useAccountState();
  const a = live?.account;
  const accountId = live?.active_account?.id;
  const [journal, setJournal] = useState<number | null>(null);

  // The journal balance is an estimate; compare it with the official MT5 number after every sync.
  useEffect(() => {
    if (!accountId) return setJournal(null);
    api.dashboard({ account_id: String(accountId) }).then((d) => setJournal(d.kpis.balance)).catch(() => setJournal(null));
  }, [accountId, live?.last_sync_at]);

  const dash = "—";
  const diff = a && journal !== null ? a.balance - journal : null;
  return (
    <StatusCard
      title="Performance"
      icon={Wallet}
      rows={[
        { label: "Balance", value: a ? money(a.balance) : dash },
        { label: "Equity", value: a ? money(a.equity) : dash },
        { label: "Floating profit", value: a ? money(a.profit, true) : dash, valueClass: plClass(a?.profit) },
        { label: "Margin", value: a ? money(a.margin) : dash },
        { label: "Free margin", value: a ? money(a.margin_free) : dash },
        { label: "Margin level", value: a && a.margin > 0 ? `${a.margin_level.toFixed(0)}%` : dash },
      ]}
      footer={
        diff === null ? undefined : Math.abs(diff) < 0.005 ? (
          <span className="inline-flex items-center gap-1 text-profit-soft"><CheckCircle2 className="h-3.5 w-3.5" /> Journal balance matches MT5 ({money(journal)}).</span>
        ) : (
          <span className="text-amber-300">Journal balance {money(journal)} differs from MT5 by {money(diff, true)} (deposits, withdrawals or unsynced trades). MT5 is the official figure.</span>
        )
      }
    />
  );
}

function ConnectionCard() {
  const { live } = useAccountState();
  const dash = "—";
  return (
    <StatusCard
      title="Connection"
      icon={Gauge}
      rows={[
        { label: "Ping", value: live?.terminal?.ping_ms != null ? `${live.terminal.ping_ms} ms` : dash },
        { label: "Read only", value: "Yes · cannot trade", valueClass: "text-profit-soft", mono: false },
        { label: "Auto sync", value: live?.auto_sync ? "On · live" : "Off", valueClass: live?.auto_sync ? "text-profit-soft" : "text-zinc-400", mono: false },
        { label: "MT5 build", value: live?.terminal?.build ?? dash },
        { label: "Last sync", value: live?.last_sync_at ? timeAgo(live.last_sync_at) : "never", mono: false },
        { label: "Refresh", value: "every 5 s", mono: false },
      ]}
    />
  );
}

export default function Mt5Cards() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <AccountCard />
      <PerformanceCard />
      <ConnectionCard />
    </div>
  );
}
