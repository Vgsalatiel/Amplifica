import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { endSession, startSession } from '../../../lib/session'
import { mockApi, renderRoutes, sessionFor, testUser } from '../../../test/helpers'
import { RelationshipActions } from './relationship-actions'

const routes = [
  { path: '/u/bia', element: <RelationshipActions username="bia" displayName="Bia" /> },
  {
    path: `/u/${testUser.username}`,
    element: <RelationshipActions username={testUser.username} displayName="Marina" />,
  },
]
/** Os métodos das chamadas que gravam algo (todas menos as leituras). */
const writes = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.map(([, init]) => init?.method).filter((method) => method && method !== 'GET')
const state = (blocked: boolean, muted: boolean) => ({ status: 200, body: { blocked, muted } })

describe('RelationshipActions', () => {
  it('não aparece para visitantes nem no próprio perfil', async () => {
    endSession()
    const { container, unmount } = renderRoutes(routes, '/u/bia')
    expect(container).toBeEmptyDOMElement()
    unmount()

    startSession(sessionFor())
    mockApi({})
    const own = renderRoutes(routes, `/u/${testUser.username}`)
    await waitFor(() => expect(own.container).toBeEmptyDOMElement())
  })

  it('silencia e reativa com um toque, sem pedir confirmação', async () => {
    endSession()
    startSession(sessionFor())
    const fetchMock = mockApi({
      'GET /users/bia/relationship': state(false, false),
      'PUT /users/bia/mute': state(false, true),
      'DELETE /users/bia/mute': state(false, false),
    })
    renderRoutes(routes, '/u/bia')

    fireEvent.click(await screen.findByRole('button', { name: /Silenciar/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Reativar/ }))
    expect(await screen.findByRole('button', { name: /Silenciar/ })).toBeInTheDocument()
    expect(writes(fetchMock)).toEqual(['PUT', 'DELETE'])
  })

  it('bloquear pede confirmação, explica o que acontece, e cancelar não chama o servidor', async () => {
    endSession()
    startSession(sessionFor())
    const fetchMock = mockApi({ 'GET /users/bia/relationship': state(false, false) })
    renderRoutes(routes, '/u/bia')

    fireEvent.click(await screen.findByRole('button', { name: /Bloquear/ }))
    expect(screen.getByText(/Vocês deixam de se seguir/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByText(/Vocês deixam de se seguir/)).not.toBeInTheDocument()
    expect(writes(fetchMock)).toEqual([])
  })

  it('confirmar bloqueia, e então só resta desbloquear', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({
      'GET /users/bia/relationship': state(false, false),
      'PUT /users/bia/block': state(true, false),
      'DELETE /users/bia/block': state(false, false),
    })
    renderRoutes(routes, '/u/bia')

    fireEvent.click(await screen.findByRole('button', { name: /Bloquear/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear' }))

    const undo = await screen.findByRole('button', { name: /Desbloquear/ })
    expect(screen.queryByRole('button', { name: /Silenciar/ })).not.toBeInTheDocument()
    fireEvent.click(undo)
    expect(await screen.findByRole('button', { name: /Silenciar/ })).toBeInTheDocument()
  })
})
