import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AppConfigService } from '../src/config/env.config.js';
import { PasswordService } from '../src/modules/auth/password.service.js';
import { VnpaySigner } from '../src/modules/billing/vnpay.signer.js';
import { isolatedMysqlUrl } from './isolated-mysql.js';

const url = isolatedMysqlUrl();
const prefix = '/api/v1';
const tmnCode = 'TEST_VNPAY';
const testSecret = randomUUID();

describe.skipIf(!url)('Workspace API with isolated MySQL', () => {
  const prisma = new PrismaClient({ datasourceUrl: url });
  const suffix = randomUUID();
  const songIds = ['test-a-' + suffix, 'test-b-' + suffix];
  const fixtureSongId = 'dev-audio-' + suffix;
  const email = 'owner-' + suffix + '@example.test';
  const otherEmail = 'member-' + suffix + '@example.test';
  const password = 'workspace integration password';
  let app: Awaited<ReturnType<typeof boot>>;
  let ownerToken: string;
  let memberToken: string;

  async function boot() {
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(AppConfigService)
      .useValue(AppConfigService.fromRawEnv({
        NODE_ENV: 'test', DB_MODE: 'mysql', DATABASE_URL: url, VNPAY_TMN_CODE: tmnCode, VNPAY_HASH_SECRET: testSecret,
      })).compile();
    const instance = module.createNestApplication();
    instance.setGlobalPrefix('api');
    await instance.init();
    return instance;
  }

  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => 'Bearer ' + token;
  async function login(address: string) {
    const response = await http().post(prefix + '/auth/login').send({ email: address, password }).expect(200);
    expect(response.headers['set-cookie']?.[0]).toContain('HttpOnly');
    return response.body.data.accessToken as string;
  }

  beforeAll(async () => {
    if (!url || new URL(url).pathname !== '/dmptify_test') throw new Error('Expected an isolated dmptify_test database');
    app = await boot();
    const hash = await app.get(PasswordService).hash(password);
    await prisma.user.createMany({ data: [email, otherEmail].map(address => ({
      id: randomUUID(), email: address, fullName: address.split('@')[0], passwordHash: hash, emailVerifiedAt: new Date(),
    })) });
    await prisma.song.createMany({ data: songIds.map((id, index) => ({
      id, title: 'Âm thanh E2E ' + index, artist: 'Test', album: 'Test', mood: 'chill', moodLabel: 'Test',
      duration: 4, bpm: 80, audioUrl: 'https://example.test/audio/' + id, coverUrl: '/covers/cover-5.svg',
    })) });
    ownerToken = await login(email);
    memberToken = await login(otherEmail);
  });

  afterAll(async () => { await app?.close(); await prisma.$disconnect(); });

  it('isolates old catalog fixtures while keeping their MySQL relationships', async () => {
    const song = await prisma.song.create({ data: {
      id: fixtureSongId, title: 'Catalog fixture ' + suffix, album: 'Fixture', artist: 'DMPTiFy Development Audio',
      duration: 30, mood: 'chill', moodLabel: 'Fixture', bpm: 80,
      audioUrl: '/audio/song-1.wav', coverUrl: '/covers/cover-1.svg',
      sources: { create: { provider: 'local-development', externalId: fixtureSongId,
        url: '/audio/song-1.wav', attribution: 'Integration fixture' } },
    } });
    const owner = await prisma.user.findUniqueOrThrow({ where: { email } });
    const playlist = await prisma.playlist.create({ data: {
      id: randomUUID(), userId: owner.id, title: 'Legacy playlist', description: '', coverUrl: '',
      songs: { create: [{ songId: song.id }, { songId: songIds[0], position: 1 }] },
    } });
    await prisma.userSongLike.create({ data: { userId: owner.id, songId: song.id } });
    const session = await prisma.listeningSession.create({ data: {
      userId: owner.id, songId: song.id, actorKey: 'user:' + owner.id, requestKey: randomUUID(),
      startedAt: new Date(Date.now() - 30_000), qualifiedAt: new Date(), listenedSeconds: 20,
    } });

    const asOwner = (path: string) => http().get(prefix + path).set('Authorization', bearer(ownerToken)).expect(200);
    for (const route of ['/songs', '/songs?mood=chill', '/songs?q=' + suffix, '/songs/charts', '/songs?view=library']) {
      expect((await asOwner(route)).body.data.map((row: { id: string }) => row.id)).not.toContain(song.id);
    }
    await http().get(prefix + '/songs/' + song.id).expect(404);
    await http().get(prefix + '/songs/' + song.id + '/sources').expect(404);
    await http().post(prefix + '/songs/' + song.id + '/play').set('Authorization', bearer(ownerToken))
      .send({ requestKey: randomUUID() }).expect(404);
    await http().post(prefix + '/jam/rooms').set('Authorization', bearer(ownerToken))
      .send({ initialSong: { id: song.id } }).expect(404);
    const chat = await http().post(prefix + '/ai/chat').send({ message: 'nhạc chill' }).expect(201);
    expect(chat.body.data.recommendedSongs.map((row: { id: string }) => row.id)).not.toContain(song.id);
    const library = await asOwner('/playlists');
    expect(library.body.data.find((row: { id: string }) => row.id === playlist.id).songIds).toEqual([songIds[0]]);
    expect((await asOwner('/listening/history')).body.data.items.map((row: { id: string }) => row.id)).not.toContain(session.id);

    await http().patch(prefix + '/playlists/' + playlist.id + '/songs').set('Authorization', bearer(ownerToken))
      .send({ songIds: [songIds[1]], revision: 0 }).expect(200);
    expect(await prisma.playlistSong.count({ where: { playlistId: playlist.id, songId: song.id } })).toBe(1);
    expect(await prisma.userSongLike.count({ where: { userId: owner.id, songId: song.id } })).toBe(1);
    expect(await prisma.listeningSession.count({ where: { id: session.id, songId: song.id } })).toBe(1);
  });

  it('keeps a private playlist, likes, a qualified listen and preferences after application restart', async () => {
    await http().get(prefix + '/health/ready').expect(200);
    const playlist = await http().post(prefix + '/playlists').set('Authorization', bearer(ownerToken))
      .send({ title: 'Danh sách riêng', songIds: songIds }).expect(201);
    const id = playlist.body.data.id as string;
    expect(playlist.body.data.isPublic).toBe(false);
    await http().patch(prefix + '/playlists/' + id + '/songs').set('Authorization', bearer(memberToken))
      .send({ songIds: [songIds[0]] }).expect(404);
    await http().patch(prefix + '/playlists/' + id + '/songs').set('Authorization', bearer(ownerToken))
      .send({ songIds: [...songIds].reverse(), revision: 0 }).expect(200);
    await http().patch(prefix + '/playlists/' + id + '/songs').set('Authorization', bearer(ownerToken))
      .send({ songIds: [songIds[0]], revision: 0 }).expect(409);
    await http().patch(prefix + '/playlists/' + id + '/songs').set('Authorization', bearer(ownerToken))
      .send({ songIds: [songIds[1]], revision: 1 }).expect(200);

    const like = () => http().put(prefix + '/songs/' + songIds[0] + '/like')
      .set('Authorization', bearer(ownerToken)).send({ liked: true });
    expect((await Promise.all([like(), like()])).map(response => response.status)).toEqual([200, 200]);
    expect(await prisma.userSongLike.count({ where: { songId: songIds[0] } })).toBe(1);

    const body = { requestKey: randomUUID() };
    const play = () => http().post(prefix + '/songs/' + songIds[0] + '/play')
      .set('Authorization', bearer(ownerToken)).send(body);
    const started = await play().expect(200);
    const session = started.body.data.id as string;
    expect((await play().expect(200)).body.data.id).toBe(session);
    expect((await prisma.song.findUniqueOrThrow({ where: { id: songIds[0] } })).playCount).toBe(0);
    const complete = () => http().post(prefix + '/listening/' + session + '/complete')
      .set('Authorization', bearer(ownerToken)).send({ listenedSeconds: 2 });
    await complete().expect(400);
    await new Promise(resolve => setTimeout(resolve, 2_100));
    expect((await Promise.all([complete(), complete()])).map(response => response.status)).toEqual([201, 201]);
    expect((await prisma.song.findUniqueOrThrow({ where: { id: songIds[0] } })).playCount).toBe(1);

    const preferences = { volume: 0.42, mode: 'SHUFFLE', crossfadeEnabled: true, crossfadeDuration: 4 };
    await http().patch(prefix + '/users/me/playback-preferences').set('Authorization', bearer(ownerToken))
      .send(preferences).expect(200);

    await app.close();
    app = await boot();
    ownerToken = await login(email);
    const asOwner = (path: string) => http().get(prefix + path).set('Authorization', bearer(ownerToken)).expect(200);
    const playlists = await asOwner('/playlists');
    expect(playlists.body.data.find((row: { id: string }) => row.id === id).songIds).toEqual([songIds[1]]);
    const asGuest = await http().get(prefix + '/playlists').expect(200);
    expect(asGuest.body.data.some((row: { id: string }) => row.id === id)).toBe(false);
    const asOther = await http().get(prefix + '/playlists').set('Authorization', bearer(memberToken)).expect(200);
    expect(asOther.body.data.some((row: { id: string }) => row.id === id)).toBe(false);
    expect((await asOwner('/songs?view=library')).body.data.map((row: { id: string }) => row.id)).toEqual([songIds[0]]);
    expect((await asOwner('/listening/history')).body.data.items[0].songId).toBe(songIds[0]);
    expect((await asOwner('/users/me/playback-preferences')).body.data).toMatchObject(preferences);
    expect((await asOwner('/songs/charts')).body.data.find((row: { id: string }) => row.id === songIds[0]).playCount).toBe(1);
  }, 15_000);

  it('isolates guest writes, AI conversations, Jam membership, and cookie sessions', async () => {
    await http().post(prefix + '/playlists').send({ title: 'Guest' }).expect(401);
    await http().put(prefix + '/songs/' + songIds[0] + '/like').send({ liked: true }).expect(401);
    const guest = await http().post(prefix + '/ai/chat').send({ message: 'nhạc chill', createPlaylist: true }).expect(201);
    expect(guest.body.data).toMatchObject({ generatedPlaylist: null });
    expect(guest.body.data.conversationId).toBeUndefined();
    const chat = await http().post(prefix + '/ai/chat').set('Authorization', bearer(ownerToken))
      .send({ message: 'nhạc chill', createPlaylist: true }).expect(201);
    const conversation = chat.body.data.conversationId;
    await http().get(prefix + '/ai/conversations/' + conversation).set('Authorization', bearer(memberToken)).expect(404);
    await http().delete(prefix + '/ai/conversations/' + conversation).set('Authorization', bearer(memberToken)).expect(404);
    await http().get(prefix + '/ai/conversations/' + conversation).set('Authorization', bearer(ownerToken)).expect(200);
    await http().delete(prefix + '/ai/conversations/' + conversation).set('Authorization', bearer(ownerToken)).expect(200);

    const room = await http().post(prefix + '/jam/rooms').set('Authorization', bearer(ownerToken))
      .send({ initialSong: { id: songIds[0] } }).expect(201);
    const path = prefix + '/jam/rooms/' + room.body.data.code;
    await http().get(path).set('Authorization', bearer(memberToken)).expect(404);
    await http().post(path + '/join').set('Authorization', bearer(memberToken)).expect(201);
    await http().post(path + '/action').set('Authorization', bearer(memberToken)).send({ action: { type: 'PLAY' } }).expect(403);
    await http().post(path + '/action').set('Authorization', bearer(memberToken))
      .send({ action: { type: 'QUEUE_ADD', song: { id: songIds[1] } } }).expect(201);
    const playing = await http().post(path + '/action').set('Authorization', bearer(ownerToken))
      .send({ action: { type: 'PLAY' } }).expect(201);
    expect(playing.body.data.isPlaying).toBe(true);
    expect(playing.body.data.queue.map((song: { id: string }) => song.id)).toEqual(songIds);
    await http().post(path + '/leave').set('Authorization', bearer(ownerToken)).expect(201);
    await http().get(path).set('Authorization', bearer(memberToken)).expect(404);

    const loginResponse = await http().post(prefix + '/auth/login').send({ email, password, rememberMe: false }).expect(200);
    const cookie = (loginResponse.headers['set-cookie'][0] as string).split(';')[0];
    await http().post(prefix + '/auth/logout').set('Cookie', cookie).set('Origin', 'http://other.example').expect(403);
    await http().post(prefix + '/auth/logout').set('Cookie', cookie).set('Origin', 'http://localhost:3000').expect(200);
    await http().get(prefix + '/auth/me').set('Cookie', cookie).expect(401);
    ownerToken = await login(email);
  });

  it('claims a signed test callback once and enforces foreign keys and rollback', async () => {
    const checkout = await http().post(prefix + '/payments/vnpay/create-url').set('Authorization', bearer(ownerToken)).send({}).expect(201);
    const txnRef = checkout.body.data.txnRef as string;
    const signed = app.get(VnpaySigner).createSignedUrl('http://localhost/ipn', {
      vnp_TxnRef: txnRef, vnp_TmnCode: tmnCode, vnp_Amount: '4900000', vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00', vnp_TransactionNo: '1',
    }, testSecret);
    const query = Object.fromEntries(new URL(signed).searchParams);
    const ipn = () => http().get(prefix + '/payments/vnpay/ipn').query(query);
    expect((await Promise.all([ipn(), ipn()])).map(response => response.body.RspCode).sort()).toEqual(['00', '02']);
    const owner = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(owner.planTier).toBe('VIP');
    expect(owner.vipExpiresAt!.getTime() - Date.now()).toBeLessThanOrEqual(30 * 86400_000);
    expect(owner.vipExpiresAt!.getTime() - Date.now()).toBeGreaterThan(29 * 86400_000);
    const before = await prisma.songArtist.count();
    await expect(prisma.$transaction(async tx => {
      await tx.artist.create({ data: { name: 'Rollback', slug: suffix } });
      await tx.songArtist.create({ data: { songId: songIds[0], artistId: 'missing' } });
    })).rejects.toThrow(/foreign key constraint/i);
    expect(await prisma.artist.findUnique({ where: { slug: suffix } })).toBeNull();
    expect(await prisma.songArtist.count()).toBe(before);
    const provider = 'test-' + suffix.slice(0, 8);
    const source = { songId: songIds[0], provider, url: '/audio/song-5.wav', attribution: 'Test asset' };
    await prisma.musicSource.createMany({ data: [
      { ...source, externalId: 'Source-ID' }, { ...source, externalId: 'source-id' },
    ] });
    await expect(prisma.musicSource.create({ data: { ...source, externalId: 'Source-ID' } })).rejects.toMatchObject({ code: 'P2002' });
    expect(await prisma.musicSource.count({ where: { provider } })).toBe(2);
  });
});
