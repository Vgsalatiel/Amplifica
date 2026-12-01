import { NotificationsLink } from '../../features/notifications/components/notifications-link'
import { useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { logout } from '../../features/auth/api/auth-api'
import { useSession } from '../../features/auth/hooks/use-session'
import { cn } from '../../lib/cn'
import { buttonClasses } from '../ui/button-styles'
import { Logo } from '../ui/logo'
import { Container } from './container'
import { Avatar } from '../../features/social/components/person'
import { HeaderSearch, HeaderSearchToggle } from './header-search'
import { usePopover } from './use-popover'

const BASE_NAV_ITEMS = [
  { to: '/artistas', label: 'Artistas' },
  { to: '/lancamentos', label: 'Lançamentos' },
  { to: '/generos', label: 'Gêneros' },
  { to: '/cena-br', label: 'Cena BR' },
  { to: '/shows', label: 'Shows' },
]

const linkBase =
  'inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-[15px] font-semibold transition-colors hover:text-accent'

/** A página atual vira uma pílula amarela, com texto preto. */
function navLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(linkBase, isActive && 'bg-accent font-extrabold text-on-accent hover:text-on-accent')
}

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const NAV_ITEMS = BASE_NAV_ITEMS
  const closeMenu = () => setMenuOpen(false)

  return (
    // Fixo no topo: o menu desce junto com a tela. O fundo sólido evita ver o conteúdo passando por trás.
    <header className="sticky top-0 z-50 bg-surface">
      <Container className="flex items-center gap-4 pt-5 pb-4">
        <Link to="/" aria-label="Amplifica, página inicial">
          <Logo className="text-3xl" />
        </Link>

        <nav aria-label="Principal" className="hidden gap-1 xl:flex">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-1 xl:flex">
          <HeaderSearchToggle />
          <AccountLinks onNavigate={closeMenu} />
        </div>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="menu-celular"
          aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          onClick={() => setMenuOpen((open) => !open)}
          className="-mr-2.5 ml-auto flex size-11 cursor-pointer items-center justify-center xl:hidden"
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            {menuOpen ? <path d="M5 5l14 14M19 5L5 19" /> : <path d="M3 7h18M3 12h18M3 17h18" />}
          </svg>
        </button>
      </Container>
      <div aria-hidden="true" className="stripes h-2" />

      {menuOpen && (
        <nav
          id="menu-celular"
          aria-label="Principal"
          // Em telas baixas o menu aberto rola dentro dele, senão o fim da lista ficaria inalcançável.
          className="max-h-[calc(100dvh-6rem)] overflow-y-auto border-y border-rule xl:hidden"
        >
          <Container className="flex flex-col items-start py-2">
            <HeaderSearch className="my-2 w-full" onNavigate={closeMenu} />
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navLinkClass} onClick={closeMenu}>
                {item.label}
              </NavLink>
            ))}
            <div className="mt-2 flex w-full flex-col items-start gap-1 border-t border-rule pt-2 pb-2">
              <AccountLinks onNavigate={closeMenu} list />
            </div>
          </Container>
        </nav>
      )}
    </header>
  )
}

const ICON = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

function LogoutIcon() {
  return (
    <svg aria-hidden="true" {...ICON}>
      <path d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4" />
      <path d="M14 8l4 4-4 4M18 12H9" />
    </svg>
  )
}

/**
 * "Entrar" e "Criar conta" para visitantes. Para quem está logado: Feed, o sino de avisos e a foto, que
 * abre o menu da conta (perfil, conta, moderação, administração e sair). No menu do celular (`list`) tudo
 * aparece em lista, sem painel.
 */
function AccountLinks({ onNavigate, list = false }: { onNavigate: () => void; list?: boolean }) {
  const session = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Enquanto a sessão é verificada, não mostra nada: evita piscar "Entrar" para quem está logado.
  if (session.status === 'loading') {
    return null
  }

  if (session.status === 'anonymous') {
    return (
      <>
        <NavLink to="/entrar" className={navLinkClass} onClick={onNavigate}>
          Entrar
        </NavLink>
        <Link to="/cadastro" className={buttonClasses('primary', 'h-11 px-5 whitespace-nowrap')} onClick={onNavigate}>
          Criar conta
        </Link>
      </>
    )
  }

  const { user } = session
  // Moderação para moderadores e administradores; administração só para administradores.
  const entries = [
    { to: `/u/${user.username}`, label: 'Meu perfil' },
    { to: '/conta', label: 'Minha conta' },
    ...(user.role === 'ADMIN' || user.role === 'MODERATOR' ? [{ to: '/moderacao', label: 'Moderação' }] : []),
    ...(user.role === 'ADMIN' ? [{ to: '/admin', label: 'Administração' }] : []),
  ]

  async function handleLogout() {
    onNavigate()
    await logout()
    // Nada do que estava em cache pertence ao próximo visitante deste navegador.
    queryClient.clear()
    void navigate('/')
  }

  if (list) {
    return (
      <>
        <NavLink to="/feed" className={navLinkClass} onClick={onNavigate}>
          Feed
        </NavLink>
        <NotificationsLink onClick={onNavigate} showLabel />
        {entries.map((entry) => (
          <NavLink key={entry.to} to={entry.to} className={navLinkClass} onClick={onNavigate}>
            {entry.label}
          </NavLink>
        ))}
        <button type="button" onClick={() => void handleLogout()} className={cn(linkBase, 'cursor-pointer gap-3')}>
          <LogoutIcon />
          Sair
        </button>
      </>
    )
  }

  return (
    <>
      <NavLink to="/feed" className={navLinkClass} onClick={onNavigate}>
        Feed
      </NavLink>
      <NotificationsLink onClick={onNavigate} />
      <AccountMenu
        name={user.displayName}
        avatar={user.avatar}
        entries={entries}
        onNavigate={onNavigate}
        onLogout={() => void handleLogout()}
      />
    </>
  )
}

/** A foto da pessoa, que abre o menu da conta. Fecha ao escolher um item, ao tocar fora ou com Esc. */
function AccountMenu({
  name,
  avatar,
  entries,
  onNavigate,
  onLogout,
}: {
  name: string
  avatar: Parameters<typeof Avatar>[0]['avatar']
  entries: Array<{ to: string; label: string }>
  onNavigate: () => void
  onLogout: () => void
}) {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const panelId = useId()
  const item =
    'flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 text-left text-[15px] font-semibold hover:bg-white/5 hover:text-accent'
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-popover-button
        aria-label={`Menu da conta de ${name}`}
        title={name}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full"
      >
        <Avatar name={name} avatar={avatar} className={cn('size-9 transition-shadow', open && 'ring-2 ring-accent')} />
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-50 mt-2 w-56 border border-rule bg-surface py-1 shadow-lg"
        >
          <p className="truncate px-4 py-2 text-sm text-muted">{name}</p>
          {entries.map((entry) => (
            <Link
              key={entry.to}
              to={entry.to}
              className={item}
              onClick={() => {
                setOpen(false)
                onNavigate()
              }}
            >
              {entry.label}
            </Link>
          ))}
          <button
            type="button"
            className={cn(item, 'border-t border-rule')}
            onClick={() => {
              setOpen(false)
              onLogout()
            }}
          >
            <LogoutIcon />
            Sair
          </button>
        </div>
      )}
    </div>
  )
}
