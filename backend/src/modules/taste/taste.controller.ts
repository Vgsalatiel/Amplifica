import { Controller, Get, Param } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../users/user.types.js';
import { ProfileAccessService } from '../profile-access/profile-access.service.js';
import { TasteService, type TasteResponse } from './taste.service.js';

/** Quanto o seu gosto combina com o de outra pessoa. Exige login: a comparação é com você. */
@Controller('users/:username/compatibility')
export class TasteController {
  constructor(
    private readonly taste: TasteService,
    private readonly access: ProfileAccessService,
  ) {}

  @Can.Anyone()
  @Get()
  async compare(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ): Promise<TasteResponse> {
    // A comparação mostra as notas da outra pessoa: em perfil privado, só com aprovação.
    await this.access.assertCanView(user, username);
    return this.taste.compare(user, username);
  }
}
