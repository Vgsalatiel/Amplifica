import { apiFetch } from '../../../lib/api-client'
import type { PublicUser } from '../../../types/api'

export interface Engagement {
  likes: number
  comments: number
  /** Quem está logado curtiu? */
  liked: boolean
}

export interface ReviewComment {
  id: string
  body: string
  /** Quando foi escrito (ISO). */
  at: string
  author: PublicUser
  /** Quem escreveu, a dona da avaliação e a moderação podem apagar. */
  canDelete: boolean
}

const review = (id: string) => `/reviews/${encodeURIComponent(id)}`

export const getEngagement = (ids: string[]) =>
  apiFetch<Record<string, Engagement>>(`/review-engagement?ids=${ids.map(encodeURIComponent).join(',')}`)
export const likeReview = (id: string) => apiFetch<Engagement>(`${review(id)}/like`, { method: 'PUT' })
export const unlikeReview = (id: string) => apiFetch<Engagement>(`${review(id)}/like`, { method: 'DELETE' })
export const listComments = (id: string) => apiFetch<ReviewComment[]>(`${review(id)}/comments`)
export const addComment = (id: string, body: string) =>
  apiFetch<ReviewComment>(`${review(id)}/comments`, { method: 'POST', json: { body } })
export const deleteComment = (commentId: string) =>
  apiFetch<void>(`/review-comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' })
