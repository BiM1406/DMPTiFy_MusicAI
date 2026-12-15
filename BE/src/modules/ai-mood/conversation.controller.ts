import { once } from 'node:events';
import { Body, Controller, HttpException, Inject, Optional, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators.js';
import { AppConfigService } from '../../config/env.config.js';
import { YouTubeDataApiService, type YouTubeTrackDto } from '../youtube/youtube-data-api.service.js';
import { GeminiClient } from './gemini.client.js';
import { chatError, intents, type ChatIntent, type ChatTurn } from './conversation-protocol.js';

const RECOMMENDATION_INTENTS: ReadonlySet<ChatIntent> = new Set([
  'MUSIC_DISCUSSION',
  'MUSIC_RECOMMENDATION',
  'MOOD_RECOMMENDATION',
  'MUSIC_SEARCH',
  'PLAYBACK_REQUEST',
  'FOLLOW_UP',
  'EMOTIONAL_SUPPORT',
]);

const IGNORED_SONG_CANDIDATES =
  /^(?:lưu ý|gợi ý|thể loại|tâm trạng|mẹo|chủ đề|danh sách|tên bài(?:\s+hát)?(?:\s*-\s*(?:tên\s+)?nghệ sĩ)?)$/i;

export function extractSongQueriesFromReply(text: string): string[] {
  const seen = new Set<string>();
  const queries: string[] = [];

  const pushCandidate = (raw: string) => {
    const cleaned = raw
      .replace(/^(?:#?\d+[.)]\s*|[-–•]\s*)/, '')
      .replace(/[:：]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length < 2 || cleaned.length > 100 || IGNORED_SONG_CANDIDATES.test(cleaned)) {
      return;
    }
    const key = cleaned.normalize('NFC').toLowerCase();
    if (!seen.has(key) && queries.length < 5) {
      seen.add(key);
      queries.push(cleaned);
    }
  };

  for (const match of text.matchAll(/\*\*([^*\n]{2,90})\*\*(?:\s*[-–—]\s*([^\n(*:]{2,50}))?/g)) {
    const boldPart = match[1].trim();
    if (/[:：]$/.test(boldPart)) continue;
    const trailingArtist = match[2]?.trim();
    const combined =
      trailingArtist && !/\s[-–—]\s/.test(boldPart) ? `${boldPart} - ${trailingArtist}` : boldPart;
    pushCandidate(combined);
    if (queries.length >= 5) return queries;
  }

  if (queries.length === 0) {
    for (const match of text.matchAll(
      /^\s*(?:\d+[.)]|[-•*])\s+([^*\n:]{2,60}\s+[-–—]\s+[^*\n:(]{2,50})/gm,
    )) {
      pushCandidate(match[1]);
      if (queries.length >= 5) break;
    }
  }

  return queries;
}

@Controller('v1/ai')
export class ConversationController {
  private readonly buckets = new Map<string, { count: number; expires: number }>();
  private active = 0;

  constructor(
    @Inject(GeminiClient) private readonly gemini: GeminiClient,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Optional() @Inject(YouTubeDataApiService) private readonly youtubeApi?: YouTubeDataApiService,
  ) {}

  private async resolveYouTubeRecommendations(
    intent: ChatIntent,
    fullReply: string,
    signal: AbortSignal,
  ): Promise<YouTubeTrackDto[]> {
    if (!this.youtubeApi || !RECOMMENDATION_INTENTS.has(intent) || signal.aborted) return [];
    const settings = this.config.youtube;
    if (!settings?.enabled || !settings.apiKey) return [];
    const queries = extractSongQueriesFromReply(fullReply);
    if (queries.length === 0) return [];

    const settled = await Promise.allSettled(
      queries.map((q) => this.youtubeApi!.searchTracks({ q, maxResults: 1, timeoutMs: 3000 })),
    );
    if (signal.aborted) return [];
    const tracks: YouTubeTrackDto[] = [];
    const seenIds = new Set<string>();
    for (const result of settled) {
      if (result.status !== 'fulfilled') continue;
      const first = result.value.items[0];
      if (first && !seenIds.has(first.videoId)) {
        seenIds.add(first.videoId);
        tracks.push(first);
      }
    }
    return tracks;
  }

  private turns(input: unknown): ChatTurn[] {
    const settings = this.config.aiChat;
    const invalid = () => chatError(400, 'INVALID_REQUEST', 'Tin nhắn hoặc lịch sử trò chuyện không hợp lệ.');
    if (!input || typeof input !== 'object') throw invalid();
    const { message, conversationId, history } = input as Record<string, unknown>;
    if (typeof message !== 'string' || !message.trim() || message.length > settings.maxInput ||
        typeof conversationId !== 'string' || !/^[\w-]{16,80}$/.test(conversationId) ||
        !Array.isArray(history) || history.length > settings.historyLimit || history.length % 2) throw invalid();
    let length = message.length;
    const turns: ChatTurn[] = history.map((entry, index) => {
      const role = index % 2 === 0 ? 'user' : 'assistant';
      if (!entry || entry.role !== role || typeof entry.content !== 'string' || !entry.content.trim() ||
          entry.content.length > (role === 'user' ? settings.maxInput : 12000)) throw invalid();
      length += entry.content.length;
      return { role, content: entry.content };
    });
    if (length > 24000) throw invalid();
    return [...turns, { role: 'user', content: message.trim() }];
  }

  private limit(ip: string, response: Response) {
    const { rateLimit, rateWindowMs } = this.config.aiChat;
    const now = Date.now();
    let bucket = this.buckets.get(ip);
    if (!bucket || bucket.expires <= now) {
      if (this.buckets.size >= 1000) {
        for (const [key, value] of this.buckets) if (value.expires <= now) this.buckets.delete(key);
        if (this.buckets.size >= 1000) throw chatError(429, 'AI_CHAT_BUSY', 'Trợ lý đang bận. Vui lòng thử lại sau.');
      }
      bucket = { count: 0, expires: now + rateWindowMs };
      this.buckets.set(ip, bucket);
    }
    if (bucket.count >= rateLimit || this.active >= 4) {
      response.setHeader('Retry-After', bucket.count >= rateLimit ? Math.ceil((bucket.expires - now) / 1000) : 2);
      throw chatError(429, 'AI_CHAT_RATE_LIMITED', 'Đã đạt giới hạn sử dụng. Vui lòng thử lại sau.');
    }
    bucket.count++;
  }

  @Public()
  @Post('conversation')
  async converse(@Body() body: unknown, @Req() request: Request, @Res() response: Response) {
    const turns = this.turns(body);
    this.limit(request.ip ?? request.socket.remoteAddress ?? 'local', response);
    this.active++;
    const cancellation = new AbortController();
    const close = () => cancellation.abort();
    response.once('close', close);
    const send = async (event: object) => {
      if (!response.write(JSON.stringify(event) + '\n')) await once(response, 'drain', { signal: cancellation.signal });
    };
    let opening = '';
    let fullReply = '';
    let intent: ChatIntent = 'CASUAL_CHAT';
    let started = false;
    let hasText = false;
    let completed = false;
    try {
      for await (let text of this.gemini.conversation(turns, cancellation.signal)) {
        if (!started) {
          opening += text;
          const newline = opening.indexOf('\n');
          if (newline < 0 && opening.length < 64) continue;
          const label = opening.slice(0, newline).trim() as ChatIntent;
          if (newline >= 0 && intents.includes(label)) {
            intent = label;
            text = opening.slice(newline + 1);
          } else text = opening;
          started = true;
          response.status(200).set({
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Cache-Control': 'no-store, no-transform',
            'X-Accel-Buffering': 'no',
          });
          await send({ type: 'intent', intent });
        }
        if (text) {
          fullReply += text;
          hasText ||= Boolean(text.trim());
          await send({ type: 'delta', text });
        }
      }
      if (!started && opening.trim() && !intents.includes(opening.trim() as ChatIntent)) {
        response.status(200).set('Content-Type', 'application/x-ndjson; charset=utf-8').set('Cache-Control', 'no-store');
        fullReply += opening;
        await send({ type: 'delta', text: opening });
        hasText = true;
      }
      if (!hasText) throw chatError(502, 'EMPTY_RESPONSE', 'Gemini chưa trả về nội dung.');

      let recTimeout: ReturnType<typeof setTimeout> | undefined;
      const recommendations = await Promise.race([
        this.resolveYouTubeRecommendations(intent, fullReply, cancellation.signal).catch(() => []),
        new Promise<YouTubeTrackDto[]>((resolve) => {
          recTimeout = setTimeout(() => resolve([]), 3800);
        }),
      ]).finally(() => {
        if (recTimeout) clearTimeout(recTimeout);
      });

      if (recommendations.length > 0 && !cancellation.signal.aborted) {
        await send({ type: 'recommendations', tracks: recommendations });
      }
      if (!cancellation.signal.aborted) {
        await send({ type: 'done', provider: 'gemini', intent });
        completed = true;
      }
    } catch (error) {
      if (cancellation.signal.aborted || completed) return;
      const failure = error instanceof HttpException
        ? error
        : response.headersSent
          ? chatError(502, 'STREAM_INTERRUPTED', 'Luồng phản hồi từ AI bị ngắt giữa chừng.')
          : chatError(503, 'GEMINI_SERVICE_UNAVAILABLE', 'Trợ lý AI đang tạm thời không khả dụng.');
      const payload = failure.getResponse();
      if (!response.headersSent) {
        if (typeof payload === 'object' && 'retryAfter' in payload) response.setHeader('Retry-After', String(payload.retryAfter));
        response.status(failure.getStatus()).json({ error: payload });
      } else if (!response.destroyed) {
        await send({ type: 'error', error: payload }).catch(() => undefined);
      }
    } finally {
      this.active--;
      response.off('close', close);
      if (!response.destroyed) response.end();
    }
  }
}
