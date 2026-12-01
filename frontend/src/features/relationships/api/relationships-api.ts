import { apiFetch } from '../../../lib/api-client'
import type { PublicUser } from '../../../types/api'

export interface RelationshipState {
  /** Você bloqueou esta pessoa. */
  blocked: boolean
  /** Você silenciou esta pessoa. */
  muted: boolean
}

export interface RelationshipLists {
  blocked: PublicUser[]
  muted: PublicUser[]
}

const user = (username: string) => `/users/${encodeURIComponent(username)}`

export const getRelationship = (username: string) => apiFetch<RelationshipState>(`${user(username)}/relationship`)
export const setBlock = (username: string, on: boolean) =>
  apiFetch<RelationshipState>(`${user(username)}/block`, { method: on ? 'PUT' : 'DELETE' })
export const setMute = (username: string, on: boolean) =>
  apiFetch<RelationshipState>(`${user(username)}/mute`, { method: on ? 'PUT' : 'DELETE' })
export const getRelationshipLists = () => apiFetch<RelationshipLists>('/relationships')
