import { useState,useRef,useEffect,useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Smartphone, LogOut, Moon, Sun, Palette } from "lucide-react";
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
  const dialog=useRef<HTMLDialogElement>(null)
  const [notice,show]=useState(""),[saved,save]=useState(false)
  const phone=useRef<HTMLInputElement>(null)
  async function query(action:string){
    const form=dialog.current?.querySelector('form')
    const code=form?.querySelector<HTMLInputElement>('[name=code]')
    try{
      const body=JSON.stringify({action,host:phone.current?.value.trim(),code:action==='connect'?code?.value.toUpperCase().replace(/[ -]/g,''):''})
      if(code&&action!=='status')code.value=''
      const res=await fetch('/android-link',{method:"POST",headers:{"X-Journal-Pair":"start","Content-Type":"application/json"},body})
      if(!res.ok){show(await res.text());return}
      const a=await res.json();save(a.saved);show(a.message)
      if(phone.current&&!phone.current.value&&a.host)phone.current.value=a.host
    }catch{show("Reopen Hybrid 7.0.8 to connect.")}
  }
  useEffect(()=>{const id=setInterval(()=>{if(dialog.current?.open)void query("status")},3000);return ()=>clearInterval(id)},[])
  async function pairPhone() {
    try {
      const r = await fetch("/desktop-pair",{method:"POST",headers:{"X-Journal-Pair":"start"}})
      if(!r.ok) window.alert(await r.text())
    } catch {window.alert("Reopen FX Trading Journal Desktop to pair your phone.")}
  }
  const next = a.theme === "dark" ? "light" : "dark";

  return (
    <div className="app-topbar relative z-30 flex h-16 shrink-0 items-center gap-4 glass-panel border-b border-white/[0.08] px-8">
      <dialog ref={dialog} style={{margin:"auto",padding:28,width:460,maxWidth:"92vw",background:"#151e34",color:"#f3f7ff",borderRadius:22,border:"1px solid #465173"}}>
        <form className="space-y-4" onSubmit={e=>{e.preventDefault();void query('connect')}}>
          <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Pair phone · Hybrid 7.0.8</h2><button type="button" onClick={()=>dialog.current?.close()}>Close</button></div>
          <p className="text-sm">Use the same private Wi-Fi. On Android, choose <b>Receive from PC</b>. Enter the phone address and private code below. Pairing enables editing and offline copies.</p>
          <label className="block">Phone address<input required ref={phone} placeholder="From the Android app" className="block w-full mt-1 p-3 rounded-lg bg-slate-800 text-white" /></label>
          <label className="block">Phone code {saved?'· leave blank to reconnect':''}<input type="password" autoComplete="off" name="code" required={!saved} placeholder="Six groups of four" className="block w-full mt-1 p-3 rounded-lg bg-slate-800 text-white"/></label>
          <p role="status" className="text-sm text-emerald-300">{notice}</p>
          <button className="w-full bg-indigo-600 rounded-xl p-3 font-bold">Connect to phone</button>
          <div className="flex justify-between text-sm"><button type="button" onClick={()=>{dialog.current?.close();void pairPhone()}}>Older PC connection</button>
          {saved&&<button type="button" onClick={()=>{if(confirm("Stop this outbound link? Offline copies remain on Android."))void query('forget')}}>Forget phone</button>}</div>
        </form>
      </dialog>
      <div className="topbar-search min-w-0 flex-1"><GlobalSearch /></div>
      <div className="topbar-actions ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
        <span className="hidden lg:inline text-xs font-bold text-accent-soft">Hybrid 7.0.8</span><button type="button" className="topbar-pair pill pill-ok" onClick={()=>{dialog.current?.showModal();void query("status")}}><Smartphone className="h-4 w-4"/><span>Pair phone</span></button>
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
