import { Injectable, Logger } from '@nestjs/common';
import type { LyricLineDto } from '../../common/types/domain.types.js';
import { parseLrcLines } from './lrc-parser.util.js';

export interface ResolvedLyricsResult {
  isSynced: boolean;
  rawLrc: string;
  plainLyrics: string | null;
  lines: LyricLineDto[];
}

interface LrclibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

interface LyricsOvhResponse {
  lyrics?: string;
}

interface CacheEntry {
  value: ResolvedLyricsResult | null;
  expiresAt: number;
}

const LYRICS_CACHE_TTL_MS = 30 * 60 * 1000;
const LYRICS_TIMEOUT_MS = 4000;
const LRCLIB_USER_AGENT = 'DMPTiFy/1.0 (https://dmptify.local)';
const MAX_DURATION_DIFF_SEC = 45;
const EXACT_TITLE_ONLY_MAX_DURATION_DIFF_SEC = 15;

const GENERIC_CHANNEL_PATTERNS = [
  /^youtube\s*music$/i,
  /^various\s*artists?$/i,
  /^v[\s-]?pop$/i,
  /^nhac\s*tre$/i,
  /^lyrics?$/i,
  /^official$/i,
];

const YOUTUBE_TITLE_JUNK_REGEX =
  /\b(?:official\s+music\s+video|official\s+video|official\s+mv|official\s+audio|official\s+lyric\s+video|lyric(?:s)?\s+video|music\s+video|full\s+audio|visualizer|mv\s+official|mv|hd|4k)\b/gi;

export function normalizeCompare(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function cleanTrackTitle(rawTitle: string): string {
  const withoutBrackets = rawTitle.replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】|「[^」]*」/g, ' ');
  const primarySegment = withoutBrackets.split(/\s*(?:\||\/\/)\s*/)[0] ?? withoutBrackets;
  const withoutJunk = primarySegment
    .replace(YOUTUBE_TITLE_JUNK_REGEX, ' ')
    .replace(/[-–—:|]+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return withoutJunk || rawTitle.trim();
}

export function extractPrimaryArtist(artist: string): string {
  const cleaned = artist
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s+(?:Official|VEVO|Channel)$/i, '')
    .split(/\s+(?:ft\.?|feat\.?|x|,|&|\|)\s+/i)[0]
    .trim();

  if (GENERIC_CHANNEL_PATTERNS.some((pattern) => pattern.test(cleaned))) {
    return '';
  }
  return cleaned;
}

function toPlainLyricsResult(plainText: string): ResolvedLyricsResult | null {
  const normalized = plainText.replace(/\r\n/g, '\n').trim();
  if (!normalized || normalized.length < 20) {
    return null;
  }
  const nonEmptyLines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (nonEmptyLines.length === 0) {
    return null;
  }
  return {
    isSynced: false,
    rawLrc: '',
    plainLyrics: normalized,
    lines: nonEmptyLines.map((text) => ({ time: 0, text })),
  };
}

function titlesMatchStrictly(cleanTitle: string, recordTrackName: string): {
  matched: boolean;
  exact: boolean;
} {
  const normQueryTitle = normalizeCompare(cleanTrackTitle(cleanTitle));
  const normRecordTitle = normalizeCompare(cleanTrackTitle(recordTrackName));

  if (!normQueryTitle || !normRecordTitle) {
    return { matched: false, exact: false };
  }

  if (normQueryTitle === normRecordTitle) {
    return { matched: true, exact: true };
  }

  const queryWords = normQueryTitle.split(/\s+/).filter(Boolean);
  const recordWords = normRecordTitle.split(/\s+/).filter(Boolean);
  if (queryWords.length === 0 || recordWords.length === 0) {
    return { matched: false, exact: false };
  }

  const querySet = new Set(queryWords);
  const recordSet = new Set(recordWords);
  const queryHits = queryWords.filter((w) => recordSet.has(w)).length;
  const recordHits = recordWords.filter((w) => querySet.has(w)).length;

  const queryCoverage = queryHits / queryWords.length;
  const recordCoverage = recordHits / recordWords.length;

  // Require high two-way overlap so partial phrase matches never return another song's lyrics
  const matched = queryCoverage >= 0.75 && recordCoverage >= 0.65;
  return { matched, exact: false };
}

function artistsMatch(cleanArtist: string, recordArtistName: string): boolean {
  const primaryQuery = extractPrimaryArtist(cleanArtist);
  const normQueryArtist = primaryQuery ? normalizeCompare(primaryQuery) : '';
  if (!normQueryArtist) {
    return false;
  }

  const normRecordArtist = normalizeCompare(recordArtistName);
  if (!normRecordArtist) {
    return false;
  }

  const qCompact = normQueryArtist.replace(/\s+/g, '');
  const rCompact = normRecordArtist.replace(/\s+/g, '');

  if (normRecordArtist === normQueryArtist || qCompact === rCompact) {
    return true;
  }

  if (
    Math.min(qCompact.length, rCompact.length) >= 4 &&
    (rCompact.includes(qCompact) || qCompact.includes(rCompact))
  ) {
    return true;
  }

  const qTokens = normQueryArtist.split(/\s+/).filter((t) => t.length >= 2);
  const rTokenSet = new Set(normRecordArtist.split(/\s+/).filter(Boolean));
  if (qTokens.length >= 2) {
    const tokenHits = qTokens.filter((t) => rTokenSet.has(t)).length;
    if (tokenHits / qTokens.length >= 0.65) {
      return true;
    }
  }

  return false;
}

export function selectLrclibRecord(
  records: LrclibRecord[],
  cleanTitle: string,
  cleanArtist: string,
  targetDurationSec?: number,
): ResolvedLyricsResult | null {
  const vocalRecords = records.filter((record) => record.instrumental !== true);
  if (vocalRecords.length === 0) {
    return null;
  }

  const hasValidTargetDuration =
    typeof targetDurationSec === 'number' && targetDurationSec > 0;
  const primaryArtist = cleanArtist ? extractPrimaryArtist(cleanArtist) : '';

  const artistAndTitleMatched: LrclibRecord[] = [];
  const exactTitleDurationMatched: LrclibRecord[] = [];

  for (const record of vocalRecords) {
    const titleResult = titlesMatchStrictly(cleanTitle, record.trackName ?? '');
    if (!titleResult.matched) {
      continue;
    }

    const hasRecordDuration =
      typeof record.duration === 'number' && record.duration > 0;
    const durationDiff =
      hasValidTargetDuration && hasRecordDuration
        ? Math.abs(record.duration! - targetDurationSec!)
        : null;

    if (durationDiff !== null && durationDiff > MAX_DURATION_DIFF_SEC) {
      continue;
    }

    if (primaryArtist) {
      if (artistsMatch(primaryArtist, record.artistName ?? '')) {
        artistAndTitleMatched.push(record);
      } else if (
        titleResult.exact &&
        normalizeCompare(cleanTitle).length >= 6 &&
        durationDiff !== null &&
        durationDiff <= EXACT_TITLE_ONLY_MAX_DURATION_DIFF_SEC
      ) {
        // Fallback when YouTube channel name is a distributor/label (e.g. "M-TP Entertainment")
        // but track title is an exact match AND duration matches tightly.
        exactTitleDurationMatched.push(record);
      }
    } else if (titleResult.exact) {
      exactTitleDurationMatched.push(record);
    }
  }

  // Strictly refuse to fall back to unmatched vocalRecords so we never display another song's lyrics.
  const pool =
    artistAndTitleMatched.length > 0
      ? artistAndTitleMatched
      : exactTitleDurationMatched;
  if (pool.length === 0) {
    return null;
  }

  const syncedCandidates: Array<{
    record: LrclibRecord;
    lines: LyricLineDto[];
    diff: number;
    index: number;
  }> = [];

  for (let i = 0; i < pool.length; i++) {
    const record = pool[i];
    if (typeof record.syncedLyrics === 'string' && record.syncedLyrics.trim()) {
      const lines = parseLrcLines(record.syncedLyrics);
      if (lines.length > 0) {
        const diff =
          hasValidTargetDuration &&
          typeof record.duration === 'number' &&
          record.duration > 0
            ? Math.abs(record.duration - targetDurationSec!)
            : Number.MAX_SAFE_INTEGER;
        syncedCandidates.push({ record, lines, diff, index: i });
      }
    }
  }

  if (syncedCandidates.length > 0) {
    if (hasValidTargetDuration) {
      syncedCandidates.sort((a, b) => a.diff - b.diff || a.index - b.index);
    }
    const best = syncedCandidates[0];
    const plainLyrics =
      typeof best.record.plainLyrics === 'string' && best.record.plainLyrics.trim()
        ? best.record.plainLyrics.trim()
        : null;
    return {
      isSynced: true,
      rawLrc: (best.record.syncedLyrics ?? '').trim(),
      plainLyrics,
      lines: best.lines,
    };
  }

  for (const record of pool) {
    if (typeof record.plainLyrics === 'string' && record.plainLyrics.trim()) {
      const plainResult = toPlainLyricsResult(record.plainLyrics);
      if (plainResult) {
        return plainResult;
      }
    }
  }

  return null;
}

@Injectable()
export class LrclibLyricsService {
  private readonly logger = new Logger(LrclibLyricsService.name);
  private readonly cache = new Map<string, CacheEntry>();

  async findLyrics(
    title: string,
    artist?: string,
    targetDurationSec?: number,
  ): Promise<ResolvedLyricsResult | null> {
    const cleanTitle = cleanTrackTitle(title);
    const cleanArtist = (artist ?? '').trim();
    if (!cleanTitle) {
      return null;
    }

    const durBucket =
      typeof targetDurationSec === 'number' && targetDurationSec > 0
        ? Math.round(targetDurationSec / 5) * 5
        : 0;
    const cacheKey = `${cleanTitle.toLowerCase()}|${cleanArtist.toLowerCase()}|${durBucket}`;
    const now = Date.now();
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    let resolved: ResolvedLyricsResult | null = null;
    const primaryArtist = cleanArtist ? extractPrimaryArtist(cleanArtist) : '';

    if (primaryArtist) {
      const exactUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(primaryArtist)}`;
      resolved = await this.queryLrclib(
        exactUrl,
        cleanTitle,
        primaryArtist,
        targetDurationSec,
      );
    }

    if (!resolved) {
      const qTerm = [cleanTitle, primaryArtist].filter(Boolean).join(' ');
      const fallbackUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(qTerm)}`;
      resolved = await this.queryLrclib(
        fallbackUrl,
        cleanTitle,
        primaryArtist,
        targetDurationSec,
      );
    }

    if (!resolved && primaryArtist) {
      const titleOnlyUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}`;
      resolved = await this.queryLrclib(
        titleOnlyUrl,
        cleanTitle,
        primaryArtist,
        targetDurationSec,
      );
    }

    if (!resolved && primaryArtist) {
      resolved = await this.queryLyricsOvh(cleanTitle, primaryArtist);
    }

    this.cache.set(cacheKey, {
      value: resolved,
      expiresAt: now + LYRICS_CACHE_TTL_MS,
    });
    return resolved;
  }

  private async queryLrclib(
    url: string,
    cleanTitle: string,
    cleanArtist: string,
    targetDurationSec?: number,
  ): Promise<ResolvedLyricsResult | null> {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': LRCLIB_USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(LYRICS_TIMEOUT_MS),
      });

      if (!response.ok) {
        this.logger.warn(`LRCLIB search returned HTTP ${response.status}`);
        return null;
      }

      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload)) {
        return null;
      }
      return selectLrclibRecord(
        payload as LrclibRecord[],
        cleanTitle,
        cleanArtist,
        targetDurationSec,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`LRCLIB search failed: ${reason}`);
      return null;
    }
  }

  private async queryLyricsOvh(
    title: string,
    artist: string,
  ): Promise<ResolvedLyricsResult | null> {
    if (!title || !artist) {
      return null;
    }
    const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`;
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(LYRICS_TIMEOUT_MS),
      });
      if (!response.ok) {
        return null;
      }
      const payload = (await response.json()) as LyricsOvhResponse;
      if (typeof payload.lyrics === 'string') {
        return toPlainLyricsResult(payload.lyrics);
      }
      return null;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`lyrics.ovh lookup failed: ${reason}`);
      return null;
    }
  }
}
