import { useCallback, useEffect, useMemo, useRef } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationSeen,
  type ServerNotification,
  type ServerNotificationsPage,
} from "@/api/endpoints/notifications"
import type { AppNotification } from "@/lib/notifications"
import { useAuth } from "@/hooks/use-auth"

const QUERY_KEY = ["user-notifications"] as const

function toAppNotification(item: ServerNotification, accountId: number): AppNotification {
  return {
    id: `srv:${item.id}`,
    accountId,
    category: item.category === "promo" ? "promo" : "system",
    title: item.title,
    body: item.body,
    createdAt: Date.parse(item.created_at) || Date.now(),
    read: Boolean(item.read_at),
    link: item.link,
    seen: Boolean(item.seen_at),
    serverId: item.id,
    toast: item.toast,
  }
}

export function useServerNotifications() {
  const { isAuthenticated, user } = useAuth()
  const qc = useQueryClient()
  const accountId = user?.id ?? null
  const toastedIds = useRef<Set<number>>(new Set())
  const initialized = useRef(false)
  const queryKey = useMemo(() => [...QUERY_KEY, accountId] as const, [accountId])

  const { data } = useQuery<ServerNotificationsPage>({
    queryKey,
    queryFn: () => getNotifications(50, 0, false),
    enabled: isAuthenticated && Boolean(accountId),
    staleTime: 15_000,
    refetchInterval: 60_000,
  })

  const markSeen = useCallback(
    async (id: number) => {
      if (!accountId) return
      const current = qc.getQueryData<ServerNotificationsPage>(queryKey)
      const item = current?.items.find((n) => n.id === id)
      if (!item || item.seen_at) return
      const nowIso = new Date().toISOString()
      qc.setQueryData<ServerNotificationsPage>(queryKey, (old) =>
        old
          ? {
              ...old,
              unseen_count: Math.max(0, old.unseen_count - 1),
              items: old.items.map((n) => (n.id === id ? { ...n, seen_at: nowIso } : n)),
            }
          : old
      )
      try {
        await markNotificationSeen(id)
      } catch {
        void qc.invalidateQueries({ queryKey: QUERY_KEY })
      }
    },
    [accountId, qc, queryKey]
  )

  const markRead = useCallback(
    async (id: number) => {
      if (!accountId) return
      const current = qc.getQueryData<ServerNotificationsPage>(queryKey)
      const item = current?.items.find((n) => n.id === id)
      if (!item || item.read_at) return
      const nowIso = new Date().toISOString()
      qc.setQueryData<ServerNotificationsPage>(queryKey, (old) =>
        old
          ? {
              ...old,
              unread_count: Math.max(0, old.unread_count - 1),
              unseen_count: Math.max(0, old.unseen_count - (item.seen_at ? 0 : 1)),
              items: old.items.map((n) =>
                n.id === id
                  ? { ...n, seen_at: n.seen_at ?? nowIso, read_at: nowIso }
                  : n
              ),
            }
          : old
      )
      try {
        await markNotificationRead(id)
      } catch {
        void qc.invalidateQueries({ queryKey: QUERY_KEY })
      }
    },
    [accountId, qc, queryKey]
  )

  const markAllRead = useCallback(async () => {
    if (!accountId) return
    try {
      await markAllNotificationsRead()
    } finally {
      void qc.invalidateQueries({ queryKey: QUERY_KEY })
    }
  }, [accountId, qc])

  useEffect(() => {
    if (!data || !accountId) return
    if (!initialized.current) {
      data.items.forEach((n) => toastedIds.current.add(n.id))
      initialized.current = true
      return
    }
    const fresh = data.items.filter(
      (n) => n.toast && !n.read_at && !toastedIds.current.has(n.id)
    )
    for (const item of fresh) {
      toastedIds.current.add(item.id)
      toast(item.title, {
        description: item.body,
        action: item.link
          ? {
              label: "Открыть",
              onClick: () => {
                void markRead(item.id)
                window.location.assign(item.link as string)
              },
            }
          : {
              label: "Прочитано",
              onClick: () => void markRead(item.id),
            },
      })
    }
  }, [data, accountId, markRead])

  useEffect(() => {
    if (!isAuthenticated) {
      initialized.current = false
      toastedIds.current = new Set()
    }
  }, [isAuthenticated])

  const items = useMemo(
    () => (data && accountId ? data.items.map((n) => toAppNotification(n, accountId)) : []),
    [data, accountId]
  )

  return {
    items,
    unreadCount: accountId ? data?.unread_count ?? 0 : 0,
    markRead,
    markSeen,
    markAllRead,
  }
}
