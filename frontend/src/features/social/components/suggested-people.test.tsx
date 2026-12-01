import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { endSession, startSession } from '../../../lib/session'
import { mockApi, renderWithProviders, sessionFor } from '../../../test/helpers'
import type { Suggestion } from '../api/social-api'
import { SuggestedPeople } from './suggested-people'

const person = (username: string, displayName: string) => ({ username, displayName, bio: null, avatar: null, isPrivate: false, createdAt: '2026-01-01T00:00:00.000Z' })
const suggestions: Suggestion[] = [
  { user: person('bia', 'Bia'), reason: { sharedArtists: ['Fresno', 'Pitty'], mutual: 0, active: false } },
  { user: person('cris', 'Cris'), reason: { sharedArtists: [], mutual: 0, active: true } },
]

describe('SuggestedPeople', () => {
  it('lista as pessoas com o porquê, ligadas ao perfil, e segue direto da sugestão', async () => {
    endSession()
    startSession(sessionFor())
    const fetchMock = mockApi({
      'GET /feed/suggestions?limit=5': { status: 200, body: suggestions },
      'PUT /users/bia/follow': { status: 200, body: { following: true, requested: false } },
      'DELETE /users/bia/follow': { status: 204 },
    })
    renderWithProviders(<SuggestedPeople limit={5} />)

    const list = await screen.findByRole('list')
    const bia = within(list).getAllByRole('listitem')[0]!
    expect(within(bia).getByRole('link', { name: /Bia/ })).toHaveAttribute('href', '/u/bia')
    expect(bia).toHaveTextContent('Também curte Fresno e Pitty')
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent('Ativa no Amplifica')

    fireEvent.click(within(bia).getByRole('button', { name: /Seguir/ }))
    expect(await within(bia).findByRole('button', { name: /Seguindo/ })).toHaveAttribute('aria-pressed', 'true')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true)

    fireEvent.click(within(bia).getByRole('button', { name: /Seguindo/ }))
    await waitFor(() => expect(within(bia).getByRole('button', { name: /Seguir/ })).toHaveAttribute('aria-pressed', 'false'))
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true)
  })

  it('sem ninguém para sugerir, ou se falhar, não mostra nada', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({ 'GET /feed/suggestions?limit=5': { status: 200, body: [] } })
    const { container, unmount } = renderWithProviders(<SuggestedPeople limit={5} />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    unmount()

    mockApi({ 'GET /feed/suggestions?limit=5': { status: 404, body: { statusCode: 404, code: 'x', message: 'x' } } })
    const failing = renderWithProviders(<SuggestedPeople limit={5} />)
    await waitFor(() => expect(failing.container).toBeEmptyDOMElement())
  })
})
