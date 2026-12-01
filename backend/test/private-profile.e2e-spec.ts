import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { cleanTestData, createSession, createTestApp } from './helpers.js';

const API = '/api/v1';

type Session = Awaited<ReturnType<typeof createSession>>;

describe('Perfil privado (e2e)', () => {
  let app: NestExpressApplication;
  let dona: Session;
  let amiga: Session;
  let estranha: Session;
  const server = () => app.getHttpServer();
  const get = (path: string, session?: Session) => {
    const req = request(server()).get(`${API}${path}`);
    return session ? req.set(session.auth) : req;
  };
  const sections = ['favorites', 'reviews', 'discoveries', 'followers', 'following'];

  beforeAll(async () => {
    app = await createTestApp();
    await cleanTestData(app);
    dona = await createSession(app);
    amiga = await createSession(app);
    estranha = await createSession(app);
  });

  afterAll(async () => {
    await cleanTestData(app);
    await app.close();
  });

  it('o perfil aberto continua visível para todos, e o campo isPrivate vem nas respostas', async () => {
    for (const section of sections) {
      await get(`/users/${dona.username}/${section}`).expect(200);
    }
    expect((await get(`/users/${dona.username}`).expect(200)).body.isPrivate).toBe(false);
  });

  it('ligar o perfil privado esconde o conteúdo de visitantes e de quem não foi aprovado, mas o nome e a bio seguem públicos', async () => {
    const me = await request(server())
      .patch(`${API}/users/me`)
      .set(dona.auth)
      .send({ isPrivate: true })
      .expect(200);
    expect(me.body.isPrivate).toBe(true);

    expect((await get(`/users/${dona.username}`).expect(200)).body.isPrivate).toBe(true);
    for (const section of sections) {
      const anon = await get(`/users/${dona.username}/${section}`).expect(403);
      expect(anon.body.code).toBe('profile_private');
      await get(`/users/${dona.username}/${section}`, estranha).expect(403);
    }
    await get(`/users/${dona.username}/compatibility`, estranha).expect(403);
    // O número de seguidores segue público.
    await get(`/users/${dona.username}/follows`).expect(200);
    // A própria pessoa vê tudo.
    for (const section of sections) {
      await get(`/users/${dona.username}/${section}`, dona).expect(200);
    }
  });

  it('seguir vira pedido; a dona vê, aprova, e só então a pessoa enxerga o conteúdo e o feed', async () => {
    const asked = await request(server())
      .put(`${API}/users/${dona.username}/follow`)
      .set(amiga.auth)
      .expect(200);
    expect(asked.body).toEqual({ following: false, requested: true });
    await get(`/users/${dona.username}/favorites`, amiga).expect(403);
    expect((await get(`/users/${dona.username}/follows`).expect(200)).body.followers).toBe(0);

    await request(server()).get(`${API}/follow-requests`).expect(401);
    await get('/follow-requests', amiga).expect(200).expect([]);
    const requests = await get('/follow-requests', dona).expect(200);
    expect(requests.body.map((r: { user: { username: string } }) => r.user.username)).toEqual([amiga.username]);
    expect((await get('/follow-requests/count', dona).expect(200)).body).toEqual({ count: 1 });

    // Quem não é a dona não aprova o próprio pedido.
    await request(server()).put(`${API}/follow-requests/${amiga.username}`).set(amiga.auth).expect(404);

    await request(server()).put(`${API}/follow-requests/${amiga.username}`).set(dona.auth).expect(204);
    const state = await get(`/users/${dona.username}/follow`, amiga).expect(200);
    expect(state.body).toEqual({ following: true, requested: false });
    await get(`/users/${dona.username}/favorites`, amiga).expect(200);
    await get(`/users/${dona.username}/followers`, amiga).expect(200);
    expect((await get(`/users/${dona.username}/follows`).expect(200)).body.followers).toBe(1);
    expect((await get('/feed', amiga).expect(200)).body.following).toBe(1);
  });

  it('recusar apaga o pedido e deixa a pessoa de fora', async () => {
    await request(server()).put(`${API}/users/${dona.username}/follow`).set(estranha.auth).expect(200);
    await request(server()).delete(`${API}/follow-requests/${estranha.username}`).set(dona.auth).expect(204);
    const state = await get(`/users/${dona.username}/follow`, estranha).expect(200);
    expect(state.body).toEqual({ following: false, requested: false });
    await get(`/users/${dona.username}/favorites`, estranha).expect(403);
  });

  it('perfil privado não é sugerido a ninguém', async () => {
    const prisma = app.get(PrismaService);
    const banda = await prisma.artist.create({ data: { name: 'E2E Banda Privada', slug: 'e2e-banda-privada' } });
    for (const person of [dona, estranha]) {
      await prisma.artistFavorite.create({ data: { userId: person.id, artistId: banda.id } });
    }
    const suggestions = await get('/feed/suggestions?limit=20', estranha).expect(200);
    const names = suggestions.body.map((s: { user: { username: string } }) => s.user.username);
    expect(names).not.toContain(dona.username);
  });

  it('abrir o perfil de novo aprova os pedidos que esperavam', async () => {
    await request(server()).put(`${API}/users/${dona.username}/follow`).set(estranha.auth).expect(200);
    await request(server()).patch(`${API}/users/me`).set(dona.auth).send({ isPrivate: false }).expect(200);
    const state = await get(`/users/${dona.username}/follow`, estranha).expect(200);
    expect(state.body).toEqual({ following: true, requested: false });
    await get(`/users/${dona.username}/favorites`, estranha).expect(200);
    await get(`/users/${dona.username}/favorites`).expect(200);
  });

  it('a pessoa pode tirar um seguidor já aprovado, que deixa de ver o conteúdo', async () => {
    await request(server()).patch(`${API}/users/me`).set(dona.auth).send({ isPrivate: true }).expect(200);
    // A estranha já virou seguidora quando o perfil foi aberto, no teste anterior.
    await get(`/users/${dona.username}/favorites`, estranha).expect(200);

    await request(server()).delete(`${API}/followers/${estranha.username}`).expect(401);
    await request(server()).delete(`${API}/followers/${estranha.username}`).set(dona.auth).expect(204);
    await request(server()).delete(`${API}/followers/${estranha.username}`).set(dona.auth).expect(204);
    await get(`/users/${dona.username}/favorites`, estranha).expect(403);
    expect((await get(`/users/${dona.username}/follows`).expect(200)).body.followers).toBe(1);
  });
});
