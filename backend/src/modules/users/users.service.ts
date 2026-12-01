import { Injectable, NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/api-error.js';
import { ImagesService } from '../images/images.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUser } from './user.types.js';
import type { UpdateProfileDto } from './users.schemas.js';

/** Campos carregados do banco: tudo, menos o hash da senha. */
export const userSelect = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  bio: true,
  avatarPath: true,
  role: true,
  emailVerifiedAt: true,
  isPrivate: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImagesService,
  ) {}

  findById(id: string): Promise<AuthUser | null> {
    return this.prisma.user.findUnique({ where: { id }, select: userSelect });
  }

  async getByUsername(username: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException(
        apiError('user_not_found', 'Não existe um perfil com esse nome.'),
      );
    }
    return user;
  }

  /**
   * Altera o perfil de `userId`. O id vem sempre do token de quem fez a requisição,
   * nunca do corpo ou da URL: é isso que garante que cada um só edita o próprio perfil.
   */
  async updateProfile(
    userId: string,
    data: UpdateProfileDto,
  ): Promise<AuthUser> {
    const update = this.prisma.user.update({
      where: { id: userId },
      data,
      select: userSelect,
    });
    if (data.isPrivate !== false) {
      return update;
    }
    // Ao abrir o perfil, não há mais o que aprovar: os pedidos que esperavam viram seguidores.
    const pending = await this.prisma.follow.findMany({
      where: { followedId: userId, status: 'PENDING' },
      select: { followerId: true },
    });
    const [user] = await this.prisma.$transaction([
      update,
      this.prisma.follow.updateMany({
        where: { followedId: userId, status: 'PENDING' },
        data: { status: 'ACCEPTED' },
      }),
      // Os avisos de "pedido" viram "novo seguidor", e quem pediu é avisada da aprovação.
      this.prisma.notification.updateMany({
        where: { userId, type: 'FOLLOW_REQUEST' },
        data: { type: 'NEW_FOLLOWER' },
      }),
      this.prisma.notification.createMany({
        data: pending.map((row) => ({
          userId: row.followerId,
          actorId: userId,
          type: 'REQUEST_ACCEPTED' as const,
        })),
        skipDuplicates: true,
      }),
    ]);
    return user;
  }

  async setAvatar(
    userId: string,
    file: Express.Multer.File | undefined,
  ): Promise<AuthUser> {
    const current = await this.findById(userId);
    const stored = await this.images.store('avatars', userId, file);

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarPath: stored.path },
      select: userSelect,
    });
    // A imagem antiga só é apagada depois que o banco já aponta para a nova.
    if (current?.avatarPath && current.avatarPath !== stored.path) {
      await this.images.remove(current.avatarPath);
    }
    return user;
  }

  async removeAvatar(userId: string): Promise<AuthUser> {
    const current = await this.findById(userId);
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarPath: null },
      select: userSelect,
    });
    await this.images.remove(current?.avatarPath);
    return user;
  }

  /** Apaga o arquivo do avatar quando a conta é excluída. Falha de armazenamento não impede a exclusão. */
  async removeAvatarFile(path: string | null | undefined): Promise<void> {
    await this.images.remove(path).catch(() => undefined);
  }

  /** Perfis cujo nome de usuário ou de exibição contém o texto. Poucos resultados, em ordem alfabética. */
  search(term: string): Promise<AuthUser[]> {
    return this.prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: term, mode: 'insensitive' } },
          { displayName: { contains: term, mode: 'insensitive' } },
        ],
      },
      orderBy: [{ username: 'asc' }],
      take: 10,
      select: userSelect,
    });
  }
}
