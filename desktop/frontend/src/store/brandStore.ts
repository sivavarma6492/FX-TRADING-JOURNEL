import { useSyncExternalStore } from "react";

/** The app's own name and tagline. Editable in Settings; saved on this computer's database (so the phone shows it too)
 *  and cached in the browser so the login screen can show it before sign-in. */
export const DEFAULT_BRAND = { name: "FX-TRADING JOURNAL", tagline: "Trade Smarter • Earn Bigger • Achieve More" };
export type Brand = typeof DEFAULT_BRAND;

const KEY = "fxjournal.brand";
function clean(v: unknown): Brand {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const name = typeof o.name === "string" ? o.name.replace(/\s+/g, " ").trim().slice(0, 32) : "";
  const tagline = typeof o.tagline === "string" ? o.tagline.replace(/\s+/g, " ").trim().slice(0, 80) : null;
  return { name: name || DEFAULT_BRAND.name, tagline: tagline === null ? DEFAULT_BRAND.tagline : tagline };
}
function read(): Brand {
  try { return clean(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { return { ...DEFAULT_BRAND }; }
}

let brand: Brand = read();
const listeners = new Set<() => void>();
function apply(next: Brand) {
  brand = next;
  try { localStorage.setItem(KEY, JSON.stringify(brand)); } catch { /* private mode */ }
  document.title = brand.name;
  listeners.forEach((l) => l());
}
if (typeof document !== "undefined") document.title = brand.name;

export const brandStore = {
  get: () => brand,
  /** Takes what the server has saved (after sign-in). */
  hydrate(remote: unknown) { apply(clean(remote)); },
  set(next: Partial<Brand>) { apply(clean({ ...brand, ...next })); return brand; },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function useBrand(): Brand {
  return useSyncExternalStore(brandStore.subscribe, brandStore.get);
}

/** "FX-TRADING JOURNAL" -> ["FX-TRADING", "JOURNAL"]; one word stays on one line. */
export function brandLines(name: string): [string, string | null] {
  const w = name.split(" ");
  return w.length < 2 ? [name, null] : [w.slice(0, -1).join(" "), w[w.length - 1]];
}
