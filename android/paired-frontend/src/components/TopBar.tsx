import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { LogOut, Moon, Sun, Palette } from "lucide-react";
import { useAuth } from "../lib/remote";
import { themeStore } from "../store/themeStore";
import { useAccountState } from "../hooks/useAccount";
import SpotifyDock from "./SpotifyDock";
import GlobalSearch from "./GlobalSearch";
import FontPopover from "./FontPopover";
import NotificationBell from "./NotificationBell";
import SyncIndicator from "./SyncIndicator";

/** Header on every page: search, sync state, light/dark switch, font options, notifications and your profile chip. */
export default function TopBar() {
  const { live, loaded } = useAccountState();
  const a = useSyncExternalStore(themeStore.subscribe, themeStore.get);
  const initials = a.profileName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "S";
  const auth = useAuth();
  const next = a.theme === "dark" ? "light" : "dark";

  return (
    <div className="app-topbar relative z-30 flex h-16 shrink-0 items-center gap-4 glass-panel border-b border-white/[0.08] px-8">
      <div className="topbar-search min-w-0 flex-1"><GlobalSearch /></div>
      <div className="topbar-actions ml-auto flex shrink-0 items-center gap-1 sm:gap-3"><span className="hidden lg:inline text-xs font-bold text-accent-soft">Hybrid 7.0.8</span>
        {loaded && !live?.active_account && (
          <Link to="/settings" className="hidden text-xs font-semibold text-accent-soft hover:underline lg:block">No account yet · create one</Link>
        )}
        <span className="hide-phone"><SyncIndicator /></span>
        <button type="button" onClick={() => themeStore.toggle()} className="rounded-full p-2 hover:bg-white/10 sm:hidden" aria-label={`Switch to ${next} theme`}>
          {a.theme === "dark" ? <Sun className="h-5 w-5 text-muted" /> : <Moon className="h-5 w-5 text-muted" />}
        </button>
        <button type="button" onClick={() => themeStore.toggle()} className="theme-switch hide-phone" data-on={a.theme}
          title={`Switch to ${next} theme`} aria-label={`Switch to ${next} theme`}>
          <Sun className={`h-[18px] w-[18px] ${a.theme === "light" ? "text-amber-500" : "text-muted"}`} />
          <span className="track"><span className="knob block" /></span>
          <Moon className={`h-[18px] w-[18px] ${a.theme === "dark" ? "text-indigo-300" : "text-muted"}`} />
        </button>
        <span className="hide-phone"><FontPopover /></span>
        <Link to="/appearance" className="rounded-full p-2 hover:bg-white/10" title="Appearance Studio" aria-label="Appearance Studio"><Palette className="h-5 w-5"/></Link>
        <SpotifyDock />
        <NotificationBell />
        <Link to="/appearance" className="topbar-profile flex items-center gap-3 rounded-full py-1 pl-1 pr-3 transition hover:bg-white/10" title="Profile and appearance settings">
          <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 via-sky-500 to-violet-500 text-sm font-black text-white shadow-[0_0_16px_-2px_rgba(99,102,241,0.8)] ring-2 ring-white/20">{a.avatar?<img src={a.avatar} alt="Profile" className="w-full h-full rounded-full object-cover"/>:initials}</span>
          <span className="hidden text-left leading-tight md:block">
            <span className="block text-sm font-extrabold text-title">{a.profileName}</span>
            <span className="block text-[0.6875rem] font-semibold text-zinc-400">{a.profileTitle}</span>
          </span>
        </Link>
        {auth.enabled && (
          <button type="button" onClick={auth.signOut} className="rounded-full p-2 text-muted hover:bg-white/10 hover:text-title" title={`Sign out${auth.username ? ` (${auth.username})` : ""}`} aria-label="Sign out">
            <LogOut className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}
