'use client';

import React, { useMemo } from 'react';
import { ListMusic, Play } from 'lucide-react';
import { useProUiStore } from '../../store/useProUiStore';
import { useAudioStore } from '../../store/useAudioStore';
import { Song } from '../../types/music';
import { CoverImage } from '../common/CoverImage';

const MAX_UPCOMING_TRACKS = 7;

function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/**
 * Translucent left-rail queue panel listing upcoming tracks for immediate jump playback.
 */
export const ProContinueRail: React.FC = () => {
  const showContinueRail = useProUiStore((s) => s.showContinueRail);
  const queue = useAudioStore((s) => s.queue);
  const currentSong = useAudioStore((s) => s.currentSong);
  const playSong = useAudioStore((s) => s.playSong);

  const upcomingSongs = useMemo(() => {
    if (!queue.length) return [];
    if (!currentSong) return queue.slice(0, MAX_UPCOMING_TRACKS);

    const currentIdx = queue.findIndex((song) => song.id === currentSong.id);
    const ordered =
      currentIdx === -1
        ? queue
        : [...queue.slice(currentIdx + 1), ...queue.slice(0, currentIdx)];

    const seen = new Set<string>([currentSong.id]);
    const nextList: Song[] = [];
    for (const song of ordered) {
      if (!seen.has(song.id)) {
        seen.add(song.id);
        nextList.push(song);
        if (nextList.length >= MAX_UPCOMING_TRACKS) break;
      }
    }
    return nextList;
  }, [queue, currentSong]);

  if (!showContinueRail) return null;

  return (
    <aside
      aria-label="Danh sách tiếp theo"
      className="pro-glass hidden md:flex w-72 max-h-[56dvh] flex-col gap-3 p-4 text-white"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <ListMusic
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="shrink-0 text-white/75"
          />
          <h2 className="truncate text-sm font-medium text-white">Tiếp theo</h2>
        </div>
        <span className="shrink-0 text-xs font-normal text-white/60 tabular-nums">
          {upcomingSongs.length}
        </span>
      </div>

      {upcomingSongs.length === 0 ? (
        <p className="py-4 text-xs font-normal text-white/65">
          Chưa có bài hát kế tiếp trong hàng đợi
        </p>
      ) : (
        <ul
          key={currentSong?.id ?? 'queue-empty'}
          className="pro-enter-fade flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto spotify-scroll pr-0.5"
        >
          {upcomingSongs.map((song, idx) => (
            <li key={song.id}>
              <button
                type="button"
                onClick={() => playSong(song)}
                aria-label={`Phát ${song.title} của ${song.artist}`}
                className="group flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:bg-white/10 active:scale-[0.98] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
              >
                <span className="w-4 shrink-0 text-right text-xs font-normal text-white/55 tabular-nums group-hover:hidden">
                  {idx + 1}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden w-4 shrink-0 items-center justify-end text-white group-hover:flex"
                >
                  <Play size={13} strokeWidth={1.8} />
                </span>

                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/30">
                  <CoverImage
                    src={song.coverUrl}
                    alt=""
                    sizes="40px"
                    className="object-cover"
                    iconSize={16}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">
                    {song.title}
                  </span>
                  <span className="block truncate text-xs font-normal text-white/65">
                    {song.artist}
                  </span>
                </div>

                <span className="shrink-0 text-xs font-normal text-white/55 tabular-nums">
                  {formatDuration(song.duration)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
};
