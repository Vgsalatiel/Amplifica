import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { cleanTestData, createSession, createTestApp } from './helpers.js';

const API = '/api/v1';

type Session = Awaited<ReturnType<typeof createSession>>;
type Note = { type: string; actor: { username: string }; review: { id: string; release: { slug: string } } | null };

describe('Curtidas e comentários em avaliações (e2e)', () => {
  let app: NestExpressApplication;
  let dona: Session;
  let bia: Session;
  let cris: Session;
  let mod: Session;
  let reviewId: string;
  const server = () => app.getHttpServer();
  const call = (method: 'get' | 'put' | 'post' | 'delete', path: string, session?: Session) => {
    const req = request(server())[method](`${API}${path}`);
    return session ? req.set(session.auth) : req;
  };
  const notes = async (session: Session): Promise<Note[]> => (await call('get', '/notifications', session).expect(200)).body;
  const engagement = async (session?: Session) =>
    (await call('get', `/review-engagement?ids=${reviewId}`, session).expect(200)).body[reviewId];

  beforeAll(async () => {
    app = await createTestApp();
    await cleanTestData(app);
    dona = await createSession(app);
    bia = await createSession(app);
    cris = await createSession(app);
    mod = await createSession(app, { moderator: true });
    const prisma = app.get(PrismaService);
    const artist = await prisma.artist.create({ data: { name: 'E2E Banda Interação', slug: 'e2e-banda-interacao' } });
    const release = await prisma.release.create({
      data: { title: 'E2E Disco', slug: 'e2e-banda-interacao-disco', type: 'ALBUM', releaseDate: new Date('2020-01-01'), artists: { create: { artistId: artist.id } } },
    });
    const review = await prisma.review.create({ data: { userId: dona.id, releaseId: release.id, rating: 9, body: 'Ótimo.' } });
    reviewId = review.id;
  });

  afterAll(async () => {
    await cleanTestData(app);
    await app.close();
  });

  it('exige login para escrever, valida os dados e responde 404 para avaliação inexistente', async () => {
    await call('put', `/reviews/${reviewId}/like`).expect(401);
    await call('post', `/reviews/${reviewId}/comments`).send({ body: 'oi' }).expect(401);
    await call('put', '/reviews/00000000-0000-4000-8000-000000000000/like', bia).expect(404);
    await call('put', '/reviews/nao-e-uuid/like', bia).expect(400);
    await call('get', '/review-engagement').expect(400);
    await call('get', '/review-engagement?ids=abc').expect(400);
    await request(server()).post(`${API}/reviews/${reviewId}/comments`).set(bia.auth).send({ body: '   ' }).expect(400);
    await request(server()).post(`${API}/reviews/${reviewId}/comments`).set(bia.auth).send({ body: 'x'.repeat(501) }).expect(400);
  });

  it('começa zerada, e visitantes veem os números', async () => {
    expect(await engagement()).toEqual({ likes: 0, comments: 0, liked: false });
  });

  it('curtir conta uma vez, avisa a dona uma vez, e descurtir apaga o aviso', async () => {
    expect((await call('put', `/reviews/${reviewId}/like`, bia).expect(200)).body).toEqual({ likes: 1, comments: 0, liked: true });
    await call('put', `/reviews/${reviewId}/like`, bia).expect(200);
    expect(await engagement(bia)).toEqual({ likes: 1, comments: 0, liked: true });
    expect(await engagement(cris)).toEqual({ likes: 1, comments: 0, liked: false });
    expect(await engagement()).toEqual({ likes: 1, comments: 0, liked: false });

    const list = await notes(dona);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ type: 'REVIEW_LIKE', actor: { username: bia.username }, review: { id: reviewId, release: { slug: 'e2e-banda-interacao-disco' } } });

    expect((await call('delete', `/reviews/${reviewId}/like`, bia).expect(200)).body).toEqual({ likes: 0, comments: 0, liked: false });
    expect(await notes(dona)).toEqual([]);
  });

  it('curtir a própria avaliação conta, mas não gera aviso', async () => {
    await call('put', `/reviews/${reviewId}/like`, dona).expect(200);
    expect(await notes(dona)).toEqual([]);
    await call('delete', `/reviews/${reviewId}/like`, dona).expect(200);
  });

  it('comentar avisa a dona, lista em ordem e mostra quem pode apagar', async () => {
    const created = await request(server()).post(`${API}/reviews/${reviewId}/comments`).set(bia.auth).send({ body: '  Concordo!  ' }).expect(201);
    expect(created.body).toMatchObject({ body: 'Concordo!', canDelete: true, author: { username: bia.username } });
    expect(created.body.author).not.toHaveProperty('email');
    await request(server()).post(`${API}/reviews/${reviewId}/comments`).set(cris.auth).send({ body: 'Eu também.' }).expect(201);

    expect((await engagement(cris)).comments).toBe(2);
    const asVisitor = (await call('get', `/reviews/${reviewId}/comments`).expect(200)).body;
    expect(asVisitor.map((c: { body: string }) => c.body)).toEqual(['Concordo!', 'Eu também.']);
    expect(asVisitor.every((c: { canDelete: boolean }) => !c.canDelete)).toBe(true);
    const asCris = (await call('get', `/reviews/${reviewId}/comments`, cris).expect(200)).body;
    expect(asCris.map((c: { canDelete: boolean }) => c.canDelete)).toEqual([false, true]);
    const asDona = (await call('get', `/reviews/${reviewId}/comments`, dona).expect(200)).body;
    expect(asDona.every((c: { canDelete: boolean }) => c.canDelete)).toBe(true);

    const types = (await notes(dona)).map((n) => `${n.type}:${n.actor.username}`).sort();
    expect(types).toEqual([`REVIEW_COMMENT:${bia.username}`, `REVIEW_COMMENT:${cris.username}`].sort());
  });

  it('apagar: quem escreveu, a dona e a moderação podem; os outros recebem 403', async () => {
    const list = (await call('get', `/reviews/${reviewId}/comments`, dona).expect(200)).body as Array<{ id: string; author: { username: string } }>;
    const byBia = list.find((c) => c.author.username === bia.username)!;
    const byCris = list.find((c) => c.author.username === cris.username)!;
    await call('delete', `/review-comments/${byBia.id}`, cris).expect(403);
    await call('delete', `/review-comments/${byBia.id}`).expect(401);
    await call('delete', `/review-comments/${byBia.id}`, bia).expect(204);
    await call('delete', `/review-comments/${byBia.id}`, bia).expect(404);
    await call('delete', `/review-comments/${byCris.id}`, mod).expect(204);
    expect((await engagement()).comments).toBe(0);

    const again = await request(server()).post(`${API}/reviews/${reviewId}/comments`).set(bia.auth).send({ body: 'Mais um.' }).expect(201);
    await call('delete', `/review-comments/${again.body.id}`, dona).expect(204);
  });

  it('silenciar esconde os comentários e a contagem só de quem silenciou', async () => {
    await request(server()).post(`${API}/reviews/${reviewId}/comments`).set(bia.auth).send({ body: 'Comentário da Bia.' }).expect(201);
    await call('put', `/users/${bia.username}/mute`, cris).expect(200);

    expect((await call('get', `/reviews/${reviewId}/comments`, cris).expect(200)).body).toEqual([]);
    expect((await engagement(cris)).comments).toBe(0);
    expect((await call('get', `/reviews/${reviewId}/comments`, dona).expect(200)).body).toHaveLength(1);
    expect((await engagement(dona)).comments).toBe(1);
    await call('delete', `/users/${bia.username}/mute`, cris).expect(200);
  });

  it('a dona que bloqueia vira "não existe" para a bloqueada, que não curte nem comenta, e os avisos antigos somem', async () => {
    expect((await notes(dona)).some((n) => n.actor.username === bia.username)).toBe(true);
    await call('put', `/users/${bia.username}/block`, dona).expect(200);
    // Só os avisos da pessoa bloqueada somem.
    expect((await notes(dona)).some((n) => n.actor.username === bia.username)).toBe(false);

    await call('put', `/reviews/${reviewId}/like`, bia).expect(404);
    await request(server()).post(`${API}/reviews/${reviewId}/comments`).set(bia.auth).send({ body: 'Oi' }).expect(404);
    await call('get', `/reviews/${reviewId}/comments`, bia).expect(404);
    await call('get', `/review-engagement?ids=${reviewId}`, bia).expect(200);
    // Terceiros seguem curtindo, e a bloqueada não aparece nos números de quem bloqueou.
    await call('put', `/reviews/${reviewId}/like`, cris).expect(200);
    expect((await engagement(dona)).likes).toBe(1);
  });
});
