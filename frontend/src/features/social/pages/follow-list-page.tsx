import { Link, useParams } from 'react-router'
import { ApiError } from '../../../lib/http'
import { Container } from '../../../components/layout/container'
import { useDocumentTitle } from '../../../hooks/use-document-title'
import { Button } from '../../../components/ui/button'
import { useSession } from '../../auth/hooks/use-session'
import { PersonRow } from '../components/person'
import { useFollowList, useRemoveFollower } from '../hooks/use-social'

const TEXT = {
  followers: { title: 'Seguidores', empty: 'ainda não tem seguidores.' },
  following: { title: 'Seguindo', empty: 'ainda não segue ninguém.' },
} as const

/** Quem segue uma pessoa (`followers`) ou quem ela segue (`following`), em /u/:username/seguidores e /seguindo. */
export function FollowListPage({ kind }: { kind: 'followers' | 'following' }) {
  const { username = '' } = useParams()
  useDocumentTitle(`${TEXT[kind].title} de @${username}`)
  const list = useFollowList(kind, username)
  const session = useSession()
  const remove = useRemoveFollower()
  // Só quem é a dona do perfil tira seguidores.
  const canRemove = kind === 'followers' && session.status === 'authenticated' && session.user.username === username

  return (
    <Container className="pt-10 md:pt-16">
      <h1 className="font-display text-5xl leading-none font-normal tracking-tight md:text-6xl">{TEXT[kind].title}</h1>
      <p className="mt-4 text-xl">
        <Link to={`/u/${username}`} className="underline underline-offset-4 hover:text-accent">
          @{username}
        </Link>
      </p>

      {list.isPending ? (
        <p className="mt-8 text-muted">Carregando…</p>
      ) : list.isError ? (
        <p role="alert" className="mt-8 text-danger">
          {list.error instanceof ApiError && list.error.status === 403
            ? 'Este perfil é privado: só quem a pessoa aprova vê essa lista.'
            : 'Não foi possível carregar a lista. O perfil pode não existir.'}
        </p>
      ) : list.data.length === 0 ? (
        <p className="mt-8 text-muted">
          @{username} {TEXT[kind].empty}
        </p>
      ) : (
        <ul className="mt-8 max-w-xl divide-y divide-rule border-y border-rule">
          {list.data.map((person) => (
            <li key={person.username} className="flex items-center justify-between gap-4">
              <PersonRow person={person} />
              {canRemove && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(person.username)}
                >
                  Remover<span className="sr-only"> @{person.username} dos seus seguidores</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {remove.isError && (
        <p role="alert" className="mt-4 text-danger">
          Não foi possível remover. Tente de novo.
        </p>
      )}
    </Container>
  )
}

export const FollowersPage = () => <FollowListPage kind="followers" />
export const FollowingPage = () => <FollowListPage kind="following" />
