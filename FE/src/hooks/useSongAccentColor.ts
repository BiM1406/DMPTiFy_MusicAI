'use client';

import { useEffect, useState } from 'react';
import { extractSongAccent, getMoodAccent } from '../lib/color-extractor';
import type { Song } from '../types/music';

export function useSongAccentColor(song: Song | null): string {
  const [resolved, setResolved] = useState<{
    songId: string;
    color: string;
  } | null>(null);

  const songId = song?.id ?? '';
  const coverUrl = song?.coverUrl ?? '';
  const mood = song?.mood;

  useEffect(() => {
    if (!songId) {
      return;
    }

    let cancelled = false;
    void extractSongAccent({ id: songId, coverUrl, mood }).then((color) => {
      if (!cancelled) {
        setResolved({ songId, color });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [songId, coverUrl, mood]);

  const fallback = getMoodAccent(mood);
  if (!songId) {
    return fallback;
  }

  return resolved && resolved.songId === songId ? resolved.color : fallback;
}
