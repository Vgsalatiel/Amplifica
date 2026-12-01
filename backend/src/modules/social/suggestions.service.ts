import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ImagesService } from '../images/images.service.js';
import {
  toPublicUser,
  type AuthUser,
  type PublicUserResponse,
} from '../users/user.types.js';
import { RelationshipsService } from '../relationships/relationships.service.js';
import { MAX_FOLLOWING } from './follows.service.js';
import { rankSuggestions } from './suggestions.rank.js';

/** Nota a partir da qual a pessoa "gosta" de uma banda (a mesma do cálculo de gosto em comum). */
const LIKE_FROM = 7;
/** Quantas pistas de cada tipo a consulta lê, para o custo não crescer com o site. */
const SCAN = 2000;

export interface Suggestion {
  user: PublicUserResponse;
  reason: {
    /** Bandas que vocês dois favoritaram ou avaliaram bem. */
    sharedArtists: string[];
    /** Pessoas que você segue e que seguem esta. */
    mutual: number;
    /** Sem pista de gosto: sugerida por estar ativa no site. */
    active: boolean;
  };
}

/**
 * "Pessoas para seguir": primeiro quem tem gosto parecido (bandas favoritas e bem avaliadas em comum)
 * e quem é seguido por quem você segue. Se faltar gente (conta nova, sem nada marcado), completa com
 * quem mais usa o site. Nunca sugere você mesmo, quem você já segue (ou pediu para seguir) nem perfis privados:
 * sugerir um perfil privado, com o gosto dele como motivo, mostraria o que ele escondeu.
 */
@Injectable()
export class SuggestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImagesService,
    private readonly relationships: RelationshipsService,
  ) {}

  async forUser(me: AuthUser, limit: number): Promise<Suggestion[]> {
    // Quem já segue e quem já pediu para seguir não é sugerido de novo.
    const follows = await this.prisma.follow.findMany({
      where: { followerId: me.id },
      select: { followedId: true, status: true },
      take: MAX_FOLLOWING,
    });
    const followingIds = follows
      .filter((follow) => follow.status === 'ACCEPTED')
      .map((follow) => follow.followedId);
    const hidden = await this.relationships.hiddenFor(me.id);
    const exclude = new Set([me.id, ...follows.map((follow) => follow.followedId), ...hidden]);

    // O gosto de quem pede: bandas favoritas e bandas que ela avaliou bem.
    const [myFavorites, myReviews] = await Promise.all([
      this.prisma.artistFavorite.findMany({
        where: { userId: me.id },
        select: { artistId: true },
      }),
      this.prisma.review.findMany({
        where: { userId: me.id, rating: { gte: LIKE_FROM } },
        select: {
          release: {
            select: {
              artists: { where: { role: 'PRIMARY' }, select: { artistId: true } },
            },
          },
        },
        take: 500,
      }),
    ]);
    const taste = new Set<string>([
      ...myFavorites.map((favorite) => favorite.artistId),
      ...myReviews.flatMap((review) => review.release.artists.map((entry) => entry.artistId)),
    ]);
    const tasteIds = [...taste];

    const [favoriteHits, likedHits, mutualHits] = await Promise.all([
      tasteIds.length === 0
        ? []
        : this.prisma.artistFavorite.findMany({
            where: {
              artistId: { in: tasteIds },
              userId: { notIn: [...exclude] },
              user: { isPrivate: false },
            },
            select: { userId: true, artist: { select: { name: true } } },
            take: SCAN,
          }),
      tasteIds.length === 0
        ? []
        : this.prisma.review.findMany({
            where: {
              rating: { gte: LIKE_FROM },
              userId: { notIn: [...exclude] },
              user: { isPrivate: false },
              release: {
                artists: { some: { role: 'PRIMARY', artistId: { in: tasteIds } } },
              },
            },
            select: {
              userId: true,
              release: {
                select: {
                  artists: {
                    where: { role: 'PRIMARY', artistId: { in: tasteIds } },
                    select: { artist: { select: { name: true } } },
                  },
                },
              },
            },
            take: SCAN,
          }),
      followingIds.length === 0
        ? []
        : this.prisma.follow.findMany({
            where: {
              followerId: { in: followingIds },
              followedId: { notIn: [...exclude] },
              status: 'ACCEPTED',
              followed: { isPrivate: false },
            },
            select: { followedId: true },
            take: SCAN,
          }),
    ]);

    const ranked = rankSuggestions(
      {
        favorites: favoriteHits.map((hit) => ({ userId: hit.userId, artistName: hit.artist.name })),
        liked: likedHits.flatMap((hit) =>
          hit.release.artists.map((entry) => ({ userId: hit.userId, artistName: entry.artist.name })),
        ),
        mutual: mutualHits.map((hit) => ({ userId: hit.followedId })),
      },
      exclude,
      limit,
    );

    // Completa com quem mais usa o site, sem repetir ninguém.
    const taken = new Set([...exclude, ...ranked.map((entry) => entry.userId)]);
    const missing = limit - ranked.length;
    const filler =
      missing > 0
        ? await this.prisma.user.findMany({
            where: {
              id: { notIn: [...taken] },
              isPrivate: false,
              OR: [{ reviews: { some: {} } }, { favoriteArtists: { some: {} } }],
            },
            orderBy: [
              { reviews: { _count: 'desc' } },
              { favoriteArtists: { _count: 'desc' } },
              { createdAt: 'desc' },
              { id: 'asc' },
            ],
            take: missing,
          })
        : [];

    const people = await this.prisma.user.findMany({
      where: { id: { in: ranked.map((entry) => entry.userId) } },
    });
    const byId = new Map(people.map((person) => [person.id, person]));
    const toImageSet = (path: string | null) => this.images.toSet(path);

    return [
      ...ranked.flatMap((entry): Suggestion[] => {
        const person = byId.get(entry.userId);
        return person
          ? [
              {
                user: toPublicUser(person, toImageSet),
                reason: { sharedArtists: entry.artists, mutual: entry.mutual, active: false },
              },
            ]
          : [];
      }),
      ...filler.map(
        (person): Suggestion => ({
          user: toPublicUser(person, toImageSet),
          reason: { sharedArtists: [], mutual: 0, active: true },
        }),
      ),
    ];
  }
}
