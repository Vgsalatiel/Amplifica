import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { cleanTestData, createSession, createTestApp } from './helpers.js';

const API = '/api/v1';

type Session = Awaited<ReturnType<typeof createSession>>;

describe('Bloquear e silenciar (e2e)', () => {
  let app: NestExpressApplication;
  let ana: Session;
  let bia: Session;
  let cris: Session;
  const server = () => app.getHttpServer();
  const call = (method: 'get' | 'put' | 'delete', path: string, session?: Session) => {
    const req = request(server())[method](`${API}${path}`);
    return session ? req.set(session.auth) : req;
  };

  beforeAll(async () => {
    app = await createTestApp();
    await cleanTestData(app);
    ana = await createSession(app);
    bia = await createSession(app);
    cris = await createSession(app);
  });

  afterAll(async () => {
    await cleanTestData(app);
    await app.close();
  });

  it('exige login e não vale para si mesmo nem para quem não existe', async () => {
    await call('put', `/users/${bia.username}/block`).expect(401);
    await call('put', `/users/${bia.username}/mute`).expect(401);
    await call('get', '/relationships').expect(401);
    expect((await call('put', `/users/${ana.username}/block`, ana).expect(400)).body.code).toBe('cannot_target_self');
    await call('put', `/users/${ana.username}/mute`, ana).expect(400);
    await call('put', '/users/nao_existe_e2e/block', ana).expect(404);
  });

  it('silenciar: mostra o estado, lista, não muda nada para a outra pessoa e se desfaz', async () => {
    expect((await call('get', `/users/${bia.username}/relationship`, ana).expect(200)).body).toEqual({ blocked: false, muted: false });
    expect((await call('put', `/users/${bia.username}/mute`, ana).expect(200)).body).toEqual({ blocked: false, muted: true });
    await call('put', `/users/${bia.username}/mute`, ana).expect(200);
    const lists = (await call('get', '/relationships', ana).expect(200)).body;
    expect(lists.muted.map((u: { username: string }) => u.username)).toEqual([bia.username]);
    expect(lists.blocked).toEqual([]);
    expect(lists.muted[0]).not.toHaveProperty('email');
    // A pessoa silenciada continua vendo o perfil e seguindo normalmente.
    await call('get', `/users/${ana.username}`, bia).expect(200);
    await call('put', `/users/${ana.username}/follow`, bia).expect(200);
    await call('delete', `/users/${ana.username}/follow`, bia).expect(204);

    expect((await call('delete', `/users/${bia.username}/mute`, ana).expect(200)).body.muted).toBe(false);
  });

  it('silenciar tira a pessoa do feed e das sugestões, mas ela continua na lista de seguindo', async () => {
    const prisma = app.get(PrismaService);
    const banda = await prisma.artist.create({ data: { name: 'E2E Banda Silencio', slug: 'e2e-banda-silencio' } });
    await prisma.artistFavorite.create({ data: { userId: bia.id, artistId: banda.id } });
    await call('put', `/users/${bia.username}/follow`, ana).expect(200);
    expect((await call('get', '/feed', ana).expect(200)).body.items).toHaveLength(1);

    await call('put', `/users/${bia.username}/mute`, ana).expect(200);
    const feed = (await call('get', '/feed', ana).expect(200)).body;
    expect(feed.items).toEqual([]);
    expect(feed.following).toBe(1);
    expect((await call('get', `/users/${ana.username}/following`).expect(200)).body).toHaveLength(1);

    await call('delete', `/users/${bia.username}/follow`, ana).expect(204);
    await prisma.artistFavorite.create({ data: { userId: ana.id, artistId: banda.id } });
    const names = (await call('get', '/feed/suggestions?limit=20', ana).expect(200)).body.map(
      (s: { user: { username: string } }) => s.user.username,
    );
    expect(names).not.toContain(bia.username);
    await call('delete', `/users/${bia.username}/mute`, ana).expect(200);
    const back = (await call('get', '/feed/suggestions?limit=20', ana).expect(200)).body.map(
      (s: { user: { username: string } }) => s.user.username,
    );
    expect(back).toContain(bia.username);
  });

  it('silenciar esconde os avisos que a pessoa provoca, sem avisar quem foi silenciada', async () => {
    await call('put', `/users/${cris.username}/mute`, ana).expect(200);
    await call('put', `/users/${ana.username}/follow`, cris).expect(200);
    expect((await call('get', '/notifications', ana).expect(200)).body).toEqual([]);
    expect((await call('get', '/notifications/unread-count', ana).expect(200)).body.count).toBe(0);
    await call('delete', `/users/${cris.username}/mute`, ana).expect(200);
    await call('delete', `/users/${ana.username}/follow`, cris).expect(204);
  });

  it('bloquear desfaz o vínculo nos dois sentidos, apaga avisos e faz a bloqueadora sumir para a bloqueada', async () => {
    await call('put', `/users/${bia.username}/follow`, ana).expect(200);
    await call('put', `/users/${ana.username}/follow`, bia).expect(200);
    expect((await call('get', '/notifications', ana).expect(200)).body).toHaveLength(1);

    expect((await call('put', `/users/${bia.username}/block`, ana).expect(200)).body).toEqual({ blocked: true, muted: false });
    expect((await call('get', `/users/${ana.username}/follow`, bia).expect(200)).body).toEqual({ following: false, requested: false });
    expect((await call('get', `/users/${bia.username}/follow`, ana).expect(200)).body).toEqual({ following: false, requested: false });
    expect((await call('get', '/notifications', ana).expect(200)).body).toEqual([]);
    expect((await call('get', '/notifications', bia).expect(200)).body).toEqual([]);

    // Para a bloqueada, a bloqueadora não existe: perfil, conteúdo e seguir dão 404.
    expect((await call('get', `/users/${ana.username}`, bia).expect(404)).body.code).toBe('user_not_found');
    await call('get', `/users/${ana.username}/favorites`, bia).expect(404);
    await call('get', `/users/${ana.username}/reviews`, bia).expect(404);
    await call('put', `/users/${ana.username}/follow`, bia).expect(404);
    // Quem não está logado e terceiros continuam vendo.
    await call('get', `/users/${ana.username}`).expect(200);
    await call('get', `/users/${ana.username}`, cris).expect(200);
    // A bloqueadora ainda vê a outra pessoa, mas não consegue segui-la sem desbloquear.
    await call('get', `/users/${bia.username}`, ana).expect(200);
    expect((await call('put', `/users/${bia.username}/follow`, ana).expect(409)).body.code).toBe('user_blocked');
    expect((await call('get', '/relationships', ana).expect(200)).body.blocked).toHaveLength(1);
  });

  it('desbloquear devolve o acesso, mas os vínculos desfeitos não voltam sozinhos', async () => {
    await call('delete', `/users/${bia.username}/block`, ana).expect(200);
    await call('get', `/users/${ana.username}`, bia).expect(200);
    expect((await call('get', `/users/${ana.username}/follow`, bia).expect(200)).body.following).toBe(false);
    await call('put', `/users/${ana.username}/follow`, bia).expect(200);
  });

  it('bloquear some das sugestões nos dois sentidos', async () => {
    const prisma = app.get(PrismaService);
    const banda = await prisma.artist.create({ data: { name: 'E2E Banda Bloqueio', slug: 'e2e-banda-bloqueio' } });
    for (const person of [ana, cris]) {
      await prisma.artistFavorite.create({ data: { userId: person.id, artistId: banda.id } });
    }
    await call('put', `/users/${cris.username}/block`, ana).expect(200);
    const ofAna = (await call('get', '/feed/suggestions?limit=20', ana).expect(200)).body.map((s: { user: { username: string } }) => s.user.username);
    const ofCris = (await call('get', '/feed/suggestions?limit=20', cris).expect(200)).body.map((s: { user: { username: string } }) => s.user.username);
    expect(ofAna).not.toContain(cris.username);
    expect(ofCris).not.toContain(ana.username);
  });
});
