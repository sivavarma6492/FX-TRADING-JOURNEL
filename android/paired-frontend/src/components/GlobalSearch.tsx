import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CornerDownLeft, Search, X } from "lucide-react";
import { NAV_ITEMS } from "../lib/nav";

/** Top-bar search: jump to any page, or search your journal (symbol, strategy, notes). Ctrl+K or / focuses it. */
export default function GlobalSearch() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const [phoneOpen,setPhoneOpen]=useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const nav = useNavigate();

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    const pages = NAV_ITEMS.filter((n) => !t || n.label.toLowerCase().includes(t) || n.summary.toLowerCase().includes(t)).slice(0, 6)
      .map((n) => ({ key: n.path, label: n.label, hint: n.summary, run: () => nav(n.path), icon: n.icon }));
    const journal = t ? [{ key: "journal-search", label: `Search the journal for “${q.trim()}”`, hint: "Symbol, strategy and notes", run: () => nav(`/journal?q=${encodeURIComponent(q.trim())}`), icon: Search }] : [];
    return [...journal, ...pages];
  }, [q, nav]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPhoneOpen(true); requestAnimationFrame(()=>input.current?.focus()); }
      else if (e.key === "/" && !typing) { e.preventDefault(); setPhoneOpen(true); requestAnimationFrame(()=>input.current?.focus()); }
    };
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) {setOpen(false);setPhoneOpen(false);} };
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", click);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("mousedown", click); };
  }, []);

  function go(i: number) {
    results[i]?.run();
    setOpen(false); setPhoneOpen(false); setQ(""); input.current?.blur();
  }

  return (
    <div ref={box} className="global-search relative w-full max-w-md" data-phone-open={phoneOpen}>
      <button type="button" className="phone-search-trigger" aria-label="Open journal search" aria-expanded={phoneOpen} onClick={()=>{setPhoneOpen(v=>!v);setOpen(!phoneOpen);if(!phoneOpen)requestAnimationFrame(()=>input.current?.focus())}}><Search size={20}/></button>
      <div className="global-search-panel">
      <div className="search-box flex h-10 items-center gap-2 px-3">
        <Search className="h-4 w-4 shrink-0 text-muted" />
        <input
          ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            if (e.key === "Enter") go(sel);
            if (e.key === "Escape") { setOpen(false);setPhoneOpen(false); input.current?.blur(); }
          }}
          placeholder="Search journal" aria-label="Search"
          className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-muted"
        />
        <button type="button" className="phone-search-close" aria-label="Close search" onClick={()=>{setPhoneOpen(false);setOpen(false);input.current?.blur()}}><X size={18}/></button>
        <kbd className="hidden rounded-md border border-white/15 px-1.5 py-0.5 text-[0.625rem] font-bold text-muted sm:block">Ctrl K</kbd>
      </div>
      {open && results.length > 0 && (
        <div className="global-search-results glass-pop absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden p-1.5" role="listbox">
          {results.map((r, i) => (
            <button key={r.key} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => go(i)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${i === sel ? "bg-accent/15" : ""}`}>
              <r.icon className="h-4 w-4 shrink-0 text-accent-soft" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-title">{r.label}</span>
                <span className="block truncate text-xs text-zinc-400">{r.hint}</span>
              </span>
              {i === sel && <CornerDownLeft className="h-3.5 w-3.5 text-muted" />}
            </button>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
