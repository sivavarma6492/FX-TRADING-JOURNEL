import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Type, X } from "lucide-react";
import FontSizeControl from "./FontSizeControl";
import { FONT_COLORS, themeStore } from "../store/themeStore";

/** "Font Colour Options" card from the design: pick the interface text colour and normal/bold weight. */
export default function FontPopover() {
  const a = useSyncExternalStore(themeStore.subscribe, themeStore.get);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", click); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", esc); };
  }, [open]);
  const light = a.theme === "light";
  const shade = (id: string, c: string) => (light ? ({ white: "#0f172a", lime: "#3f6212", cyan: "#0e7490", violet: "#6d28d9", amber: "#a16207", default: "#1e293b" } as Record<string, string>)[id] ?? c : c);

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen((o) => !o)} aria-label="Font options" aria-expanded={open} title="Font options"
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-muted ring-1 ring-white/10 transition hover:bg-white/10 hover:text-title">
        <Type className="h-[18px] w-[18px]" />
      </button>
      {open && (
        <div className="page-enter glass-pop absolute right-0 top-full z-50 mt-2 font-options-pop p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-title">Font Options</h3>
            <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-white/10"><X className="h-4 w-4" /></button>
          </div>
          <FontSizeControl/>
          <div className="my-3 border-t border-white/10 pt-3 text-xs font-bold text-muted">Font colour</div>
          <div role="radiogroup" aria-label="Font colour" className="space-y-1">
            {FONT_COLORS.map((c) => {
              const on = a.fontColor === c.id;
              return (
                <button key={c.id} role="radio" aria-checked={on} onClick={() => themeStore.set({ fontColor: c.id })}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-sm font-bold ${on ? "bg-accent/15" : "hover:bg-white/10"}`}>
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border-2" style={{ borderColor: shade(c.id, c.color) }}>
                    {on && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: shade(c.id, c.color), boxShadow: `0 0 8px ${shade(c.id, c.color)}` }} />}
                  </span>
                  <span style={{ color: shade(c.id, c.color) }}>{c.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="mb-2 text-xs font-bold text-zinc-400">Font Weight</div>
            <div className="range-switch w-full">
              <button aria-pressed={!a.boldLabels} onClick={() => themeStore.set({ boldLabels: false })} className="flex-1">Normal</button>
              <button aria-pressed={a.boldLabels} onClick={() => themeStore.set({ boldLabels: true })} className="flex-1">Bold</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
