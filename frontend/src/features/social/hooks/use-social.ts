import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { retryDelay, shouldRetry } from '../../../lib/retry'
import {
  acceptFollowRequest,
  declineFollowRequest,
  followUser,
  getFollowRequestCount,
  listFollowRequests,
  removeFollower,
  getFeed,
  getFollowCounts,
  getFollowState,
  getSuggestions,
  listFollowers,
  listFollowing,
  unfollowUser,
  type FollowState,
} from '../api/social-api'

/** Quem está logado segue esta pessoa? Só pergunta se há sessão. */
export const useFollowState = (username: string, enabled: boolean) =>
  useQuery({
    queryKey: ['follow', username],
    queryFn: () => getFollowState(username),
    enabled,
  })

/**
 * Seguir ou deixar de seguir: o botão muda na hora e volta ao que era se o servidor recusar. Em perfil
 * privado, seguir vira um pedido ("Solicitado"), e tocar de novo o cancela.
 */
export function useToggleFollow(username: string, isPrivate = false) {
  const queryClient = useQueryClient()
  const key = ['follow', username]
  return useMutation({
    mutationFn: async (next: boolean) => {
      if (next) {
        await followUser(username)
      } else {
        await unfollowUser(username)
      }
    },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<FollowState>(key)
      queryClient.setQueryData<FollowState>(key, {
        following: next && !isPrivate,
        requested: next && isPrivate,
      })
      return { previous }
    },
    onError: (_error, _next, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key })
      void queryClient.invalidateQueries({ queryKey: ['follow-counts'] })
      void queryClient.invalidateQueries({ queryKey: ['follow-list'] })
      void queryClient.invalidateQueries({ queryKey: ['feed'] })
    },
  })
}

export const useFollowCounts = (username: string) =>
  useQuery({
    queryKey: ['follow-counts', username],
    queryFn: () => getFollowCounts(username),
    retry: shouldRetry,
    retryDelay,
  })

export const useFollowList = (kind: 'followers' | 'following', username: string) =>
  useQuery({
    queryKey: ['follow-list', kind, username],
    queryFn: () => (kind === 'followers' ? listFollowers(username) : listFollowing(username)),
    retry: shouldRetry,
    retryDelay,
  })

/** O feed de quem a pessoa segue, página por página (por data), para o botão "Ver mais". */
export const useFeed = () =>
  useInfiniteQuery({
    queryKey: ['feed'],
    queryFn: ({ pageParam }) => getFeed(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
  })

/** Pessoas para seguir. Não refaz sozinho quando se segue alguém: a pessoa fica na lista, como "Seguindo". */
export const useSuggestions = (limit = 6) =>
  useQuery({
    queryKey: ['suggestions', limit],
    queryFn: () => getSuggestions(limit),
    staleTime: 60_000,
    retry: shouldRetry,
    retryDelay,
  })

/** Pedidos para seguir o seu perfil privado, do mais recente ao mais antigo. */
export const useFollowRequests = () =>
  useQuery({
    queryKey: ['follow-requests'],
    queryFn: listFollowRequests,
    retry: shouldRetry,
    retryDelay,
  })

/** Quantos pedidos esperam resposta. Só pergunta quando há sessão e o perfil é privado (senão não há pedidos). */
export const useFollowRequestCount = (enabled: boolean) =>
  useQuery({
    queryKey: ['follow-requests', 'count'],
    queryFn: getFollowRequestCount,
    enabled,
    staleTime: 30_000,
    retry: shouldRetry,
    retryDelay,
  })

/** Aprovar ou recusar um pedido: a lista e o contador se refazem. */
export function useAnswerFollowRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ username, accept }: { username: string; accept: boolean }) =>
      accept ? acceptFollowRequest(username) : declineFollowRequest(username),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['follow-requests'] })
      void queryClient.invalidateQueries({ queryKey: ['follow-counts'] })
      void queryClient.invalidateQueries({ queryKey: ['follow-list'] })
    },
  })
}

/** Tirar alguém dos seus seguidores: as listas e os números se refazem. */
export function useRemoveFollower() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: removeFollower,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['follow-counts'] })
      void queryClient.invalidateQueries({ queryKey: ['follow-list'] })
    },
  })
}
