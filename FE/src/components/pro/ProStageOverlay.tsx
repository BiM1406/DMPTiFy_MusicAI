'use client';

import React, {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import {
  getEffectiveTransitionStyle,
  useProUiStore,
} from '../../store/useProUiStore';
import { useAudioStore } from '../../store/useAudioStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useSongAccentColor } from '../../hooks/useSongAccentColor';
import { extractYoutubeVideoId } from '../../lib/youtube';
import { CoverImage } from '../common/CoverImage';
import { ProEdgeLight } from './ProEdgeLight';
import { ProLiveClock } from './ProLiveClock';
import { ProContinueRail } from './ProContinueRail';
import { ProGlassCoverCard } from './ProGlassCoverCard';
import { ProRisingLyrics } from './ProRisingLyrics';
import { ProGlassDock } from './ProGlassDock';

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

function isEditableTarget(target: EventTarget | null): boolean {
  if (
    !target ||
    typeof HTMLElement === 'undefined' ||
    !(target instanceof HTMLElement)
  ) {
    return false;
  }
  if (target.isContentEditable) return true;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return true;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
    ),
  );
}

/**
 * Active Pro Stage session rendered only while `isProStageOpen` is true.
 * Coordinates z-index layers L1-L5, CSS tokens, and desktop idle dock auto-hide.
 */
const ProStageSession: React.FC = () => {
  const currentSong = useAudioStore((s) => s.currentSong);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const isCrossfading = useAudioStore((s) => s.isCrossfading);

  const showMvBackground = useProUiStore((s) => s.showMvBackground);
  const showContinueRail = useProUiStore((s) => s.showContinueRail);
  const showCoverCard = useProUiStore((s) => s.showCoverCard);
  const showLyrics = useProUiStore((s) => s.showLyrics);
  const lowPowerMode = useProUiStore((s) => s.lowPowerMode);
  const mvBlur = useProUiStore((s) => s.mvBlur);
  const mvDim = useProUiStore((s) => s.mvDim);
  const edgeIntensity = useProUiStore((s) => s.edgeIntensity);
  const transitionStyle = useProUiStore((s) => s.transitionStyle);
  const isCustomizerOpen = useProUiStore((s) => s.isCustomizerOpen);
  const isUpgradeModalOpen = useProUiStore((s) => s.isUpgradeModalOpen);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const effectiveStyle = getEffectiveTransitionStyle(
    transitionStyle,
    lowPowerMode,
    prefersReducedMotion,
  );

  const accentColor = useSongAccentColor(currentSong);
  const bpm = currentSong?.bpm && currentSong.bpm > 0 ? currentSong.bpm : 78;
  const beatDurationSec = 60 / bpm;

  const ytVideoId = extractYoutubeVideoId(currentSong);
  const isMvActive = Boolean(showMvBackground && !lowPowerMode && ytVideoId);

  const [isIdleHidden, setIsIdleHidden] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desktopQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(min-width: 768px)')
        : null;

    const clearTimer = () => {
      if (idleTimerRef.current !== null) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };

    const scheduleHide = () => {
      clearTimer();
      const isDesktop = desktopQuery
        ? desktopQuery.matches
        : window.innerWidth >= 768;
      if (!isDesktop || isCustomizerOpen || isUpgradeModalOpen) {
        return;
      }
      idleTimerRef.current = setTimeout(() => {
        setIsIdleHidden(true);
      }, 4000);
    };

    const handleActivity = () => {
      setIsIdleHidden(false);
      scheduleHide();
    };

    scheduleHide();

    window.addEventListener('mousemove', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('resize', handleActivity, { passive: true });

    return () => {
      clearTimer();
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('resize', handleActivity);
    };
  }, [isCustomizerOpen, isUpgradeModalOpen]);

  const isDockVisible =
    !isIdleHidden || isCustomizerOpen || isUpgradeModalOpen;

  const stageStyle = {
    '--pro-edge-color': accentColor,
    '--pro-edge-opacity': String(
      Math.min(1, Math.max(0, edgeIntensity / 100)),
    ),
    '--pro-beat-duration': `${beatDurationSec.toFixed(3)}s`,
    '--pro-mv-blur': `${mvBlur}px`,
    '--pro-mv-dim': String(Math.min(0.75, Math.max(0.2, mvDim / 100))),
    '--pro-transition-ms': effectiveStyle === 'soft-fade' ? '300ms' : '700ms',
  } as CSSProperties;

  return (
    <div
      role="region"
      aria-label="Giao diện sân khấu Pro"
      data-pro-stage
      data-pro-transition={effectiveStyle}
      style={stageStyle}
      className="fixed inset-0 z-[56] overflow-hidden text-white select-none"
    >
      {/* L1 (z-56): Fallback moving artwork when MV is disabled, unavailable, or Low Power */}
      <div
        aria-hidden="true"
        data-pro-fallback-art
        className={`pointer-events-none fixed inset-0 z-[56] overflow-hidden transition-opacity duration-700 ease-out motion-reduce:transition-none ${
          isMvActive ? 'opacity-0' : 'bg-slate-950 opacity-100'
        }`}
      >
        <div
          key={currentSong?.id ?? 'no-song'}
          style={{
            filter: lowPowerMode
              ? 'blur(20px)'
              : 'blur(calc(var(--pro-mv-blur, 4px) + 24px))',
          }}
          className={`relative h-full w-full transition-[transform,opacity] duration-700 ease-out motion-reduce:transition-none ${
            isCrossfading
              ? 'scale-[1.06] opacity-40'
              : lowPowerMode || effectiveStyle === 'soft-fade'
                ? 'scale-110 opacity-80'
                : isPlaying
                  ? 'scale-[1.16] opacity-85'
                  : 'scale-110 opacity-75'
          }`}
        >
          <CoverImage
            src={currentSong?.coverUrl}
            alt=""
            sizes="100vw"
            className="object-cover"
            iconSize={48}
          />
        </div>
      </div>

      {/* L2 (z-57): Dimming scrim & contrast vignette ensuring >= 4.5:1 legibility */}
      <div
        aria-hidden="true"
        data-pro-scrim
        className="pointer-events-none fixed inset-0 z-[57]"
      >
        <div
          style={{
            opacity: isCrossfading
              ? 'calc(var(--pro-mv-dim, 0.45) + 0.18)'
              : 'var(--pro-mv-dim, 0.45)',
          }}
          className="absolute inset-0 bg-black transition-opacity duration-500 ease-out motion-reduce:transition-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/45 to-black/80" />
      </div>

      {/* L3 (z-60): Reactive 4-edge BPM ambient lighting */}
      <ProEdgeLight />

      {/* L4 (z-65): Floating spatial widget layer */}
      <div
        data-pro-spatial
        className="relative z-[65] mx-auto flex h-full w-full max-w-[1440px] flex-col px-4 pt-4 pb-28 sm:px-6 sm:pt-6 sm:pb-32 lg:px-10 lg:pt-8 lg:pb-36"
      >
        <div className="flex shrink-0 items-center justify-between gap-4">
          <ProLiveClock />
        </div>

        <div className="mt-3 flex min-h-0 flex-1 items-center justify-center gap-6 lg:mt-6 lg:gap-10">
          {showContinueRail && (
            <div className="hidden min-h-0 max-h-full w-72 shrink-0 md:flex md:flex-col md:justify-center">
              <ProContinueRail />
            </div>
          )}

          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-4 md:flex-row md:gap-8 lg:gap-12">
            {showCoverCard && (
              <div className="flex shrink-0 items-center justify-center">
                <ProGlassCoverCard />
              </div>
            )}

            {showLyrics && (
              <div className="flex max-h-[44vh] min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-center md:max-h-[60vh]">
                <ProRisingLyrics />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* L5 (z-70): Floating glass dock with desktop idle auto-hide */}
      <div
        data-pro-dock-chrome
        aria-hidden={!isDockVisible}
        className={`transition-opacity duration-300 ease-out motion-reduce:transition-none ${
          isDockVisible
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      >
        <ProGlassDock />
      </div>
    </div>
  );
};

/**
 * Always-mounted orchestrator for DMPTiFy Pro Stage.
 * Registers global keyboard shortcuts (P / Esc / F / L) regardless of open state
 * and renders nothing visible while Pro Stage is closed.
 */
export const ProStageOverlay: React.FC = () => {
  const isProStageOpen = useProUiStore((s) => s.isProStageOpen);
  const isVip = useAuthStore((s) => s.user?.planTier === 'VIP');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (
        isEditableTarget(event.target) ||
        isEditableTarget(
          typeof document !== 'undefined' ? document.activeElement : null,
        )
      ) {
        return;
      }

      const proState = useProUiStore.getState();
      const userIsVip = useAuthStore.getState().user?.planTier === 'VIP';
      const key = event.key.toLowerCase();

      if (key === 'p') {
        if (proState.isUpgradeModalOpen) return;
        event.preventDefault();
        if (proState.isProStageOpen && userIsVip) {
          proState.closeProStage();
        } else {
          proState.requestProStage(userIsVip);
        }
        return;
      }

      if (!proState.isProStageOpen || !userIsVip) {
        return;
      }

      if (key === 'escape') {
        if (proState.isUpgradeModalOpen) return;
        event.preventDefault();
        if (proState.isCustomizerOpen) {
          proState.setCustomizerOpen(false);
          return;
        }
        proState.closeProStage();
        return;
      }

      if (key === 'f') {
        if (proState.isUpgradeModalOpen) return;
        event.preventDefault();
        if (typeof document !== 'undefined') {
          if (!document.fullscreenElement) {
            if (typeof document.documentElement?.requestFullscreen === 'function') {
              void document.documentElement.requestFullscreen().catch(() => undefined);
            }
          } else if (typeof document.exitFullscreen === 'function') {
            void document.exitFullscreen().catch(() => undefined);
          }
        }
        return;
      }

      if (key === 'l') {
        if (proState.isUpgradeModalOpen) return;
        event.preventDefault();
        proState.toggleLayer('showLyrics');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (
      (!isProStageOpen || !isVip) &&
      typeof document !== 'undefined' &&
      document.fullscreenElement &&
      typeof document.exitFullscreen === 'function'
    ) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }, [isProStageOpen, isVip]);

  if (!isProStageOpen || !isVip) {
    return null;
  }

  return <ProStageSession />;
};
