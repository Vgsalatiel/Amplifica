import { Link } from 'react-router'
import { Container } from '../../../components/layout/container'
import { Button } from '../../../components/ui/button'
import { useDocumentTitle } from '../../../hooks/use-document-title'
import { Avatar } from '../components/person'
import { useAnswerFollowRequest, useFollowRequests } from '../hooks/use-social'

/** Pedidos para seguir o seu perfil privado, em /pedidos: aprovar deixa a pessoa ver o seu perfil. */
export function FollowRequestsPage() {
  useDocumentTitle('Pedidos para seguir')
  const requests = useFollowRequests()
  const answer = useAnswerFollowRequest()

  return (
    <Container className="pt-10 md:pt-16">
      <h1 className="font-display text-5xl leading-none font-normal tracking-tight md:text-6xl">Pedidos para seguir</h1>
      <p className="mt-4 max-w-xl text-lg text-muted">
        Seu perfil é privado: só quem você aprova vê suas bandas favoritas, avaliações e descobertas.
      </p>

      {requests.isPending ? (
        <p className="mt-8 text-muted">Carregando…</p>
      ) : requests.isError ? (
        <p role="alert" className="mt-8 text-danger">
          Não foi possível carregar os pedidos.
        </p>
      ) : requests.data.length === 0 ? (
        <p className="mt-8 max-w-xl rounded-3xl bg-surface-raised px-6 py-8 text-lg text-muted ring-1 ring-white/5">
          Nenhum pedido esperando. Quando alguém pedir para seguir você, aparece aqui.
        </p>
      ) : (
        <ul className="mt-8 flex max-w-xl flex-col gap-3">
          {requests.data.map(({ user }) => (
            <li
              key={user.username}
              className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-surface-raised p-4 ring-1 ring-white/5"
            >
              <Link to={`/u/${user.username}`} className="group flex min-w-0 items-center gap-4">
                <Avatar name={user.displayName} avatar={user.avatar} className="size-12" />
                <span className="min-w-0">
                  <span className="block font-semibold group-hover:text-accent">{user.displayName}</span>
                  <span className="block truncate text-sm text-muted">@{user.username}</span>
                </span>
              </Link>
              <span className="flex gap-2">
                <Button
                  type="button"
                  disabled={answer.isPending}
                  onClick={() => answer.mutate({ username: user.username, accept: true })}
                >
                  Aprovar<span className="sr-only"> @{user.username}</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={answer.isPending}
                  onClick={() => answer.mutate({ username: user.username, accept: false })}
                >
                  Recusar<span className="sr-only"> @{user.username}</span>
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {answer.isError && (
        <p role="alert" className="mt-4 text-danger">
          Não foi possível responder ao pedido. Tente de novo.
        </p>
      )}
    </Container>
  )
}
