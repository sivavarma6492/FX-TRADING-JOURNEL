import {categoryFor} from "../store/clayPalette";
import { useState,useEffect,useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { LayoutGrid, X } from "lucide-react";
import { NAV_ITEMS, navigationGroups } from "../lib/nav";
import { useRemote } from "../lib/remote";

const MAIN = ["/", "/journal", "/terminal", "/analytics"];
const REMOTE_HIDDEN = new Set(["/add-trade", "/mt5", "/tradelocker", "/ai", "/reports", "/settings"]);

/** Bottom tab bar for phones: four main pages and a "More" sheet with everything else. */
export default function MobileNav() {
  const [open, setOpen] = useState(false);
  const bar=useRef<HTMLElement>(null);
  useEffect(()=>{
    const update=()=>{const node=bar.current;if(!node||!node.clientHeight)return;
      const bottom=Math.max(0,parseFloat(getComputedStyle(node).bottom)||0);
      document.documentElement.style.setProperty("--mobile-nav-reserved",Math.ceil(node.getBoundingClientRect().height+bottom+4)+"px");
    };
    const observer=typeof ResizeObserver!=="undefined"&&bar.current?new ResizeObserver(update):null;
    if(observer&&bar.current)observer.observe(bar.current);
    update();window.addEventListener("resize",update);
    return()=>{observer?.disconnect();window.removeEventListener("resize",update);document.documentElement.style.removeProperty("--mobile-nav-reserved");};
  },[]);
  const remote = useRemote();
  const loc = useLocation();
  const items = NAV_ITEMS.filter((n) => !(remote && REMOTE_HIDDEN.has(n.path)));
  const main = MAIN.flatMap(path => items.filter(n => n.path === path));
  const more = navigationGroups(items.filter((n) => !MAIN.includes(n.path)));
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="All pages">
          <button className="absolute inset-0 bg-black/60" aria-label="Close" onClick={() => setOpen(false)} />
          <div className="glass-pop mobile-page-sheet absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-3xl p-4 pb-8">
            <div className="mb-3 flex items-center justify-between"><span className="text-sm font-extrabold text-title">All pages</span>
              <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-2 hover:bg-white/10"><X className="h-5 w-5" /></button></div>
            {more.map(group => <section key={group.label} className="mb-4">
              <h3 className="pro-mobile-heading">{group.label}</h3>
              <div className="grid grid-cols-3 gap-2">{group.items.map(({ path, label, icon: Icon }) => (
              <NavLink key={path} to={path} data-clay-category={categoryFor(path)} onClick={() => setOpen(false)} className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 p-3 text-center text-[0.6875rem] font-bold text-title hover:bg-white/5">
                <Icon className="h-5 w-5 text-accent-soft" />{label}</NavLink>))}</div>
            </section>)}
          </div>
        </div>
      )}
      <nav ref={bar} className="mobile-nav" aria-label="Main (phone)">
        {main.map(({ path, label, icon: Icon }) => (
          <NavLink key={path} to={path} data-clay-category={categoryFor(path)} end={path === "/"} className={({ isActive }) => (isActive ? "active" : "")}><Icon className="h-5 w-5" /><span className="truncate">{path === "/terminal" ? "Terminal" : label.replace("Trade ", "").replace(" Account", "")}</span></NavLink>))}
        <button aria-expanded={open} onClick={() => setOpen(!open)} data-path={loc.pathname}><LayoutGrid className="h-5 w-5" /><span>More</span></button>
      </nav>
    </>
  );
}
