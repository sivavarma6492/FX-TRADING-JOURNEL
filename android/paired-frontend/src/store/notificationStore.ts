import { api } from "../lib/api";
import type { AppNotification } from "../types/live";

export interface NotificationState {
  items: AppNotification[];
  unread: number;
  loaded: boolean;
}

let state: NotificationState = { items: [], unread: 0, loaded: false };
const listeners = new Set<() => void>();
const set = (next: NotificationState) => {
  state = next;
  listeners.forEach((l) => l());
};

export const notificationStore = {
  getState: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  async load() {
    try {
      const r = await api.notifications(50);
      set({ items: r.items, unread: r.unread, loaded: true });
    } catch {
      /* the backend being offline is shown by the status bar */
    }
  },
  async markRead(id: number) {
    set({ ...state, items: state.items.map((n) => (n.id === id ? { ...n, read: true } : n)), unread: Math.max(0, state.unread - (state.items.find((n) => n.id === id && !n.read) ? 1 : 0)) });
    await api.markNotificationRead(id).catch(() => undefined);
  },
  async markAllRead() {
    set({ ...state, items: state.items.map((n) => ({ ...n, read: true })), unread: 0 });
    await api.markAllNotificationsRead().catch(() => undefined);
  },
  async clear() {
    set({ items: [], unread: 0, loaded: true });
    await api.clearNotifications().catch(() => undefined);
  },
};
