import { IdCard } from "lucide-react";
import StatusCard from "./StatusCard";
import { useAccountState } from "../hooks/useAccount";

/** Who is connected: broker, server, login... always read from the AccountService. */
export default function AccountCard() {
  const { live } = useAccountState();
  const acc = live?.active_account;
  const mt5 = live?.account;
  const connected = !!live?.connected;
  const dash = "—";

  const badge = (
    <span className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${connected ? "bg-profit/15 text-profit-soft" : "bg-loss/15 text-loss-soft"}`}>
      {connected ? "● Connected" : "○ Disconnected"}
    </span>
  );

  return (
    <StatusCard
      title="Account"
      icon={IdCard}
      badge={badge}
      rows={[
        { label: "Broker", value: mt5?.company ?? acc?.broker ?? dash, mono: false },
        { label: "Server", value: mt5?.server ?? acc?.server ?? dash },
        { label: "Login", value: mt5?.login ?? acc?.login ?? dash },
        { label: "Platform", value: acc ? (acc.platform === "MT5" ? "MetaTrader 5" : acc.platform) : "MetaTrader 5", mono: false },
        { label: "Currency", value: mt5?.currency ?? acc?.currency ?? dash },
        { label: "Leverage", value: mt5?.leverage ?? acc?.leverage ? `1:${mt5?.leverage ?? acc?.leverage}` : dash },
        {
          label: "Status",
          value: connected ? (mt5?.mode ? `Live feed · ${mt5.mode}` : "Live feed") : live?.user_disconnected ? "Disconnected by you" : "Offline · reconnecting automatically",
          valueClass: connected ? "text-profit-soft" : "text-loss-soft",
          mono: false,
        },
      ]}
      footer={acc?.firm_label ? `Detected firm: ${acc.firm_label}` : undefined}
    />
  );
}
