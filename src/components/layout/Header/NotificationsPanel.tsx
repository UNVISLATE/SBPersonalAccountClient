import React from "react";
import {
  Activity,
  Bell,
  BellRing,
  CheckCheck,
  CreditCard,
  Inbox,
  ShoppingBag,
  Tag,
} from "lucide-react";
import clsx from "clsx";
import type { AppNotification } from "@/lib/notifications";
import styles from "./NotificationsPanel.module.scss";

export type NotificationsTab = "unread" | "all";

export interface NotificationsPanelProps {
  isOpen: boolean;
  items: AppNotification[];
  unreadCount: number;
  tab: NotificationsTab;
  onTabChange: (tab: NotificationsTab) => void;
  onClose: () => void;
  onItemClick: (item: AppNotification) => void;
  onMarkRead?: (id: string) => void;
  onMarkSeen?: (id: string) => void;
  onMarkAllRead?: () => void;
}

function formatNotificationTime(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function categoryIcon(category: AppNotification["category"]) {
  if (category === "payment") return <CreditCard size={15} />;
  if (category === "order") return <ShoppingBag size={15} />;
  if (category === "operation") return <Activity size={15} />;
  if (category === "promo") return <Tag size={15} />;
  return <Bell size={15} />;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  isOpen,
  items,
  unreadCount,
  tab,
  onTabChange,
  onClose,
  onItemClick,
  onMarkRead,
  onMarkSeen,
  onMarkAllRead,
}) => {
  React.useEffect(() => {
    if (!isOpen) return;
    const timers = new Map<string, number>();

    const clearTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };

    const schedule = () => {
      if (document.visibilityState !== "visible") return;
      for (const item of items) {
        if (item.serverId != null && !item.seen && !timers.has(item.id)) {
          const timer = window.setTimeout(() => {
            timers.delete(item.id);
            onMarkSeen?.(item.id);
          }, 10000);
          timers.set(item.id, timer);
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") clearTimers();
      else schedule();
    };

    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimers();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isOpen, items, onMarkSeen]);

  if (!isOpen) return null;

  const visible =
    tab === "unread" ? items.filter((item) => !item.read) : items;

  return (
    <div
      className={styles.panel}
      role="dialog"
      aria-label="Уведомления"
    >
      <div className={styles.header}>
        <span className={styles.headerIcon}>
          <BellRing size={15} />
        </span>
        <span className={styles.headerTitle}>УВЕДОМЛЕНИЯ</span>
        {unreadCount > 0 && onMarkAllRead && (
          <button
            type="button"
            className={styles.markAllBtn}
            onClick={onMarkAllRead}
            title="Отметить все прочитанными"
            aria-label="Отметить все прочитанными"
          >
            <CheckCheck size={15} />
          </button>
        )}
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Закрыть уведомления"
        >
          ×
        </button>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Фильтр уведомлений">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "unread"}
          className={clsx(styles.tab, tab === "unread" && styles.tabActive)}
          onClick={() => onTabChange("unread")}
        >
          <Bell size={14} />
          <span>Непрочитанные</span>
          {unreadCount > 0 && <span className={styles.tabCount}>{unreadCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "all"}
          className={clsx(styles.tab, tab === "all" && styles.tabActive)}
          onClick={() => onTabChange("all")}
        >
          <Inbox size={14} />
          <span>Все</span>
        </button>
      </div>

      <div className={styles.list}>
        {visible.length === 0 ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <CheckCheck size={22} />
            </span>
            <p className={styles.emptyTitle}>
              {tab === "unread" ? "Нет непрочитанных уведомлений" : "Уведомлений пока нет"}
            </p>
            <p className={styles.emptyText}>
              {tab === "unread"
                ? "Новые события по платежам и услугам появятся здесь."
                : "Мы сохраним последние события по вашим заказам и платежам."}
            </p>
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              className={clsx(
                styles.item,
                !item.read && styles.itemUnread
              )}
              onClick={() => onItemClick(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onItemClick(item);
                }
              }}
            >
              <span className={clsx(styles.itemIcon, styles[`icon_${item.category}`])}>
                {categoryIcon(item.category)}
              </span>
              <span className={styles.itemContent}>
                <span className={styles.itemTitle}>{item.title}</span>
                <span className={styles.itemBody}>{item.body}</span>
                <span className={styles.itemTime}>
                  {formatNotificationTime(item.createdAt)}
                </span>
              </span>
              {!item.read && onMarkRead && item.serverId != null && (
                <button
                  type="button"
                  className={styles.markReadBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMarkRead(item.id);
                  }}
                  title="Отметить прочитанным"
                >
                  Прочитано
                </button>
              )}
              {!item.read && <span className={styles.unreadDot} aria-hidden="true" />}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
