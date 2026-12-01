import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { deleteAccount } from '../../auth/api/auth-api'
import { Container } from '../../../components/layout/container'
import { Button } from '../../../components/ui/button'
import { TextArea } from '../../../components/ui/text-area'
import { TextField } from '../../../components/ui/text-field'
import { TextLink } from '../../../components/ui/text-link'
import { fieldErrorsFrom, formMessageFrom } from '../../../lib/form-errors'
import { ApiError } from '../../../lib/http'
import { updateSessionUser } from '../../../lib/session'
import type { PublicUser, User } from '../../../types/api'
import { FormAlert } from '../../auth/components/form-alert'
import { useSession } from '../../auth/hooks/use-session'
import { ImageUploader } from '../../admin/components/image-uploader'
import { Avatar } from '../../social/components/person'
import { useRelationshipLists, useSetRelationship } from '../../relationships/hooks/use-relationships'
import { removeAvatar, updateProfile, uploadAvatar } from '../api/profile-api'

const BIO_LIMIT = 280

/** Edição da própria conta em /conta. A rota é protegida: aqui sempre há usuário. */
export function AccountPage() {
  const session = useSession()
  if (session.status !== 'authenticated') {
    return null
  }
  return <AccountForm user={session.user} />
}

function AccountForm({ user }: { user: User }) {
  const queryClient = useQueryClient()
  const [displayName, setDisplayName] = useState(user.displayName)
  const [bio, setBio] = useState(user.bio ?? '')

  const mutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: (updated) => {
      updateSessionUser(updated)
      // O perfil público em cache ficou desatualizado.
      void queryClient.invalidateQueries({
        queryKey: ['profile', updated.username],
      })
    },
  })
  const errors = fieldErrorsFrom(mutation.error)

  // Trocar ou remover o avatar atualiza só o usuário da sessão: o nome e a bio digitados
  // e ainda não salvos ficam como estão.
  const afterAvatarChange = (updated: User) => {
    updateSessionUser(updated)
    void queryClient.invalidateQueries({
      queryKey: ['profile', updated.username],
    })
  }
  const upload = useMutation({
    mutationFn: uploadAvatar,
    onSuccess: afterAvatarChange,
  })
  const removeCurrent = useMutation({
    mutationFn: removeAvatar,
    onSuccess: afterAvatarChange,
  })
  const avatarError = upload.error ?? removeCurrent.error

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutation.mutate({ displayName, bio })
  }

  return (
    <Container className="pt-12 md:pt-20">
      <div className="max-w-xl">
        <h1 className="font-display text-5xl leading-none font-normal tracking-tight md:text-6xl">Sua conta</h1>
        <p className="mt-4 text-muted">
          Você entrou como @{user.username} ({user.email}).{' '}
          <TextLink to={`/u/${user.username}`} className="text-ink">
            Ver perfil público
          </TextLink>
        </p>

        <ImageUploader
          className="mt-10"
          label="Foto de perfil"
          description="JPEG, PNG ou WebP, até 5 MB. A imagem é recortada em quadrado."
          image={user.avatar}
          onUpload={(file) => upload.mutate(file)}
          onRemove={() => removeCurrent.mutate()}
          pending={upload.isPending || removeCurrent.isPending}
          error={
            avatarError
              ? avatarError instanceof ApiError
                ? avatarError.message
                : 'Não foi possível falar com o servidor.'
              : null
          }
        />

        <form onSubmit={handleSubmit} noValidate className="mt-10 flex flex-col gap-6">
          <FormAlert message={formMessageFrom(mutation.error)} />
          <TextField
            label="Nome de exibição"
            name="displayName"
            autoComplete="name"
            maxLength={50}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            error={errors.displayName}
            hint="Aparece no topo do seu perfil e ao lado das suas resenhas."
          />
          <TextArea
            label="Bio"
            name="bio"
            maxLength={BIO_LIMIT}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            error={errors.bio}
            hint={`${bio.length} de ${BIO_LIMIT} caracteres.`}
          />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Salvando…' : 'Salvar alterações'}
            </Button>
            <p aria-live="polite" className="text-muted">
              {mutation.isSuccess && !mutation.isPending ? 'Alterações salvas.' : ''}
            </p>
          </div>
        </form>

        <PrivacySetting user={user} />

        <BlockedAndMuted />

        <DeleteAccount isAdmin={user.role === 'ADMIN'} />
      </div>
    </Container>
  )
}

/** Perfil privado: liga e desliga na hora, sem passar pelo botão "Salvar alterações". */
function PrivacySetting({ user }: { user: User }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (isPrivate: boolean) => updateProfile({ isPrivate }),
    onSuccess: (updated) => {
      updateSessionUser(updated)
      void queryClient.invalidateQueries({
        queryKey: ['profile', updated.username],
      })
      // Abrir o perfil aprova os pedidos que esperavam.
      void queryClient.invalidateQueries({ queryKey: ['follow-requests'] })
      void queryClient.invalidateQueries({ queryKey: ['follow-counts'] })
    },
  })

  return (
    <section aria-labelledby="privacidade-titulo" className="mt-16 border-t border-rule pt-10">
      <h2 id="privacidade-titulo" className="font-display text-3xl leading-none font-normal">
        Privacidade do perfil
      </h2>
      <label className="mt-5 flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5 accent-[#ffe600]"
          checked={user.isPrivate}
          disabled={mutation.isPending}
          onChange={(event) => mutation.mutate(event.target.checked)}
        />
        <span>Perfil privado</span>
      </label>
      <p className="mt-3 max-w-prose text-muted">
        Com o perfil privado, só quem você aprova como seguidor vê suas bandas favoritas, avaliações, clipes descobertos
        e as listas de seguidores. Seu nome, sua foto e sua bio continuam públicos, e as avaliações que você publica nas
        páginas dos discos, os comentários e o &quot;eu vou&quot; com nome seguem aparecendo com o seu nome.{' '}
        {user.isPrivate && <TextLink to="/pedidos">Ver pedidos para seguir</TextLink>}
      </p>
      <p role="alert" className="mt-3 text-danger">
        {mutation.isError ? 'Não foi possível salvar. Tente de novo.' : ''}
      </p>
    </section>
  )
}

/** Quem você bloqueou e quem silenciou, com o botão para desfazer. Sem ninguém, a seção explica o que cada um faz. */
function BlockedAndMuted() {
  const lists = useRelationshipLists()
  return (
    <section aria-labelledby="bloqueios-titulo" className="mt-16 border-t border-rule pt-10">
      <h2 id="bloqueios-titulo" className="font-display text-3xl leading-none font-normal">
        Bloqueados e silenciados
      </h2>
      <p className="mt-3 max-w-prose text-muted">
        Silenciar esconde a pessoa do seu feed, dos seus avisos e dos comentários, sem ela perceber. Bloquear faz ela
        deixar de ver o seu perfil e de curtir ou comentar nas suas avaliações. Use os botões no perfil da pessoa.
      </p>
      {lists.isPending ? (
        <p className="mt-4 text-muted">Carregando…</p>
      ) : lists.isError ? (
        <p role="alert" className="mt-4 text-danger">
          Não foi possível carregar as listas.
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-8">
          <RelationshipList title="Bloqueados" kind="block" people={lists.data.blocked} undo="Desbloquear" />
          <RelationshipList title="Silenciados" kind="mute" people={lists.data.muted} undo="Reativar" />
        </div>
      )}
    </section>
  )
}

function RelationshipList({
  title,
  kind,
  people,
  undo,
}: {
  title: string
  kind: 'block' | 'mute'
  people: PublicUser[]
  undo: string
}) {
  return (
    <div>
      <h3 className="font-bold">{title}</h3>
      {people.length === 0 ? (
        <p className="mt-2 text-muted">Ninguém.</p>
      ) : (
        <ul className="mt-2 divide-y divide-rule border-y border-rule">
          {people.map((person) => (
            <RelationshipRow key={person.username} person={person} kind={kind} undo={undo} />
          ))}
        </ul>
      )}
    </div>
  )
}

function RelationshipRow({
  person,
  kind,
  undo,
}: {
  person: PublicUser
  kind: 'block' | 'mute'
  undo: string
}) {
  const change = useSetRelationship(person.username)
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={person.displayName} avatar={person.avatar} className="size-10" />
        <span className="min-w-0">
          <span className="block font-semibold">{person.displayName}</span>
          <span className="block truncate text-sm text-muted">@{person.username}</span>
        </span>
      </span>
      <Button
        type="button"
        variant="secondary"
        disabled={change.isPending}
        onClick={() => change.mutate({ kind, on: false })}
      >
        {undo}
        <span className="sr-only"> @{person.username}</span>
      </Button>
    </li>
  )
}

/** Excluir a conta: pede a senha de novo e explica o que some e o que fica. */
function DeleteAccount({ isAdmin }: { isAdmin: boolean }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const mutation = useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => navigate('/', { replace: true }),
  })
  const errors = fieldErrorsFrom(mutation.error)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutation.mutate(password)
  }

  return (
    <section aria-labelledby="excluir-titulo" className="mt-16 border-t border-rule pt-10">
      <h2 id="excluir-titulo" className="font-display text-3xl leading-none font-normal">
        Excluir minha conta
      </h2>
      <p className="mt-3 text-muted">
        Apaga o seu perfil, e-mail, avaliações, comentários e presenças em shows. Não dá para desfazer. Os clipes e
        grupos que você sugeriu e que já foram aprovados continuam no site, sem o seu nome. Veja a{' '}
        <TextLink to="/privacidade">Política de privacidade</TextLink>.
      </p>

      {isAdmin ? (
        <p className="mt-4 font-medium">
          Administradores não podem excluir a própria conta. Peça a outro administrador para mudar o seu papel antes.
        </p>
      ) : !open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 min-h-11 cursor-pointer font-semibold text-danger underline underline-offset-4"
        >
          Quero excluir minha conta
        </button>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col items-start gap-4">
          <FormAlert message={formMessageFrom(mutation.error)} />
          <TextField
            label="Digite sua senha para confirmar"
            type="password"
            name="delete-password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
            className="w-full max-w-sm"
          />
          <div className="flex flex-wrap items-center gap-4">
            <Button
              type="submit"
              variant="secondary"
              disabled={mutation.isPending || password === ''}
              className="border-danger text-danger hover:border-danger"
            >
              {mutation.isPending ? 'Excluindo…' : 'Excluir minha conta para sempre'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setPassword('')
                mutation.reset()
              }}
              className="min-h-11 cursor-pointer font-semibold underline underline-offset-4"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
