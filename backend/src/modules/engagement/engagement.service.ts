import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/api-error.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ImagesService } from '../images/images.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RelationshipsService } from '../relationships/relationships.service.js';
import {
  toPublicUser,
  type AuthUser,
  type PublicUserResponse,
} from '../users/user.types.js';
import type { CreateCommentDto } from './engagement.schemas.js';

/** Quantos comentários a lista de uma avaliação traz. */
const COMMENT_LIMIT = 100;

export interface Engagement {
  likes: number;
  comments: number;
  /** Quem está logado curtiu? Sempre falso para visitantes. */
  liked: boolean;
}

export interface CommentResponse {
  id: string;
  body: string;
  /** Quando foi escrito (ISO). */
  at: string;
  author: PublicUserResponse;
  /** Quem escreveu, a dona da avaliação e a moderação podem apagar. */
  canDelete: boolean;
}

const REVIEW_NOT_FOUND = apiError(
  'review_not_found',
  'Essa avaliação não existe.',
);

/**
 * Curtidas e comentários nas avaliações de discos. Bloqueios valem aqui: quem foi bloqueada pela dona
 * da avaliação recebe "não existe", e os comentários de quem você bloqueou ou silenciou não aparecem
 * para você (nem entram na contagem que você vê).
 */
@Injectable()
export class EngagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImagesService,
    private readonly notifications: NotificationsService,
    private readonly relationships: RelationshipsService,
  ) {}

  /** A avaliação e a dona dela; 404 se não existe ou se a dona bloqueou quem pergunta. */
  private async findReview(reviewId: string, viewer: AuthUser | null) {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true },
    });
    if (
      !review ||
      (viewer && (await this.relationships.hasBlocked(review.userId, viewer.id)))
    ) {
      throw new NotFoundException(REVIEW_NOT_FOUND);
    }
    return review;
  }

  /** Curtidas e comentários de várias avaliações de uma vez, para a tela mostrar tudo com uma consulta. */
  async forReviews(
    viewer: AuthUser | null,
    ids: string[],
  ): Promise<Record<string, Engagement>> {
    const hidden = viewer ? [...(await this.relationships.hiddenFor(viewer.id))] : [];
    const [likes, comments, mine] = await Promise.all([
      this.prisma.reviewLike.groupBy({
        by: ['reviewId'],
        where: { reviewId: { in: ids }, userId: { notIn: hidden } },
        _count: { _all: true },
      }),
      this.prisma.reviewComment.groupBy({
        by: ['reviewId'],
        where: { reviewId: { in: ids }, userId: { notIn: hidden } },
        _count: { _all: true },
      }),
      viewer
        ? this.prisma.reviewLike.findMany({
            where: { userId: viewer.id, reviewId: { in: ids } },
            select: { reviewId: true },
          })
        : [],
    ]);
    const likeCount = new Map(likes.map((row) => [row.reviewId, row._count._all]));
    const commentCount = new Map(comments.map((row) => [row.reviewId, row._count._all]));
    const liked = new Set(mine.map((row) => row.reviewId));
    return Object.fromEntries(
      ids.map((id) => [
        id,
        {
          likes: likeCount.get(id) ?? 0,
          comments: commentCount.get(id) ?? 0,
          liked: liked.has(id),
        },
      ]),
    );
  }

  private async one(viewer: AuthUser | null, reviewId: string): Promise<Engagement> {
    return (await this.forReviews(viewer, [reviewId]))[reviewId]!;
  }

  /** Curte. Repetir não faz mal, e só a primeira vez avisa a dona da avaliação. */
  async like(me: AuthUser, reviewId: string): Promise<Engagement> {
    const review = await this.findReview(reviewId, me);
    const created = await this.prisma.reviewLike.createMany({
      data: [{ userId: me.id, reviewId }],
      skipDuplicates: true,
    });
    if (created.count > 0) {
      await this.notifications.notify(review.userId, me.id, 'REVIEW_LIKE', reviewId);
    }
    return this.one(me, reviewId);
  }

  async unlike(me: AuthUser, reviewId: string): Promise<Engagement> {
    const review = await this.findReview(reviewId, me);
    await this.prisma.reviewLike.deleteMany({
      where: { userId: me.id, reviewId },
    });
    await this.notifications.clearReview(review.userId, me.id, 'REVIEW_LIKE', reviewId);
    return this.one(me, reviewId);
  }

  async comments(
    viewer: AuthUser | null,
    reviewId: string,
  ): Promise<CommentResponse[]> {
    const review = await this.findReview(reviewId, viewer);
    const hidden = viewer ? [...(await this.relationships.hiddenFor(viewer.id))] : [];
    const rows = await this.prisma.reviewComment.findMany({
      where: { reviewId, userId: { notIn: hidden } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: COMMENT_LIMIT,
      include: { user: true },
    });
    const moderates = viewer?.role === 'ADMIN' || viewer?.role === 'MODERATOR';
    const toImageSet = (path: string | null) => this.images.toSet(path);
    return rows.map((row) => ({
      id: row.id,
      body: row.body,
      at: row.createdAt.toISOString(),
      author: toPublicUser(row.user, toImageSet),
      canDelete:
        viewer !== null &&
        (moderates || row.userId === viewer.id || review.userId === viewer.id),
    }));
  }

  async addComment(
    me: AuthUser,
    reviewId: string,
    dto: CreateCommentDto,
  ): Promise<CommentResponse> {
    const review = await this.findReview(reviewId, me);
    const row = await this.prisma.reviewComment.create({
      data: { reviewId, userId: me.id, body: dto.body },
      include: { user: true },
    });
    await this.notifications.notify(review.userId, me.id, 'REVIEW_COMMENT', reviewId);
    return {
      id: row.id,
      body: row.body,
      at: row.createdAt.toISOString(),
      author: toPublicUser(row.user, (path) => this.images.toSet(path)),
      canDelete: true,
    };
  }

  /** Apaga o comentário: quem escreveu, a dona da avaliação ou a moderação. */
  async deleteComment(me: AuthUser, commentId: string): Promise<void> {
    const comment = await this.prisma.reviewComment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true, review: { select: { userId: true } } },
    });
    if (!comment) {
      throw new NotFoundException(
        apiError('comment_not_found', 'Esse comentário não existe.'),
      );
    }
    const allowed =
      comment.userId === me.id ||
      comment.review.userId === me.id ||
      me.role === 'ADMIN' ||
      me.role === 'MODERATOR';
    if (!allowed) {
      throw new ForbiddenException(
        apiError('forbidden', 'Você não pode apagar esse comentário.'),
      );
    }
    await this.prisma.reviewComment.delete({ where: { id: commentId } });
  }
}
