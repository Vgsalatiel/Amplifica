import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { retryDelay, shouldRetry } from '../../../lib/retry'
import { getUnreadCount, listNotifications, markNotificationsRead } from '../api/notifications-api'

/** Quantos avisos novos há: o número do menu. Reconsulta a cada minuto enquanto a aba está aberta. */
export const useUnreadCount = (enabled: boolean) =>
  useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: getUnreadCount,
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: shouldRetry,
    retryDelay,
  })

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: listNotifications,
    // Sempre a lista fresca ao abrir a página.
    staleTime: 0,
    retry: shouldRetry,
    retryDelay,
  })

/** Marca tudo como visto. Só o contador se refaz: a lista na tela mantém o destaque dos que eram novos. */
export function useMarkRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: () => {
      queryClient.setQueryData(['notifications', 'unread'], { count: 0 })
    },
  })
}
