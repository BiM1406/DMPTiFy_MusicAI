import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config/env.config.js';

export type MusicSourceKind =
  | 'native-audio'
  | 'licensed-audio'
  | 'youtube-video'
  | 'metadata-only'
  | 'unavailable';

export interface YouTubeTrackDto {
  id: string;
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number;
  embeddable: boolean;
  available: boolean;
  publishedAt: string;
  sourceType: MusicSourceKind;
  playableDirect: boolean;
  youtubeUrl: string;
}

export interface YouTubeSearchPageDto {
  items: YouTubeTrackDto[];
  nextPageToken: string | null;
  prevPageToken: string | null;
  totalResults: number;
  regionCode: string;
  relevanceLanguage: string;
  cached: boolean;
}

export interface YouTubeSearchQuery {
  q: string;
  pageToken?: string;
  maxResults?: number;
  regionCode?: string;
  relevanceLanguage?: string;
  timeoutMs?: number;
}

export interface YouTubeDiscoverQuery {
  playlistId?: string;
  pageToken?: string;
  maxResults?: number;
  regionCode?: string;
  relevanceLanguage?: string;
}

interface RawYouTubeThumbnails {
  maxres?: { url?: string };
  standard?: { url?: string };
  high?: { url?: string };
  medium?: { url?: string };
  default?: { url?: string };
}

interface RawYouTubeSearchResponse {
  nextPageToken?: string;
  prevPageToken?: string;
  pageInfo?: { totalResults?: number };
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: RawYouTubeThumbnails;
    };
  }>;
}

interface RawYouTubePlaylistItemsResponse {
  nextPageToken?: string;
  prevPageToken?: string;
  pageInfo?: { totalResults?: number };
  items?: Array<{
    contentDetails?: { videoId?: string };
    snippet?: {
      resourceId?: { videoId?: string };
    };
  }>;
}

interface RawYouTubeVideosResponse {
  nextPageToken?: string;
  prevPageToken?: string;
  pageInfo?: { totalResults?: number };
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: RawYouTubeThumbnails;
    };
    contentDetails?: {
      duration?: string;
    };
    status?: {
      uploadStatus?: string;
      privacyStatus?: string;
      embeddable?: boolean;
    };
  }>;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const VALID_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const VALID_PLAYLIST_ID = /^[A-Za-z0-9_-]{10,80}$/;
const VALID_PAGE_TOKEN = /^[A-Za-z0-9_-]{1,120}$/;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

function decodeHtml(input: string): string {
  return input
    .replaceAll('&amp;', '&')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

export function parseYouTubeIsoDuration(iso?: string): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim());
  if (!match) return 0;
  const hours = Number.parseInt(match[1] ?? '0', 10);
  const minutes = Number.parseInt(match[2] ?? '0', 10);
  const seconds = Number.parseInt(match[3] ?? '0', 10);
  return hours * 3600 + minutes * 60 + seconds;
}

function pickThumbnail(thumbnails?: RawYouTubeThumbnails): string {
  return (
    thumbnails?.high?.url ||
    thumbnails?.medium?.url ||
    thumbnails?.standard?.url ||
    thumbnails?.maxres?.url ||
    thumbnails?.default?.url ||
    ''
  );
}

function youtubeError(status: number, code: string, message: string): HttpException {
  return new HttpException({ code, message }, status);
}

@Injectable()
export class YouTubeDataApiService {
  private readonly logger = new Logger(YouTubeDataApiService.name);
  private readonly searchCache = new Map<string, CacheEntry<YouTubeSearchPageDto>>();
  private readonly trackCache = new Map<string, CacheEntry<YouTubeTrackDto>>();

  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

  private ensureEnabledAndKey(): string {
    const settings = this.config.youtube;
    if (!settings.enabled) {
      throw youtubeError(503, 'YOUTUBE_DISABLED', 'Tính năng tìm kiếm YouTube hiện đang tắt.');
    }
    if (!settings.apiKey) {
      throw youtubeError(503, 'YOUTUBE_API_KEY_MISSING', 'Chưa cấu hình YOUTUBE_API_KEY trên máy chủ.');
    }
    return settings.apiKey;
  }

  private getCached<T>(store: Map<string, CacheEntry<T>>, key: string): T | null {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      store.delete(key);
      return null;
    }
    return entry.value;
  }

  private setCached<T>(store: Map<string, CacheEntry<T>>, key: string, value: T): void {
    if (store.size >= MAX_CACHE_ENTRIES) {
      const now = Date.now();
      for (const [k, v] of store) {
        if (v.expiresAt <= now) store.delete(k);
      }
      if (store.size >= MAX_CACHE_ENTRIES) {
        const firstKey = store.keys().next().value;
        if (firstKey) store.delete(firstKey);
      }
    }
    store.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  private async requestJson<T>(
    path: string,
    params: Record<string, string | number | undefined>,
    timeoutOverrideMs?: number,
  ): Promise<T> {
    const apiKey = this.ensureEnabledAndKey();
    const url = new URL(`${YOUTUBE_API_BASE}/${path}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
    url.searchParams.set('key', apiKey);

    const timeoutMs = timeoutOverrideMs ?? this.config.youtube.timeoutMs;
    const timeout = AbortSignal.timeout(timeoutMs);

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: timeout,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: {
            status?: string;
            errors?: Array<{ reason?: string }>;
            details?: Array<{ reason?: string }>;
          };
        } | null;
        const reasons = [
          ...(payload?.error?.errors?.map((entry) => entry.reason).filter((r): r is string => Boolean(r)) ?? []),
          ...(payload?.error?.details?.map((entry) => entry.reason).filter((r): r is string => Boolean(r)) ?? []),
        ];
        const primaryReason = reasons[0] || payload?.error?.status || '';
        const hasReason = (...candidates: string[]) =>
          reasons.some((r) => candidates.includes(r));

        this.logger.warn(
          `YouTube Data API ${path} failed with HTTP ${response.status} (${primaryReason || 'unknown'})`,
        );

        if (
          response.status === 429 ||
          payload?.error?.status === 'RESOURCE_EXHAUSTED' ||
          hasReason('quotaExceeded', 'dailyLimitExceeded', 'rateLimitExceeded', 'userRateLimitExceeded')
        ) {
          throw youtubeError(429, 'YOUTUBE_QUOTA_EXCEEDED', 'Đã hết hạn mức YouTube Data API. Vui lòng thử lại sau.');
        }
        if (hasReason('keyInvalid', 'keyExpired', 'API_KEY_INVALID')) {
          throw youtubeError(503, 'YOUTUBE_API_KEY_INVALID', 'YOUTUBE_API_KEY không hợp lệ.');
        }
        if (
          response.status === 401 ||
          response.status === 403 ||
          hasReason(
            'accessNotConfigured',
            'forbidden',
            'ipRefererBlocked',
            'API_KEY_SERVICE_BLOCKED',
            'API_KEY_IP_ADDRESS_BLOCKED',
            'API_KEY_HTTP_REFERRER_BLOCKED',
            'SERVICE_DISABLED',
          )
        ) {
          throw youtubeError(
            503,
            'YOUTUBE_PERMISSION_DENIED',
            'YOUTUBE_API_KEY thiếu quyền truy cập YouTube Data API v3.',
          );
        }
        if (response.status === 404) {
          throw youtubeError(404, 'YOUTUBE_NOT_FOUND', 'Không tìm thấy nội dung yêu cầu trên YouTube.');
        }
        throw youtubeError(502, 'YOUTUBE_UPSTREAM_ERROR', 'Không thể lấy dữ liệu từ YouTube Data API.');
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (
        timeout.aborted ||
        (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'))
      ) {
        throw youtubeError(504, 'YOUTUBE_TIMEOUT', 'Yêu cầu tới YouTube Data API mất quá nhiều thời gian.');
      }
      this.logger.warn(`YouTube Data API ${path} network failure`);
      throw youtubeError(503, 'YOUTUBE_NETWORK_ERROR', 'Không thể kết nối tới YouTube Data API.');
    }
  }

  private mapVideoItem(
    item: NonNullable<RawYouTubeVideosResponse['items']>[number],
  ): YouTubeTrackDto | null {
    const videoId = item.id?.trim() ?? '';
    if (!VALID_VIDEO_ID.test(videoId)) return null;

    const title = decodeHtml((item.snippet?.title ?? '').trim());
    const channelTitle = decodeHtml((item.snippet?.channelTitle ?? '').trim());
    if (!title) return null;

    const embeddable = item.status?.embeddable !== false;
    const uploadStatus = item.status?.uploadStatus;
    const privacyStatus = item.status?.privacyStatus;
    const available =
      (!uploadStatus || uploadStatus === 'processed') &&
      (!privacyStatus || privacyStatus === 'public');

    return {
      id: `yt-${videoId}`,
      videoId,
      title,
      channelTitle,
      thumbnailUrl: pickThumbnail(item.snippet?.thumbnails),
      durationSeconds: parseYouTubeIsoDuration(item.contentDetails?.duration),
      embeddable,
      available,
      publishedAt: item.snippet?.publishedAt ?? '',
      sourceType: available ? 'youtube-video' : 'unavailable',
      playableDirect: false,
      youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }

  private async hydrateVideosByIds(
    videoIds: string[],
    timeoutOverrideMs?: number,
  ): Promise<YouTubeTrackDto[]> {
    const validIds = Array.from(new Set(videoIds.filter((id) => VALID_VIDEO_ID.test(id)))).slice(0, 50);
    if (validIds.length === 0) return [];

    const videosResponse = await this.requestJson<RawYouTubeVideosResponse>(
      'videos',
      {
        part: 'snippet,contentDetails,status',
        id: validIds.join(','),
      },
      timeoutOverrideMs,
    );

    const byId = new Map<string, YouTubeTrackDto>();
    for (const item of videosResponse.items ?? []) {
      const mapped = this.mapVideoItem(item);
      if (mapped) {
        byId.set(mapped.videoId, mapped);
        this.setCached(this.trackCache, mapped.videoId, mapped);
      }
    }

    // Preserve original search/playlist order and filter out unavailable/non-embeddable videos.
    const ordered: YouTubeTrackDto[] = [];
    for (const id of validIds) {
      const track = byId.get(id);
      if (track && track.available && track.embeddable) {
        ordered.push(track);
      }
    }
    return ordered;
  }

  async searchTracks(query: YouTubeSearchQuery): Promise<YouTubeSearchPageDto> {
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    if (q.length < 1 || q.length > 200) {
      throw youtubeError(400, 'INVALID_QUERY', 'Từ khóa tìm kiếm phải từ 1 đến 200 ký tự.');
    }

    const pageToken = query.pageToken?.trim() || undefined;
    if (pageToken && !VALID_PAGE_TOKEN.test(pageToken)) {
      throw youtubeError(400, 'INVALID_PAGE_TOKEN', 'Mã phân trang không hợp lệ.');
    }

    const settings = this.config.youtube;
    const maxResults = Math.min(
      50,
      Math.max(1, Number.isFinite(query.maxResults) ? Number(query.maxResults) : settings.maxResults),
    );
    const regionCode =
      query.regionCode && /^[A-Z]{2}$/.test(query.regionCode.trim().toUpperCase())
        ? query.regionCode.trim().toUpperCase()
        : settings.regionCode;
    const relevanceLanguage =
      query.relevanceLanguage && /^[a-z]{2}(?:-[A-Za-z]{2,4})?$/.test(query.relevanceLanguage.trim())
        ? query.relevanceLanguage.trim()
        : settings.relevanceLanguage;

    const cacheKey = `search:${q.toLowerCase()}:${pageToken ?? ''}:${maxResults}:${regionCode}:${relevanceLanguage}`;
    const cached = this.getCached(this.searchCache, cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const searchResponse = await this.requestJson<RawYouTubeSearchResponse>(
      'search',
      {
        part: 'snippet',
        type: 'video',
        videoCategoryId: '10',
        videoEmbeddable: 'true',
        regionCode,
        relevanceLanguage,
        maxResults,
        pageToken,
        q,
      },
      query.timeoutMs,
    );

    const videoIds = (searchResponse.items ?? [])
      .map((item) => item.id?.videoId ?? '')
      .filter((id) => VALID_VIDEO_ID.test(id));

    const items = await this.hydrateVideosByIds(videoIds, query.timeoutMs);

    const page: YouTubeSearchPageDto = {
      items,
      nextPageToken: searchResponse.nextPageToken ?? null,
      prevPageToken: searchResponse.prevPageToken ?? null,
      totalResults: searchResponse.pageInfo?.totalResults ?? items.length,
      regionCode,
      relevanceLanguage,
      cached: false,
    };
    this.setCached(this.searchCache, cacheKey, page);
    return page;
  }

  async discoverTracks(query: YouTubeDiscoverQuery = {}): Promise<YouTubeSearchPageDto> {
    const settings = this.config.youtube;
    const pageToken = query.pageToken?.trim() || undefined;
    if (pageToken && !VALID_PAGE_TOKEN.test(pageToken)) {
      throw youtubeError(400, 'INVALID_PAGE_TOKEN', 'Mã phân trang không hợp lệ.');
    }

    const maxResults = Math.min(
      50,
      Math.max(1, Number.isFinite(query.maxResults) ? Number(query.maxResults) : settings.maxResults),
    );
    const regionCode =
      query.regionCode && /^[A-Z]{2}$/.test(query.regionCode.trim().toUpperCase())
        ? query.regionCode.trim().toUpperCase()
        : settings.regionCode;
    const relevanceLanguage =
      query.relevanceLanguage && /^[a-z]{2}(?:-[A-Za-z]{2,4})?$/.test(query.relevanceLanguage.trim())
        ? query.relevanceLanguage.trim()
        : settings.relevanceLanguage;
    const playlistId = query.playlistId?.trim() || undefined;

    if (playlistId && !VALID_PLAYLIST_ID.test(playlistId)) {
      throw youtubeError(400, 'INVALID_PLAYLIST_ID', 'Mã playlist YouTube không hợp lệ.');
    }

    const cacheKey = `discover:${playlistId ?? 'mostPopular'}:${pageToken ?? ''}:${maxResults}:${regionCode}`;
    const cached = this.getCached(this.searchCache, cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    let page: YouTubeSearchPageDto;

    if (playlistId) {
      const playlistResponse = await this.requestJson<RawYouTubePlaylistItemsResponse>('playlistItems', {
        part: 'snippet,contentDetails',
        playlistId,
        maxResults,
        pageToken,
      });
      const videoIds = (playlistResponse.items ?? [])
        .map((item) => item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId ?? '')
        .filter((id) => VALID_VIDEO_ID.test(id));
      const items = await this.hydrateVideosByIds(videoIds);
      page = {
        items,
        nextPageToken: playlistResponse.nextPageToken ?? null,
        prevPageToken: playlistResponse.prevPageToken ?? null,
        totalResults: playlistResponse.pageInfo?.totalResults ?? items.length,
        regionCode,
        relevanceLanguage,
        cached: false,
      };
    } else {
      const popularResponse = await this.requestJson<RawYouTubeVideosResponse>('videos', {
        part: 'snippet,contentDetails,status',
        chart: 'mostPopular',
        videoCategoryId: '10',
        regionCode,
        maxResults,
        pageToken,
      });
      const items: YouTubeTrackDto[] = [];
      for (const item of popularResponse.items ?? []) {
        const mapped = this.mapVideoItem(item);
        if (mapped && mapped.available && mapped.embeddable) {
          this.setCached(this.trackCache, mapped.videoId, mapped);
          items.push(mapped);
        }
      }
      page = {
        items,
        nextPageToken: popularResponse.nextPageToken ?? null,
        prevPageToken: popularResponse.prevPageToken ?? null,
        totalResults: popularResponse.pageInfo?.totalResults ?? items.length,
        regionCode,
        relevanceLanguage,
        cached: false,
      };
    }

    this.setCached(this.searchCache, cacheKey, page);
    return page;
  }

  async getTrackById(rawId: string): Promise<YouTubeTrackDto> {
    const normalized = rawId.trim().replace(/^yt-/, '');
    if (!VALID_VIDEO_ID.test(normalized)) {
      throw youtubeError(400, 'INVALID_VIDEO_ID', 'Mã video YouTube không hợp lệ.');
    }

    const cached = this.getCached(this.trackCache, normalized);
    if (cached) return cached;

    const response = await this.requestJson<RawYouTubeVideosResponse>('videos', {
      part: 'snippet,contentDetails,status',
      id: normalized,
    });

    const first = response.items?.[0];
    const mapped = first ? this.mapVideoItem(first) : null;
    if (!mapped) {
      throw youtubeError(404, 'YOUTUBE_VIDEO_UNAVAILABLE', 'Video không tồn tại hoặc đã bị gỡ trên YouTube.');
    }

    this.setCached(this.trackCache, normalized, mapped);
    return mapped;
  }
}
