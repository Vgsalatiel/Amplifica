import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { idParamSchema } from '../../common/id-param.js';
import { UserThrottlerGuard } from '../reviews/user-throttler.guard.js';
import type { AuthUser } from '../users/user.types.js';
import {
  createCommentSchema,
  engagementQuerySchema,
  type CreateCommentDto,
  type EngagementQuery,
} from './engagement.schemas.js';
import {
  EngagementService,
  type CommentResponse,
  type Engagement,
} from './engagement.service.js';

const LIKE_LIMIT = { default: { limit: 60, ttl: 60_000 } };
const COMMENT_LIMIT = { default: { limit: 10, ttl: 60_000 } };

/** Curtidas e comentários nas avaliações. Ler vale para visitantes (login opcional); escrever exige login. */
@Controller()
export class EngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get('review-engagement')
  forReviews(
    @CurrentUser() viewer: AuthUser | null,
    @Query({ schema: engagementQuerySchema }) query: EngagementQuery,
  ): Promise<Record<string, Engagement>> {
    return this.engagement.forReviews(viewer, query.ids);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(LIKE_LIMIT)
  @Put('reviews/:id/like')
  like(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParamSchema }) id: string,
  ): Promise<Engagement> {
    return this.engagement.like(user, id);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(LIKE_LIMIT)
  @Delete('reviews/:id/like')
  unlike(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParamSchema }) id: string,
  ): Promise<Engagement> {
    return this.engagement.unlike(user, id);
  }

  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get('reviews/:id/comments')
  comments(
    @CurrentUser() viewer: AuthUser | null,
    @Param('id', { schema: idParamSchema }) id: string,
  ): Promise<CommentResponse[]> {
    return this.engagement.comments(viewer, id);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(COMMENT_LIMIT)
  @Post('reviews/:id/comments')
  addComment(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: createCommentSchema }) body: CreateCommentDto,
  ): Promise<CommentResponse> {
    return this.engagement.addComment(user, id, body);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(LIKE_LIMIT)
  @HttpCode(204)
  @Delete('review-comments/:id')
  deleteComment(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParamSchema }) id: string,
  ): Promise<void> {
    return this.engagement.deleteComment(user, id);
  }
}
