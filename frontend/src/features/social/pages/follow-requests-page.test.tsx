import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { endSession, startSession } from '../../../lib/session'
import { mockApi, renderRoutes, sessionFor, testUser } from '../../../test/helpers'
import { FollowRequestsPage } from './follow-requests-page'

const request = (username: string, displayName: string) => ({
  user: { username, displayName, bio: null, avatar: null, isPrivate: false, createdAt: '2026-01-01T00:00:00.000Z' },
  at: '2026-12-01T10:00:00.000Z',
})
const open = () => renderRoutes([{ path: '/pedidos', element: <FollowRequestsPage /> }], '/pedidos')

describe('FollowRequestsPage', () => {
  it('lista os pedidos e aprova um: a lista se refaz', async () => {
    endSession()
    startSession(sessionFor({ ...testUser, isPrivate: true }))
    const fetchMock = mockApi({
      'GET /follow-requests': [
        { status: 200, body: [request('bia', 'Bia'), request('cris', 'Cris')] },
        { status: 200, body: [request('cris', 'Cris')] },
      ],
      'PUT /follow-requests/bia': { status: 204 },
    })
    open()

    const bia = (await screen.findByRole('link', { name: /Bia/ })).closest('li')!
    fireEvent.click(within(bia).getByRole('button', { name: /Aprovar/ }))

    await waitFor(() => expect(screen.queryByRole('link', { name: /Bia/ })).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: /Cris/ })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/follow-requests/bia') && init?.method === 'PUT')).toBe(true)
  })

  it('recusa um pedido', async () => {
    endSession()
    startSession(sessionFor({ ...testUser, isPrivate: true }))
    const fetchMock = mockApi({
      'GET /follow-requests': [
        { status: 200, body: [request('bia', 'Bia')] },
        { status: 200, body: [] },
      ],
      'DELETE /follow-requests/bia': { status: 204 },
    })
    open()

    fireEvent.click(await screen.findByRole('button', { name: /Recusar/ }))

    expect(await screen.findByText(/Nenhum pedido esperando/)).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true)
  })

  it('sem pedidos, explica quando eles aparecem', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({ 'GET /follow-requests': { status: 200, body: [] } })
    open()

    expect(await screen.findByText(/Nenhum pedido esperando/)).toBeInTheDocument()
  })
})
