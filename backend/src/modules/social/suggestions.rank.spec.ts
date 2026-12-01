import { rankSuggestions } from './suggestions.rank.js';

const none = new Set<string>();

describe('rankSuggestions', () => {
  it('quem favoritou mais bandas em comum vem primeiro, e as bandas explicam o porquê', () => {
    const ranked = rankSuggestions(
      {
        favorites: [
          { userId: 'a', artistName: 'Fresno' },
          { userId: 'a', artistName: 'Pitty' },
          { userId: 'b', artistName: 'Fresno' },
        ],
        liked: [],
        mutual: [],
      },
      none,
      10,
    );
    expect(ranked.map((entry) => [entry.userId, entry.score])).toEqual([['a', 6], ['b', 3]]);
    expect(ranked[0]!.artists).toEqual(['Fresno', 'Pitty']);
  });

  it('banda favoritada e bem avaliada pela mesma pessoa conta uma vez só, como favorita', () => {
    const [entry] = rankSuggestions(
      {
        favorites: [{ userId: 'a', artistName: 'Fresno' }],
        liked: [{ userId: 'a', artistName: 'Fresno' }, { userId: 'a', artistName: 'Pitty' }],
        mutual: [],
      },
      none,
      10,
    );
    expect(entry).toMatchObject({ score: 3 + 2, artists: ['Fresno', 'Pitty'] });
  });

  it('seguidores em comum valem pontos, com teto', () => {
    const mutual = Array.from({ length: 9 }, () => ({ userId: 'a' }));
    const [entry] = rankSuggestions({ favorites: [], liked: [], mutual }, none, 10);
    expect(entry).toMatchObject({ score: 5 * 2, mutual: 9 });
  });

  it('nunca sugere quem está excluído (você mesmo e quem você já segue)', () => {
    const ranked = rankSuggestions(
      { favorites: [{ userId: 'eu', artistName: 'X' }, { userId: 'seguido', artistName: 'X' }, { userId: 'novo', artistName: 'X' }], liked: [], mutual: [{ userId: 'seguido' }] },
      new Set(['eu', 'seguido']),
      10,
    );
    expect(ranked.map((entry) => entry.userId)).toEqual(['novo']);
  });

  it('mostra no máximo 3 bandas, corta no limite e desempata por id', () => {
    const favorites = ['A', 'B', 'C', 'D'].map((artistName) => ({ userId: 'a', artistName }));
    const ranked = rankSuggestions(
      { favorites: [...favorites, { userId: 'c', artistName: 'A' }, { userId: 'b', artistName: 'A' }], liked: [], mutual: [] },
      none,
      2,
    );
    expect(ranked).toHaveLength(2);
    expect(ranked[0]!.artists).toHaveLength(3);
    expect(ranked[1]!.userId).toBe('b');
  });

  it('sem pistas, não sugere ninguém', () => {
    expect(rankSuggestions({ favorites: [], liked: [], mutual: [] }, none, 5)).toEqual([]);
  });
});
