import { apiFetch } from '../../../lib/api-client'
import type { PublicUser } from '../../../types/api'

export type NotificationType = 'FOLLOW_REQUEST' | 'NEW_FOLLOWER' | 'REQUEST_ACCEPTED' | 'REVIEW_LIKE' | 'REVIEW_COMMENT'

export interface AppNotification {
  id: string
  type: NotificationType
  /** Quando aconteceu (ISO). */
  at: string
  /** Ainda não foi vista. */
  unread: boolean
  /** Quem provocou o aviso. */
  actor: PublicUser
  /** A avaliação, nos avisos de curtida e comentário. */
  review: { id: string; release: { slug: string; title: string } } | null
}

export const listNotifications = () => apiFetch<AppNotification[]>('/notifications')
export const getUnreadCount = () => apiFetch<{ count: number }>('/notifications/unread-count')
export const markNotificationsRead = () => apiFetch<void>('/notifications/read', { method: 'POST' })
