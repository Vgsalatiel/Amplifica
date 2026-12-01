import { Module } from '@nestjs/common';
import { TasteController } from './taste.controller.js';
import { TasteService } from './taste.service.js';
import { ProfileAccessModule } from '../profile-access/profile-access.module.js';

@Module({
  imports: [ProfileAccessModule],
  controllers: [TasteController],
  providers: [TasteService],
})
export class TasteModule {}
