import { Link } from 'react-router'
import { useFollowCounts } from '../hooks/use-social'

/** "12 seguidores, 8 seguindo", com links para as listas (`linked`). Não aparece se a contagem não carregar. */
export function FollowCounts({ username, linked = true }: { username: string; linked?: boolean }) {
  const counts = useFollowCounts(username)
  if (!counts.data) {
    return null
  }
  const { followers, following } = counts.data
  const link = 'underline underline-offset-4 hover:text-accent'
  const followersText = `${followers} ${followers === 1 ? 'seguidor' : 'seguidores'}`
  // Em perfil privado, quem não foi aprovado vê os números, mas as listas não abrem.
  if (!linked) {
    return (
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted">
        <span>{followersText}</span>
        <span>{following} seguindo</span>
      </p>
    )
  }
  return (
    <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted">
      <Link to={`/u/${username}/seguidores`} className={link}>
        {followersText}
      </Link>
      <Link to={`/u/${username}/seguindo`} className={link}>
        {following} seguindo
      </Link>
    </p>
  )
}
