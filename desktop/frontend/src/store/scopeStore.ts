/** Which account(s) the Dashboard and Journal are showing: every account together, or one of them.
 *  This is separate from the ACTIVE account (the one MT5 is connected to right now). */
export type Scope = "all" | number;

const KEY = "sivaaho.scope";
function read(): Scope {
  try {
    const v = localStorage.getItem(KEY);
    return v && /^\d+$/.test(v) ? Number(v) : "all";
  } catch {
    return "all";
  }
}

let scope: Scope = read();
let applyingRemote = false;
let saveRemote: ((v: string) => Promise<unknown>) | null = null;
const listeners = new Set<() => void>();

export const scopeStore = {
  get: (): Scope => scope,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  set(next: Scope) {
    scope = next;
    try {
      localStorage.setItem(KEY, String(next));
    } catch {
      /* private mode: the choice just lasts until the app closes */
    }
    listeners.forEach((l) => l());
    if (!applyingRemote) saveRemote?.(String(next))?.catch(() => undefined); // also remember it on the server: same account after logout, refresh or on the phone
  },
  /** Called once after sign-in: takes the server's remembered choice (it wins over this browser's). */
  hydrate(remote: string) {
    const v: Scope = /^\d+$/.test(remote) ? Number(remote) : "all";
    if (v === scope) return;
    applyingRemote = true;
    scopeStore.set(v);
    applyingRemote = false;
  },
  bindRemote(save: (v: string) => Promise<unknown>) {
    saveRemote = save;
  },
};
