import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Authenticate, CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../reviews/user-throttler.guard.js';
import { ProfileAccessService } from '../profile-access/profile-access.service.js';
import type { AuthUser, PublicUserResponse } from '../users/user.types.js';
import { FeedService, type FeedResponse } from './feed.service.js';
import {
  FollowsService,
  type FollowCounts,
  type FollowRequest,
  type FollowState,
} from './follows.service.js';
import {
  feedQuerySchema,
  suggestionsQuerySchema,
  type FeedQuery,
  type SuggestionsQuery,
} from './social.schemas.js';
import { SuggestionsService, type Suggestion } from './suggestions.service.js';

const WRITE_LIMIT = { default: { limit: 30, ttl: 60_000 } };

/** Seguir e deixar de seguir uma pessoa. */
@Controller('users/:username/follow')
export class FollowController {
  constructor(private readonly follows: FollowsService) {}

  @Can.Anyone()
  @Get()
  state(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<FollowState> {
    return this.follows.state(user, username);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @Put()
  follow(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<FollowState> {
    return this.follows.follow(user, username);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @HttpCode(204)
  @Delete()
  unfollow(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<void> {
    return this.follows.unfollow(user, username);
  }
}

/** Os números são públicos; as listas de seguidores seguem a regra do perfil (privado: só aprovados). */
@Controller('users/:username')
export class FollowListsController {
  constructor(
    private readonly follows: FollowsService,
    private readonly access: ProfileAccessService,
  ) {}

  @Public()
  @Get('follows')
  counts(@Param('username') username: string): Promise<FollowCounts> {
    return this.follows.counts(username);
  }

  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get('followers')
  async followers(
    @CurrentUser() viewer: AuthUser | null,
    @Param('username') username: string,
  ): Promise<PublicUserResponse[]> {
    await this.access.assertCanView(viewer, username);
    return this.follows.followers(username);
  }

  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get('following')
  async following(
    @CurrentUser() viewer: AuthUser | null,
    @Param('username') username: string,
  ): Promise<PublicUserResponse[]> {
    await this.access.assertCanView(viewer, username);
    return this.follows.following(username);
  }
}

/** Pedidos para seguir o seu perfil privado: ver, aprovar e recusar. */
@Controller('follow-requests')
export class FollowRequestsController {
  constructor(private readonly follows: FollowsService) {}

  @Can.Anyone()
  @Get()
  list(@CurrentUser() user: AuthUser): Promise<FollowRequest[]> {
    return this.follows.requests(user);
  }

  @Can.Anyone()
  @Get('count')
  count(@CurrentUser() user: AuthUser): Promise<{ count: number }> {
    return this.follows.requestCount(user);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @HttpCode(204)
  @Put(':username')
  accept(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<void> {
    return this.follows.accept(user, username);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @HttpCode(204)
  @Delete(':username')
  decline(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<void> {
    return this.follows.decline(user, username);
  }
}

/** Tirar alguém dos seus seguidores. */
@Controller('followers')
export class FollowersController {
  constructor(private readonly follows: FollowsService) {}

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @HttpCode(204)
  @Delete(':username')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<void> {
    return this.follows.removeFollower(user, username);
  }
}

/** O feed de atividade de quem a pessoa segue. */
@Controller('feed')
export class FeedController {
  constructor(
    private readonly feed: FeedService,
    private readonly suggestions: SuggestionsService,
  ) {}

  /** Pessoas para seguir: gosto parecido, amigos em comum e, na falta disso, quem mais usa o site. */
  @Can.Anyone()
  @Get('suggestions')
  suggested(
    @CurrentUser() user: AuthUser,
    @Query({ schema: suggestionsQuerySchema }) query: SuggestionsQuery,
  ): Promise<Suggestion[]> {
    return this.suggestions.forUser(user, query.limit);
  }

  @Can.Anyone()
  @Get()
  mine(
    @CurrentUser() user: AuthUser,
    @Query({ schema: feedQuerySchema }) query: FeedQuery,
  ): Promise<FeedResponse> {
    return this.feed.forUser(user, query);
  }
}
