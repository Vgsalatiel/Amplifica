import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { endSession, startSession } from '../../../lib/session'
import { mockApi, renderRoutes, sessionFor } from '../../../test/helpers'
import type { AppNotification } from '../api/notifications-api'
import { NotificationsPage } from './notifications-page'

const note = (
  id: string,
  type: AppNotification['type'],
  username: string,
  displayName: string,
  unread: boolean,
): AppNotification => ({
  id,
  type,
  at: new Date().toISOString(),
  unread,
  actor: { username, displayName, bio: null, avatar: null, isPrivate: false, createdAt: '2026-01-01T00:00:00.000Z' },
  review:
    type === 'REVIEW_LIKE' || type === 'REVIEW_COMMENT'
      ? { id: 'r1', release: { slug: 'sempiternal', title: 'Sempiternal' } }
      : null,
})
const open = () => renderRoutes([{ path: '/notificacoes', element: <NotificationsPage /> }], '/notificacoes')

describe('NotificationsPage', () => {
  it('mostra cada aviso com a mensagem certa, destaca os novos e marca tudo como visto', async () => {
    endSession()
    startSession(sessionFor())
    const fetchMock = mockApi({
      'GET /notifications': {
        status: 200,
        body: [
          note('n1', 'FOLLOW_REQUEST', 'bia', 'Bia', true),
          note('n2', 'NEW_FOLLOWER', 'cris', 'Cris', true),
          note('n3', 'REQUEST_ACCEPTED', 'dora', 'Dora', false),
        ],
      },
      'POST /notifications/read': { status: 204 },
    })
    open()

    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Bia pediu para seguir você.')
    expect(items[1]).toHaveTextContent('Cris começou a seguir você.')
    expect(items[2]).toHaveTextContent('Dora aprovou o seu pedido para seguir.')
    expect(items[0]).toHaveTextContent('Novo')
    expect(items[2]).not.toHaveTextContent('Novo')
    expect(within(items[0]!).getByRole('link', { name: /Responder/ })).toHaveAttribute('href', '/pedidos')
    expect(within(items[1]!).queryByRole('link', { name: /Responder/ })).not.toBeInTheDocument()
    expect(within(items[0]!).getByRole('link', { name: /Bia/ })).toHaveAttribute('href', '/u/bia')

    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true))
    // Os novos continuam destacados depois de marcados como vistos.
    expect(items[0]).toHaveTextContent('Novo')
  })

  it('sem avisos novos, não chama o servidor para marcar como visto', async () => {
    endSession()
    startSession(sessionFor())
    const fetchMock = mockApi({
      'GET /notifications': { status: 200, body: [note('n3', 'REQUEST_ACCEPTED', 'dora', 'Dora', false)] },
    })
    open()

    await screen.findByText(/aprovou o seu pedido/)
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('sem nenhum aviso, explica quando eles aparecem', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({ 'GET /notifications': { status: 200, body: [] } })
    open()

    expect(await screen.findByText(/Nada por aqui ainda/)).toBeInTheDocument()
  })

  it('se falhar, avisa e deixa tentar de novo', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({ 'GET /notifications': { status: 403, body: { statusCode: 403, code: 'forbidden', message: 'x' } } })
    open()

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os avisos')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
  it('avisos de curtida e comentário levam ao disco da avaliação', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({
      'GET /notifications': {
        status: 200,
        body: [note('n1', 'REVIEW_LIKE', 'bia', 'Bia', false), note('n2', 'REVIEW_COMMENT', 'cris', 'Cris', false)],
      },
    })
    open()

    const items = await screen.findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Bia curtiu a sua avaliação de Sempiternal.')
    expect(items[1]).toHaveTextContent('Cris comentou na sua avaliação de Sempiternal.')
    expect(within(items[0]!).getByRole('link', { name: 'Sempiternal' })).toHaveAttribute(
      'href',
      '/lancamentos/sempiternal',
    )
  })
})
