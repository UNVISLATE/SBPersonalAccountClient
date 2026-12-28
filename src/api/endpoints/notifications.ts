import { api } from "@/api/client"

export interface ServerNotification {
  id: number
  title: string
  body: string
  link: string | null
  category: string
  toast: boolean
  created_at: string
  expires_at: string
  seen_at: string | null
  read_at: string | null
}

export interface ServerNotificationsPage {
  items: ServerNotification[]
  total: number
  unread_count: number
  unseen_count: number
}

export const getNotifications = (limit = 50, offset = 0, unreadOnly = false) =>
  api.get<ServerNotificationsPage>("/user/notifications", {
    limit,
    offset,
    unread_only: unreadOnly,
  })

export const markNotificationSeen = (id: number) =>
  api.post<ServerNotification>(`/user/notifications/${id}/seen`)

export const markNotificationRead = (id: number) =>
  api.post<ServerNotification>(`/user/notifications/${id}/read`)

export const markAllNotificationsRead = () =>
  api.post<{ updated: number }>("/user/notifications/read-all")
