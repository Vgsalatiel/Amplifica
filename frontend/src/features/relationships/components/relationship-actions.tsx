import { useState } from 'react'
import { Button } from '../../../components/ui/button'
import { useSession } from '../../auth/hooks/use-session'
import { useRelationship, useSetRelationship } from '../hooks/use-relationships'

const link = 'min-h-11 cursor-pointer text-sm font-semibold underline underline-offset-4 hover:text-accent'

/**
 * "Silenciar" e "Bloquear" no perfil de outra pessoa. Bloquear pede confirmação, porque desfaz os vínculos de
 * seguir nos dois sentidos. Não aparece para visitantes nem no próprio perfil.
 */
export function RelationshipActions({ username, displayName }: { username: string; displayName: string }) {
  const session = useSession()
  const signedIn = session.status === 'authenticated' && session.user.username !== username
  const state = useRelationship(username, signedIn)
  const change = useSetRelationship(username)
  const [confirming, setConfirming] = useState(false)

  if (!signedIn || !state.data) {
    return null
  }
  const { blocked, muted } = state.data

  if (confirming) {
    return (
      <div role="group" aria-label={`Bloquear ${displayName}`} className="flex max-w-sm flex-col items-start gap-3">
        <p className="text-sm text-muted">
          Bloquear {displayName}? Vocês deixam de se seguir, e a pessoa não vê mais o seu perfil nem curte ou comenta
          nas suas avaliações. Ela não é avisada.
        </p>
        <span className="flex gap-2">
          <Button
            type="button"
            disabled={change.isPending}
            onClick={() => change.mutate({ kind: 'block', on: true }, { onSuccess: () => setConfirming(false) })}
          >
            Bloquear
          </Button>
          <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
        </span>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {blocked ? (
        <button
          type="button"
          className={link}
          disabled={change.isPending}
          onClick={() => change.mutate({ kind: 'block', on: false })}
        >
          Desbloquear<span className="sr-only"> {displayName}</span>
        </button>
      ) : (
        <>
          <button
            type="button"
            className={link}
            disabled={change.isPending}
            onClick={() => change.mutate({ kind: 'mute', on: !muted })}
          >
            {muted ? 'Reativar' : 'Silenciar'}
            <span className="sr-only"> {displayName}</span>
          </button>
          <button type="button" className={link} onClick={() => setConfirming(true)}>
            Bloquear<span className="sr-only"> {displayName}</span>
          </button>
        </>
      )}
      {change.isError && (
        <span role="alert" className="text-sm text-danger">
          Não foi possível salvar. Tente de novo.
        </span>
      )}
    </div>
  )
}
