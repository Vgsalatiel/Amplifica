import { NavLink } from 'react-router'
import { useUnreadCount } from '../hooks/use-notifications'

/** "Avisos" no menu, com o número de avisos novos quando houver. */
export function NotificationsLink({
  className,
  onClick,
}: {
  className: string | ((state: { isActive: boolean }) => string)
  onClick: () => void
}) {
  const unread = useUnreadCount(true).data?.count ?? 0
  return (
    <NavLink to="/notificacoes" className={className} onClick={onClick}>
      Avisos
      {unread > 0 && (
        <>
          <span
            aria-hidden="true"
            className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-sm font-extrabold text-on-accent"
          >
            {unread > 99 ? '99+' : unread}
          </span>
          <span className="sr-only">
            , {unread} {unread === 1 ? 'novo' : 'novos'}
          </span>
        </>
      )}
    </NavLink>
  )
}
