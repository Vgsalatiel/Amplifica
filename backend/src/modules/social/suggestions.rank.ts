/**
 * Pontua pessoas para sugerir "quem seguir". Cada pista vale pontos:
 * - favoritou uma banda que você também favoritou ou avaliou bem: 3 por banda;
 * - avaliou bem (7 ou mais) uma banda de que você gosta: 2 por banda;
 * - é seguida por alguém que você segue: 2 por pessoa em comum (no máximo 5).
 * A função é pura (só recebe as pistas), para testar a pontuação sem banco.
 */
export interface SuggestionHits {
  /** Pessoas que favoritaram uma banda do seu gosto. */
  favorites: Array<{ userId: string; artistName: string }>;
  /** Pessoas que avaliaram bem uma banda do seu gosto. */
  liked: Array<{ userId: string; artistName: string }>;
  /** Uma entrada para cada pessoa que você segue e que segue `userId`. */
  mutual: Array<{ userId: string }>;
}

export interface RankedSuggestion {
  userId: string;
  score: number;
  /** Até 3 bandas em comum, para dizer o porquê da sugestão. */
  artists: string[];
  mutual: number;
}

const FAVORITE_POINTS = 3;
const LIKED_POINTS = 2;
const MUTUAL_POINTS = 2;
const MUTUAL_CAP = 5;
const SHOWN_ARTISTS = 3;

export function rankSuggestions(
  hits: SuggestionHits,
  exclude: ReadonlySet<string>,
  limit: number,
): RankedSuggestion[] {
  interface Entry {
    favoriteArtists: Set<string>;
    likedArtists: Set<string>;
    mutual: number;
  }
  const entries = new Map<string, Entry>();
  const entry = (userId: string): Entry => {
    let found = entries.get(userId);
    if (!found) {
      found = { favoriteArtists: new Set(), likedArtists: new Set(), mutual: 0 };
      entries.set(userId, found);
    }
    return found;
  };

  for (const hit of hits.favorites) {
    if (!exclude.has(hit.userId)) entry(hit.userId).favoriteArtists.add(hit.artistName);
  }
  for (const hit of hits.liked) {
    if (!exclude.has(hit.userId)) entry(hit.userId).likedArtists.add(hit.artistName);
  }
  for (const hit of hits.mutual) {
    if (!exclude.has(hit.userId)) entry(hit.userId).mutual += 1;
  }

  return [...entries.entries()]
    .map(([userId, found]): RankedSuggestion => {
      // Banda favoritada e bem avaliada pela mesma pessoa conta uma vez só (como favorita).
      const likedOnly = [...found.likedArtists].filter((name) => !found.favoriteArtists.has(name));
      const score =
        found.favoriteArtists.size * FAVORITE_POINTS +
        likedOnly.length * LIKED_POINTS +
        Math.min(found.mutual, MUTUAL_CAP) * MUTUAL_POINTS;
      return {
        userId,
        score,
        artists: [...found.favoriteArtists, ...likedOnly].slice(0, SHOWN_ARTISTS),
        mutual: found.mutual,
      };
    })
    .filter((suggestion) => suggestion.score > 0)
    .sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId))
    .slice(0, limit);
}
