import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { retryDelay, shouldRetry } from '../../../lib/retry'
import {
  addComment,
  deleteComment,
  getEngagement,
  likeReview,
  listComments,
  unlikeReview,
  type Engagement,
} from '../api/engagement-api'

const key = (id: string) => ['review-engagement', id]

/**
 * Busca de uma vez as curtidas e os comentários das avaliações que a tela mostra (uma consulta por lista, não
 * uma por cartão) e guarda o resultado de cada uma. Devolve `ready`: os cartões esperam por ele antes de
 * pedir os números sozinhos.
 */
export function useEngagementBatch(ids: string[]): { ready: boolean } {
  const queryClient = useQueryClient()
  const sorted = [...ids].sort()
  const batch = useQuery({
    queryKey: ['review-engagement-batch', sorted],
    queryFn: () => getEngagement(sorted),
    enabled: sorted.length > 0,
    staleTime: 30_000,
    retry: shouldRetry,
    retryDelay,
  })
  useEffect(() => {
    if (batch.data) {
      for (const [id, value] of Object.entries(batch.data)) {
        queryClient.setQueryData(key(id), value)
      }
    }
  }, [batch.data, queryClient])
  return { ready: sorted.length === 0 || batch.isFetched }
}

/** Os números de uma avaliação. Sem lista em volta, ele mesmo pergunta ao servidor. */
export const useReviewEngagement = (id: string, enabled = true) =>
  useQuery({
    queryKey: key(id),
    queryFn: async () => (await getEngagement([id]))[id]!,
    enabled,
    staleTime: 30_000,
    retry: shouldRetry,
    retryDelay,
  })

/** Curtir e descurtir: o coração e o número mudam na hora e voltam se o servidor recusar. */
export function useToggleLike(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: boolean) => (next ? likeReview(id) : unlikeReview(id)),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: key(id) })
      const previous = queryClient.getQueryData<Engagement>(key(id))
      if (previous) {
        queryClient.setQueryData<Engagement>(key(id), {
          ...previous,
          liked: next,
          likes: Math.max(0, previous.likes + (next ? 1 : -1)),
        })
      }
      return { previous }
    },
    onError: (_error, _next, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key(id), context.previous)
      }
    },
    onSuccess: (fresh) => queryClient.setQueryData(key(id), fresh),
  })
}

export const useComments = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: ['review-comments', id],
    queryFn: () => listComments(id),
    enabled,
    retry: shouldRetry,
    retryDelay,
  })

export function useAddComment(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: string) => addComment(id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['review-comments', id] })
      void queryClient.invalidateQueries({ queryKey: key(id) })
    },
  })
}

export function useDeleteComment(reviewId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteComment,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['review-comments', reviewId] })
      void queryClient.invalidateQueries({ queryKey: key(reviewId) })
    },
  })
}
