import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { endSession, sessionStore, startSession } from '../../lib/session'
import { mockApi, renderWithProviders, sessionFor, testUser } from '../../test/helpers'
import { SiteHeader } from './site-header'

function openAccountMenu() {
  fireEvent.click(screen.getByRole('button', { name: /Menu da conta/ }))
}

function renderHeader() {
  return renderWithProviders(<SiteHeader />, '/shows')
}

describe('SiteHeader', () => {
  it('abre e fecha o menu de celular', () => {
    renderHeader()
    const toggle = screen.getByRole('button', { name: 'Abrir menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByRole('navigation')).toHaveLength(1)

    fireEvent.click(toggle)

    expect(screen.getByRole('button', { name: 'Fechar menu' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('navigation')).toHaveLength(2)
  })

  it('fecha o menu ao escolher um item', () => {
    renderHeader()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }))

    const mobileNav = screen.getAllByRole('navigation')[1]
    fireEvent.click(mobileNav.querySelector('a')!)

    expect(screen.getAllByRole('navigation')).toHaveLength(1)
  })

  it('leva às páginas públicas do catálogo, sem exigir conta', () => {
    endSession()
    renderHeader()

    expect(screen.getByRole('link', { name: 'Artistas' })).toHaveAttribute('href', '/artistas')
    expect(screen.getByRole('link', { name: 'Gêneros' })).toHaveAttribute('href', '/generos')
    expect(screen.getByRole('link', { name: 'Shows' })).toHaveAttribute('href', '/shows')
  })

  it('não tem "Início" no menu: o logo já leva para a página inicial', () => {
    renderHeader()

    expect(screen.queryByRole('link', { name: 'Início' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Amplifica, página inicial' })).toHaveAttribute('href', '/')
  })

  it('não mostra o guia visual no menu', () => {
    renderHeader()

    expect(screen.queryByRole('link', { name: 'Guia visual' })).not.toBeInTheDocument()
  })

  it('marca a página atual na navegação', () => {
    renderHeader()

    expect(screen.getByRole('link', { name: 'Shows' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Artistas' })).not.toHaveAttribute('aria-current')
  })

  it('não mostra links de conta enquanto a sessão é verificada', () => {
    renderHeader()

    expect(screen.queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument()
  })

  it('o link do feed só aparece para quem está logado', () => {
    endSession()
    renderHeader()
    expect(screen.queryByRole('link', { name: 'Feed' })).not.toBeInTheDocument()
  })

  it('oferece entrar e criar conta ao visitante', () => {
    endSession()
    renderHeader()

    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar')
    expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/cadastro')
  })

  it('os links da equipe ficam no menu da foto: Moderação para moderadores e administradores, Administração só para administradores', () => {
    startSession(sessionFor())
    const { unmount: unmountUser } = renderHeader()
    openAccountMenu()
    expect(screen.queryByRole('link', { name: 'Moderação' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Administração' })).not.toBeInTheDocument()
    unmountUser()

    endSession()
    startSession(sessionFor({ ...testUser, role: 'MODERATOR' }))
    const { unmount: unmountModerator } = renderHeader()
    openAccountMenu()
    expect(screen.getByRole('link', { name: 'Moderação' })).toHaveAttribute('href', '/moderacao')
    expect(screen.queryByRole('link', { name: 'Administração' })).not.toBeInTheDocument()
    unmountModerator()

    endSession()
    startSession(sessionFor({ ...testUser, role: 'ADMIN' }))
    renderHeader()
    openAccountMenu()
    expect(screen.getByRole('link', { name: 'Moderação' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Administração' })).toHaveAttribute('href', '/admin')
  })

  it('no menu fechado só aparecem a foto, o feed e o sino: nada da conta nem da equipe', () => {
    startSession(sessionFor({ ...testUser, role: 'ADMIN' }))
    renderHeader()

    expect(screen.getByRole('button', { name: /Menu da conta de Marina F\./ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('link', { name: 'Feed' })).toHaveAttribute('href', '/feed')
    for (const name of ['Meu perfil', 'Minha conta', 'Moderação', 'Administração']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument()
  })

  it('o menu da foto leva ao perfil e à conta, e fecha ao escolher um item, com Esc ou ao tocar fora', () => {
    startSession(sessionFor())
    renderHeader()

    openAccountMenu()
    expect(screen.getByRole('link', { name: 'Meu perfil' })).toHaveAttribute('href', '/u/marina.fz')
    expect(screen.getByRole('link', { name: 'Minha conta' })).toHaveAttribute('href', '/conta')

    fireEvent.click(screen.getByRole('link', { name: 'Minha conta' }))
    expect(screen.queryByRole('link', { name: 'Meu perfil' })).not.toBeInTheDocument()

    openAccountMenu()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('link', { name: 'Meu perfil' })).not.toBeInTheDocument()

    openAccountMenu()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('link', { name: 'Meu perfil' })).not.toBeInTheDocument()
  })

  it('encerra a sessão pelo "Sair" do menu da foto', async () => {
    startSession(sessionFor())
    const fetchMock = mockApi({
      'POST /auth/logout': { status: 204 },
      'GET /notifications/unread-count': { status: 200, body: { count: 0 } },
    })
    renderHeader()

    openAccountMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }))

    expect(await screen.findByRole('link', { name: 'Entrar' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
    expect(sessionStore.getState()).toEqual({ status: 'anonymous' })
  })

  it('a lupa abre o campo de busca, e Esc fecha', () => {
    renderHeader()

    const lupa = screen.getByRole('button', { name: 'Buscar' })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    fireEvent.click(lupa)
    expect(screen.getByRole('searchbox')).toBeInTheDocument()
    expect(lupa).toHaveAttribute('aria-expanded', 'true')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('mostra os avisos de quem está logado, com o número de novos', async () => {
    startSession(sessionFor())
    mockApi({ 'GET /notifications/unread-count': { status: 200, body: { count: 3 } } })
    renderHeader()

    const link = await screen.findByRole('link', { name: /Avisos/ })
    expect(link).toHaveAttribute('href', '/notificacoes')
    await waitFor(() => expect(link).toHaveAccessibleName('Avisos, 3 novos'))
    expect(link).toHaveTextContent('3')
  })

  it('o cabeçalho fica fixo no topo, descendo junto com a tela', () => {
    renderWithProviders(<SiteHeader />)

    const header = screen.getByRole('banner')
    expect(header).toHaveClass('sticky', 'top-0')
  })
})
