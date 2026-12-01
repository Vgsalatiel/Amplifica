import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../reviews/user-throttler.guard.js';
import { ClipsController, DiscoveriesController } from './clips.controller.js';
import { ClipsService } from './clips.service.js';
import { YouTubeOEmbed } from './youtube-oembed.js';
import { ProfileAccessModule } from '../profile-access/profile-access.module.js';

@Module({
  imports: [
    ProfileAccessModule,
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 10 }],
      // Os testes fazem várias gravações seguidas na mesma conta.
      skipIf: () => process.env['NODE_ENV'] === 'test',
    }),
  ],
  controllers: [ClipsController, DiscoveriesController],
  providers: [ClipsService, YouTubeOEmbed, UserThrottlerGuard],
})
export class ClipsModule {}
