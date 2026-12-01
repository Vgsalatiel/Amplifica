import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { endSession, startSession } from '../../../lib/session'
import { mockApi, renderRoutes, sessionFor, testUser } from '../../../test/helpers'
import { ProfilePage } from './profile-page'

const open = (username: string) => renderRoutes([{ path: '/u/:username', element: <ProfilePage /> }], `/u/${username}`)

const bia = (isPrivate: boolean) => ({
  username: 'bia',
  displayName: 'Bia',
  bio: null,
  avatar: null,
  isPrivate,
  createdAt: '2026-01-01T00:00:00.000Z',
})
const counts = { status: 200, body: { followers: 3, following: 2 } }
const emptyPage = { status: 200, body: { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 } }
const openContent = {
  'GET /users/bia/favorites': { status: 200, body: [] },
  'GET /users/bia/discoveries': { status: 200, body: { count: 0, items: [] } },
  'GET /users/bia/reviews?page=1': emptyPage,
  'GET /users/bia/compatibility': { status: 200, body: { score: null, sharedCount: 0, myRatedCount: 0, theirRatedCount: 0, bothLike: [], recommended: [] } },
}

describe('ProfilePage, perfil privado', () => {
  it('o visitante vê o aviso, os números sem link, e nenhuma lista do perfil', async () => {
    endSession()
    const fetchMock = mockApi({ 'GET /users/bia': { status: 200, body: bia(true) }, 'GET /users/bia/follows': counts })
    renderRoutes([{ path: '/u/:username', element: <ProfilePage /> }], '/u/bia')

    expect(await screen.findByRole('heading', { name: 'Este perfil é privado' })).toBeInTheDocument()
    expect(screen.getByText('Perfil privado')).toBeInTheDocument()
    expect(await screen.findByText('3 seguidores')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '3 seguidores' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Solicitar para seguir/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Bandas favoritas' })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.every(([url]) => !String(url).includes('/favorites'))).toBe(true)
  })

  it('quem pediu e espera vê "Solicitado" e a mensagem de pedido enviado', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({
      'GET /users/bia': { status: 200, body: bia(true) },
      'GET /users/bia/follows': counts,
      'GET /users/bia/follow': { status: 200, body: { following: false, requested: true } },
    })
    open('bia')

    expect(await screen.findByRole('button', { name: /Solicitado/ })).toBeInTheDocument()
    expect(await screen.findByText(/Seu pedido foi enviado/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Bandas favoritas' })).not.toBeInTheDocument()
  })

  it('quem foi aprovado vê o perfil completo', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({
      'GET /users/bia': { status: 200, body: bia(true) },
      'GET /users/bia/follows': counts,
      'GET /users/bia/follow': { status: 200, body: { following: true, requested: false } },
      ...openContent,
    })
    open('bia')

    expect(await screen.findByRole('heading', { name: 'Bandas favoritas' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Este perfil é privado' })).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: '3 seguidores' })).toBeInTheDocument()
  })

  it('a própria pessoa vê tudo e o aviso de pedidos esperando', async () => {
    endSession()
    startSession(sessionFor({ ...testUser, isPrivate: true }))
    mockApi({
      [`GET /users/${testUser.username}`]: { status: 200, body: { ...bia(true), username: testUser.username, displayName: 'Marina F.' } },
      [`GET /users/${testUser.username}/follows`]: counts,
      'GET /follow-requests/count': { status: 200, body: { count: 2 } },
      [`GET /users/${testUser.username}/favorites`]: { status: 200, body: [] },
      [`GET /users/${testUser.username}/discoveries`]: { status: 200, body: { count: 0, items: [] } },
      [`GET /users/${testUser.username}/reviews?page=1`]: emptyPage,
    })
    open(testUser.username)

    expect(await screen.findByRole('heading', { name: 'Bandas favoritas' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /2 pedidos para seguir/ })).toHaveAttribute('href', '/pedidos')
  })

  it('perfil aberto não mostra aviso nenhum', async () => {
    endSession()
    mockApi({ 'GET /users/bia': { status: 200, body: bia(false) }, 'GET /users/bia/follows': counts, ...openContent })
    open('bia')

    expect(await screen.findByRole('heading', { name: 'Bandas favoritas' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Perfil privado')).not.toBeInTheDocument())
  })
  it('quem você bloqueou aparece sem o botão de seguir, e dá para desbloquear', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({
      'GET /users/bia': { status: 200, body: bia(false) },
      'GET /users/bia/follows': counts,
      'GET /users/bia/relationship': { status: 200, body: { blocked: true, muted: false } },
      ...openContent,
    })
    open('bia')

    expect(await screen.findByText('Você bloqueou Bia.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Seguir/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Desbloquear/ })).toBeInTheDocument()
  })

  it('o perfil de quem bloqueou você aparece como inexistente', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({ 'GET /users/bia': { status: 404, body: { statusCode: 404, code: 'user_not_found', message: 'x' } } })
    open('bia')

    expect(await screen.findByRole('heading', { name: 'Esse perfil não existe' })).toBeInTheDocument()
  })
})
