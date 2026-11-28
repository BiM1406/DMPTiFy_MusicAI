import { describe, expect, it } from 'vitest';
import {
  cleanTrackTitle,
  extractPrimaryArtist,
  selectLrclibRecord,
} from './lrclib-lyrics.service.js';

describe('LrclibLyricsService strict matching', () => {
  it('cleans YouTube noise tags from track titles and channel suffixes from artists', () => {
    expect(cleanTrackTitle('Nơi Này Có Anh (Official MV) | Sơn Tùng M-TP')).toBe(
      'Nơi Này Có Anh',
    );
    expect(cleanTrackTitle('Chạy Ngay Đi [Official Music Video] 4K')).toBe(
      'Chạy Ngay Đi',
    );
    expect(extractPrimaryArtist('Sơn Tùng M-TP - Topic')).toBe('Sơn Tùng M-TP');
    expect(extractPrimaryArtist('YouTube Music')).toBe('');
  });

  it('rejects unrelated lyrics instead of falling back to arbitrary vocal records', () => {
    const result = selectLrclibRecord(
      [
        {
          id: 1,
          trackName: 'Completely Different Song',
          artistName: 'Another Artist',
          duration: 210,
          syncedLyrics: '[00:05.00]Wrong lyrics line',
        },
      ],
      'Bông Hoa Đẹp Nhất',
      'Quân A.P',
      210,
    );
    expect(result).toBeNull();
  });

  it('rejects partial-title false positives and non-Latin empty-normalization collisions', () => {
    const partialResult = selectLrclibRecord(
      [
        {
          id: 2,
          trackName: 'Chuyện Tình Ta Đã Xa Rồi',
          artistName: 'Emcee L',
          duration: 204,
          syncedLyrics: '[00:05.00]Wrong song',
        },
      ],
      'Chuyện Đôi Ta',
      'Emcee L',
      204,
    );
    expect(partialResult).toBeNull();

    const koreanMismatch = selectLrclibRecord(
      [
        {
          id: 3,
          trackName: '사랑해',
          artistName: 'IU',
          duration: 200,
          syncedLyrics: '[00:05.00]Different Korean song',
        },
      ],
      '밤편지',
      'IU',
      200,
    );
    expect(koreanMismatch).toBeNull();
  });

  it('matches exact title + tight duration when YouTube channel is a label/distributor', () => {
    const result = selectLrclibRecord(
      [
        {
          id: 4,
          trackName: 'Nơi Này Có Anh',
          artistName: 'Sơn Tùng M-TP',
          duration: 260,
          syncedLyrics: '[00:10.00]Em là ai từ đâu bước đến nơi đây',
        },
      ],
      'Nơi Này Có Anh (Official MV)',
      'M-TP Entertainment',
      262,
    );
    expect(result).not.toBeNull();
    expect(result?.isSynced).toBe(true);
    expect(result?.lines[0]?.text).toBe('Em là ai từ đâu bước đến nơi đây');
  });

  it('rejects tracks with excessive duration mismatch', () => {
    const result = selectLrclibRecord(
      [
        {
          id: 5,
          trackName: 'Nàng Thơ',
          artistName: 'Hoàng Dũng',
          duration: 600,
          syncedLyrics: '[00:10.00]Remix medley version',
        },
      ],
      'Nàng Thơ',
      'Hoàng Dũng',
      255,
    );
    expect(result).toBeNull();
  });
});
