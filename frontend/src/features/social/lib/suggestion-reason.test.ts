import { describe, expect, it } from 'vitest'
import type { Suggestion } from '../api/social-api'
import { suggestionReason } from './suggestion-reason'

const make = (reason: Suggestion['reason']): Suggestion => ({
  user: { username: 'bia', displayName: 'Bia', bio: null, avatar: null, isPrivate: false, createdAt: '2026-01-01T00:00:00.000Z' },
  reason,
})

describe('suggestionReason', () => {
  it('diz as bandas em comum, com "e" antes da última', () => {
    expect(suggestionReason(make({ sharedArtists: ['Fresno'], mutual: 0, active: false }))).toBe('Também curte Fresno')
    expect(suggestionReason(make({ sharedArtists: ['Fresno', 'Pitty'], mutual: 0, active: false }))).toBe('Também curte Fresno e Pitty')
    expect(suggestionReason(make({ sharedArtists: ['A', 'B', 'C'], mutual: 2, active: false }))).toBe('Também curte A, B e C')
  })

  it('sem bandas em comum, fala de quem você segue em comum, no singular e no plural', () => {
    expect(suggestionReason(make({ sharedArtists: [], mutual: 1, active: false }))).toBe('Seguida por 1 pessoa que você segue')
    expect(suggestionReason(make({ sharedArtists: [], mutual: 3, active: false }))).toBe('Seguida por 3 pessoas que você segue')
  })

  it('sem nenhuma pista, diz que a pessoa é ativa', () => {
    expect(suggestionReason(make({ sharedArtists: [], mutual: 0, active: true }))).toBe('Ativa no Amplifica')
  })
})
