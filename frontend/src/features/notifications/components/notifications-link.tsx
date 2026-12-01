import { NavLink } from 'react-router'
import { cn } from '../../../lib/cn'
import { useUnreadCount } from '../hooks/use-notifications'

/** O sininho do menu, com o número de avisos novos quando houver. */
export function NotificationsLink({ onClick, showLabel = false }: { onClick: () => void; showLabel?: boolean }) {
  const unread = useUnreadCount(true).data?.count ?? 0
  return (
    <NavLink
      to="/notificacoes"
      onClick={onClick}
      aria-label={unread > 0 ? `Avisos, ${unread} ${unread === 1 ? 'novo' : 'novos'}` : 'Avisos'}
      title="Avisos"
      className={({ isActive }) =>
        cn(
          'relative inline-flex min-h-11 items-center justify-center gap-3 rounded-full transition-colors hover:text-accent',
          showLabel ? 'px-3 text-[15px] font-semibold' : 'size-11',
          isActive && 'bg-accent text-on-accent hover:text-on-accent',
        )
      }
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
        strokeLinejoin="round"
      >
        <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9Z" />
        <path d="M10 19a2 2 0 0 0 4 0" />
      </svg>
      {showLabel && 'Avisos'}
      {unread > 0 && (
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs leading-5 font-extrabold text-on-accent',
            !showLabel && 'absolute -top-0.5 -right-0.5 ring-2 ring-surface',
          )}
        >
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </NavLink>
  )
}
