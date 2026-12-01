import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../../components/ui/button'
import { followUser, unfollowUser, type Suggestion } from '../api/social-api'
import { useSuggestions } from '../hooks/use-social'
import { suggestionReason } from '../lib/suggestion-reason'
import { Avatar } from './person'

/** Seguir direto da sugestão: o botão vira "Seguindo" e dá para desfazer; a linha não some sozinha. */
function SuggestionFollow({ username, displayName }: { username: string; displayName: string }) {
  const queryClient = useQueryClient()
  const [following, setFollowing] = useState(false)
  const mutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (next) {
        await followUser(username)
      } else {
        await unfollowUser(username)
      }
    },
    onMutate: (next) => setFollowing(next),
    onError: (_error, next) => setFollowing(!next),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['feed'] })
      void queryClient.invalidateQueries({ queryKey: ['follow', username] })
      void queryClient.invalidateQueries({ queryKey: ['follow-counts'] })
    },
  })
  return (
    <Button
      type="button"
      variant={following ? 'secondary' : 'primary'}
      aria-pressed={following}
      disabled={mutation.isPending}
      onClick={() => mutation.mutate(!following)}
      className="h-9 shrink-0 px-4 text-sm"
    >
      {following ? 'Seguindo' : 'Seguir'}
      <span className="sr-only"> {displayName}</span>
    </Button>
  )
}

function Row({ suggestion }: { suggestion: Suggestion }) {
  const { user } = suggestion
  return (
    <li className="flex items-center gap-3 py-3">
      <Link to={`/u/${user.username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={user.displayName} avatar={user.avatar} className="size-11" />
        <span className="min-w-0">
          <span className="block truncate font-extrabold hover:text-accent">{user.displayName}</span>
          <span className="block text-sm leading-snug text-muted">{suggestionReason(suggestion)}</span>
        </span>
      </Link>
      <SuggestionFollow username={user.username} displayName={user.displayName} />
    </li>
  )
}

/**
 * "Pessoas para seguir": gosto parecido, amigos em comum e, na falta disso, quem mais usa o site.
 * Some se não houver ninguém para sugerir ou se a lista não carregar (é um extra, nunca um erro).
 */
export function SuggestedPeople({ limit = 5, className = '' }: { limit?: number; className?: string }) {
  const suggestions = useSuggestions(limit)
  if (!suggestions.data || suggestions.data.length === 0) {
    return null
  }
  return (
    <section aria-labelledby="sugestoes-titulo" className={`rounded-3xl bg-surface-raised p-5 ring-1 ring-white/5 md:p-6 ${className}`}>
      <h2 id="sugestoes-titulo" className="font-display text-2xl leading-none">
        Pessoas para seguir
      </h2>
      <ul className="mt-3 divide-y divide-rule">
        {suggestions.data.map((suggestion) => (
          <Row key={suggestion.user.username} suggestion={suggestion} />
        ))}
      </ul>
      <p className="mt-3 text-sm">
        <Link to="/pessoas" className="underline underline-offset-4 hover:text-accent">
          Procurar outras pessoas
        </Link>
      </p>
    </section>
  )
}
