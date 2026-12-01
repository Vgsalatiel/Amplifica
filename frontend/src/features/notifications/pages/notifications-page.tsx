import { useEffect } from 'react'
import { Link } from 'react-router'
import { Container } from '../../../components/layout/container'
import { Button } from '../../../components/ui/button'
import { useDocumentTitle } from '../../../hooks/use-document-title'
import { Avatar } from '../../social/components/person'
import { timeAgo } from '../../social/lib/time-ago'
import type { AppNotification } from '../api/notifications-api'
import { useMarkRead, useNotifications } from '../hooks/use-notifications'

const MESSAGE = {
  FOLLOW_REQUEST: 'pediu para seguir você.',
  NEW_FOLLOWER: 'começou a seguir você.',
  REQUEST_ACCEPTED: 'aprovou o seu pedido para seguir.',
  REVIEW_LIKE: 'curtiu a sua avaliação',
  REVIEW_COMMENT: 'comentou na sua avaliação',
} as const

/** Seus avisos, em /notificacoes. Abrir a página marca tudo como visto; os que eram novos ficam destacados. */
export function NotificationsPage() {
  useDocumentTitle('Avisos')
  const list = useNotifications()
  const { mutate: markRead } = useMarkRead()
  const hasUnread = list.data?.some((note) => note.unread) ?? false

  useEffect(() => {
    if (hasUnread) {
      markRead()
    }
  }, [hasUnread, markRead])

  return (
    <Container className="pt-10 md:pt-16">
      <h1 className="font-display text-5xl leading-none font-normal tracking-tight md:text-6xl">Avisos</h1>
      <p className="mt-4 max-w-xl text-lg text-muted">
        Pedidos para seguir, novos seguidores, curtidas e comentários nas suas avaliações.
      </p>

      {list.isPending ? (
        <p className="mt-8 text-muted">Carregando…</p>
      ) : list.isError ? (
        <div role="alert" className="mt-8">
          <p className="text-danger">Não foi possível carregar os avisos.</p>
          <p className="mt-4">
            <Button type="button" variant="secondary" onClick={() => void list.refetch()}>
              Tentar de novo
            </Button>
          </p>
        </div>
      ) : list.data.length === 0 ? (
        <p className="mt-8 max-w-xl rounded-3xl bg-surface-raised px-6 py-8 text-lg text-muted ring-1 ring-white/5">
          Nada por aqui ainda. Quando alguém seguir você, curtir ou comentar uma avaliação sua, aparece aqui.
        </p>
      ) : (
        <ul className="mt-8 flex max-w-xl flex-col gap-3">
          {list.data.map((note) => (
            <NotificationRow key={note.id} note={note} />
          ))}
        </ul>
      )}
    </Container>
  )
}

function NotificationRow({ note }: { note: AppNotification }) {
  const { actor } = note
  const strong = 'font-semibold underline-offset-4 hover:text-accent hover:underline'
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-3xl p-4 ring-1 ${
        note.unread ? 'bg-surface-raised ring-accent/60' : 'bg-surface-raised/60 ring-white/5'
      }`}
    >
      <div className="flex min-w-0 items-center gap-4">
        <Link to={`/u/${actor.username}`} aria-hidden="true" tabIndex={-1}>
          <Avatar name={actor.displayName} avatar={actor.avatar} className="size-12" />
        </Link>
        <span className="min-w-0">
          <span className="block">
            <Link to={`/u/${actor.username}`} className={strong}>
              {actor.displayName}
            </Link>{' '}
            {MESSAGE[note.type]}
            {note.review && (
              <>
                {' de '}
                <Link to={`/lancamentos/${note.review.release.slug}`} className={strong}>
                  {note.review.release.title}
                </Link>
                .
              </>
            )}
          </span>
          <span className="block text-sm text-muted">
            {note.unread && <span className="font-bold text-accent">Novo · </span>}
            {timeAgo(note.at)}
          </span>
        </span>
      </div>
      {note.type === 'FOLLOW_REQUEST' && (
        <Link
          to="/pedidos"
          className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-extrabold text-on-accent transition-colors hover:bg-accent-hover"
        >
          Responder
          <span className="sr-only"> ao pedido de @{actor.username}</span>
        </Link>
      )}
    </li>
  )
}
