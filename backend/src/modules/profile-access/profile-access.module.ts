import { Module } from '@nestjs/common';
import { ProfileAccessService } from './profile-access.service.js';

@Module({
  providers: [ProfileAccessService],
  exports: [ProfileAccessService],
})
export class ProfileAccessModule {}
