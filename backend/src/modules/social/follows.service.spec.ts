import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../users/user.types.js';
import { FollowsService, MAX_FOLLOWING } from './follows.service.js';

const me = { id: 'u1', username: 'ana' } as AuthUser;

type Row = { followerId: string; followedId: string; status: 'ACCEPTED' | 'PENDING'; createdAt: Date };
type Where = { followerId?: string; followedId?: string; status?: string };

function setup() {
  const users: Record<string, { id: string; username: string; displayName: string; bio: null; avatarPath: null; isPrivate: boolean; createdAt: Date }> = {
    ana: { id: 'u1', username: 'ana', displayName: 'Ana', bio: null, avatarPath: null, isPrivate: false, createdAt: new Date() },
    bia: { id: 'u2', username: 'bia', displayName: 'Bia', bio: null, avatarPath: null, isPrivate: false, createdAt: new Date() },
  };
  const follows: Row[] = [];
  const matches = (f: Row, where: Where) =>
    (where.followerId === undefined || f.followerId === where.followerId) &&
    (where.followedId === undefined || f.followedId === where.followedId) &&
    (where.status === undefined || f.status === where.status);
  const byId = (id: string) => Object.values(users).find((u) => u.id === id);
  const prisma = {
    user: { findUnique: ({ where }: { where: { username: string } }) => Promise.resolve(users[where.username] ?? null) },
    follow: {
      findUnique: ({ where }: { where: { followerId_followedId: { followerId: string; followedId: string } } }) =>
        Promise.resolve(follows.find((f) => matches(f, where.followerId_followedId)) ?? null),
      findFirst: ({ where }: { where: Where }) => Promise.resolve(follows.find((f) => matches(f, where)) ?? null),
      count: ({ where }: { where: Where }) => Promise.resolve(follows.filter((f) => matches(f, where)).length),
      createMany: ({ data }: { data: Array<Omit<Row, 'createdAt'>> }) => {
        for (const row of data) {
          if (!follows.some((f) => f.followerId === row.followerId && f.followedId === row.followedId)) follows.push({ ...row, createdAt: new Date(follows.length) });
        }
        return Promise.resolve();
      },
      updateMany: ({ where, data }: { where: Where; data: { status: Row['status'] } }) => {
        const found = follows.filter((f) => matches(f, where));
        for (const f of found) f.status = data.status;
        return Promise.resolve({ count: found.length });
      },
      deleteMany: ({ where }: { where: Where }) => {
        const index = follows.findIndex((f) => matches(f, where));
        if (index >= 0) follows.splice(index, 1);
        return Promise.resolve();
      },
      findMany: ({ where }: { where: Where }) =>
        Promise.resolve(
          follows.filter((f) => matches(f, where)).map((f) => ({ createdAt: f.createdAt, follower: byId(f.followerId), followed: byId(f.followedId) })),
        ),
    },
  };
  const images = { toSet: () => null };
  const calls: string[] = [];
  const notifications = {
    notify: (userId: string, actorId: string, type: string) => Promise.resolve(void calls.push(`notify ${type} ${actorId}->${userId}`)),
    clearFollow: (followerId: string, followedId: string) => Promise.resolve(void calls.push(`clear ${followerId}->${followedId}`)),
    requestAccepted: (ownerId: string, requesterId: string) => Promise.resolve(void calls.push(`accepted ${ownerId} ${requesterId}`)),
  };
  // `blocks` guarda "quem bloqueou quem" no formato "bloqueadora>bloqueada".
  const blocks = new Set<string>();
  const relationships = { hasBlocked: (blocker: string, blocked: string) => Promise.resolve(blocks.has(`${blocker}>${blocked}`)) };
  return { service: new FollowsService(prisma as never, images as never, notifications as never, relationships as never), follows, users, calls, blocks };
}

describe('FollowsService', () => {
  it('segue, confere e deixa de seguir; repetir não duplica nem dá erro', async () => {
    const { service, follows } = setup();
    expect(await service.state(me, 'bia')).toEqual({ following: false, requested: false });
    expect(await service.follow(me, 'bia')).toEqual({ following: true, requested: false });
    await service.follow(me, 'bia');
    expect(follows).toHaveLength(1);
    expect(await service.state(me, 'bia')).toEqual({ following: true, requested: false });
    await service.unfollow(me, 'bia');
    await expect(service.unfollow(me, 'bia')).resolves.toBeUndefined();
    expect(await service.state(me, 'bia')).toEqual({ following: false, requested: false });
  });

  it('ninguém segue a si mesmo, e perfil inexistente é 404', async () => {
    const { service } = setup();
    await expect(service.follow(me, 'ana')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.follow(me, 'ninguem')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.counts('ninguem')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('respeita o limite de pessoas seguidas', async () => {
    const { service, follows } = setup();
    for (let i = 0; i < MAX_FOLLOWING; i += 1) follows.push({ followerId: 'u1', followedId: `x${i}`, status: 'ACCEPTED', createdAt: new Date(i) });
    await expect(service.follow(me, 'bia')).rejects.toBeInstanceOf(ConflictException);
  });

  it('conta seguidores e seguindo, e as listas só trazem dados públicos', async () => {
    const { service } = setup();
    await service.follow(me, 'bia');
    expect(await service.counts('bia')).toEqual({ followers: 1, following: 0 });
    expect(await service.counts('ana')).toEqual({ followers: 0, following: 1 });
    const followers = await service.followers('bia');
    expect(followers.map((user) => user.username)).toEqual(['ana']);
    expect(Object.keys(followers[0]!).sort()).toEqual(['avatar', 'bio', 'createdAt', 'displayName', 'isPrivate', 'username']);
    expect((await service.following('ana')).map((user) => user.username)).toEqual(['bia']);
  });

  it('avisa quem é seguida só na primeira vez, e apaga os avisos ao deixar de seguir', async () => {
    const { service, calls } = setup();
    await service.follow(me, 'bia');
    await service.follow(me, 'bia');
    expect(calls).toEqual(['notify NEW_FOLLOWER u1->u2']);
    await service.unfollow(me, 'bia');
    expect(calls).toContain('clear u1->u2');
  });

  it('quem foi bloqueada não acha a pessoa (404), e quem bloqueou precisa desbloquear antes de seguir (409)', async () => {
    const { service, blocks, follows } = setup();
    blocks.add('u2>u1');
    await expect(service.follow(me, 'bia')).rejects.toBeInstanceOf(NotFoundException);
    blocks.clear();
    blocks.add('u1>u2');
    await expect(service.follow(me, 'bia')).rejects.toBeInstanceOf(ConflictException);
    expect(follows).toHaveLength(0);
  });

  describe('perfil privado', () => {
    const bia = { id: 'u2', username: 'bia' } as AuthUser;

    it('seguir vira um pedido, que não conta como seguidor até ser aprovado', async () => {
      const { service, users, calls } = setup();
      users['bia']!.isPrivate = true;

      expect(await service.follow(me, 'bia')).toEqual({ following: false, requested: true });
      expect(await service.follow(me, 'bia')).toEqual({ following: false, requested: true });
      expect(await service.state(me, 'bia')).toEqual({ following: false, requested: true });
      expect(await service.counts('bia')).toEqual({ followers: 0, following: 0 });
      expect(await service.followers('bia')).toEqual([]);
      expect(await service.requestCount(bia)).toEqual({ count: 1 });
      expect((await service.requests(bia)).map((r) => r.user.username)).toEqual(['ana']);

      expect(calls).toEqual(['notify FOLLOW_REQUEST u1->u2']);
      await service.accept(bia, 'ana');
      expect(calls).toContain('accepted u2 u1');
      expect(await service.state(me, 'bia')).toEqual({ following: true, requested: false });
      expect(await service.counts('bia')).toEqual({ followers: 1, following: 0 });
      expect(await service.requestCount(bia)).toEqual({ count: 0 });
      // Aprovar de novo não faz mal.
      await expect(service.accept(bia, 'ana')).resolves.toBeUndefined();
    });

    it('recusar apaga o pedido, e quem pediu pode cancelar', async () => {
      const { service, users, follows } = setup();
      users['bia']!.isPrivate = true;
      await service.follow(me, 'bia');
      await service.decline(bia, 'ana');
      expect(follows).toHaveLength(0);

      await service.follow(me, 'bia');
      await service.unfollow(me, 'bia');
      expect(await service.state(me, 'bia')).toEqual({ following: false, requested: false });
    });

    it('aprovar quem nunca pediu é 404', async () => {
      const { service } = setup();
      await expect(service.accept(bia, 'ana')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
