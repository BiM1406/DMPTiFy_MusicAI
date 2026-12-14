import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { catchError, distinctUntilChanged, filter, from, map, merge, of, Subject, switchMap, takeWhile, timer } from 'rxjs';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { DatabaseService } from '../../database/database.service.js';
import { visibleSongWhere } from '../../database/catalog-visibility.js';
import { JamService } from './jam.service.js';
import type { JamActionPayload, JamRoom } from './jam.types.js';

const include = { members: { include: { user: { select: { fullName: true } } }, orderBy: { joinedAt: 'asc' as const } },
  host: { select: { fullName: true } } } satisfies Prisma.JamRoomInclude;
type StoredRoom = Prisma.JamRoomGetPayload<{ include: typeof include }>;
type Snapshot = Pick<JamRoom, 'currentSong' | 'currentTime' | 'isPlaying' | 'lastUpdated' | 'queue' | 'reactions'>;
const snapshotJson = (snapshot: Snapshot) => snapshot as unknown as Prisma.InputJsonValue;

@Injectable()
export class PersistentJamService {
  private readonly changes = new Subject<string>();

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(JamService) private readonly actions: JamService) {}

  private async toRoom(row: StoredRoom, db: Prisma.TransactionClient): Promise<JamRoom> {
    const snapshot = row.snapshot as unknown as Snapshot;
    const ids = snapshot.queue.map(song => song.id);
    if (snapshot.currentSong) ids.push(snapshot.currentSong.id);
    const songs = ids.length ? await db.song.findMany({
      where: { id: { in: ids }, audioUrl: { not: '' }, isVipOnly: false, ...visibleSongWhere },
      select: { id: true },
    }) : [];
    const visible = new Set(songs.map(song => song.id));
    const currentSong = snapshot.currentSong && visible.has(snapshot.currentSong.id) ? snapshot.currentSong : null;
    return { ...snapshot, currentSong, queue: snapshot.queue.filter(song => visible.has(song.id)),
      ...(!currentSong ? { currentTime: 0, isPlaying: false } : {}), id: row.id, code: row.code,
      hostId: row.hostId, hostName: row.host.fullName, revision: row.revision,
      members: row.members.map(member => ({
        id: member.userId, name: member.user.fullName, isHost: member.userId === row.hostId, joinedAt: member.joinedAt.getTime(),
      })) };
  }

  private async active(code: string, db: Prisma.TransactionClient, userId?: string) {
    const row = await db.jamRoom.findFirst({
      where: { code: code.toUpperCase(), closedAt: null, expiresAt: { gt: new Date() },
        ...(userId ? { members: { some: { userId } } } : {}) }, include,
    });
    if (!row) throw new NotFoundException('Jam room not available');
    return row;
  }

  async get(code: string, userId: string) {
    const db = await this.database.getPrismaOptional();
    if (!db) {
      const room = this.actions.getRoom(code);
      if (!room || !room.members.some((m) => m.id === userId)) throw new NotFoundException('Jam room not available');
      return room;
    }
    return this.toRoom(await this.active(code, db, userId), db);
  }

  private async song(id: unknown) {
    if (typeof id !== 'string') throw new BadRequestException('A valid song is required');
    const song = await this.database.findSongById(id);
    if (!song || !song.audioUrl || song.isVipOnly) throw new NotFoundException('Song not available for Jam');
    return song;
  }

  async create(user: AuthenticatedUser, songId?: unknown) {
    const song = songId ? await this.song(songId) : null;
    const db = await this.database.getPrismaOptional();
    if (!db) {
      return this.actions.createRoom(user.fullName, user.id, song ?? null);
    }
    const now = Date.now();
    const row = await db.jamRoom.create({ data: {
      code: 'DMPT-' + randomBytes(5).toString('hex').toUpperCase(), hostId: user.id,
      expiresAt: new Date(now + 6 * 3600_000), members: { create: { userId: user.id } },
      snapshot: snapshotJson({ currentSong: song, currentTime: 0, isPlaying: false, lastUpdated: now,
        queue: song ? [song] : [], reactions: [] }),
    }, include });
    return this.toRoom(row, db);
  }

  async join(code: string, userId: string) {
    const db = await this.database.getPrismaOptional();
    if (!db) {
      const u = await this.database.findUserById(userId);
      const room = this.actions.joinRoom(code, u?.fullName ?? 'Thính giả', userId);
      if (!room) throw new NotFoundException('Jam room not available');
      this.changes.next(room.code);
      return room;
    }
    return this.mutate(code, async (tx, room) => {
      if (room.members.some(member => member.userId === userId)) return;
      if (room.members.length >= 30) throw new ConflictException('Room is full');
      await tx.jamRoomMember.create({ data: { roomId: room.id, userId } });
    });
  }

  async leave(code: string, userId: string) {
    const db = await this.database.getPrismaOptional();
    if (!db) {
      const room = this.actions.leaveRoom(code, userId);
      if (!room) throw new NotFoundException('Jam room not available');
      this.changes.next(room.code);
      return null;
    }
    await this.mutate(code, async (tx, room) => {
      await tx.jamRoomMember.deleteMany({ where: { roomId: room.id, userId } });
      if (room.hostId === userId) await tx.jamRoom.update({ where: { id: room.id }, data: { closedAt: new Date() } });
    }, userId);
    return null;
  }

  async act(code: string, user: AuthenticatedUser, input: JamActionPayload) {
    if (!input || !['PLAY', 'PAUSE', 'SEEK', 'TRACK_CHANGE', 'QUEUE_ADD', 'REACTION'].includes(input.type)) {
      throw new BadRequestException('Invalid Jam action');
    }
    if (input.time !== undefined && (!Number.isFinite(input.time) || input.time < 0)) {
      throw new BadRequestException('Invalid playback time');
    }
    if (input.type === 'REACTION' && (typeof input.emoji !== 'string' || !input.emoji.trim() || input.emoji.length > 16)) {
      throw new BadRequestException('Invalid reaction');
    }
    const track = input.type === 'TRACK_CHANGE' || input.type === 'QUEUE_ADD' ? await this.song(input.song?.id) : undefined;
    const db = await this.database.getPrismaOptional();
    if (!db) {
      const existing = this.actions.getRoom(code);
      if (!existing || !existing.members.some((m) => m.id === user.id)) throw new NotFoundException('Jam room not available');
      if (existing.hostId !== user.id && input.type !== 'QUEUE_ADD' && input.type !== 'REACTION') {
        throw new ForbiddenException('Only the host can control playback');
      }
      const updated = this.actions.handleAction(code, { ...input, song: track, senderName: user.fullName }, user.id);
      if (!updated) throw new NotFoundException('Jam room not available');
      this.changes.next(updated.code);
      return updated;
    }
    return this.mutate(code, async (tx, row) => {
      if (row.hostId !== user.id && input.type !== 'QUEUE_ADD' && input.type !== 'REACTION') {
        throw new ForbiddenException('Only the host can control playback');
      }
      const room = await this.toRoom(row, tx);
      const duration = room.currentSong?.duration ?? 0;
      room.currentTime = Math.max(0, Math.min(duration,
        room.currentTime + (room.isPlaying ? (Date.now() - room.lastUpdated) / 1000 : 0)));
      if (track && room.queue.length >= 100 && !room.queue.some(song => song.id === track.id)) {
        throw new ConflictException('Room queue is full');
      }
      this.actions.applyAction(room, { type: input.type, song: track, emoji: input.emoji, senderName: user.fullName,
        time: input.time === undefined ? undefined : Math.min(duration, input.time) });
      const { currentSong, currentTime, isPlaying, lastUpdated, queue, reactions } = room;
      await tx.jamRoom.update({ where: { id: row.id }, data: {
        snapshot: snapshotJson({ currentSong, currentTime, isPlaying, lastUpdated, queue, reactions }),
      } });
    }, user.id);
  }

  private async mutate(code: string, update: (tx: Prisma.TransactionClient, row: StoredRoom) => Promise<void>, memberId?: string) {
    const db = await this.database.requirePrisma();
    for (let attempt = 0; attempt < 4; attempt++) {
      const result = await db.$transaction(async tx => {
        const row = await this.active(code, tx, memberId);
        const claimed = await tx.jamRoom.updateMany({ where: { id: row.id, revision: row.revision,
          closedAt: null, expiresAt: { gt: new Date() } }, data: { revision: { increment: 1 } } });
        if (!claimed.count) return null;
        await update(tx, row);
        return tx.jamRoom.findUniqueOrThrow({ where: { id: row.id }, include });
      });
      if (result) {
        this.changes.next(result.code);
        return this.toRoom(result, db);
      }
    }
    throw new ConflictException('Room changed. Retry this action.');
  }

  async stream(code: string, userId: string) {
    await this.get(code, userId);
    const db = await this.database.getPrismaOptional();
    if (!db) {
      return this.actions.getRoomStream(code);
    }
    return merge(timer(0, 15_000), this.changes.pipe(filter(value => value === code.toUpperCase()))).pipe(
      switchMap(() => from(this.get(code, userId)).pipe(catchError(() => of(null)))),
      distinctUntilChanged((previous, next) => previous?.revision === next?.revision),
      takeWhile(room => room !== null, true),
      map(room => ({ data: JSON.stringify(room ?? { error: 'ROOM_NOT_AVAILABLE' }) })),
    );
  }
}
