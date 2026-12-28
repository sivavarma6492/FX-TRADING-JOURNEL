import { useEffect, useSyncExternalStore } from "react";
import { notificationStore } from "../store/notificationStore";
import { useAccountState } from "./useAccount";

/** Notification list + unread count. Re-fetches whenever the live feed says the unread count changed. */
export function useNotifications() {
  const s = useSyncExternalStore(notificationStore.subscribe, notificationStore.getState);
  const live = useAccountState().live;
  const liveUnread = live?.unread_notifications;
  useEffect(() => {
    if (liveUnread !== undefined && (!s.loaded || liveUnread !== s.unread)) void notificationStore.load();
  }, [liveUnread, s.loaded, s.unread]);
  return { ...s, unread: s.loaded ? s.unread : (liveUnread ?? 0), store: notificationStore };
}
