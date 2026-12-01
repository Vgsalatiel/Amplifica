import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../reviews/user-throttler.guard.js';
import {
  RelationshipListsController,
  UserRelationshipController,
} from './relationships.controller.js';
import { RelationshipsService } from './relationships.service.js';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 30 }],
      skipIf: () => process.env['NODE_ENV'] === 'test',
    }),
  ],
  controllers: [UserRelationshipController, RelationshipListsController],
  providers: [RelationshipsService, UserThrottlerGuard],
  exports: [RelationshipsService],
})
export class RelationshipsModule {}
