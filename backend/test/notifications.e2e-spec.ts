import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { cleanTestData, createSession, createTestApp } from './helpers.js';

const API = '/api/v1';

type Session = Awaited<ReturnType<typeof createSession>>;
type Note = { type: string; unread: boolean; actor: { username: string } };

describe('Notificações (e2e)', () => {
  let app: NestExpressApplication;
  let ana: Session;
  let bia: Session;
  let cris: Session;
  const server = () => app.getHttpServer();
  const get = (path: string, session: Session) =>
    request(server()).get(`${API}${path}`).set(session.auth);
  const list = async (session: Session): Promise<Note[]> =>
    (await get('/notifications', session).expect(200)).body;
  const unread = async (session: Session): Promise<number> =>
    (await get('/notifications/unread-count', session).expect(200)).body.count;
  const follow = (from: Session, to: Session) =>
    request(server()).put(`${API}/users/${to.username}/follow`).set(from.auth).expect(200);
  const unfollow = (from: Session, to: Session) =>
    request(server()).delete(`${API}/users/${to.username}/follow`).set(from.auth).expect(204);
  const setPrivate = (session: Session, isPrivate: boolean) =>
    request(server()).patch(`${API}/users/me`).set(session.auth).send({ isPrivate }).expect(200);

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

  it('exige login', async () => {
    await request(server()).get(`${API}/notifications`).expect(401);
    await request(server()).get(`${API}/notifications/unread-count`).expect(401);
    await request(server()).post(`${API}/notifications/read`).expect(401);
  });

  it('começa vazia', async () => {
    expect(await list(ana)).toEqual([]);
    expect(await unread(ana)).toBe(0);
  });

  it('seguir um perfil aberto avisa "novo seguidor"; repetir não duplica; ler zera o contador', async () => {
    await follow(bia, ana);
    await follow(bia, ana);
    const notes = await list(ana);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ type: 'NEW_FOLLOWER', unread: true, actor: { username: bia.username } });
    expect(notes[0]!.actor).not.toHaveProperty('email');
    expect(await unread(ana)).toBe(1);

    await request(server()).post(`${API}/notifications/read`).set(ana.auth).expect(204);
    expect(await unread(ana)).toBe(0);
    expect((await list(ana))[0]!.unread).toBe(false);
    // Os avisos são só de quem os recebe.
    expect(await list(bia)).toEqual([]);
  });

  it('deixar de seguir apaga o aviso, e seguir de novo o renova como não lido', async () => {
    await unfollow(bia, ana);
    expect(await list(ana)).toEqual([]);
    await follow(bia, ana);
    expect(await unread(ana)).toBe(1);
  });

  it('perfil privado: o pedido avisa a dona; aprovar apaga esse aviso e avisa quem pediu', async () => {
    await setPrivate(cris, true);
    await follow(ana, cris);
    expect((await list(cris)).map((n) => n.type)).toEqual(['FOLLOW_REQUEST']);

    await request(server()).put(`${API}/follow-requests/${ana.username}`).set(cris.auth).expect(204);
    expect(await list(cris)).toEqual([]);
    const back = await list(ana);
    expect(back.find((n) => n.type === 'REQUEST_ACCEPTED')).toMatchObject({ unread: true, actor: { username: cris.username } });
  });

  it('recusar o pedido apaga o aviso sem avisar quem pediu', async () => {
    await unfollow(ana, cris);
    expect((await list(ana)).some((n) => n.type === 'REQUEST_ACCEPTED')).toBe(false);
    await follow(ana, cris);
    expect(await list(cris)).toHaveLength(1);
    await request(server()).delete(`${API}/follow-requests/${ana.username}`).set(cris.auth).expect(204);
    expect(await list(cris)).toEqual([]);
    expect((await list(ana)).some((n) => n.type === 'REQUEST_ACCEPTED')).toBe(false);
  });

  it('abrir o perfil converte os pedidos em "novo seguidor" e avisa quem pediu', async () => {
    await follow(ana, cris);
    expect((await list(cris)).map((n) => n.type)).toEqual(['FOLLOW_REQUEST']);
    await setPrivate(cris, false);
    expect((await list(cris)).map((n) => n.type)).toEqual(['NEW_FOLLOWER']);
    expect((await list(ana)).some((n) => n.type === 'REQUEST_ACCEPTED' && n.actor.username === cris.username)).toBe(true);
  });
});
