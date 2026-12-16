import { useCallback, useSyncExternalStore } from "react";
import {
  getNotificationsSnapshot,
  invalidateNotificationsCache,
  markNotificationRead,
  NOTIFICATIONS_CHANGED_EVENT,
  notificationsStorageKey,
} from "@/lib/notifications";

export function useNotifications(accountId: number | null | undefined) {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!accountId) return () => {};
      const onChanged = (event: Event) => {
        const detail = (event as CustomEvent<{ accountId?: number }>).detail;
        if (!detail || detail.accountId === accountId) {
          invalidateNotificationsCache(accountId);
          onStoreChange();
        }
      };
      const onStorage = (event: StorageEvent) => {
        if (event.key === notificationsStorageKey(accountId)) {
          invalidateNotificationsCache(accountId);
          onStoreChange();
        }
      };
      window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
      window.addEventListener("storage", onStorage);
      return () => {
        window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
        window.removeEventListener("storage", onStorage);
      };
    },
    [accountId]
  );

  const getSnapshot = useCallback(
    () => getNotificationsSnapshot(accountId),
    [accountId]
  );

  const items = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => getNotificationsSnapshot(null)
  );

  const markRead = useCallback(
    (id: string) => {
      if (accountId) markNotificationRead(accountId, id);
    },
    [accountId]
  );

  const unreadCount = items.reduce(
    (acc, item) => acc + (item.read ? 0 : 1),
    0
  );

  return { items, unreadCount, markRead };
}
