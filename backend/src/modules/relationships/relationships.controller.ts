import { Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../reviews/user-throttler.guard.js';
import type { AuthUser } from '../users/user.types.js';
import {
  RelationshipsService,
  type RelationshipLists,
  type RelationshipState,
} from './relationships.service.js';

const WRITE_LIMIT = { default: { limit: 30, ttl: 60_000 } };

/** Bloquear e silenciar uma pessoa, e ver como você a trata. */
@Controller('users/:username')
export class UserRelationshipController {
  constructor(private readonly relationships: RelationshipsService) {}

  @Can.Anyone()
  @Get('relationship')
  state(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<RelationshipState> {
    return this.relationships.state(user, username);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @Put('block')
  block(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<RelationshipState> {
    return this.relationships.block(user, username);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @Delete('block')
  unblock(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<RelationshipState> {
    return this.relationships.unblock(user, username);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @Put('mute')
  mute(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<RelationshipState> {
    return this.relationships.mute(user, username);
  }

  @Can.Anyone()
  @UseGuards(UserThrottlerGuard)
  @Throttle(WRITE_LIMIT)
  @Delete('mute')
  unmute(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<RelationshipState> {
    return this.relationships.unmute(user, username);
  }
}

/** A lista de quem você bloqueou e silenciou. */
@Controller('relationships')
export class RelationshipListsController {
  constructor(private readonly relationships: RelationshipsService) {}

  @Can.Anyone()
  @Get()
  lists(@CurrentUser() user: AuthUser): Promise<RelationshipLists> {
    return this.relationships.lists(user);
  }
}
