import { apiFetch } from '../../../lib/api-client'
import type { ImageSet, PublicUser } from '../../../types/api'

export interface FollowState {
  /** Segue de fato (em perfil privado, já aprovado). */
  following: boolean
  /** Pediu para seguir um perfil privado e espera a resposta. */
  requested: boolean
}

/** Um pedido para seguir o seu perfil privado, esperando resposta. */
export interface FollowRequest {
  user: PublicUser
  /** Quando pediu (ISO). */
  at: string
}

export interface FollowCounts {
  followers: number
  following: number
}

interface FeedBase {
  id: string
  /** Quando aconteceu (ISO). */
  at: string
  user: { username: string; displayName: string; avatar: ImageSet | null }
}

/** Uma atividade de quem a pessoa segue. */
export type FeedItem =
  | (FeedBase & {
      type: 'review'
      /** O id da avaliação, para curtir e comentar. */
      reviewId: string
      rating: number
      excerpt: string | null
      release: {
        slug: string
        title: string
        cover: ImageSet | null
        artists: string[]
      }
    })
  | (FeedBase & {
      type: 'favorite'
      artist: { slug: string; name: string; image: ImageSet | null }
    })
  | (FeedBase & {
      type: 'clip'
      clip: {
        youtubeId: string
        title: string
        artist: { slug: string; name: string } | null
      }
    })
  | (FeedBase & {
      type: 'attendance'
      show: {
        slug: string
        title: string
        date: string
        city: string
        state: string
      }
    })

export interface FeedPage {
  items: FeedItem[]
  /** Passe como `before` para a próxima página; `null` quando acabou. */
  next: string | null
  /** Quantas pessoas a pessoa segue. */
  following: number
}

/** Uma pessoa sugerida para seguir, com o porquê. */
export interface Suggestion {
  user: PublicUser
  reason: {
    /** Bandas que vocês dois favoritaram ou avaliaram bem. */
    sharedArtists: string[]
    /** Pessoas que você segue e que seguem esta. */
    mutual: number
    /** Sem pista de gosto: sugerida por estar ativa no site. */
    active: boolean
  }
}

const user = (username: string) => `/users/${encodeURIComponent(username)}`

export const getFollowState = (username: string) => apiFetch<FollowState>(`${user(username)}/follow`)
export const followUser = (username: string) => apiFetch<FollowState>(`${user(username)}/follow`, { method: 'PUT' })
export const unfollowUser = (username: string) => apiFetch<void>(`${user(username)}/follow`, { method: 'DELETE' })
export const getFollowCounts = (username: string) => apiFetch<FollowCounts>(`${user(username)}/follows`)
export const listFollowers = (username: string) => apiFetch<PublicUser[]>(`${user(username)}/followers`)
export const listFollowing = (username: string) => apiFetch<PublicUser[]>(`${user(username)}/following`)

export const getFeed = (before?: string) =>
  apiFetch<FeedPage>(`/feed?limit=20${before ? `&before=${encodeURIComponent(before)}` : ''}`)

export const getSuggestions = (limit = 6) => apiFetch<Suggestion[]>(`/feed/suggestions?limit=${limit}`)

export const removeFollower = (username: string) =>
  apiFetch<void>(`/followers/${encodeURIComponent(username)}`, { method: 'DELETE' })
export const listFollowRequests = () => apiFetch<FollowRequest[]>('/follow-requests')
export const getFollowRequestCount = () => apiFetch<{ count: number }>('/follow-requests/count')
export const acceptFollowRequest = (username: string) =>
  apiFetch<void>(`/follow-requests/${encodeURIComponent(username)}`, {
    method: 'PUT',
  })
export const declineFollowRequest = (username: string) =>
  apiFetch<void>(`/follow-requests/${encodeURIComponent(username)}`, {
    method: 'DELETE',
  })
