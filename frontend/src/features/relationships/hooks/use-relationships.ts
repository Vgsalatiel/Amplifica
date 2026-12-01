import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { retryDelay, shouldRetry } from '../../../lib/retry'
import { getRelationship, getRelationshipLists, setBlock, setMute } from '../api/relationships-api'

/** Você bloqueou ou silenciou esta pessoa? Só pergunta quando há sessão. */
export const useRelationship = (username: string, enabled: boolean) =>
  useQuery({
    queryKey: ['relationship', username],
    queryFn: () => getRelationship(username),
    enabled,
    retry: shouldRetry,
    retryDelay,
  })

export const useRelationshipLists = () =>
  useQuery({
    queryKey: ['relationships'],
    queryFn: getRelationshipLists,
    retry: shouldRetry,
    retryDelay,
  })

/** Bloquear, desbloquear, silenciar e reativar. Muda o que as telas mostram, então refaz o que depende disso. */
export function useSetRelationship(username: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, on }: { kind: 'block' | 'mute'; on: boolean }) =>
      kind === 'block' ? setBlock(username, on) : setMute(username, on),
    onSuccess: (state) => {
      queryClient.setQueryData(['relationship', username], state)
      for (const root of [
        'relationships',
        'follow',
        'follow-counts',
        'follow-list',
        'feed',
        'suggestions',
        'notifications',
      ]) {
        void queryClient.invalidateQueries({ queryKey: [root] })
      }
      void queryClient.invalidateQueries({ queryKey: ['review-comments'] })
      void queryClient.invalidateQueries({ queryKey: ['review-engagement'] })
      void queryClient.invalidateQueries({ queryKey: ['review-engagement-batch'] })
    },
  })
}
