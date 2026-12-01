import { Module } from '@nestjs/common';
import { RelationshipsModule } from '../relationships/relationships.module.js';
import { ProfileAccessService } from './profile-access.service.js';

@Module({
  imports: [RelationshipsModule],
  providers: [ProfileAccessService],
  exports: [ProfileAccessService],
})
export class ProfileAccessModule {}
