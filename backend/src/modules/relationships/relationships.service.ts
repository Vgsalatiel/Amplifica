import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/api-error.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ImagesService } from '../images/images.service.js';
import {
  toPublicUser,
  type AuthUser,
  type PublicUserResponse,
} from '../users/user.types.js';

export interface RelationshipState {
  /** Você bloqueou esta pessoa. */
  blocked: boolean;
  /** Você silenciou esta pessoa. */
  muted: boolean;
}

export interface RelationshipLists {
  blocked: PublicUserResponse[];
  muted: PublicUserResponse[];
}

const LIST_LIMIT = 200;

const USER_NOT_FOUND = apiError(
  'user_not_found',
  'Não existe um perfil com esse nome.',
);

/**
 * Bloquear e silenciar pessoas.
 *
 * Bloquear: some para a outra pessoa (ela não segue, não vê o perfil, não curte nem comenta), os
 * vínculos de seguir são desfeitos nos dois sentidos e a outra pessoa não é avisada. Quem foi
 * bloqueada recebe "não existe" onde antes veria o perfil, para não saber que foi bloqueada.
 *
 * Silenciar: esconde a pessoa do feed, dos avisos, das sugestões e dos comentários de quem silencia.
 * Nada muda para a outra pessoa.
 */
@Injectable()
export class RelationshipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImagesService,
  ) {}

  private async findUser(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!user) {
      throw new NotFoundException(USER_NOT_FOUND);
    }
    return user;
  }

  /** Quem `viewerId` não deve ver: as que bloqueou, as que o bloquearam e as que silenciou. */
  async hiddenFor(viewerId: string): Promise<Set<string>> {
    const [blocks, mutes] = await Promise.all([
      this.prisma.block.findMany({
        where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.mute.findMany({
        where: { muterId: viewerId },
        select: { mutedId: true },
      }),
    ]);
    const hidden = new Set<string>();
    for (const block of blocks) {
      hidden.add(block.blockerId === viewerId ? block.blockedId : block.blockerId);
    }
    for (const mute of mutes) {
      hidden.add(mute.mutedId);
    }
    return hidden;
  }

  /** Há um bloqueio entre as duas pessoas, em qualquer sentido? */
  async isBlockedEitherWay(a: string, b: string): Promise<boolean> {
    const found = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
      select: { blockerId: true },
    });
    return found !== null;
  }

  /** `other` bloqueou `viewerId`? Usado para fazer `other` parecer inexistente. */
  async hasBlocked(other: string, viewerId: string): Promise<boolean> {
    const found = await this.prisma.block.findUnique({
      where: { blockerId_blockedId: { blockerId: other, blockedId: viewerId } },
      select: { blockerId: true },
    });
    return found !== null;
  }

  async state(me: AuthUser, username: string): Promise<RelationshipState> {
    const target = await this.findUser(username);
    const [block, mute] = await Promise.all([
      this.prisma.block.findUnique({
        where: {
          blockerId_blockedId: { blockerId: me.id, blockedId: target.id },
        },
        select: { blockerId: true },
      }),
      this.prisma.mute.findUnique({
        where: { muterId_mutedId: { muterId: me.id, mutedId: target.id } },
        select: { muterId: true },
      }),
    ]);
    return { blocked: block !== null, muted: mute !== null };
  }

  private async target(me: AuthUser, username: string, action: string) {
    const target = await this.findUser(username);
    if (target.id === me.id) {
      throw new BadRequestException(
        apiError('cannot_target_self', `Você não pode ${action} a si mesmo.`),
      );
    }
    return target;
  }

  /** Bloqueia, desfaz os vínculos de seguir nos dois sentidos e apaga os avisos entre as duas pessoas. */
  async block(me: AuthUser, username: string): Promise<RelationshipState> {
    const target = await this.target(me, username, 'bloquear');
    await this.prisma.$transaction([
      this.prisma.block.createMany({
        data: [{ blockerId: me.id, blockedId: target.id }],
        skipDuplicates: true,
      }),
      this.prisma.follow.deleteMany({
        where: {
          OR: [
            { followerId: me.id, followedId: target.id },
            { followerId: target.id, followedId: me.id },
          ],
        },
      }),
      this.prisma.notification.deleteMany({
        where: {
          OR: [
            { userId: me.id, actorId: target.id },
            { userId: target.id, actorId: me.id },
          ],
        },
      }),
    ]);
    return this.state(me, username);
  }

  async unblock(me: AuthUser, username: string): Promise<RelationshipState> {
    const target = await this.findUser(username);
    await this.prisma.block.deleteMany({
      where: { blockerId: me.id, blockedId: target.id },
    });
    return this.state(me, username);
  }

  async mute(me: AuthUser, username: string): Promise<RelationshipState> {
    const target = await this.target(me, username, 'silenciar');
    await this.prisma.mute.createMany({
      data: [{ muterId: me.id, mutedId: target.id }],
      skipDuplicates: true,
    });
    return this.state(me, username);
  }

  async unmute(me: AuthUser, username: string): Promise<RelationshipState> {
    const target = await this.findUser(username);
    await this.prisma.mute.deleteMany({
      where: { muterId: me.id, mutedId: target.id },
    });
    return this.state(me, username);
  }

  /** Quem você bloqueou e quem você silenciou, para a tela da conta. */
  async lists(me: AuthUser): Promise<RelationshipLists> {
    const [blocks, mutes] = await Promise.all([
      this.prisma.block.findMany({
        where: { blockerId: me.id },
        orderBy: { createdAt: 'desc' },
        take: LIST_LIMIT,
        select: { blocked: true },
      }),
      this.prisma.mute.findMany({
        where: { muterId: me.id },
        orderBy: { createdAt: 'desc' },
        take: LIST_LIMIT,
        select: { muted: true },
      }),
    ]);
    const toImageSet = (path: string | null) => this.images.toSet(path);
    return {
      blocked: blocks.map((row) => toPublicUser(row.blocked, toImageSet)),
      muted: mutes.map((row) => toPublicUser(row.muted, toImageSet)),
    };
  }
}
