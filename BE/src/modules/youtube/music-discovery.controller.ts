import { Controller, Get, HttpException, Inject, Param, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ok } from '../../common/api-response.js';
import { Public } from '../../common/decorators/auth.decorators.js';
import { YouTubeDataApiService } from './youtube-data-api.service.js';

@Controller('v1/music')
export class MusicDiscoveryController {
  private readonly buckets = new Map<string, { count: number; expires: number }>();

  constructor(
    @Inject(YouTubeDataApiService)
    private readonly youtubeApi: YouTubeDataApiService,
  ) {}

  private enforceRateLimit(request: Request, response: Response): void {
    const ip = request.ip ?? request.socket?.remoteAddress ?? 'local';
    const now = Date.now();
    const limit = 30;
    const windowMs = 60_000;
    let bucket = this.buckets.get(ip);
    if (!bucket || bucket.expires <= now) {
      if (this.buckets.size >= 1000) {
        for (const [k, v] of this.buckets) {
          if (v.expires <= now) this.buckets.delete(k);
        }
      }
      bucket = { count: 0, expires: now + windowMs };
      this.buckets.set(ip, bucket);
    }
    if (bucket.count >= limit) {
      response.setHeader('Retry-After', String(Math.ceil((bucket.expires - now) / 1000)));
      throw new HttpException(
        { code: 'MUSIC_SEARCH_RATE_LIMITED', message: 'Bạn tìm kiếm quá nhanh. Vui lòng thử lại sau giây lát.' },
        429,
      );
    }
    bucket.count += 1;
  }

  @Public()
  @Get('search')
  async search(
    @Query('q') q: string | undefined,
    @Query('pageToken') pageToken: string | undefined,
    @Query('maxResults') maxResults: string | undefined,
    @Query('regionCode') regionCode: string | undefined,
    @Query('relevanceLanguage') relevanceLanguage: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.enforceRateLimit(request, response);
    const parsedMax = maxResults ? Number.parseInt(maxResults, 10) : undefined;
    const page = await this.youtubeApi.searchTracks({
      q: q ?? '',
      pageToken,
      maxResults: Number.isFinite(parsedMax) ? parsedMax : undefined,
      regionCode,
      relevanceLanguage,
    });
    return ok(page.items, {
      nextPageToken: page.nextPageToken,
      prevPageToken: page.prevPageToken,
      totalResults: page.totalResults,
      regionCode: page.regionCode,
      relevanceLanguage: page.relevanceLanguage,
      cached: page.cached,
      provider: 'youtube-data-api-v3',
    });
  }

  @Public()
  @Get('discover')
  async discover(
    @Query('playlistId') playlistId: string | undefined,
    @Query('pageToken') pageToken: string | undefined,
    @Query('maxResults') maxResults: string | undefined,
    @Query('regionCode') regionCode: string | undefined,
    @Query('relevanceLanguage') relevanceLanguage: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.enforceRateLimit(request, response);
    const parsedMax = maxResults ? Number.parseInt(maxResults, 10) : undefined;
    const page = await this.youtubeApi.discoverTracks({
      playlistId,
      pageToken,
      maxResults: Number.isFinite(parsedMax) ? parsedMax : undefined,
      regionCode,
      relevanceLanguage,
    });
    return ok(page.items, {
      nextPageToken: page.nextPageToken,
      prevPageToken: page.prevPageToken,
      totalResults: page.totalResults,
      regionCode: page.regionCode,
      relevanceLanguage: page.relevanceLanguage,
      cached: page.cached,
      provider: 'youtube-data-api-v3',
    });
  }

  @Public()
  @Get('tracks/:id')
  async track(
    @Param('id') id: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.enforceRateLimit(request, response);
    const track = await this.youtubeApi.getTrackById(id);
    return ok(track, { provider: 'youtube-data-api-v3' });
  }
}
