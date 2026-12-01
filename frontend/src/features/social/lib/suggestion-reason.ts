import type { Suggestion } from '../api/social-api'

/** "Fresno, Pitty e Sepultura": lista em português, com "e" antes do último. */
function listNames(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? ''
  }
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`
}

/** O porquê da sugestão, em uma frase curta. */
export function suggestionReason({ reason }: Suggestion): string {
  if (reason.sharedArtists.length > 0) {
    return `Também curte ${listNames(reason.sharedArtists)}`
  }
  if (reason.mutual > 0) {
    return reason.mutual === 1 ? 'Seguida por 1 pessoa que você segue' : `Seguida por ${reason.mutual} pessoas que você segue`
  }
  return 'Ativa no Amplifica'
}
