'use client';

import React, { useSyncExternalStore } from 'react';
import { getEffectiveTransitionStyle, useProUiStore } from '../../store/useProUiStore';
import { useAudioStore } from '../../store/useAudioStore';
import { CoverImage } from '../common/CoverImage';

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
 * Floating glass cover card with direction-aware Cover Flow 3D entrance and staggered metadata.
 */
export const ProGlassCoverCard: React.FC = () => {
  const showCoverCard = useProUiStore((s) => s.showCoverCard);
  const transitionStyle = useProUiStore((s) => s.transitionStyle);
  const lowPowerMode = useProUiStore((s) => s.lowPowerMode);
  const currentSong = useAudioStore((s) => s.currentSong);
  const isCrossfading = useAudioStore((s) => s.isCrossfading);
  const transitionDirection = useAudioStore((s) => s.transitionDirection);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  if (!showCoverCard || !currentSong) return null;

  const effectiveStyle = getEffectiveTransitionStyle(
    transitionStyle,
    lowPowerMode,
    prefersReducedMotion,
  );

  const enterClass =
    effectiveStyle === 'soft-fade'
      ? 'pro-enter-fade'
      : transitionDirection === 'prev'
        ? 'pro-enter-prev'
        : transitionDirection === 'jump'
          ? 'pro-enter-jump'
          : 'pro-enter-next';

  const phaseOneClass = isCrossfading
    ? effectiveStyle === 'soft-fade'
      ? 'opacity-35'
      : transitionDirection === 'prev'
        ? 'opacity-35 translate-x-3'
        : transitionDirection === 'jump'
          ? 'opacity-35 scale-[0.97]'
          : 'opacity-35 -translate-x-3'
    : 'opacity-100 translate-x-0 scale-100';

  return (
    <div className="w-full max-w-sm sm:max-w-64 md:max-w-72">
      <div
        className={`transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${phaseOneClass}`}
      >
        <article
          key={currentSong.id}
          aria-label={`Đang phát ${currentSong.title}`}
          className={`pro-glass flex items-center gap-3.5 p-3 sm:block sm:p-4 text-white ${enterClass}`}
        >
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black/30 sm:h-auto sm:w-full sm:aspect-square">
            <CoverImage
              src={currentSong.coverUrl}
              alt={`${currentSong.title} - ${currentSong.artist}`}
              sizes="(max-width: 640px) 64px, (max-width: 768px) 256px, 288px"
              className="object-cover"
              iconSize={32}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:mt-4 sm:gap-1">
            <h2 className="pro-stagger-1 truncate text-base sm:text-xl font-medium text-white leading-snug">
              {currentSong.title}
            </h2>
            <p className="pro-stagger-2 truncate text-xs sm:text-sm font-normal text-white/80">
              {currentSong.artist}
            </p>
            <div className="pro-stagger-3 mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
              <span className="min-w-0 truncate">
                {currentSong.album || 'Đĩa đơn'}
              </span>
              {currentSong.moodLabel ? (
                <span className="shrink-0 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-xs font-normal text-white/85">
                  {currentSong.moodLabel}
                </span>
              ) : null}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
};
