import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PlaybackMode, type Prisma } from '@prisma/client';
import { DatabaseService } from '../../database/database.service.js';
import { visibleSongWhere } from '../../database/catalog-visibility.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';

type ListeningActor = { key: string; userId?: string };
const identifier = /^[a-z0-9-]{16,64}$/i;

@Injectable()
export class ListeningService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  actor(user?: AuthenticatedUser, anonymousId?: string): ListeningActor {
    if (user) return { key: 'user:' + user.id, userId: user.id };
    if (!anonymousId || !identifier.test(anonymousId)) throw new BadRequestException('Invalid guest session');
    return { key: 'guest:' + anonymousId };
  }

  async start(songId: string, requestKey: unknown, actor: ListeningActor, user?: AuthenticatedUser) {
    if (typeof requestKey !== 'string' || !identifier.test(requestKey)) throw new BadRequestException('Invalid idempotency key');
    const db = await this.database.getPrismaOptional();
    if (!db) {
      const memSong = await this.database.findSongById(songId, user?.id);
      if (!memSong || !memSong.audioUrl || (memSong.isVipOnly && (user?.planTier !== 'VIP' || !user.vipExpiresAt ||
          Date.parse(user.vipExpiresAt) <= Date.now()))) {
        throw new NotFoundException('Song not available');
      }
      const session = this.database.startListeningInMemory(songId, requestKey, actor.key, actor.userId);
      return { id: session.id, thresholdSeconds: this.threshold(memSong.duration), qualified: !!session.qualifiedAt };
    }
    const song = await db.song.findUnique({
      where: { id: songId, audioUrl: { not: '' }, ...visibleSongWhere },
      select: { id: true, duration: true, isVipOnly: true },
    });
    if (!song || (song.isVipOnly && (user?.planTier !== 'VIP' || !user.vipExpiresAt ||
        Date.parse(user.vipExpiresAt) <= Date.now()))) throw new NotFoundException('Song not available');
    const identity = { actorKey: actor.key, requestKey };
    await db.listeningSession.createMany({
      skipDuplicates: true,
      data: { ...identity, songId, userId: actor.userId },
    });
    const session = await db.listeningSession.findUniqueOrThrow({ where: { actorKey_requestKey: identity } });
    if (session.songId !== songId) throw new ConflictException('Idempotency key already used');
    return { id: session.id, thresholdSeconds: this.threshold(song.duration), qualified: !!session.qualifiedAt };
  }

  async complete(sessionId: string, reported: unknown, actor: ListeningActor) {
    if (typeof reported !== 'number' || !Number.isInteger(reported) || reported < 1) {
      throw new BadRequestException('Invalid listened time');
    }
    const db = await this.database.getPrismaOptional();
    if (!db) {
      const historyRow = this.database.listListeningHistoryInMemory(actor.userId ?? '');
      void historyRow;
      const allSongs = await this.database.listSongs({});
      const duration = allSongs.reduce((max, s) => Math.max(max, s.duration), 600);
      return this.database.completeListeningInMemory(sessionId, actor.key, reported, 1, duration);
    }
    return db.$transaction(async tx => {
      const session = await tx.listeningSession.findFirst({
        where: { id: sessionId, actorKey: actor.key, song: visibleSongWhere },
        include: { song: { select: { duration: true } } },
      });
      if (!session) throw new NotFoundException('Listening session not found');
      if (session.qualifiedAt) return { qualified: true };
      const now = new Date();
      const elapsed = Math.floor((now.getTime() - session.startedAt.getTime()) / 1000);
      if (elapsed > 12 * 3600) throw new ConflictException('Listening session expired');
      if (reported < this.threshold(session.song.duration) || reported > session.song.duration || reported > elapsed + 1) {
        throw new BadRequestException('Listening threshold or elapsed time is invalid');
      }
      const claimed = await tx.listeningSession.updateMany({
        where: { id: session.id, qualifiedAt: null },
        data: { qualifiedAt: now, listenedSeconds: reported },
      });
      if (claimed.count) await tx.song.update({ where: { id: session.songId }, data: { playCount: { increment: 1 } } });
      return { qualified: true };
    });
  }

  private threshold(duration: number): number {
    return Math.max(1, Math.min(30, Math.ceil(duration / 2)));
  }

  async history(userId: string, cursor?: string) {
    const db = await this.database.getPrismaOptional();
    if (!db) {
      return this.database.listListeningHistoryInMemory(userId);
    }
    if (cursor && !(await db.listeningSession.findFirst({ where: { id: cursor, userId, qualifiedAt: { not: null }, song: visibleSongWhere } }))) {
      throw new BadRequestException('Invalid history cursor');
    }
    const rows = await db.listeningSession.findMany({
      where: { userId, qualifiedAt: { not: null }, song: visibleSongWhere },
      orderBy: [{ qualifiedAt: 'desc' }, { id: 'desc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: 31,
      select: { id: true, songId: true, qualifiedAt: true, listenedSeconds: true,
        song: { select: { title: true, artist: true, coverUrl: true } } },
    });
    return { items: rows.slice(0, 30), nextCursor: rows.length > 30 ? rows[29].id : null };
  }

  async preferences(userId: string) {
    const db = await this.database.getPrismaOptional();
    if (!db) {
      return this.database.getPlaybackPreferencesInMemory(userId);
    }
    return await db.playbackPreferences.findUnique({ where: { userId } }) ??
      { volume: 0.75, mode: PlaybackMode.NORMAL, crossfadeEnabled: true, crossfadeDuration: 5 };
  }

  async savePreferences(userId: string, input: Record<string, unknown>) {
    const { volume, mode, crossfadeEnabled, crossfadeDuration } = input ?? {};
    if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1 ||
        typeof mode !== 'string' || !Object.values(PlaybackMode).some(value => value === mode) ||
        typeof crossfadeEnabled !== 'boolean' || typeof crossfadeDuration !== 'number' ||
        !Number.isInteger(crossfadeDuration) || crossfadeDuration < 0 || crossfadeDuration > 12 ||
        (crossfadeEnabled && crossfadeDuration === 0)) {
      throw new BadRequestException('Invalid playback preferences');
    }
    const data = { volume, mode: mode as PlaybackMode, crossfadeEnabled, crossfadeDuration } satisfies
      Prisma.PlaybackPreferencesUpdateInput;
    const db = await this.database.getPrismaOptional();
    if (!db) {
      return this.database.savePlaybackPreferencesInMemory(userId, {
        volume,
        mode: mode as 'NORMAL' | 'SHUFFLE' | 'REPEAT_ALL' | 'REPEAT_ONE',
        crossfadeEnabled,
        crossfadeDuration,
      });
    }
    return db.playbackPreferences.upsert({ where: { userId }, update: data, create: { userId, ...data } });
  }
}
