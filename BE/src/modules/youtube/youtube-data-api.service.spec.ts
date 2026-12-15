import 'reflect-metadata';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../config/env.config.js';
import {
  parseYouTubeIsoDuration,
  YouTubeDataApiService,
} from './youtube-data-api.service.js';

function createService(overrides: Record<string, string> = {}) {
  const config = AppConfigService.fromRawEnv({
    NODE_ENV: 'test',
    YOUTUBE_ENABLED: 'true',
    YOUTUBE_API_KEY: 'test-youtube-key-123456',
    YOUTUBE_REGION_CODE: 'VN',
    YOUTUBE_RELEVANCE_LANGUAGE: 'vi',
    YOUTUBE_MAX_RESULTS: '20',
    ...overrides,
  });
  return new YouTubeDataApiService(config);
}

describe('YouTubeDataApiService (YouTube Data API v3)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('parses ISO-8601 durations accurately', () => {
    expect(parseYouTubeIsoDuration('PT3M45S')).toBe(225);
    expect(parseYouTubeIsoDuration('PT1H2M5S')).toBe(3725);
    expect(parseYouTubeIsoDuration('PT59S')).toBe(59);
    expect(parseYouTubeIsoDuration('INVALID')).toBe(0);
  });

  it('searches Vietnamese/English songs, hydrates videos.list, preserves pagination, and caches results', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            nextPageToken: 'NEXT_TOKEN_1',
            pageInfo: { totalResults: 100 },
            items: [
              { id: { videoId: 'BwWmzRQWex0' } },
              { id: { videoId: '0SJAzTGh1SE' } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'BwWmzRQWex0',
                snippet: {
                  title: 'Chuyện Đôi Ta &amp; Emcee L',
                  channelTitle: 'Da LAB Official',
                  publishedAt: '2021-12-01T12:00:00Z',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/BwWmzRQWex0/hqdefault.jpg' } },
                },
                contentDetails: { duration: 'PT3M24S' },
                status: { uploadStatus: 'processed', privacyStatus: 'public', embeddable: true },
              },
              {
                id: '0SJAzTGh1SE',
                snippet: {
                  title: 'Blocked Non-Embeddable',
                  channelTitle: 'Channel B',
                  publishedAt: '2020-08-02T12:00:00Z',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/0SJAzTGh1SE/hqdefault.jpg' } },
                },
                contentDetails: { duration: 'PT4M15S' },
                status: { uploadStatus: 'processed', privacyStatus: 'public', embeddable: false },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const service = createService();
    const first = await service.searchTracks({ q: 'Chuyện Đôi Ta' });

    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({
      id: 'yt-BwWmzRQWex0',
      videoId: 'BwWmzRQWex0',
      title: 'Chuyện Đôi Ta & Emcee L',
      channelTitle: 'Da LAB Official',
      durationSeconds: 204,
      embeddable: true,
      available: true,
      sourceType: 'youtube-video',
      playableDirect: false,
      youtubeUrl: 'https://www.youtube.com/watch?v=BwWmzRQWex0',
    });
    expect(first.nextPageToken).toBe('NEXT_TOKEN_1');
    expect(first.cached).toBe(false);

    // Second call hits cache without extra fetch
    const second = await service.searchTracks({ q: 'Chuyện Đôi Ta' });
    expect(second.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('supports discover via videos.list (mostPopular) and playlistItems.list', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            nextPageToken: 'PL_NEXT',
            items: [{ contentDetails: { videoId: 'dNNpfmUpxck' } }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'dNNpfmUpxck',
                snippet: {
                  title: 'Mưa Tháng Sáu',
                  channelTitle: 'Văn Mai Hương',
                  publishedAt: '2023-05-24T12:00:00Z',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/dNNpfmUpxck/hqdefault.jpg' } },
                },
                contentDetails: { duration: 'PT4M21S' },
                status: { uploadStatus: 'processed', privacyStatus: 'public', embeddable: true },
              },
            ],
          }),
          { status: 200 },
        ),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const service = createService();
    const page = await service.discoverTracks({ playlistId: 'PL1234567890abcd' });
    expect(page.items).toHaveLength(1);
    expect(page.items[0].videoId).toBe('dNNpfmUpxck');
    expect(page.nextPageToken).toBe('PL_NEXT');
  });

  it('handles invalid API key, quota exceeded, unavailable track, and network timeout cleanly', async () => {
    const service = createService();

    // Invalid API key
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { errors: [{ reason: 'keyInvalid' }] } }), { status: 400 }),
    ) as typeof fetch;
    await expect(service.searchTracks({ q: 'invalid key test' })).rejects.toMatchObject({
      response: { code: 'YOUTUBE_API_KEY_INVALID' },
    });

    // Quota exceeded
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { errors: [{ reason: 'quotaExceeded' }] } }), { status: 403 }),
    ) as typeof fetch;
    await expect(service.searchTracks({ q: 'quota test' })).rejects.toMatchObject({
      response: { code: 'YOUTUBE_QUOTA_EXCEEDED' },
    });

    // Video unavailable
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [] }), { status: 200 }),
    ) as typeof fetch;
    await expect(service.getTrackById('aaaaaaaaaaa')).rejects.toMatchObject({
      response: { code: 'YOUTUBE_VIDEO_UNAVAILABLE' },
    });

    // Network timeout / failure
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('network error')) as typeof fetch;
    await expect(service.searchTracks({ q: 'network test' })).rejects.toMatchObject({
      response: { code: 'YOUTUBE_NETWORK_ERROR' },
    });

    // TimeoutError
    const timeoutErr = new Error('The operation was aborted due to timeout');
    timeoutErr.name = 'TimeoutError';
    globalThis.fetch = vi.fn().mockRejectedValueOnce(timeoutErr) as typeof fetch;
    await expect(service.searchTracks({ q: 'timeout test' })).rejects.toMatchObject({
      status: 504,
      response: { code: 'YOUTUBE_TIMEOUT' },
    });

    // Multi-detail Google RPC API_KEY_INVALID (e.g. details[0] is BadRequest, details[1] is ErrorInfo)
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            status: 'INVALID_ARGUMENT',
            details: [
              { '@type': 'type.googleapis.com/google.rpc.BadRequest' },
              { '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' },
            ],
          },
        }),
        { status: 400 },
      ),
    ) as typeof fetch;
    await expect(service.searchTracks({ q: 'rpc invalid key' })).rejects.toMatchObject({
      status: 503,
      response: { code: 'YOUTUBE_API_KEY_INVALID' },
    });

    // Access denied / API not enabled in GCP project
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { errors: [{ reason: 'accessNotConfigured' }] },
        }),
        { status: 403 },
      ),
    ) as typeof fetch;
    await expect(service.searchTracks({ q: 'access denied test' })).rejects.toMatchObject({
      status: 503,
      response: { code: 'YOUTUBE_PERMISSION_DENIED' },
    });

    // Empty search results return 200-ready empty list without extra videos.list request
    const emptyFetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [], pageInfo: { totalResults: 0 } }), { status: 200 }),
    );
    globalThis.fetch = emptyFetch as typeof fetch;
    const emptyPage = await service.searchTracks({ q: 'khong co ket qua xyz123' });
    expect(emptyPage.items).toEqual([]);
    expect(emptyPage.nextPageToken).toBeNull();
    expect(emptyFetch).toHaveBeenCalledTimes(1);
  });

  it('distinguishes YOUTUBE_DISABLED from YOUTUBE_API_KEY_MISSING', async () => {
    const disabledService = createService({ YOUTUBE_ENABLED: 'false' });
    await expect(disabledService.searchTracks({ q: 'Em của ngày hôm qua' })).rejects.toMatchObject({
      status: 503,
      response: { code: 'YOUTUBE_DISABLED' },
    });

    const missingKeyService = createService({ YOUTUBE_ENABLED: 'true', YOUTUBE_API_KEY: '' });
    await expect(missingKeyService.searchTracks({ q: 'Em của ngày hôm qua' })).rejects.toMatchObject({
      status: 503,
      response: { code: 'YOUTUBE_API_KEY_MISSING' },
    });
  });
});
