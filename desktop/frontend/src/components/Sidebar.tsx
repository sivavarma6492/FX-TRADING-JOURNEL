import {categoryFor} from "../store/clayPalette";
import {themeStore} from "../store/themeStore";
import { useState, useSyncExternalStore } from "react";
import { NavLink } from "react-router-dom";
import { Check, Crown, DatabaseBackup, PanelLeftClose, PanelLeftOpen, ChevronDown } from "lucide-react";
import { navigationGroups } from "../lib/nav";
import { api } from "../lib/api";
import { useBrand, brandLines } from "../store/brandStore";
import BrandMark from "./BrandMark";

export default function Sidebar() {
  const a=useSyncExternalStore(themeStore.subscribe,themeStore.get);
  const [collapsed,setCollapsed]=useState<number[]>(()=>{try{const v=JSON.parse(localStorage.getItem("fxj.sidebar.sections")||"[]");return Array.isArray(v)?v.filter((n:unknown)=>typeof n==="number"):[]}catch{return []}});
  const groups = navigationGroups();
  const [backup, setBackup] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function backUp() {
    setBackup("busy");
    try { await api.createBackup(); setBackup("done"); } catch { setBackup("error"); }
    setTimeout(() => setBackup("idle"), 3500);
  }

  const brand = useBrand();
  const lines = brandLines(brand.name);
  return (
    <aside className="app-sidebar glass-panel flex shrink-0 flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <BrandMark />
        <div className="brand-text leading-tight">
          <div className="text-[1.0625rem] font-black uppercase tracking-[0.12em] text-title">{lines[0]}</div>
          {lines[1] && <div className="text-[0.625rem] font-bold uppercase tracking-[0.34em] text-zinc-400">{lines[1]}</div>}
        </div>
      </div>

      <div className="clay-sidebar-profile"><span className="profile-avatar">{a.avatar?<img src={a.avatar} alt="Profile"/>:a.profileName.slice(0,2).toUpperCase()}</span><div><strong>{a.profileName}</strong><small>{a.profileTitle}</small></div></div>
      <button className="pro-sidebar-toggle" title={a.sidebarStyle==="rail"?"Expand sidebar":"Collapse sidebar"} onClick={()=>themeStore.set({sidebarStyle:a.sidebarStyle==="rail"?"full":"rail"})}>{a.sidebarStyle==="rail"?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}<span>{a.sidebarStyle==="rail"?"Expand":"Collapse"}</span></button>
      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Main">
        {groups.map((g, gi) => (
          <div key={gi}>
            {a.sidebarStyle==="full"?<button className="pro-nav-heading" aria-expanded={!collapsed.includes(gi)} onClick={()=>{const next=collapsed.includes(gi)?collapsed.filter(n=>n!==gi):[...collapsed,gi];setCollapsed(next);try{localStorage.setItem("fxj.sidebar.sections",JSON.stringify(next))}catch{}}}>{g.label}<ChevronDown size={14}/></button>:gi > 0 && <div className="nav-sep" />}
            <div className="space-y-1" hidden={a.sidebarStyle==="full"&&collapsed.includes(gi)}>
              {g.items.map(({ path, label, icon: Icon }) => (
                <NavLink key={path} to={path} end={path === "/"} className="nav-link" data-clay-category={categoryFor(path)} style={{ ["--tone" as string]: "var(--clay-page-"+categoryFor(path)+"-rgb)" }} title={label}>
                  <Icon className="nav-ico h-[19px] w-[19px] shrink-0" />
                  <span className="nav-label truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="side-card m-3 rounded-2xl border border-amber-300/40 bg-gradient-to-br from-amber-400/15 to-violet-500/15 p-4 text-center shadow-[0_0_28px_-10px_rgba(251,191,36,0.6)]">
        <Crown className="mx-auto h-7 w-7 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
        <div className="mt-1 text-sm font-extrabold text-title">Protect your journey</div>
        <div className="mt-0.5 text-[0.6875rem] font-medium text-zinc-400">Keep a safe copy of your journal, payouts and certificates</div>
        <button onClick={() => void backUp()} disabled={backup === "busy"}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-lime-400 px-3 py-2 text-sm font-extrabold text-emerald-950 shadow-lg shadow-emerald-500/30 transition hover:brightness-110 disabled:opacity-60">
          {backup === "done" ? <><Check className="h-4 w-4" /> Backup saved</> : backup === "error" ? "Backup failed" : <><DatabaseBackup className="h-4 w-4" /> {backup === "busy" ? "Saving…" : "Back up now"}</>}
        </button>
        <div className="mt-2 text-[0.625rem] font-medium text-zinc-500">Private build · read-only MT5</div>
      </div>
    </aside>
  );
}
