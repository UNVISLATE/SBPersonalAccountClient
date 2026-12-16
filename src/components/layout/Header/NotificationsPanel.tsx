import React from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  Bell,
  BellRing,
  CheckCheck,
  CreditCard,
  Inbox,
  ShoppingBag,
} from "lucide-react";
import clsx from "clsx";
import type { AppNotification } from "@/lib/notifications";
import styles from "./NotificationsPanel.module.scss";

export type NotificationsTab = "unread" | "all";

export interface NotificationsPanelProps {
  isOpen: boolean;
  panelRef: React.RefObject<HTMLDivElement | null>;
  items: AppNotification[];
  unreadCount: number;
  tab: NotificationsTab;
  onTabChange: (tab: NotificationsTab) => void;
  onClose: () => void;
  onItemClick: (item: AppNotification) => void;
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
  return <Bell size={15} />;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  isOpen,
  panelRef,
  items,
  unreadCount,
  tab,
  onTabChange,
  onClose,
  onItemClick,
}) => {
  if (!isOpen || typeof document === "undefined") return null;

  const visible =
    tab === "unread" ? items.filter((item) => !item.read) : items;

  return createPortal(
    <div
      ref={panelRef}
      className={styles.panel}
      role="dialog"
      aria-label="Уведомления"
    >
      <div className={styles.header}>
        <span className={styles.headerIcon}>
          <BellRing size={15} />
        </span>
        <span className={styles.headerTitle}>УВЕДОМЛЕНИЯ</span>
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
            <button
              key={item.id}
              type="button"
              className={clsx(
                styles.item,
                !item.read && styles.itemUnread
              )}
              onClick={() => onItemClick(item)}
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
              {!item.read && <span className={styles.unreadDot} aria-hidden="true" />}
            </button>
          ))
        )}
      </div>
    </div>,
    document.body
  );
};
