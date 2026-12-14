import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  type AiChatLogRecord,
  type MoodType,
  type PlaylistDto,
  type SongDto,
} from '../../common/types/domain.types.js';
import { AppConfigService } from '../../config/env.config.js';
import { DatabaseService } from '../../database/database.service.js';
import { YouTubeMusicService } from '../youtube/youtube-music.service.js';
import { GeminiClient } from './gemini.client.js';
import { MoodFallbackEngine } from './mood-fallback.engine.js';

const VPOP_MOOD_QUERY: Record<MoodType, string> = {
  chill: 'nhạc chill việt nam nhẹ nhàng',
  sad: 'nhạc buồn tâm trạng vpop',
  energetic: 'nhạc trẻ sôi động vpop',
  focus: 'nhạc piano lofi tập trung không lời',
  acoustic: 'nhạc acoustic việt nam mộc mạc',
};

export interface AiChatRequestDto {
  message: string;
  createPlaylist?: boolean;
  conversationId?: string;
}

export interface AiChatResponseDto {
  replyText: string;
  detectedMood: string;
  moodCode: MoodType;
  targetBpm: number;
  provider: 'gemini-2.5-flash' | 'fallback-engine';
  recommendedSongs: SongDto[];
  generatedPlaylist: PlaylistDto | null;
  conversationId?: string;
}

@Injectable()
export class AiMoodService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(GeminiClient) private readonly geminiClient: GeminiClient,
    @Inject(MoodFallbackEngine) private readonly fallbackEngine: MoodFallbackEngine,
    @Optional() @Inject(AppConfigService) private readonly config?: AppConfigService,
    @Optional() @Inject(YouTubeMusicService) private readonly youTubeMusic?: YouTubeMusicService,
  ) {}

  async chat(
    dto: AiChatRequestDto,
    userId?: string,
  ): Promise<AiChatResponseDto> {
    if (!dto || typeof dto.message !== 'string') {
      throw new BadRequestException('message is required');
    }

    const trimmedMessage = dto.message.trim();
    if (!trimmedMessage) {
      throw new BadRequestException('message cannot be empty');
    }
    if (dto.message.length > 2000) {
      throw new BadRequestException('message must be at most 2000 characters');
    }
    if (dto.conversationId !== undefined) {
      if (typeof dto.conversationId !== 'string' || !userId) throw new BadRequestException('Invalid conversation');
      await this.conversation(userId, dto.conversationId);
    }

    const geminiResult = await this.geminiClient.analyzeMood(trimmedMessage);
    const provider: 'gemini-2.5-flash' | 'fallback-engine' = geminiResult
      ? 'gemini-2.5-flash'
      : 'fallback-engine';
    const analysis = geminiResult ?? this.fallbackEngine.analyze(trimmedMessage);

    let catalogSongs = await this.database.listSongs({ userId });
    const moodMatches = catalogSongs.filter((song) => song.mood === analysis.mood);
    if (
      this.youTubeMusic &&
      this.config &&
      this.config.nodeEnv !== 'test' &&
      this.config.youtubeApiKey.trim().length > 0 &&
      (moodMatches.length < 3 || !moodMatches.some((song) => Boolean(song.youtubeVideoId)))
    ) {
      try {
        const enriched = await this.youTubeMusic.searchAndCacheTracks(
          VPOP_MOOD_QUERY[analysis.mood],
          { mood: analysis.mood, maxResults: 4, userId },
        );
        if (enriched.length > 0) {
          catalogSongs = await this.database.listSongs({ userId });
        }
      } catch {
        // Keep AI mood chat resilient if YouTube enrichment fails
      }
    }

    const recommendedSongs = this.rankSongs(catalogSongs.filter(song => !song.isVipOnly && song.audioUrl), analysis.mood, analysis.targetBpm);

    let generatedPlaylist: PlaylistDto | null = null;
    let conversationId: string | undefined;
    const turn = { userMessage: trimmedMessage, aiReply: analysis.empathyReply,
      detectedMood: analysis.moodLabel, targetBpm: analysis.targetBpm };
    if (userId && this.config?.dbMode === 'mysql') {
      const db = await this.database.requirePrisma();
      const persisted = await db.$transaction(async tx => {
        const conversation = dto.conversationId
          ? await tx.aiConversation.update({ where: { id: dto.conversationId, userId }, data: { updatedAt: new Date() } })
          : await tx.aiConversation.create({ data: { userId, title: trimmedMessage.slice(0, 120) } });
        const playlist = dto.createPlaylist === true ? await tx.playlist.create({ data: {
          id: randomUUID(), userId, title: analysis.playlistTitle.slice(0, 120),
          description: 'Playlist AI gợi ý theo tâm trạng', mood: analysis.mood,
          coverUrl: recommendedSongs[0]?.coverUrl ?? '/covers/cover-1.svg', isAiGenerated: true,
          songs: { create: recommendedSongs.map((song, position) => ({ songId: song.id, position })) },
        } }) : null;
        await tx.aiChatLog.create({ data: {
          id: randomUUID(), userId, ...turn, conversationId: conversation.id, generatedPlaylistId: playlist?.id,
        } });
        return { conversation, playlist };
      });
      conversationId = persisted.conversation.id;
      if (persisted.playlist) generatedPlaylist = await this.database.findPlaylistById(persisted.playlist.id);
    } else if (userId && dto.createPlaylist === true) {
      generatedPlaylist = await this.database.createPlaylist({
        userId,
        title: analysis.playlistTitle,
        description: `Playlist AI gợi ý theo tâm trạng: ${analysis.moodLabel}`,
        coverUrl: recommendedSongs[0]?.coverUrl ?? '/covers/cover-1.svg',
        mood: analysis.mood,
        isAiGenerated: true,
        isPublic: false,
        songIds: recommendedSongs.map((song) => song.id),
      });
    }

    if (userId && this.config?.dbMode !== 'mysql') {
      await this.database.createAiChatLog({ userId, ...turn, generatedPlaylistId: generatedPlaylist?.id ?? null });
    }

    return {
      replyText: analysis.empathyReply,
      detectedMood: analysis.moodLabel,
      moodCode: analysis.mood,
      targetBpm: analysis.targetBpm,
      provider,
      recommendedSongs,
      generatedPlaylist,
      ...(conversationId ? { conversationId } : {}),
    };
  }

  async getHistory(userId: string): Promise<AiChatLogRecord[]> {
    return this.database.listAiChatLogs(userId);
  }

  async conversations(userId: string) {
    const db = await this.database.requirePrisma();
    return db.aiConversation.findMany({ where: { userId }, take: 50, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] });
  }

  async conversation(userId: string, id: string) {
    const db = await this.database.requirePrisma();
    const row = await db.aiConversation.findUnique({
      where: { id, userId },
      include: { turns: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 } },
    });
    if (!row) throw new NotFoundException('Conversation not found');
    return { ...row, turns: row.turns.reverse() };
  }

  async deleteConversation(userId: string, id: string) {
    const db = await this.database.requirePrisma();
    const deleted = await db.aiConversation.deleteMany({ where: { id, userId } });
    if (!deleted.count) throw new NotFoundException('Conversation not found');
    return { deleted: true };
  }

  private rankSongs(songs: SongDto[], moodCode: MoodType, targetBpm: number): SongDto[] {
    const ranked = [...songs].sort((a, b) => {
      const aMatch = a.mood === moodCode ? 0 : 1;
      const bMatch = b.mood === moodCode ? 0 : 1;
      if (aMatch !== bMatch) {
        return aMatch - bMatch;
      }

      const aBpmDiff = Math.abs(a.bpm - targetBpm);
      const bBpmDiff = Math.abs(b.bpm - targetBpm);
      if (aBpmDiff !== bBpmDiff) {
        return aBpmDiff - bBpmDiff;
      }

      return b.playCount - a.playCount;
    });

    return ranked.slice(0, Math.min(3, ranked.length));
  }
}
