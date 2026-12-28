import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { useNotifications } from "../hooks/useNotifications";
import { LevelIcon } from "./Timeline";
import { timeAgo } from "../utils/time";

export default function NotificationBell() {
  const { items, unread, store } = useNotifications();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="notification-anchor relative" ref={box}>
      <button
        onClick={() => { setOpen((o) => !o); if (!open) void store.load(); }}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-muted ring-1 ring-white/10 transition-colors hover:bg-white/[0.05] hover:text-title"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[0.625rem] font-bold text-white shadow-[0_0_10px_rgba(244,63,94,0.8)]">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="notification-pop page-enter absolute right-0 top-full z-50 mt-2 w-[380px] glass-pop overflow-hidden rounded-xl">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
            <span className="text-sm font-semibold text-title">Notifications</span>
            <div className="flex gap-1">
              <button onClick={() => void store.markAllRead()} disabled={unread === 0} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-title disabled:opacity-40">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
              <button onClick={() => void store.clear()} disabled={items.length === 0} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-title disabled:opacity-40">
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            </div>
          </div>
          <ul className="max-h-[420px] overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-zinc-500">You are all caught up.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <button onClick={() => void store.markRead(n.id)} className={`flex w-full items-start gap-3 border-b border-white/[0.04] px-4 py-3 text-left transition-colors hover:bg-white/[0.04] ${n.read ? "opacity-60" : ""}`}>
                  <LevelIcon level={n.level} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-zinc-100">{n.title}</span>
                      {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-profit" aria-label="unread" />}
                    </span>
                    {n.message && <span className="mt-0.5 block text-xs text-zinc-500">{n.message}</span>}
                    <span className="mt-1 block text-[0.6875rem] text-zinc-600">{timeAgo(n.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
