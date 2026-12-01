import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/api-error.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ImagesService } from '../images/images.service.js';
import { RelationshipsService } from '../relationships/relationships.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import {
  toPublicUser,
  type AuthUser,
  type PublicUserResponse,
} from '../users/user.types.js';

/** Teto de pessoas seguidas: o feed lê atividade de todas elas, e o limite evita abuso. */
export const MAX_FOLLOWING = 1000;
/** Quantas pessoas as listas de seguidores e de seguindo mostram. */
const LIST_LIMIT = 100;

export interface FollowState {
  /** Segue de fato (e, em perfil privado, já foi aprovado). */
  following: boolean;
  /** Pediu para seguir um perfil privado e espera a resposta. */
  requested: boolean;
}

/** Um pedido para seguir, esperando a resposta de quem tem o perfil privado. */
export interface FollowRequest {
  user: PublicUserResponse;
  /** Quando a pessoa pediu (ISO). */
  at: string;
}

export interface FollowCounts {
  followers: number;
  following: number;
}

const USER_NOT_FOUND = apiError(
  'user_not_found',
  'Não existe um perfil com esse nome.',
);

@Injectable()
export class FollowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImagesService,
    private readonly notifications: NotificationsService,
    private readonly relationships: RelationshipsService,
  ) {}

  private async findUser(username: string) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) {
      throw new NotFoundException(USER_NOT_FOUND);
    }
    return user;
  }

  /** Quem está logado segue esta pessoa? */
  async state(me: AuthUser, username: string): Promise<FollowState> {
    const target = await this.findUser(username);
    const found = await this.prisma.follow.findUnique({
      where: {
        followerId_followedId: { followerId: me.id, followedId: target.id },
      },
      select: { status: true },
    });
    return {
      following: found?.status === 'ACCEPTED',
      requested: found?.status === 'PENDING',
    };
  }

  /**
   * Passa a seguir. Repetir não faz mal. Ninguém segue a si mesmo. Em perfil privado vira um pedido
   * (`requested`), e só a pessoa dona do perfil o aprova.
   */
  async follow(me: AuthUser, username: string): Promise<FollowState> {
    const target = await this.findUser(username);
    if (target.id === me.id) {
      throw new BadRequestException(
        apiError('cannot_follow_self', 'Você não pode seguir a si mesmo.'),
      );
    }
    // Quem foi bloqueada não acha a pessoa; quem bloqueou precisa desbloquear antes.
    if (await this.relationships.hasBlocked(target.id, me.id)) {
      throw new NotFoundException(USER_NOT_FOUND);
    }
    if (await this.relationships.hasBlocked(me.id, target.id)) {
      throw new ConflictException(
        apiError(
          'user_blocked',
          'Você bloqueou esta pessoa. Desbloqueie para seguir.',
        ),
      );
    }
    const already = await this.prisma.follow.findUnique({
      where: {
        followerId_followedId: { followerId: me.id, followedId: target.id },
      },
      select: { status: true },
    });
    if (already) {
      return {
        following: already.status === 'ACCEPTED',
        requested: already.status === 'PENDING',
      };
    }
    const total = await this.prisma.follow.count({
      where: { followerId: me.id },
    });
    if (total >= MAX_FOLLOWING) {
      throw new ConflictException(
        apiError(
          'following_limit',
          `Você chegou ao limite de ${MAX_FOLLOWING} pessoas seguidas. Deixe de seguir alguém para seguir outra pessoa.`,
        ),
      );
    }
    await this.prisma.follow.createMany({
      data: [
        {
          followerId: me.id,
          followedId: target.id,
          status: target.isPrivate ? 'PENDING' : 'ACCEPTED',
        },
      ],
      skipDuplicates: true,
    });
    await this.notifications.notify(
      target.id,
      me.id,
      target.isPrivate ? 'FOLLOW_REQUEST' : 'NEW_FOLLOWER',
    );
    return { following: !target.isPrivate, requested: target.isPrivate };
  }

  /** Deixa de seguir, ou cancela o pedido que esperava resposta. Se não havia nada, não faz nada. */
  async unfollow(me: AuthUser, username: string): Promise<void> {
    const target = await this.findUser(username);
    await this.prisma.follow.deleteMany({
      where: { followerId: me.id, followedId: target.id },
    });
    await this.notifications.clearFollow(me.id, target.id);
  }

  /** Quantos seguem e quantos esta pessoa segue. Público, como o perfil. */
  async counts(username: string): Promise<FollowCounts> {
    const target = await this.findUser(username);
    const [followers, following] = await Promise.all([
      this.prisma.follow.count({
        where: { followedId: target.id, status: 'ACCEPTED' },
      }),
      this.prisma.follow.count({
        where: { followerId: target.id, status: 'ACCEPTED' },
      }),
    ]);
    return { followers, following };
  }

  /** Quem segue esta pessoa, do mais recente ao mais antigo. */
  async followers(username: string): Promise<PublicUserResponse[]> {
    const target = await this.findUser(username);
    const rows = await this.prisma.follow.findMany({
      where: { followedId: target.id, status: 'ACCEPTED' },
      orderBy: [{ createdAt: 'desc' }, { followerId: 'asc' }],
      take: LIST_LIMIT,
      select: { follower: true },
    });
    return rows.map(({ follower }) =>
      toPublicUser(follower, (path) => this.images.toSet(path)),
    );
  }

  /** Quem esta pessoa segue, do mais recente ao mais antigo. */
  async following(username: string): Promise<PublicUserResponse[]> {
    const target = await this.findUser(username);
    const rows = await this.prisma.follow.findMany({
      where: { followerId: target.id, status: 'ACCEPTED' },
      orderBy: [{ createdAt: 'desc' }, { followedId: 'asc' }],
      take: LIST_LIMIT,
      select: { followed: true },
    });
    return rows.map(({ followed }) =>
      toPublicUser(followed, (path) => this.images.toSet(path)),
    );
  }

  /** Pedidos esperando a resposta de quem está logado, do mais recente ao mais antigo. */
  async requests(me: AuthUser): Promise<FollowRequest[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followedId: me.id, status: 'PENDING' },
      orderBy: [{ createdAt: 'desc' }, { followerId: 'asc' }],
      take: LIST_LIMIT,
      select: { createdAt: true, follower: true },
    });
    return rows.map((row) => ({
      user: toPublicUser(row.follower, (path) => this.images.toSet(path)),
      at: row.createdAt.toISOString(),
    }));
  }

  /** Quantos pedidos esperam resposta: vira o número no menu. */
  async requestCount(me: AuthUser): Promise<{ count: number }> {
    return {
      count: await this.prisma.follow.count({
        where: { followedId: me.id, status: 'PENDING' },
      }),
    };
  }

  /** Aprova o pedido de `username`: a pessoa passa a seguir quem está logado. */
  async accept(me: AuthUser, username: string): Promise<void> {
    const requester = await this.findUser(username);
    const result = await this.prisma.follow.updateMany({
      where: {
        followerId: requester.id,
        followedId: me.id,
        status: 'PENDING',
      },
      data: { status: 'ACCEPTED' },
    });
    if (result.count > 0) {
      await this.notifications.requestAccepted(me.id, requester.id);
    }
    if (result.count === 0) {
      const already = await this.prisma.follow.findFirst({
        where: { followerId: requester.id, followedId: me.id },
        select: { followerId: true },
      });
      // Aprovar duas vezes não faz mal; só falha se nunca houve pedido.
      if (!already) {
        throw new NotFoundException(
          apiError('request_not_found', 'Não há pedido dessa pessoa.'),
        );
      }
    }
  }

  /** Recusa o pedido de `username`. */
  async decline(me: AuthUser, username: string): Promise<void> {
    await this.removeFollower(me, username);
  }

  /** Tira `username` dos seus seguidores (ou recusa o pedido dela). A pessoa não é avisada. */
  async removeFollower(me: AuthUser, username: string): Promise<void> {
    const requester = await this.findUser(username);
    await this.prisma.follow.deleteMany({
      where: { followerId: requester.id, followedId: me.id },
    });
    await this.notifications.clearFollow(requester.id, me.id);
  }
}
