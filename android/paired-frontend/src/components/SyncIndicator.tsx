import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAccountState } from "../hooks/useAccount";
import { timeAgo } from "../utils/time";

/** Small "Synced 12s ago" chip. Spins briefly right after an automatic import ran. */
export default function SyncIndicator() {
  const { live } = useAccountState();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  if (!live) return null;
  const on = live.connected && live.auto_sync;
  return (
    <div className="hidden items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-zinc-400 ring-1 ring-white/10 xl:flex" title={on ? "Closed MT5 trades are imported automatically" : "Auto-sync is off or MT5 is disconnected"}>
      <RefreshCw className={`h-3.5 w-3.5 ${live.synced_now ? "animate-spin text-profit-soft" : on ? "text-profit-soft" : "text-zinc-600"}`} />
      {on ? <>Synced {timeAgo(live.last_sync_at)}</> : <>Sync paused</>}
    </div>
  );
}
