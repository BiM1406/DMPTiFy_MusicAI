'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchSongLyrics } from '../lib/api-client';
import { useAudioStore } from '../store/useAudioStore';
import type { LyricLine, Song } from '../types/music';

export function parseLrcText(text: string): LyricLine[] {
  const parsed: LyricLine[] = [];
  const lines = text.split('\n');
  lines.forEach((line) => {
    const match = line.match(/\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)/);
    if (match) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const rawFrac = match[3];
      const fractional =
        rawFrac.length === 3
          ? parseInt(rawFrac, 10) / 1000
          : parseInt(rawFrac, 10) / 100;
      const totalSecs = minutes * 60 + seconds + fractional;
      parsed.push({
        time: totalSecs,
        text: match[4].trim(),
      });
    }
  });
  return parsed;
}

export interface UseSongLyricsResult {
  lines: LyricLine[];
  plainLines: string[];
  isSynced: boolean;
  status: 'idle' | 'loading' | 'ready' | 'error';
  activeIndex: number;
  offset: number;
  adjustOffset(delta: number): void;
  resetOffset(): void;
  retry(): void;
}

interface FetchedLyricsState {
  requestKey: string;
  lines: LyricLine[];
  isSynced: boolean;
  plainLyrics: string | null;
  status: 'ready' | 'error';
}

export function useSongLyrics(
  song: Song | null,
  enabled: boolean,
): UseSongLyricsResult {
  const currentTime = useAudioStore((s) => s.currentTime);
  const [lyricsState, setLyricsState] = useState<FetchedLyricsState>({
    requestKey: '',
    lines: [],
    isSynced: true,
    plainLyrics: null,
    status: 'ready',
  });
  const [offsetsBySong, setOffsetsBySong] = useState<Record<string, number>>({});
  const [retryCount, setRetryCount] = useState(0);

  const songId = song?.id ?? '';
  const lyricsUrl = song?.lyricsUrl;
  const requestKey = `${songId}::${lyricsUrl ?? ''}::${retryCount}`;
  const offset = songId ? (offsetsBySong[songId] ?? 0) : 0;

  useEffect(() => {
    if (!enabled || !song || (!songId && !lyricsUrl)) {
      return;
    }

    const controller = new AbortController();

    void (async () => {
      if (songId) {
        const apiLyrics = await fetchSongLyrics(songId, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        if (apiLyrics) {
          const synced = apiLyrics.isSynced !== false;
          if (synced && apiLyrics.lines.length > 0) {
            setLyricsState({
              requestKey,
              lines: apiLyrics.lines,
              isSynced: true,
              plainLyrics: null,
              status: 'ready',
            });
            return;
          }
          const hasPlain =
            !synced &&
            ((typeof apiLyrics.plainLyrics === 'string' &&
              apiLyrics.plainLyrics.trim().length > 0) ||
              apiLyrics.lines.length > 0);
          if (hasPlain) {
            setLyricsState({
              requestKey,
              lines: apiLyrics.lines,
              isSynced: false,
              plainLyrics: apiLyrics.plainLyrics ?? null,
              status: 'ready',
            });
            return;
          }
        }
      }

      if (!lyricsUrl) {
        if (!controller.signal.aborted) {
          setLyricsState({
            requestKey,
            lines: [],
            isSynced: true,
            plainLyrics: null,
            status: 'ready',
          });
        }
        return;
      }

      try {
        const res = await fetch(lyricsUrl, { signal: controller.signal });
        if (!res.ok) {
          throw new Error('Lyrics unavailable');
        }
        const text = await res.text();
        if (!controller.signal.aborted) {
          setLyricsState({
            requestKey,
            lines: parseLrcText(text),
            isSynced: true,
            plainLyrics: null,
            status: 'ready',
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setLyricsState({
            requestKey,
            lines: [],
            isSynced: true,
            plainLyrics: null,
            status: 'error',
          });
        }
      }
    })();

    return () => controller.abort();
  }, [enabled, song, songId, lyricsUrl, requestKey]);

  const adjustOffset = useCallback(
    (delta: number) => {
      if (!songId) {
        return;
      }
      setOffsetsBySong((prev) => {
        const next = Math.max(
          -60,
          Math.min(60, Math.round(((prev[songId] ?? 0) + delta) * 10) / 10),
        );
        return { ...prev, [songId]: next };
      });
    },
    [songId],
  );

  const resetOffset = useCallback(() => {
    if (!songId) {
      return;
    }
    setOffsetsBySong((prev) => ({ ...prev, [songId]: 0 }));
  }, [songId]);

  const retry = useCallback(() => {
    setRetryCount((n) => n + 1);
  }, []);

  if (!enabled || !song) {
    return {
      lines: [],
      plainLines: [],
      isSynced: true,
      status: 'idle',
      activeIndex: -1,
      offset,
      adjustOffset,
      resetOffset,
      retry,
    };
  }

  if (!songId && !lyricsUrl) {
    return {
      lines: [],
      plainLines: [],
      isSynced: true,
      status: 'ready',
      activeIndex: -1,
      offset,
      adjustOffset,
      resetOffset,
      retry,
    };
  }

  const hasCurrentResult = lyricsState.requestKey === requestKey;

  if (!hasCurrentResult) {
    return {
      lines: [],
      plainLines: [],
      isSynced: true,
      status: 'loading',
      activeIndex: -1,
      offset,
      adjustOffset,
      resetOffset,
      retry,
    };
  }

  const isSynced = lyricsState.isSynced;
  const lines = isSynced ? lyricsState.lines : [];
  const plainLines = !isSynced
    ? lyricsState.plainLyrics && lyricsState.plainLyrics.trim().length > 0
      ? lyricsState.plainLyrics.split(/\r?\n/)
      : lyricsState.lines.map((line) => line.text)
    : [];

  const syncedTime = Math.max(0, currentTime + offset);
  let activeIndex = -1;
  if (isSynced) {
    for (let i = 0; i < lines.length; i++) {
      if (syncedTime >= lines[i].time) {
        activeIndex = i;
      } else {
        break;
      }
    }
  }

  return {
    lines,
    plainLines,
    isSynced,
    status: lyricsState.status,
    activeIndex,
    offset,
    adjustOffset,
    resetOffset,
    retry,
  };
}
