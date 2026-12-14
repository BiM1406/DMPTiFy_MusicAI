import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  ConflictException,
  ServiceUnavailableException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  DEMO_USER_ID,
  type AiChatLogRecord,
  type MoodType,
  type PaymentStatus,
  type PaymentTransactionRecord,
  type PlanTier,
  type PlaylistDto,
  type SongDto,
  type UserRecord,
  type UserRole,
} from '../common/types/domain.types.js';
import { extractYoutubeVideoId } from '../common/utils/youtube-url.util.js';
import { AppConfigService } from '../config/env.config.js';
import { originalCatalogAttribution, visibleSongWhere } from './catalog-visibility.js';
import {
  INITIAL_PLAYLISTS,
  INITIAL_SONGS,
  INITIAL_USER,
  INITIAL_USER_LIKED_SONG_IDS,
  MOOD_DEFAULT_COVER,
  VPOP_INITIAL_LIKED_SONG_IDS,
  VPOP_SHOWCASE_PLAYLISTS,
  VPOP_SHOWCASE_SONGS,
  type SeedSongRecord,
} from './seed-data.js';

export type DatabaseDriverMode = 'prisma-mysql' | 'in-memory-fallback';

export interface UpsertSongInput {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  audioUrl: string;
  coverUrl: string;
  lyricsUrl?: string | null;
  mood: MoodType;
  moodLabel: string;
  bpm: number;
  playCount?: number;
  isVipOnly?: boolean;
  youtubeVideoId?: string;
}

export interface UpdateSongMediaPatch {
  audioUrl?: string;
  coverUrl?: string;
  lyricsUrl?: string | null;
  duration?: number;
  youtubeVideoId?: string;
}

interface InMemoryPlaylistRecord {
  id: string;
  userId: string | null;
  title: string;
  description: string;
  coverUrl: string;
  mood: MoodType | null;
  isAiGenerated: boolean;
  isPublic: boolean;
  songIds: string[];
  createdAt: Date;
}

interface InMemoryStore {
  users: Map<string, UserRecord>;
  songs: Map<string, SeedSongRecord>;
  likes: Map<string, Set<string>>;
  playlists: Map<string, InMemoryPlaylistRecord>;
  aiChatLogs: AiChatLogRecord[];
  payments: Map<string, PaymentTransactionRecord>;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function cloneUser(user: UserRecord): UserRecord {
  return {
    ...user,
    vipExpiresAt: user.vipExpiresAt ? new Date(user.vipExpiresAt) : null,
    createdAt: new Date(user.createdAt),
  };
}

function clonePlaylist(playlist: InMemoryPlaylistRecord): PlaylistDto {
  const dto: PlaylistDto = {
    id: playlist.id,
    userId: playlist.userId,
    title: playlist.title,
    description: playlist.description,
    coverUrl: playlist.coverUrl,
    songIds: [...playlist.songIds],
    songsCount: playlist.songIds.length,
    isAiGenerated: playlist.isAiGenerated,
    isPublic: playlist.isPublic,
  };
  if (playlist.mood) {
    dto.mood = playlist.mood;
  }
  return dto;
}

function cloneAiChatLog(log: AiChatLogRecord): AiChatLogRecord {
  return {
    ...log,
    createdAt: new Date(log.createdAt),
  };
}

function clonePayment(
  payment: PaymentTransactionRecord,
): PaymentTransactionRecord {
  return {
    ...payment,
    rawIpnPayload: payment.rawIpnPayload ? { ...payment.rawIpnPayload } : null,
    paidAt: payment.paidAt ? new Date(payment.paidAt) : null,
    createdAt: new Date(payment.createdAt),
  };
}

function mapSongToDto(
  row: {
    id: string;
    title: string;
    artist: string;
    album: string;
    duration: number;
    audioUrl: string;
    coverUrl: string;
    lyricsUrl?: string | null;
    mood: string;
    moodLabel: string;
    bpm: number;
    playCount: number;
    isVipOnly: boolean;
  },
  liked: boolean,
): SongDto {
  const youtubeVideoId = extractYoutubeVideoId(row.audioUrl);
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    duration: row.duration,
    audioUrl: row.audioUrl,
    coverUrl: row.coverUrl,
    ...(row.lyricsUrl ? { lyricsUrl: row.lyricsUrl } : {}),
    ...(youtubeVideoId ? { youtubeVideoId } : {}),
    mood: row.mood as MoodType,
    moodLabel: row.moodLabel,
    bpm: row.bpm,
    liked,
    playCount: row.playCount,
    isVipOnly: row.isVipOnly,
  };
}

function buildInitialStore(includeShowcase = false): InMemoryStore {
  const users = new Map<string, UserRecord>();
  users.set(INITIAL_USER.id, cloneUser(INITIAL_USER));

  const songs = new Map<string, SeedSongRecord>();
  const seedSongs = includeShowcase ? VPOP_SHOWCASE_SONGS : INITIAL_SONGS;
  for (const song of seedSongs) {
    songs.set(song.id, { ...song, createdAt: new Date(song.createdAt) });
  }

  const likes = new Map<string, Set<string>>();
  likes.set(
    INITIAL_USER.id,
    new Set(
      includeShowcase ? VPOP_INITIAL_LIKED_SONG_IDS : INITIAL_USER_LIKED_SONG_IDS,
    ),
  );

  const playlists = new Map<string, InMemoryPlaylistRecord>();
  const seedPlaylists = includeShowcase
    ? VPOP_SHOWCASE_PLAYLISTS
    : INITIAL_PLAYLISTS;
  for (const playlist of seedPlaylists) {
    playlists.set(playlist.id, {
      ...playlist,
      songIds: [...playlist.songIds],
      createdAt: new Date(playlist.createdAt),
    });
  }

  return {
    users,
    songs,
    likes,
    playlists,
    aiChatLogs: [],
    payments: new Map(),
  };
}

function deduplicateOrdered(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of values) {
    if (!seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

function mapPrismaUser(row: {
  status?: 'ACTIVE' | 'SUSPENDED';
  sessionVersion?: number;
  id: string;
  email: string;
  passwordHash: string | null;
  fullName: string;
  avatarUrl: string | null;
  googleId: string | null;
  role: string;
  planTier: string;
  vipExpiresAt: Date | null;
  createdAt: Date;
}): UserRecord {
  return {
    id: row.id,
    status: row.status,
    sessionVersion: row.sessionVersion,
    email: row.email,
    passwordHash: row.passwordHash,
    fullName: row.fullName,
    avatarUrl: row.avatarUrl,
    googleId: row.googleId,
    role: row.role as UserRole,
    planTier: row.planTier as PlanTier,
    vipExpiresAt: row.vipExpiresAt ? new Date(row.vipExpiresAt) : null,
    createdAt: new Date(row.createdAt),
  };
}

function mapPrismaPayment(row: {
  id: string;
  txnRef: string;
  userId: string;
  amountVnd: number;
  status: string;
  vnpTransactionNo: string | null;
  rawIpnPayload: Prisma.JsonValue | null;
  paidAt: Date | null;
  createdAt: Date;
}): PaymentTransactionRecord {
  const rawIpnPayload =
    row.rawIpnPayload &&
    typeof row.rawIpnPayload === 'object' &&
    !Array.isArray(row.rawIpnPayload)
      ? (row.rawIpnPayload as Record<string, unknown>)
      : null;
  return {
    id: row.id,
    txnRef: row.txnRef,
    userId: row.userId,
    amountVnd: row.amountVnd,
    status: row.status as PaymentStatus,
    vnpTransactionNo: row.vnpTransactionNo,
    rawIpnPayload,
    paidAt: row.paidAt ? new Date(row.paidAt) : null,
    createdAt: new Date(row.createdAt),
  };
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  async findPendingRegistration(email: string) {
    await this.ensureInitialized();
    return this.prisma?.authOtpChallenge.findUnique({
      where: { email_purpose: { email, purpose: 'REGISTER' } },
      select: { passwordHash: true, expiresAt: true, consumedAt: true },
    });
  }

  async authDatabase(): Promise<PrismaClient> {
    return this.requirePrisma();
  }

  async requirePrisma(): Promise<PrismaClient> {
    await this.ensureInitialized();
    if (!this.prisma) {
      throw new ServiceUnavailableException('MySQL persistence is required');
    }
    return this.prisma;
  }

  async revokeSessions(userId: string): Promise<void> {
    await this.ensureInitialized();
    if (this.prisma) {
      await this.prisma.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
      return;
    }
    const user = this.mem.users.get(userId);
    if (user) user.sessionVersion = (user.sessionVersion ?? 0) + 1;
  }
  private mode: DatabaseDriverMode = 'in-memory-fallback';
  private prisma: PrismaClient | null = null;
  private mem: InMemoryStore = buildInitialStore(false);
  private initPromise: Promise<void> | null = null;

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureInitialized();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.prisma) {
      await this.prisma.$disconnect();
      this.prisma = null;
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initializeDriver();
    }
    await this.initPromise;
  }

  private async initializeDriver(): Promise<void> {
    if (this.config.dbMode === 'memory') {
      this.mem = buildInitialStore(this.config.nodeEnv !== 'test');
      return;
    }

    this.prisma = new PrismaClient({ datasourceUrl: this.config.databaseUrl });
    this.mode = 'prisma-mysql';
  }

  async refreshPlaylistCoversFromFirstSong(): Promise<void> {
    await this.ensureInitialized();

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const playlists = await this.prisma.playlist.findMany({
        include: {
          songs: {
            orderBy: { position: 'asc' },
            take: 1,
            include: { song: { select: { coverUrl: true } } },
          },
        },
      });
      for (const pl of playlists) {
        const firstCover = pl.songs[0]?.song?.coverUrl;
        if (
          firstCover &&
          !firstCover.startsWith('/covers/') &&
          (!pl.coverUrl || pl.coverUrl.startsWith('/covers/'))
        ) {
          await this.prisma.playlist.update({
            where: { id: pl.id },
            data: { coverUrl: firstCover },
          });
        }
      }
      return;
    }

    for (const playlist of this.mem.playlists.values()) {
      const firstSongId = playlist.songIds[0];
      const firstSong = firstSongId ? this.mem.songs.get(firstSongId) : undefined;
      if (
        firstSong?.coverUrl &&
        !firstSong.coverUrl.startsWith('/covers/') &&
        (!playlist.coverUrl || playlist.coverUrl.startsWith('/covers/'))
      ) {
        playlist.coverUrl = firstSong.coverUrl;
      }
    }
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`MySQL connection timed out after ${ms}ms`));
          }, ms);
        }),
      ]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async getHealth(): Promise<{
    driver: 'mysql';
    mode: 'prisma-mysql' | 'in-memory-fallback';
    connected: boolean;
  }> {
    await this.ensureInitialized();
    let connected = false;
    if (this.prisma) {
      try {
        await this.withTimeout(Promise.all([
          this.prisma.song.findFirst({ select: { id: true } }),
          this.prisma.authOtpChallenge.findFirst({ select: { id: true } }),
          this.prisma.musicSource.findFirst({ select: { id: true } }),
          this.prisma.listeningSession.findFirst({ select: { id: true } }),
        ]), 2500);
        connected = true;
      } catch {
        // Readiness can recover when MySQL comes back.
      }
    }
    return { driver: 'mysql', mode: this.mode, connected };
  }

  async resetForTesting(): Promise<void> {
    if (this.config.nodeEnv !== 'test' || this.config.dbMode !== 'memory') {
      throw new Error('Fixture reset requires explicit in-memory test mode');
    }
    await this.ensureInitialized();
    this.mem = buildInitialStore(false);
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.user.findUnique({ where: { id } });
      return row ? mapPrismaUser(row) : null;
    }
    const user = this.mem.users.get(id);
    return user ? cloneUser(user) : null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    const normalized = email.trim().toLowerCase();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.user.findUnique({
        where: { email: normalized },
      });
      return row ? mapPrismaUser(row) : null;
    }
    for (const user of this.mem.users.values()) {
      if (user.email.toLowerCase() === normalized) {
        return cloneUser(user);
      }
    }
    return null;
  }

  async findUserByGoogleId(googleId: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.user.findUnique({ where: { googleId } });
      return row ? mapPrismaUser(row) : null;
    }
    for (const user of this.mem.users.values()) {
      if (user.googleId === googleId) {
        return cloneUser(user);
      }
    }
    return null;
  }

  async createUser(input: {
    id?: string;
    email: string;
    passwordHash?: string | null;
    fullName: string;
    avatarUrl?: string | null;
    googleId?: string | null;
    role?: UserRole;
    planTier?: PlanTier;
  }): Promise<UserRecord> {
    await this.ensureInitialized();
    const normalizedEmail = input.email.trim().toLowerCase();
    const id = input.id ?? `user-${randomUUID()}`;

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const created = await this.prisma.user.create({
        data: {
          id,
          email: normalizedEmail,
          passwordHash: input.passwordHash ?? null,
          fullName: input.fullName.trim(),
          avatarUrl: input.avatarUrl ?? null,
          googleId: input.googleId ?? null,
          role: input.role ?? 'USER',
          planTier: input.planTier ?? 'FREE',
          vipExpiresAt: null,
        },
      });
      return mapPrismaUser(created);
    }

    for (const existing of this.mem.users.values()) {
      if (existing.email.toLowerCase() === normalizedEmail) {
        throw new Error(`Duplicate user email: ${normalizedEmail}`);
      }
      if (input.googleId && existing.googleId === input.googleId) {
        throw new Error(`Duplicate googleId: ${input.googleId}`);
      }
    }

    const user: UserRecord = {
      id,
      email: normalizedEmail,
      passwordHash: input.passwordHash ?? null,
      fullName: input.fullName.trim(),
      avatarUrl: input.avatarUrl ?? null,
      googleId: input.googleId ?? null,
      role: input.role ?? 'USER',
      planTier: input.planTier ?? 'FREE',
      vipExpiresAt: null,
      createdAt: new Date(),
    };
    this.mem.users.set(user.id, user);
    return cloneUser(user);
  }

  async updateUserGoogleLink(
    userId: string,
    googleId: string,
    avatarUrl?: string | null,
  ): Promise<UserRecord> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const updated = await this.prisma.user.update({
        where: { id: userId, AND: [{ googleId: null }, { status: 'ACTIVE' }] },
        data: {
          googleId,
          emailVerifiedAt: new Date(),
          ...(avatarUrl !== undefined ? { avatarUrl } : {}),
        },
      });
      return mapPrismaUser(updated);
    }

    const user = this.mem.users.get(userId);
    if (!user || user.googleId || user.status === 'SUSPENDED') {
      throw new Error(`User not found: ${userId}`);
    }
    user.googleId = googleId;
    if (avatarUrl !== undefined) {
      user.avatarUrl = avatarUrl;
    }
    return cloneUser(user);
  }

  async upgradeUserToVip(
    userId: string,
    vipExpiresAt: Date,
  ): Promise<UserRecord> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          planTier: 'VIP',
          vipExpiresAt,
        },
      });
      return mapPrismaUser(updated);
    }

    const user = this.mem.users.get(userId);
    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }
    user.planTier = 'VIP';
    user.vipExpiresAt = new Date(vipExpiresAt);
    return cloneUser(user);
  }

  async listSongs(params?: {
    mood?: string;
    query?: string;
    view?: 'discover' | 'charts' | 'library';
    userId?: string;
  }): Promise<SongDto[]> {
    await this.ensureInitialized();
    const effectiveUserId = params?.userId;
    const moodFilter = params?.mood?.trim().toLowerCase();
    const queryFilter = params?.query?.trim() ?? '';

    let dtos: SongDto[];
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const rows = await this.prisma.song.findMany({
        where: {
          ...visibleSongWhere,
          ...(moodFilter && moodFilter !== 'all' ? { mood: moodFilter as MoodType } : {}),
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: effectiveUserId
          ? {
              likedByUsers: {
                where: { userId: effectiveUserId },
                select: { userId: true },
              },
            }
          : undefined,
      });

      dtos = rows.map((row) =>
        mapSongToDto(
          row,
          Boolean(
            effectiveUserId &&
              (row as unknown as { likedByUsers?: { userId: string }[] }).likedByUsers?.length,
          ),
        ),
      );
    } else {
      const userLikes = effectiveUserId
        ? this.mem.likes.get(effectiveUserId)
        : undefined;
      dtos = Array.from(this.mem.songs.values())
        .filter((song) => {
          if (moodFilter && moodFilter !== 'all') {
            return song.mood === moodFilter;
          }
          return true;
        })
        .map((song) =>
          mapSongToDto(song, userLikes ? userLikes.has(song.id) : false),
        );
    }

    if (queryFilter.length > 0) {
      const lowerNeedle = queryFilter.toLowerCase();
      const normNeedle = normalizeSearchText(queryFilter);
      dtos = dtos.filter((song) => {
        const fields = [song.title, song.artist, song.album, song.moodLabel];
        return fields.some(
          (field) =>
            field.toLowerCase().includes(lowerNeedle) ||
            normalizeSearchText(field).includes(normNeedle),
        );
      });
    }

    if (params?.view === 'library') {
      dtos = dtos.filter((song) => song.liked);
    } else if (params?.view === 'charts') {
      if (this.prisma) {
        const qualified = await this.prisma.listeningSession.groupBy({
          by: ['songId'], where: { qualifiedAt: { not: null } }, _count: { _all: true },
        });
        const counts = new Map(qualified.map(row => [row.songId, row._count._all]));
        dtos = dtos.map(song => ({ ...song, playCount: counts.get(song.id) ?? 0 }));
      }
      dtos = [...dtos].sort((a, b) => b.playCount - a.playCount);
    }

    return dtos;
  }

  async findExistingSongIds(ids: string[]): Promise<Set<string>> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const songs = await this.prisma.song.findMany({
        where: { id: { in: ids }, ...visibleSongWhere },
        select: { id: true },
      });
      return new Set(songs.map(song => song.id));
    }
    return new Set(ids.filter(id => this.mem.songs.has(id)));
  }

  async findSongById(
    songId: string,
    userId?: string,
  ): Promise<SongDto | null> {
    await this.ensureInitialized();
    const effectiveUserId = userId;

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.song.findUnique({
        where: { id: songId, ...visibleSongWhere },
        include: effectiveUserId
          ? {
              likedByUsers: {
                where: { userId: effectiveUserId },
                select: { userId: true },
              },
            }
          : undefined,
      });
      if (!row) {
        return null;
      }
      return mapSongToDto(
        row,
        Boolean(
          effectiveUserId &&
            (row as unknown as { likedByUsers?: { userId: string }[] }).likedByUsers?.length,
        ),
      );
    }

    const song = this.mem.songs.get(songId);
    if (!song) {
      return null;
    }
    const userLikes = effectiveUserId
      ? this.mem.likes.get(effectiveUserId)
      : undefined;
    return mapSongToDto(song, userLikes ? userLikes.has(song.id) : false);
  }

  async upsertSong(
    input: UpsertSongInput,
    userId?: string,
  ): Promise<SongDto> {
    await this.ensureInitialized();
    const effectiveUserId = userId ?? (this.config.dbMode === 'memory' ? DEMO_USER_ID : undefined);
    const safeId = input.id.trim().slice(0, 64);
    const safeTitle = input.title.trim().slice(0, 200) || 'Untitled Track';
    const safeArtist = input.artist.trim().slice(0, 200) || 'Unknown Artist';
    const safeAlbum = input.album.trim().slice(0, 200) || 'YouTube Music';
    const safeDuration = Math.max(1, Math.round(input.duration));
    const safeBpm = Math.max(40, Math.min(220, Math.round(input.bpm)));
    const safeMoodLabel = input.moodLabel.trim().slice(0, 100);
    const resolvedAudioUrl = (
      input.audioUrl.trim() ||
      (input.youtubeVideoId
        ? `https://www.youtube.com/watch?v=${input.youtubeVideoId}`
        : '')
    ).slice(0, 500);
    const safeCoverUrl = input.coverUrl.trim().slice(0, 500);
    const safeLyricsUrl =
      input.lyricsUrl !== undefined
        ? (input.lyricsUrl?.trim().slice(0, 500) ?? null)
        : undefined;

    if (this.prisma) {
      const videoId = extractYoutubeVideoId(resolvedAudioUrl);
      const songId = await this.prisma.$transaction(async tx => {
        const source = videoId ? await tx.musicSource.findUnique({
          where: { provider_externalId: { provider: 'youtube', externalId: videoId } },
        }) : null;
        if (source?.attribution === originalCatalogAttribution) return source.songId;
        const legacy = !source && videoId ? await tx.song.findFirst({
          where: { OR: [{ id: safeId }, { audioUrl: resolvedAudioUrl }] }, orderBy: { id: 'asc' },
          select: { id: true },
        }) : null;
        const id = source?.songId ?? legacy?.id ?? (videoId ? randomUUID() : safeId);
        const songFields = { title: safeTitle, artist: safeArtist, album: safeAlbum,
          duration: safeDuration, audioUrl: resolvedAudioUrl, coverUrl: safeCoverUrl,
          ...(safeLyricsUrl !== undefined ? { lyricsUrl: safeLyricsUrl } : {}),
          mood: input.mood, moodLabel: safeMoodLabel, bpm: safeBpm };
        await tx.song.upsert({ where: { id }, update: songFields,
          create: { id, ...songFields, isVipOnly: input.isVipOnly ?? false } });
        if (videoId && !source) {
          await tx.musicSource.create({ data: { songId: id, provider: 'youtube', externalId: videoId,
            url: resolvedAudioUrl, attribution: 'YouTube playback embed' } });
        }
        return id;
      }).catch(async error => {
        if (!videoId || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        const source = await this.prisma!.musicSource.findUniqueOrThrow({
          where: { provider_externalId: { provider: 'youtube', externalId: videoId } },
        });
        return source.songId;
      });
      const persisted = await this.findSongById(songId, effectiveUserId);
      if (!persisted) throw new ServiceUnavailableException('Catalog write could not be read back');
      return persisted;
    }

    const existing = this.mem.songs.get(safeId);
    const record: SeedSongRecord = {
      id: safeId,
      title: safeTitle,
      artist: safeArtist,
      album: safeAlbum,
      duration: safeDuration,
      audioUrl: resolvedAudioUrl,
      coverUrl: safeCoverUrl,
      lyricsUrl:
        safeLyricsUrl !== undefined
          ? (safeLyricsUrl ?? '')
          : (existing?.lyricsUrl ?? ''),
      mood: input.mood,
      moodLabel: safeMoodLabel,
      bpm: safeBpm,
      playCount: existing?.playCount ?? input.playCount ?? 0,
      isVipOnly: existing?.isVipOnly ?? input.isVipOnly ?? false,
      createdAt: existing?.createdAt ?? new Date(),
    };
    this.mem.songs.set(safeId, record);

    const userLikes = effectiveUserId ? this.mem.likes.get(effectiveUserId) : undefined;
    const dto = mapSongToDto(
      record,
      userLikes ? userLikes.has(safeId) : false,
    );
    if (!dto.youtubeVideoId && input.youtubeVideoId) {
      dto.youtubeVideoId = input.youtubeVideoId;
    }
    return dto;
  }

  async updateSongMedia(
    id: string,
    patch: UpdateSongMediaPatch,
    userId?: string,
  ): Promise<SongDto | null> {
    await this.ensureInitialized();
    const effectiveUserId = userId ?? (this.config.dbMode === 'memory' ? DEMO_USER_ID : undefined);
    const resolvedAudioUrl =
      patch.audioUrl?.trim().slice(0, 500) ??
      (patch.youtubeVideoId
        ? `https://www.youtube.com/watch?v=${patch.youtubeVideoId.trim()}`
        : undefined);

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const existing = await this.prisma.song.findUnique({
        where: { id, ...visibleSongWhere, sources: { none: { attribution: originalCatalogAttribution } } },
        select: { id: true },
      });
      if (!existing) {
        return null;
      }
      await this.prisma.song.update({
        where: { id },
        data: {
          ...(resolvedAudioUrl !== undefined
            ? { audioUrl: resolvedAudioUrl }
            : {}),
          ...(patch.coverUrl !== undefined
            ? { coverUrl: patch.coverUrl.trim().slice(0, 500) }
            : {}),
          ...(patch.lyricsUrl !== undefined
            ? { lyricsUrl: patch.lyricsUrl?.trim().slice(0, 500) ?? null }
            : {}),
          ...(patch.duration !== undefined
            ? { duration: Math.max(1, Math.round(patch.duration)) }
            : {}),
        },
      });
      return this.findSongById(id, effectiveUserId);
    }

    const song = this.mem.songs.get(id);
    if (!song) {
      return null;
    }
    if (resolvedAudioUrl !== undefined) {
      song.audioUrl = resolvedAudioUrl;
    }
    if (patch.coverUrl !== undefined) {
      song.coverUrl = patch.coverUrl.trim().slice(0, 500);
    }
    if (patch.lyricsUrl !== undefined) {
      song.lyricsUrl = patch.lyricsUrl?.trim().slice(0, 500) ?? '';
    }
    if (patch.duration !== undefined) {
      song.duration = Math.max(1, Math.round(patch.duration));
    }

    const dto = await this.findSongById(id, effectiveUserId);
    if (dto && !dto.youtubeVideoId && patch.youtubeVideoId) {
      dto.youtubeVideoId = patch.youtubeVideoId;
    }
    return dto;
  }

  async incrementSongPlayCount(songId: string): Promise<SongDto | null> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const existing = await this.prisma.song.findUnique({
        where: { id: songId, ...visibleSongWhere },
        select: { id: true },
      });
      if (!existing) {
        return null;
      }
      await this.prisma.song.update({
        where: { id: songId },
        data: { playCount: { increment: 1 } },
      });
      return this.findSongById(songId, DEMO_USER_ID);
    }

    const song = this.mem.songs.get(songId);
    if (!song) {
      return null;
    }
    song.playCount += 1;
    return this.findSongById(songId, DEMO_USER_ID);
  }

  async toggleSongLike(
    userId: string,
    songId: string,
  ): Promise<{ songId: string; liked: boolean } | null> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const song = await this.prisma.song.findUnique({
        where: { id: songId, ...visibleSongWhere },
        select: { id: true },
      });
      if (!song) {
        return null;
      }
      const existing = await this.prisma.userSongLike.findUnique({
        where: { userId_songId: { userId, songId } },
      });
      if (existing) {
        await this.prisma.userSongLike.delete({
          where: { userId_songId: { userId, songId } },
        });
        return { songId, liked: false };
      }
      await this.prisma.userSongLike.create({
        data: { userId, songId },
      });
      return { songId, liked: true };
    }

    if (!this.mem.songs.has(songId)) {
      return null;
    }
    let userLikes = this.mem.likes.get(userId);
    if (!userLikes) {
      userLikes = new Set();
      this.mem.likes.set(userId, userLikes);
    }
    if (userLikes.has(songId)) {
      userLikes.delete(songId);
      return { songId, liked: false };
    }
    userLikes.add(songId);
    return { songId, liked: true };
  }

  async setSongLike(userId: string, songId: string, liked: boolean) {
    await this.ensureInitialized();
    if (this.prisma) {
      const song = await this.prisma.song.findUnique({ where: { id: songId, ...visibleSongWhere }, select: { id: true } });
      if (!song) return null;
      if (liked) await this.prisma.userSongLike.createMany({ data: { userId, songId }, skipDuplicates: true });
      else await this.prisma.userSongLike.deleteMany({ where: { userId, songId } });
      return { songId, liked };
    }
    const song = await this.findSongById(songId, userId);
    if (!song) return null;
    return song.liked === liked ? { songId, liked } : this.toggleSongLike(userId, songId);
  }

  async listPlaylists(userId?: string): Promise<PlaylistDto[]> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const rows = await this.prisma.playlist.findMany({
        where: userId
          ? { OR: [{ isPublic: true }, { userId }] }
          : { isPublic: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: {
          songs: {
            where: { song: visibleSongWhere },
            orderBy: { position: 'asc' },
            select: { songId: true },
          },
        },
      });
      return rows.map((row) => {
        const songIds = row.songs.map((entry) => entry.songId);
        const dto: PlaylistDto = {
          id: row.id,
          userId: row.userId,
          title: row.title,
          description: row.description,
          coverUrl: row.coverUrl,
          songIds,
          songsCount: songIds.length,
          isAiGenerated: row.isAiGenerated,
          isPublic: row.isPublic,
          revision: row.revision,
        };
        if (row.mood) {
          dto.mood = row.mood as MoodType;
        }
        return dto;
      });
    }

    return Array.from(this.mem.playlists.values())
      .filter((p) => p.isPublic || (userId !== undefined && p.userId === userId))
      .sort(
        (a, b) =>
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      )
      .map(clonePlaylist);
  }

  async findPlaylistById(playlistId: string): Promise<PlaylistDto | null> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.playlist.findUnique({
        where: { id: playlistId },
        include: {
          songs: {
            where: { song: visibleSongWhere },
            orderBy: { position: 'asc' },
            select: { songId: true },
          },
        },
      });
      if (!row) {
        return null;
      }
      const songIds = row.songs.map((entry) => entry.songId);
      const dto: PlaylistDto = {
        id: row.id,
        userId: row.userId,
        title: row.title,
        description: row.description,
        coverUrl: row.coverUrl,
        songIds,
        songsCount: songIds.length,
        isAiGenerated: row.isAiGenerated,
        isPublic: row.isPublic,
        revision: row.revision,
      };
      if (row.mood) {
        dto.mood = row.mood as MoodType;
      }
      return dto;
    }

    const playlist = this.mem.playlists.get(playlistId);
    return playlist ? clonePlaylist(playlist) : null;
  }

  async createPlaylist(input: {
    id?: string;
    userId?: string | null;
    title: string;
    description?: string;
    coverUrl?: string;
    mood?: MoodType;
    isAiGenerated?: boolean;
    isPublic?: boolean;
    songIds?: string[];
  }): Promise<PlaylistDto> {
    await this.ensureInitialized();
    const id = input.id ?? `pl-${randomUUID()}`;
    const uniqueInputIds = deduplicateOrdered(input.songIds ?? []);
    const firstSong =
      uniqueInputIds.length > 0
        ? await this.findSongById(uniqueInputIds[0])
        : null;
    const coverUrl =
      input.coverUrl ??
      firstSong?.coverUrl ??
      (input.mood ? MOOD_DEFAULT_COVER[input.mood] : '/covers/cover-1.svg');

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const existingSongs =
        uniqueInputIds.length > 0
          ? await this.prisma.song.findMany({
              where: { id: { in: uniqueInputIds }, ...visibleSongWhere },
              select: { id: true },
            })
          : [];
      const validSongSet = new Set(existingSongs.map((s) => s.id));
      const validSongIds = uniqueInputIds.filter((sid) =>
        validSongSet.has(sid),
      );

      await this.prisma.playlist.create({
        data: {
          id,
          userId: input.userId ?? null,
          title: input.title,
          description: input.description ?? '',
          coverUrl,
          mood: input.mood ?? null,
          isAiGenerated: input.isAiGenerated ?? false,
          isPublic: input.isPublic ?? true,
          songs:
            validSongIds.length > 0
              ? {
                  create: validSongIds.map((songId, index) => ({
                    songId,
                    position: index,
                  })),
                }
              : undefined,
        },
      });
      const created = await this.findPlaylistById(id);
      if (!created) {
        throw new Error(`Failed to reload created playlist: ${id}`);
      }
      return created;
    }

    const validSongIds = uniqueInputIds.filter((sid) => this.mem.songs.has(sid));
    const record: InMemoryPlaylistRecord = {
      id,
      userId: input.userId ?? null,
      title: input.title,
      description: input.description ?? '',
      coverUrl,
      mood: input.mood ?? null,
      isAiGenerated: input.isAiGenerated ?? false,
      isPublic: input.isPublic ?? true,
      songIds: validSongIds,
      createdAt: new Date(),
    };
    this.mem.playlists.set(id, record);
    return clonePlaylist(record);
  }

  async updatePlaylistSongs(
    playlistId: string,
    songIds: string[],
    ownerId: string,
    revision?: number,
  ): Promise<PlaylistDto | null> {
    await this.ensureInitialized();
    const uniqueInputIds = deduplicateOrdered(songIds);

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const existingPlaylist = await this.prisma.playlist.findUnique({
        where: { id: playlistId, userId: ownerId },
        select: { id: true, revision: true },
      });
      if (!existingPlaylist) {
        return null;
      }

      const existingSongs =
        uniqueInputIds.length > 0
          ? await this.prisma.song.findMany({
              where: { id: { in: uniqueInputIds }, ...visibleSongWhere },
              select: { id: true },
            })
          : [];
      const validSongSet = new Set(existingSongs.map((s) => s.id));
      const validSongIds = uniqueInputIds.filter((sid) =>
        validSongSet.has(sid),
      );

      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.playlist.updateMany({
          where: { id: playlistId, userId: ownerId, revision: revision ?? existingPlaylist.revision },
          data: { revision: { increment: 1 } },
        });
        if (!changed.count) throw new ConflictException('Playlist changed. Reload it before saving.');
        await tx.playlistSong.deleteMany({ where: { playlistId, song: visibleSongWhere } });
        if (validSongIds.length > 0) {
          await tx.playlistSong.createMany({
            data: validSongIds.map((songId, index) => ({
              playlistId,
              songId,
              position: index,
            })),
          });
        }
      });

      return this.findPlaylistById(playlistId);
    }

    const playlist = this.mem.playlists.get(playlistId);
    if (!playlist || playlist.userId !== ownerId) {
      return null;
    }
    playlist.songIds = uniqueInputIds.filter((sid) => this.mem.songs.has(sid));
    return clonePlaylist(playlist);
  }

  async setPlaylistVisibility(playlistId: string, ownerId: string, isPublic: boolean) {
    await this.ensureInitialized();
    if (this.prisma) {
      const result = await this.prisma.playlist.updateMany({
        where: { id: playlistId, userId: ownerId },
        data: { isPublic, revision: { increment: 1 } },
      });
      return result.count ? this.findPlaylistById(playlistId) : null;
    }
    const playlist = this.mem.playlists.get(playlistId);
    if (!playlist || playlist.userId !== ownerId) return null;
    playlist.isPublic = isPublic;
    return clonePlaylist(playlist);
  }

  async createAiChatLog(input: {
    userId?: string | null;
    userMessage: string;
    aiReply: string;
    detectedMood: string;
    targetBpm: number;
    generatedPlaylistId?: string | null;
  }): Promise<AiChatLogRecord> {
    await this.ensureInitialized();
    const id = `ai-${randomUUID()}`;

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.aiChatLog.create({
        data: {
          id,
          userId: input.userId ?? null,
          userMessage: input.userMessage,
          aiReply: input.aiReply,
          detectedMood: input.detectedMood,
          targetBpm: input.targetBpm,
          generatedPlaylistId: input.generatedPlaylistId ?? null,
        },
      });
      return {
        id: row.id,
        userId: row.userId,
        userMessage: row.userMessage,
        aiReply: row.aiReply,
        detectedMood: row.detectedMood,
        targetBpm: row.targetBpm,
        generatedPlaylistId: row.generatedPlaylistId,
        createdAt: new Date(row.createdAt),
      };
    }

    const record: AiChatLogRecord = {
      id,
      userId: input.userId ?? null,
      userMessage: input.userMessage,
      aiReply: input.aiReply,
      detectedMood: input.detectedMood,
      targetBpm: input.targetBpm,
      generatedPlaylistId: input.generatedPlaylistId ?? null,
      createdAt: new Date(),
    };
    this.mem.aiChatLogs.push(record);
    return cloneAiChatLog(record);
  }

  async listAiChatLogs(
    userId?: string,
    limit = 20,
  ): Promise<AiChatLogRecord[]> {
    await this.ensureInitialized();
    const safeLimit = Math.max(1, Math.min(100, limit));

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const rows = await this.prisma.aiChatLog.findMany({
        where: userId !== undefined ? { userId } : undefined,
        orderBy: { createdAt: 'desc' },
        take: safeLimit,
      });
      return rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        userMessage: row.userMessage,
        aiReply: row.aiReply,
        detectedMood: row.detectedMood,
        targetBpm: row.targetBpm,
        generatedPlaylistId: row.generatedPlaylistId,
        createdAt: new Date(row.createdAt),
      }));
    }

    return this.mem.aiChatLogs
      .filter((log) => (userId !== undefined ? log.userId === userId : true))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, safeLimit)
      .map(cloneAiChatLog);
  }

  async createPaymentTransaction(input: {
    txnRef: string;
    userId: string;
    amountVnd: number;
  }): Promise<PaymentTransactionRecord> {
    await this.ensureInitialized();
    const id = `pay-${randomUUID()}`;

    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.paymentTransaction.create({
        data: {
          id,
          txnRef: input.txnRef,
          userId: input.userId,
          amountVnd: input.amountVnd,
          status: 'PENDING',
        },
      });
      return mapPrismaPayment(row);
    }

    if (this.mem.payments.has(input.txnRef)) {
      throw new Error(`Duplicate txnRef: ${input.txnRef}`);
    }
    const record: PaymentTransactionRecord = {
      id,
      txnRef: input.txnRef,
      userId: input.userId,
      amountVnd: input.amountVnd,
      status: 'PENDING',
      vnpTransactionNo: null,
      rawIpnPayload: null,
      paidAt: null,
      createdAt: new Date(),
    };
    this.mem.payments.set(input.txnRef, record);
    return clonePayment(record);
  }

  async findPaymentByTxnRef(
    txnRef: string,
  ): Promise<PaymentTransactionRecord | null> {
    await this.ensureInitialized();
    if (this.mode === 'prisma-mysql' && this.prisma) {
      const row = await this.prisma.paymentTransaction.findUnique({
        where: { txnRef },
      });
      return row ? mapPrismaPayment(row) : null;
    }

    const payment = this.mem.payments.get(txnRef);
    return payment ? clonePayment(payment) : null;
  }

  async confirmPaymentAndUpgradeVip(input: {
    txnRef: string;
    vnpTransactionNo: string;
    rawIpnPayload: Record<string, unknown>;
    paidStatus: 'PAID' | 'FAILED';
    vipDays?: number;
  }): Promise<{
    outcome:
      | 'NOT_FOUND'
      | 'ALREADY_CONFIRMED'
      | 'UPDATED_PAID'
      | 'UPDATED_FAILED';
    transaction?: PaymentTransactionRecord;
    user?: UserRecord;
  }> {
    await this.ensureInitialized();
    const vipDays = input.vipDays ?? 30;

    if (this.mode === 'prisma-mysql' && this.prisma) {
      return this.prisma.$transaction(async (tx) => {
        const existing = await tx.paymentTransaction.findUnique({
          where: { txnRef: input.txnRef },
        });
        if (!existing) {
          return { outcome: 'NOT_FOUND' };
        }
        if (existing.status !== 'PENDING') {
          return {
            outcome: 'ALREADY_CONFIRMED',
            transaction: mapPrismaPayment(existing),
          };
        }

        const now = new Date();
        const claimed = await tx.paymentTransaction.updateMany({
          where: { txnRef: input.txnRef, status: 'PENDING' },
          data: {
            status: input.paidStatus,
            vnpTransactionNo: input.vnpTransactionNo,
            rawIpnPayload: input.rawIpnPayload as Prisma.InputJsonValue,
            paidAt: input.paidStatus === 'PAID' ? now : null,
          },
        });
        if (!claimed.count) return { outcome: 'ALREADY_CONFIRMED' };
        const updatedPaid = await tx.paymentTransaction.findUniqueOrThrow({ where: { txnRef: input.txnRef } });
        if (input.paidStatus === 'FAILED') {
          return { outcome: 'UPDATED_FAILED', transaction: mapPrismaPayment(updatedPaid) };
        }

        const [lockedUser] = await tx.$queryRaw<{ vipExpiresAt: Date | null }[]>
          `SELECT vip_expires_at AS vipExpiresAt FROM users WHERE id = ${existing.userId} FOR UPDATE`;
        const existingUser = lockedUser;
        const vipExpiresAt = new Date(Math.max(existingUser?.vipExpiresAt?.getTime() ?? 0, now.getTime()) + vipDays * 86_400_000);

        const updatedUser = existingUser
          ? await tx.user.update({
              where: { id: existing.userId },
              data: {
                planTier: 'VIP',
                vipExpiresAt,
              },
            })
          : null;

        return {
          outcome: 'UPDATED_PAID',
          transaction: mapPrismaPayment(updatedPaid),
          user: updatedUser ? mapPrismaUser(updatedUser) : undefined,
        };
      });
    }

    const payment = this.mem.payments.get(input.txnRef);
    if (!payment) {
      return { outcome: 'NOT_FOUND' };
    }
    if (payment.status !== 'PENDING') {
      return {
        outcome: 'ALREADY_CONFIRMED',
        transaction: clonePayment(payment),
      };
    }

    if (input.paidStatus === 'FAILED') {
      payment.status = 'FAILED';
      payment.vnpTransactionNo = input.vnpTransactionNo;
      payment.rawIpnPayload = { ...input.rawIpnPayload };
      return {
        outcome: 'UPDATED_FAILED',
        transaction: clonePayment(payment),
      };
    }

    const now = new Date();
    payment.status = 'PAID';
    payment.vnpTransactionNo = input.vnpTransactionNo;
    payment.rawIpnPayload = { ...input.rawIpnPayload };
    payment.paidAt = now;

    const user = this.mem.users.get(payment.userId);
    if (user) {
      const baseMs =
        user.vipExpiresAt && user.vipExpiresAt.getTime() > now.getTime()
          ? user.vipExpiresAt.getTime()
          : now.getTime();
      user.planTier = 'VIP';
      user.vipExpiresAt = new Date(baseMs + vipDays * 86_400_000);
    }

    return {
      outcome: 'UPDATED_PAID',
      transaction: clonePayment(payment),
      user: user ? cloneUser(user) : undefined,
    };
  }
}
