import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/api-error.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RelationshipsService } from '../relationships/relationships.service.js';
import type { AuthUser } from '../users/user.types.js';

/**
 * Quem pode ver o que uma pessoa compartilha no perfil (favoritos, avaliações, descobertas, listas
 * de seguidores e compatibilidade). Perfil aberto: qualquer visitante. Perfil privado: a própria
 * pessoa e quem ela aprovou como seguidor. Os textos públicos (avaliações de um disco, comentários
 * em shows) seguem com o nome do autor, e não passam por aqui.
 */
@Injectable()
export class ProfileAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relationships: RelationshipsService,
  ) {}

  /** Devolve o id do dono do perfil, ou falha com 404 (não existe) ou 403 (privado, sem aprovação). */
  async assertCanView(
    viewer: AuthUser | null | undefined,
    username: string,
  ): Promise<string> {
    const owner = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, isPrivate: true },
    });
    if (!owner) {
      throw new NotFoundException(
        apiError('user_not_found', 'Não existe um perfil com esse nome.'),
      );
    }
    // Quem foi bloqueada não enxerga nada: o perfil parece não existir.
    if (viewer && (await this.relationships.hasBlocked(owner.id, viewer.id))) {
      throw new NotFoundException(
        apiError('user_not_found', 'Não existe um perfil com esse nome.'),
      );
    }
    if (!owner.isPrivate || viewer?.id === owner.id) {
      return owner.id;
    }
    const approved = viewer
      ? await this.prisma.follow.findFirst({
          where: {
            followerId: viewer.id,
            followedId: owner.id,
            status: 'ACCEPTED',
          },
          select: { followerId: true },
        })
      : null;
    if (!approved) {
      throw new ForbiddenException(
        apiError(
          'profile_private',
          'Este perfil é privado. Peça para seguir e espere a aprovação para ver o que a pessoa compartilha.',
        ),
      );
    }
    return owner.id;
  }
}
