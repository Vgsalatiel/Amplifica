import { Link } from 'react-router'
import { useFollowRequestCount } from '../hooks/use-social'

/**
 * Aviso para quem tem perfil privado: "3 pedidos para seguir esperam resposta", com link para a lista.
 * Só pergunta ao servidor quando a pessoa tem perfil privado (`enabled`); sem pedidos, não aparece.
 */
export function FollowRequestsNotice({ enabled }: { enabled: boolean }) {
  const count = useFollowRequestCount(enabled)
  const total = count.data?.count ?? 0
  if (!enabled || total === 0) {
    return null
  }
  return (
    <Link
      to="/pedidos"
      className="inline-flex min-h-11 items-center gap-3 rounded-full bg-accent px-5 font-extrabold text-on-accent transition-colors hover:bg-accent-hover"
    >
      {total} {total === 1 ? 'pedido para seguir' : 'pedidos para seguir'}
      <span className="sr-only">: ver e responder</span>
    </Link>
  )
}
