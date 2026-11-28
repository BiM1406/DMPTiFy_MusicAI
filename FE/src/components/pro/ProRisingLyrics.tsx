'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import { MicVocal, RotateCcw } from 'lucide-react';
import { getEffectiveTransitionStyle, useProUiStore } from '../../store/useProUiStore';
import { useAudioStore } from '../../store/useAudioStore';
import { useSongLyrics } from '../../hooks/useSongLyrics';

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  mediaQuery.addEventListener('change', callback);
  return () => mediaQuery.removeEventListener('change', callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

/**
 * Rising synced lyrics view for Pro Stage with click-to-seek, plain/loading/error handling,
 * and subtle sync offset adjustments.
 */
export const ProRisingLyrics: React.FC = () => {
  const showLyrics = useProUiStore((s) => s.showLyrics);
  const isProStageOpen = useProUiStore((s) => s.isProStageOpen);
  const transitionStyle = useProUiStore((s) => s.transitionStyle);
  const lowPowerMode = useProUiStore((s) => s.lowPowerMode);
  const currentSong = useAudioStore((s) => s.currentSong);
  const seekTo = useAudioStore((s) => s.seekTo);
  const isCrossfading = useAudioStore((s) => s.isCrossfading);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const {
    lines,
    plainLines,
    isSynced,
    status,
    activeIndex,
    offset,
    adjustOffset,
    resetOffset,
    retry,
  } = useSongLyrics(currentSong, isProStageOpen && showLyrics);

  const displayLines = useMemo(
    () =>
      lines
        .map((line, originalIndex) => ({ ...line, originalIndex }))
        .filter((line) => line.text.trim().length > 0),
    [lines],
  );

  const displayActiveIndex = useMemo(() => {
    if (!isSynced || displayLines.length === 0 || activeIndex < 0) return -1;
    let resolved = -1;
    for (let i = 0; i < displayLines.length; i++) {
      if (displayLines[i].originalIndex <= activeIndex) {
        resolved = i;
      } else {
        break;
      }
    }
    return resolved;
  }, [isSynced, displayLines, activeIndex]);

  const nonEmptyPlainLines = useMemo(
    () => plainLines.filter((line) => line.trim().length > 0),
    [plainLines],
  );

  if (!showLyrics || !currentSong) return null;

  const effectiveStyle = getEffectiveTransitionStyle(
    transitionStyle,
    lowPowerMode,
    prefersReducedMotion,
  );
  const activeEnterClass =
    effectiveStyle === 'soft-fade' ? 'pro-enter-fade' : 'pro-rise-in';

  const hasSyncedLyrics = isSynced && displayLines.length > 0;
  const hasPlainLyrics = !isSynced && nonEmptyPlainLines.length > 0;
  const formattedOffset =
    offset === 0 ? '0.0s' : `${offset > 0 ? '+' : ''}${offset.toFixed(1)}s`;

  const prevLine =
    hasSyncedLyrics && displayActiveIndex > 0
      ? displayLines[displayActiveIndex - 1]
      : null;
  const activeLine =
    hasSyncedLyrics && displayActiveIndex >= 0
      ? displayLines[displayActiveIndex]
      : null;
  const nextLines = hasSyncedLyrics
    ? displayActiveIndex >= 0
      ? displayLines.slice(displayActiveIndex + 1, displayActiveIndex + 3)
      : displayLines.slice(0, 2)
    : [];

  const handleSeekLine = (lineTime: number) => {
    seekTo(Math.max(0, lineTime - offset));
  };

  return (
    <section
      aria-label="Lời bài hát nổi"
      className={`pro-glass flex max-h-full w-full max-w-xl flex-col gap-3 sm:gap-4 px-4 py-4 sm:px-7 sm:py-6 text-white transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        isCrossfading ? 'opacity-35 translate-y-2' : 'opacity-100 translate-y-0'
      }`}
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <MicVocal
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="shrink-0 text-white/75"
          />
          <h2 className="text-sm font-medium text-white">Lời bài hát</h2>
        </div>

        {hasSyncedLyrics && (
          <div
            role="group"
            aria-label="Điều chỉnh đồng bộ lời bài hát"
            className="flex items-center gap-1"
          >
            <button
              type="button"
              onClick={() => adjustOffset(-0.5)}
              aria-label="Lùi lời 0.5 giây"
              className="min-h-9 rounded-lg border border-white/15 px-2.5 text-xs font-normal text-white/85 tabular-nums transition-[transform,background-color] duration-150 motion-reduce:transition-none hover:bg-white/10 active:scale-[0.98] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
            >
              -0.5s
            </button>
            <button
              type="button"
              onClick={resetOffset}
              aria-label="Đặt lại độ lệch lời về 0.0 giây"
              className={`min-h-9 rounded-lg border px-2.5 text-xs font-normal tabular-nums transition-[transform,background-color] duration-150 motion-reduce:transition-none active:scale-[0.98] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 ${
                offset === 0
                  ? 'border-white/15 text-white/75 hover:bg-white/10'
                  : 'border-white/30 bg-white/15 text-white'
              }`}
            >
              {formattedOffset}
            </button>
            <button
              type="button"
              onClick={() => adjustOffset(0.5)}
              aria-label="Đẩy lời thêm 0.5 giây"
              className="min-h-9 rounded-lg border border-white/15 px-2.5 text-xs font-normal text-white/85 tabular-nums transition-[transform,background-color] duration-150 motion-reduce:transition-none hover:bg-white/10 active:scale-[0.98] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
            >
              +0.5s
            </button>
          </div>
        )}
      </div>

      <div key={currentSong.id} className="pro-stagger-3 flex min-h-0 flex-1 flex-col overflow-y-auto spotify-scroll">
        {hasSyncedLyrics ? (
          <div className="my-auto flex flex-col gap-2">
            {prevLine ? (
              <button
                type="button"
                onClick={() => handleSeekLine(prevLine.time)}
                className="w-full cursor-pointer rounded-lg px-2 py-1 text-left text-sm sm:text-base font-normal text-white/50 transition-[opacity,background-color,transform] duration-200 motion-reduce:transition-none hover:bg-white/10 hover:text-white/80 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
              >
                {prevLine.text}
              </button>
            ) : null}

            {activeLine ? (
              <button
                key={`${currentSong.id}-${activeLine.originalIndex}`}
                type="button"
                aria-current="true"
                onClick={() => handleSeekLine(activeLine.time)}
                className={`w-full cursor-pointer rounded-xl px-2 py-1.5 text-left text-xl sm:text-3xl font-medium leading-snug text-white drop-shadow-sm transition-[opacity,background-color,transform] duration-200 motion-reduce:transition-none hover:bg-white/10 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 ${activeEnterClass}`}
              >
                {activeLine.text}
              </button>
            ) : (
              <p className="px-2 py-1.5 text-base sm:text-lg font-normal text-white/70">
                Nhạc dạo…
              </p>
            )}

            {nextLines.map((line) => (
              <button
                key={line.originalIndex}
                type="button"
                onClick={() => handleSeekLine(line.time)}
                className="w-full cursor-pointer rounded-lg px-2 py-1 text-left text-sm sm:text-lg font-normal text-white/65 transition-[opacity,background-color,transform] duration-200 motion-reduce:transition-none hover:bg-white/10 hover:text-white/95 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
              >
                {line.text}
              </button>
            ))}
          </div>
        ) : hasPlainLyrics ? (
          <div className="flex flex-col gap-2 pr-1">
            {nonEmptyPlainLines.map((line, index) => (
              <p
                key={index}
                className="text-base sm:text-lg font-normal leading-relaxed text-white/85 drop-shadow-sm"
              >
                {line}
              </p>
            ))}
          </div>
        ) : status === 'loading' ? (
          <p className="my-auto py-4 text-sm font-normal text-white/75">
            Đang tải lời bài hát…
          </p>
        ) : status === 'error' ? (
          <div className="my-auto flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="text-sm font-normal text-white/75">
              Không tải được lời bài hát
            </p>
            <button
              type="button"
              onClick={retry}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-medium text-white transition-[transform,background-color] duration-150 motion-reduce:transition-none hover:bg-white/10 active:scale-[0.98] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
            >
              <RotateCcw size={14} strokeWidth={1.6} aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : (
          <p className="my-auto py-4 text-sm font-normal text-white/70">
            Bài hát này chưa có lời hiển thị
          </p>
        )}
      </div>
    </section>
  );
};
