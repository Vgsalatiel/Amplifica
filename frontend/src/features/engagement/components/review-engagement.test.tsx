import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { endSession, startSession } from '../../../lib/session'
import { mockApi, renderRoutes, sessionFor } from '../../../test/helpers'
import { ReviewEngagement } from './review-engagement'

const ID = '0193a000-0000-7000-8000-000000000001'
const numbers = (likes: number, comments: number, liked: boolean) => ({
  status: 200,
  body: { [ID]: { likes, comments, liked } },
})
const author = {
  username: 'bia',
  displayName: 'Bia',
  bio: null,
  avatar: null,
  isPrivate: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}
const comment = (id: string, body: string, canDelete: boolean) => ({
  id,
  body,
  at: new Date().toISOString(),
  author,
  canDelete,
})
const open = () => renderRoutes([{ path: '/', element: <ReviewEngagement reviewId={ID} /> }], '/')

describe('ReviewEngagement', () => {
  it('visitante vê os números, e curtir leva a entrar', async () => {
    endSession()
    mockApi({ [`GET /review-engagement?ids=${ID}`]: numbers(3, 1, false) })
    open()

    const like = await screen.findByRole('link', { name: /3 curtidas\. Entre para curtir/ })
    expect(like).toHaveAttribute('href', '/entrar')
    expect(screen.getByRole('button', { name: /comentários, 1 comentário/ })).toBeInTheDocument()
  })

  it('curtir muda na hora e o segundo toque descurte', async () => {
    endSession()
    startSession(sessionFor())
    const fetchMock = mockApi({
      [`GET /review-engagement?ids=${ID}`]: numbers(3, 0, false),
      [`PUT /reviews/${ID}/like`]: { status: 200, body: { likes: 4, comments: 0, liked: true } },
      [`DELETE /reviews/${ID}/like`]: { status: 200, body: { likes: 3, comments: 0, liked: false } },
    })
    open()

    const like = await screen.findByRole('button', { name: 'Curtir, 3 curtidas' })
    expect(like).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(like)
    const liked = await screen.findByRole('button', { name: 'Descurtir, 4 curtidas' })
    expect(liked).toHaveAttribute('aria-pressed', 'true')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true)

    fireEvent.click(liked)
    expect(await screen.findByRole('button', { name: 'Curtir, 3 curtidas' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('se o servidor recusar a curtida, volta ao número anterior e avisa', async () => {
    endSession()
    startSession(sessionFor())
    mockApi({
      [`GET /review-engagement?ids=${ID}`]: numbers(3, 0, false),
      [`PUT /reviews/${ID}/like`]: { status: 404, body: { statusCode: 404, code: 'review_not_found', message: 'x' } },
    })
    open()

    fireEvent.click(await screen.findByRole('button', { name: 'Curtir, 3 curtidas' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível curtir')
    expect(await screen.findByRole('button', { name: 'Curtir, 3 curtidas' })).toBeInTheDocument()
  })

  it('abre os comentários, publica um novo e apaga outro', async () => {
    endSession()
    startSession(sessionFor())
    const fetchMock = mockApi({
      [`GET /review-engagement?ids=${ID}`]: [numbers(0, 2, false), numbers(0, 3, false), numbers(0, 2, false)],
      [`GET /reviews/${ID}/comments`]: [
        { status: 200, body: [comment('c1', 'Concordo!', true), comment('c2', 'Eu não.', false)] },
        {
          status: 200,
          body: [comment('c1', 'Concordo!', true), comment('c2', 'Eu não.', false), comment('c3', 'Novo.', true)],
        },
        { status: 200, body: [comment('c2', 'Eu não.', false), comment('c3', 'Novo.', true)] },
      ],
      [`POST /reviews/${ID}/comments`]: { status: 201, body: comment('c3', 'Novo.', true) },
      'DELETE /review-comments/c1': { status: 204 },
    })
    open()

    fireEvent.click(await screen.findByRole('button', { name: /Abrir comentários, 2 comentários/ }))
    expect(await screen.findByText('Concordo!')).toBeInTheDocument()
    expect(screen.getByText('Eu não.')).toBeInTheDocument()
    // Só o comentário que a pessoa pode apagar tem o botão.
    expect(screen.getAllByRole('button', { name: 'Excluir' })).toHaveLength(1)

    fireEvent.change(screen.getByLabelText('Escreva um comentário'), { target: { value: '  Novo.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Comentar' }))
    expect(await screen.findByText('Novo.')).toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(post[1]?.body as string)).toEqual({ body: 'Novo.' })
    expect(screen.getByLabelText('Escreva um comentário')).toHaveValue('')

    const first = screen.getByText('Concordo!').closest('li')!
    fireEvent.click(within(first).getByRole('button', { name: 'Excluir' }))
    fireEvent.click(within(first).getByRole('button', { name: 'Sim, excluir' }))
    await waitFor(() => expect(screen.queryByText('Concordo!')).not.toBeInTheDocument())
  })

  it('visitante vê os comentários, mas é convidado a entrar para comentar', async () => {
    endSession()
    mockApi({
      [`GET /review-engagement?ids=${ID}`]: numbers(0, 1, false),
      [`GET /reviews/${ID}/comments`]: { status: 200, body: [comment('c1', 'Bom!', false)] },
    })
    open()

    fireEvent.click(await screen.findByRole('button', { name: /Abrir comentários/ }))
    expect(await screen.findByText('Bom!')).toBeInTheDocument()
    expect(screen.queryByLabelText('Escreva um comentário')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Entre' })).toHaveAttribute('href', '/entrar')
  })
})
