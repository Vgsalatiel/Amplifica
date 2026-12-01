import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { Container } from '../../../components/layout/container'
import { ButtonLink } from '../../../components/ui/button-link'
import { SectionHeading } from '../../../components/ui/section-heading'
import { TextLink } from '../../../components/ui/text-link'
import { ApiError } from '../../../lib/http'
import { retryDelay, shouldRetry } from '../../../lib/retry'
import { FollowButton } from '../../social/components/follow-button'
import { FollowCounts } from '../../social/components/follow-counts'
import { RelationshipActions } from '../../relationships/components/relationship-actions'
import { useRelationship } from '../../relationships/hooks/use-relationships'
import { FollowRequestsNotice } from '../../social/components/follow-requests-notice'
import { useFollowState } from '../../social/hooks/use-social'
import { TasteMatchSection } from '../components/taste-match'
import { UserFavorites } from '../../favorites/components/user-favorites'
import { UserDiscoveries } from '../components/user-discoveries'
import { UserReviews } from '../../reviews/components/user-reviews'
import { useSession } from '../../auth/hooks/use-session'
import type { PublicUser } from '../../../types/api'
import { getProfile } from '../api/profile-api'

function memberSince(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
}

/** Perfil público em /u/:username. */
export function ProfilePage() {
  const { username = '' } = useParams()
  const profile = useQuery({
    queryKey: ['profile', username],
    queryFn: () => getProfile(username),
    // Perfil inexistente não vai passar a existir em uma segunda tentativa.
    retry: shouldRetry,
    retryDelay,
  })

  if (profile.isPending) {
    return (
      <Container className="pt-16">
        <p className="text-muted">Carregando perfil…</p>
      </Container>
    )
  }

  if (profile.isError) {
    const notFound = profile.error instanceof ApiError && profile.error.status === 404
    return (
      <Container className="pt-16 md:pt-24">
        <h1 className="font-display text-5xl leading-none font-normal tracking-tight md:text-6xl">
          {notFound ? 'Esse perfil não existe' : 'Não foi possível carregar o perfil'}
        </h1>
        <p className="mt-6 max-w-xl text-xl">
          {notFound
            ? `Ninguém usa o nome "${username}" no Amplifica.`
            : 'O servidor não respondeu. Tente de novo em instantes.'}
        </p>
        <p className="mt-6">
          <TextLink to="/">Voltar para o início</TextLink>
        </p>
      </Container>
    )
  }

  return <ProfileView user={profile.data} />
}

function ProfileView({ user }: { user: PublicUser }) {
  const session = useSession()
  const signedIn = session.status === 'authenticated'
  const isOwnProfile = signedIn && session.user.username === user.username
  // Em perfil privado, o conteúdo só abre para quem foi aprovado como seguidor.
  const follow = useFollowState(user.username, signedIn && !isOwnProfile && user.isPrivate)
  const relationship = useRelationship(user.username, signedIn && !isOwnProfile)
  const blocked = relationship.data?.blocked ?? false
  const locked = user.isPrivate && !isOwnProfile && !follow.data?.following
  const checkingAccess = locked && signedIn && follow.isPending

  return (
    <Container className="pt-12 md:pt-20">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-wrap items-end gap-6">
          {user.avatar && (
            <img
              src={user.avatar.large}
              alt={`Foto de ${user.displayName}`}
              className="size-28 object-cover md:size-36"
            />
          )}
          <div>
            <h1 className="font-display text-6xl leading-[1.06] font-normal tracking-tight break-words md:text-7xl">
              {user.displayName}
            </h1>
            <p className="mt-3 text-muted">
              @{user.username}, no Amplifica desde {memberSince(user.createdAt)}
              {user.isPrivate && (
                <span className="ml-3 rounded-full bg-white/10 px-3 py-1 text-sm">Perfil privado</span>
              )}
            </p>
            <FollowCounts username={user.username} linked={!locked} />
          </div>
        </div>
        {isOwnProfile ? (
          <ButtonLink to="/conta" variant="secondary">
            Editar perfil
          </ButtonLink>
        ) : (
          <div className="flex flex-col items-start gap-3">
            {blocked ? (
              <p className="max-w-xs text-muted">Você bloqueou {user.displayName}.</p>
            ) : (
              <FollowButton username={user.username} displayName={user.displayName} isPrivate={user.isPrivate} />
            )}
            <RelationshipActions username={user.username} displayName={user.displayName} />
          </div>
        )}
      </header>

      {isOwnProfile && user.isPrivate && (
        <p className="mt-6">
          <FollowRequestsNotice enabled />
        </p>
      )}

      {user.bio ? (
        <p className="mt-8 max-w-2xl text-xl whitespace-pre-line">{user.bio}</p>
      ) : (
        isOwnProfile && (
          <p className="mt-8 max-w-2xl text-muted">
            Você ainda não escreveu uma bio. <TextLink to="/conta">Conte o que você ouve</TextLink>.
          </p>
        )
      )}

      {locked ? (
        <section
          className="mt-16 max-w-xl rounded-3xl bg-surface-raised px-6 py-10 ring-1 ring-white/5"
          aria-labelledby="privado-titulo"
        >
          <h2 id="privado-titulo" className="font-display text-3xl leading-none font-normal">
            {checkingAccess ? 'Carregando…' : 'Este perfil é privado'}
          </h2>
          {!checkingAccess && (
            <p className="mt-4 text-lg text-muted">
              {follow.data?.requested
                ? `Seu pedido foi enviado. Quando ${user.displayName} aprovar, você vê as bandas favoritas, avaliações e descobertas.`
                : signedIn
                  ? `Peça para seguir ${user.displayName} para ver as bandas favoritas, avaliações e descobertas.`
                  : `Entre na sua conta e peça para seguir ${user.displayName} para ver as bandas favoritas, avaliações e descobertas.`}
            </p>
          )}
        </section>
      ) : (
        <>
          {!isOwnProfile && <TasteMatchSection username={user.username} displayName={user.displayName} />}

          <section className="mt-16 border-t border-rule pt-12" aria-labelledby="favoritas-titulo">
            <SectionHeading as="h2">
              <span id="favoritas-titulo">Bandas favoritas</span>
            </SectionHeading>
            <UserFavorites username={user.username} displayName={user.displayName} isOwnProfile={isOwnProfile} />
          </section>

          <section className="mt-16 border-t border-rule pt-12" aria-labelledby="descobertas-titulo">
            <SectionHeading as="h2">
              <span id="descobertas-titulo">Clipes que descobriu</span>
            </SectionHeading>
            <UserDiscoveries username={user.username} isOwnProfile={isOwnProfile} />
          </section>

          <section className="mt-16 border-t border-rule pt-12">
            <SectionHeading>Avaliações</SectionHeading>
            <UserReviews username={user.username} displayName={user.displayName} isOwnProfile={isOwnProfile} />
          </section>
        </>
      )}
    </Container>
  )
}
