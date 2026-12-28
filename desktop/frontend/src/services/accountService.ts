/** AccountService (frontend): the ONE place that knows the active account and the live MT5 state.
 *  It polls the backend every 5 seconds; every page and component reads from here. */
import { api } from "../lib/api";
import type { LiveSnapshot } from "../types/live";

export const POLL_MS = 5000;
const KEEP = 60; // sparkline points kept for live values

export interface LiveHistory {
  equity: number[];
  openTrades: number[];
  risk: number[];
  dailyDd: number[];
}

export interface AccountState {
  live: LiveSnapshot | null;
  /** Set when the backend itself cannot be reached. */
  backendError: string | null;
  loaded: boolean;
  history: LiveHistory;
}

const emptyHistory = (): LiveHistory => ({ equity: [], openTrades: [], risk: [], dailyDd: [] });

let state: AccountState = { live: null, backendError: null, loaded: false, history: emptyHistory() };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inFlight: Promise<void> | null = null;

function emit(next: AccountState) {
  state = next;
  listeners.forEach((l) => l());
}

const push = (arr: number[], v: number | null | undefined) =>
  v === null || v === undefined ? arr : [...arr, v].slice(-KEEP);

async function poll(): Promise<void> {
  try {
    const live = await api.mt5Live();
    const sameAccount = state.live?.active_account?.id === live.active_account?.id;
    const h = sameAccount ? state.history : emptyHistory();
    const m = live.metrics;
    emit({
      live,
      backendError: null,
      loaded: true,
      history: {
        equity: push(h.equity, m.equity),
        openTrades: push(h.openTrades, m.open_positions),
        risk: push(h.risk, m.open_risk_pct),
        dailyDd: push(h.dailyDd, m.daily_dd_pct),
      },
    });
  } catch (e) {
    emit({ ...state, backendError: (e as Error).message, loaded: true });
  }
}

export const accountService = {
  getState: (): AccountState => state,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Fetch right now (after Connect / Disconnect / Sync). Calls made while a fetch is running share it. */
  refresh(): Promise<void> {
    if (!inFlight) inFlight = poll().finally(() => (inFlight = null));
    return inFlight;
  },
  start(): void {
    if (timer) return;
    void accountService.refresh();
    timer = setInterval(() => void accountService.refresh(), POLL_MS);
  },
  stop(): void {
    if (timer) clearInterval(timer);
    timer = null;
  },
};
