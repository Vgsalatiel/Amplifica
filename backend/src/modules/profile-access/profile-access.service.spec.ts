import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../users/user.types.js';
import { ProfileAccessService } from './profile-access.service.js';

const owner = { id: 'u-owner', isPrivate: true };
const open = { id: 'u-open', isPrivate: false };
const viewer = { id: 'u-viewer' } as AuthUser;

function setup(follow: { status: string } | null, blockedByOwner = false) {
  const prisma = {
    user: {
      findUnique: ({ where }: { where: { username: string } }) =>
        Promise.resolve(
          where.username === 'dona' ? owner : where.username === 'aberta' ? open : null,
        ),
    },
    follow: {
      findFirst: ({ where }: { where: { status: string } }) =>
        Promise.resolve(follow && follow.status === where.status ? follow : null),
    },
  };
  const relationships = { hasBlocked: () => Promise.resolve(blockedByOwner) };
  return new ProfileAccessService(prisma as never, relationships as never);
}

describe('ProfileAccessService', () => {
  it('perfil aberto: qualquer visitante, até sem login', async () => {
    const access = setup(null);
    await expect(access.assertCanView(null, 'aberta')).resolves.toBe('u-open');
    await expect(access.assertCanView(viewer, 'aberta')).resolves.toBe('u-open');
  });

  it('perfil inexistente é 404', async () => {
    await expect(setup(null).assertCanView(viewer, 'ninguem')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('perfil privado: visitante e quem não segue recebem 403', async () => {
    const access = setup(null);
    await expect(access.assertCanView(null, 'dona')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(access.assertCanView(viewer, 'dona')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('quem foi bloqueada pela dona recebe 404, mesmo em perfil aberto', async () => {
    await expect(setup(null, true).assertCanView(viewer, 'aberta')).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup({ status: 'ACCEPTED' }, true).assertCanView(viewer, 'dona')).rejects.toBeInstanceOf(NotFoundException);
    // Visitante sem login não tem como ser bloqueado.
    await expect(setup(null, true).assertCanView(null, 'aberta')).resolves.toBe('u-open');
  });

  it('perfil privado: pedido pendente ainda não abre', async () => {
    await expect(setup({ status: 'PENDING' }).assertCanView(viewer, 'dona')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('perfil privado: a própria pessoa e quem foi aprovado veem', async () => {
    await expect(setup(null).assertCanView({ id: 'u-owner' } as AuthUser, 'dona')).resolves.toBe('u-owner');
    await expect(setup({ status: 'ACCEPTED' }).assertCanView(viewer, 'dona')).resolves.toBe('u-owner');
  });
});
