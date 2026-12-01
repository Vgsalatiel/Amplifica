import { Injectable } from '@nestjs/common';
import type { NotificationType } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ImagesService } from '../images/images.service.js';
import { RelationshipsService } from '../relationships/relationships.service.js';
import {
  toPublicUser,
  type AuthUser,
  type PublicUserResponse,
} from '../users/user.types.js';

/** Quantos avisos a lista mostra: os mais recentes. */
const LIST_LIMIT = 50;

export interface NotificationResponse {
  id: string;
  type: NotificationType;
  /** Quando aconteceu (ISO). */
  at: string;
  /** Ainda não foi vista (a pessoa não abriu a lista depois dele). */
  unread: boolean;
  /** Quem provocou o aviso. */
  actor: PublicUserResponse;
  /** A avaliação, nos avisos de curtida e comentário. */
  review: { id: string; release: { slug: string; title: string } } | null;
}

/**
 * Os avisos da conta: pedido para seguir, novo seguidor e pedido aprovado. Existe no máximo um aviso
 * por pessoa, autor e tipo: seguir, deixar de seguir e seguir de novo renova o aviso em vez de
 * empilhar, e deixar de seguir (ou recusar) apaga os avisos que ficaram sem sentido.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImagesService,
    private readonly relationships: RelationshipsService,
  ) {}

  /**
   * Cria o aviso, ou o renova como não visto se já existia. Não avisa quem silenciou ou bloqueou o
   * autor (nem quem foi bloqueada por ele): o aviso simplesmente não existe. `reviewId` é o assunto
   * dos avisos de curtida e comentário.
   */
  async notify(
    userId: string,
    actorId: string,
    type: NotificationType,
    reviewId?: string,
  ): Promise<void> {
    if (userId === actorId) {
      return;
    }
    if ((await this.relationships.hiddenFor(userId)).has(actorId)) {
      return;
    }
    const now = new Date();
    const subject = reviewId ?? '';
    await this.prisma.notification.upsert({
      where: {
        userId_actorId_type_subject: { userId, actorId, type, subject },
      },
      create: {
        userId,
        actorId,
        type,
        subject,
        reviewId: reviewId ?? null,
        createdAt: now,
      },
      update: { createdAt: now, readAt: null },
    });
  }

  /** Apaga o aviso de uma curtida desfeita. */
  async clearReview(
    userId: string,
    actorId: string,
    type: NotificationType,
    reviewId: string,
  ): Promise<void> {
    await this.prisma.notification.deleteMany({
      where: { userId, actorId, type, subject: reviewId },
    });
  }

  /** Apaga os avisos de um vínculo desfeito (ou de um pedido recusado) entre as duas pessoas. */
  async clearFollow(followerId: string, followedId: string): Promise<void> {
    await this.prisma.notification.deleteMany({
      where: {
        OR: [
          {
            userId: followedId,
            actorId: followerId,
            type: { in: ['FOLLOW_REQUEST', 'NEW_FOLLOWER'] },
          },
          { userId: followerId, actorId: followedId, type: 'REQUEST_ACCEPTED' },
        ],
      },
    });
  }

  /** O pedido foi aprovado: some o aviso de pedido de quem aprovou, e quem pediu é avisada. */
  async requestAccepted(ownerId: string, requesterId: string): Promise<void> {
    await this.prisma.notification.deleteMany({
      where: { userId: ownerId, actorId: requesterId, type: 'FOLLOW_REQUEST' },
    });
    await this.notify(requesterId, ownerId, 'REQUEST_ACCEPTED');
  }

  /** Os avisos mais recentes primeiro. */
  async list(me: AuthUser): Promise<NotificationResponse[]> {
    // Quem você silenciou depois do aviso também some da lista.
    const hidden = [...(await this.relationships.hiddenFor(me.id))];
    const rows = await this.prisma.notification.findMany({
      where: { userId: me.id, actorId: { notIn: hidden } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: LIST_LIMIT,
      select: {
        id: true,
        type: true,
        createdAt: true,
        readAt: true,
        actor: true,
        review: {
          select: {
            id: true,
            release: { select: { slug: true, title: true } },
          },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      at: row.createdAt.toISOString(),
      unread: row.readAt === null,
      actor: toPublicUser(row.actor, (path) => this.images.toSet(path)),
      review: row.review,
    }));
  }

  async unreadCount(me: AuthUser): Promise<{ count: number }> {
    const hidden = [...(await this.relationships.hiddenFor(me.id))];
    return {
      count: await this.prisma.notification.count({
        where: { userId: me.id, readAt: null, actorId: { notIn: hidden } },
      }),
    };
  }

  /** Marca todos como vistos. */
  async markAllRead(me: AuthUser): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId: me.id, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
