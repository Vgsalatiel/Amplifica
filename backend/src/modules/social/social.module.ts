import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ArtistsModule } from '../artists/artists.module.js';
import { UserThrottlerGuard } from '../reviews/user-throttler.guard.js';
import { RelationshipsModule } from '../relationships/relationships.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { FeedService } from './feed.service.js';
import { FollowsService } from './follows.service.js';
import { SuggestionsService } from './suggestions.service.js';
import {
  FeedController,
  FollowController,
  FollowListsController,
  FollowRequestsController,
  FollowersController,
} from './social.controller.js';
import { ProfileAccessModule } from '../profile-access/profile-access.module.js';

@Module({
  imports: [
    NotificationsModule,
    RelationshipsModule,
    ProfileAccessModule,
    ArtistsModule,
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 30 }],
      skipIf: () => process.env['NODE_ENV'] === 'test',
    }),
  ],
  controllers: [
    FollowController,
    FollowListsController,
    FollowRequestsController,
    FollowersController,
    FeedController,
  ],
  providers: [FollowsService, FeedService, SuggestionsService, UserThrottlerGuard],
})
export class SocialModule {}
