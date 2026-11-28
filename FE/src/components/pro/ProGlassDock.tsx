'use client';

import React, { useEffect, useState, type CSSProperties } from 'react';
import {
  Crown,
  Heart,
  LogOut,
  Maximize2,
  Mic2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useProUiStore } from '../../store/useProUiStore';
import { CoverImage } from '../common/CoverImage';
import { ProCustomizerPopover } from './ProCustomizerPopover';

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const mins = Math.floor(secs / 60);
  const remainingSecs = Math.floor(secs % 60);
  return `${mins}:${remainingSecs < 10 ? '0' : ''}${remainingSecs}`;
}

export const ProGlassDock: React.FC = () => {
  const currentSong = useAudioStore((s) => s.currentSong);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const currentTime = useAudioStore((s) => s.currentTime);
  const duration = useAudioStore((s) => s.duration);
  const volume = useAudioStore((s) => s.volume);
  const isMuted = useAudioStore((s) => s.isMuted);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const nextSong = useAudioStore((s) => s.nextSong);
  const prevSong = useAudioStore((s) => s.prevSong);
  const seekTo = useAudioStore((s) => s.seekTo);
  const setVolume = useAudioStore((s) => s.setVolume);
  const toggleMute = useAudioStore((s) => s.toggleMute);
  const toggleLike = useAudioStore((s) => s.toggleLike);

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const isCustomizerOpen = useProUiStore((s) => s.isCustomizerOpen);
  const showLyrics = useProUiStore((s) => s.showLyrics);
  const showCoverCard = useProUiStore((s) => s.showCoverCard);
  const toggleCustomizer = useProUiStore((s) => s.toggleCustomizer);
  const toggleLayer = useProUiStore((s) => s.toggleLayer);
  const closeProStage = useProUiStore((s) => s.closeProStage);

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const handleToggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      if (typeof document.exitFullscreen === 'function') {
        void document.exitFullscreen().catch(() => undefined);
      }
      return;
    }
    const target = document.documentElement;
    if (target && typeof target.requestFullscreen === 'function') {
      void target.requestFullscreen().catch(() => undefined);
    }
  };

  const seekMax = duration > 0 ? duration : currentSong?.duration || 30;
  const clampedTime = Math.min(seekMax, Math.max(0, currentTime));
  const seekProgressPercent = Math.min(
    100,
    Math.max(0, (clampedTime / seekMax) * 100),
  );
  const volumeProgressPercent = Math.min(
    100,
    Math.max(0, (isMuted ? 0 : volume) * 100),
  );

  return (
    <div
      data-pro-dock
      className="fixed bottom-3 left-1/2 z-[70] flex w-[calc(100%-1.5rem)] max-w-5xl -translate-x-1/2 flex-col items-center gap-2 sm:bottom-5"
    >
      <div className="relative flex w-full flex-col items-center gap-2">
        {isCustomizerOpen && <ProCustomizerPopover />}

        <div className="pro-glass flex items-center gap-2 rounded-full px-3.5 py-1 text-xs text-white/90">
          <Crown
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="shrink-0 text-emerald-300"
          />
          <span className="whitespace-nowrap">
            DMPTiFy Pro · {user?.fullName ?? 'VIP'}
          </span>
        </div>

        <div
          role="region"
          aria-label="Bảng điều khiển Pro Stage"
          className="pro-glass w-full px-3 py-2 text-white md:rounded-full md:px-4"
        >
          <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:gap-3">
            {/* Compact track mini-info (mobile or fallback when cover card hidden) */}
            <div
              className={`flex min-w-0 items-center justify-between gap-2.5 ${
                showCoverCard ? 'md:hidden' : 'md:max-w-[200px] md:shrink-0'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/15">
                  <CoverImage
                    src={currentSong?.coverUrl}
                    alt=""
                    sizes="36px"
                    iconSize={16}
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-white">
                    {currentSong?.title ?? 'Chưa chọn bài hát'}
                  </p>
                  <p className="truncate text-xs text-white/65">
                    {currentSong?.artist ?? 'DMPTiFy'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={!currentSong}
                onClick={() => currentSong && toggleLike(currentSong.id)}
                aria-label={
                  currentSong?.liked
                    ? 'Bỏ thích bài đang phát'
                    : 'Thích bài đang phát'
                }
                aria-pressed={Boolean(currentSong?.liked)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white md:hidden"
              >
                <Heart
                  size={18}
                  strokeWidth={1.7}
                  className={
                    currentSong?.liked ? 'fill-rose-400 text-rose-400' : ''
                  }
                />
              </button>
            </div>

            {/* Playback transport */}
            <div className="order-3 flex items-center justify-between gap-1 md:order-1 md:justify-start">
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={!currentSong}
                  onClick={prevSong}
                  aria-label="Bài trước"
                  title="Bài trước"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <SkipBack size={18} strokeWidth={1.75} className="fill-current" />
                </button>

                <button
                  type="button"
                  disabled={!currentSong}
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
                  title={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
                  className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition-colors group-hover:bg-white/90">
                    {isPlaying ? (
                      <Pause size={18} strokeWidth={2} className="fill-black" />
                    ) : (
                      <Play
                        size={18}
                        strokeWidth={2}
                        className="fill-black"
                      />
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!currentSong}
                  onClick={nextSong}
                  aria-label="Bài tiếp theo"
                  title="Bài tiếp theo"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <SkipForward size={18} strokeWidth={1.75} className="fill-current" />
                </button>

                <button
                  type="button"
                  disabled={!currentSong}
                  onClick={() => currentSong && toggleLike(currentSong.id)}
                  aria-label={
                    currentSong?.liked
                      ? 'Bỏ thích bài đang phát'
                      : 'Thích bài đang phát'
                  }
                  aria-pressed={Boolean(currentSong?.liked)}
                  className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white md:flex"
                >
                  <Heart
                    size={18}
                    strokeWidth={1.7}
                    className={
                      currentSong?.liked ? 'fill-rose-400 text-rose-400' : ''
                    }
                  />
                </button>
              </div>

              {/* Mobile stage controls inline on bottom row */}
              <div className="flex items-center gap-0.5 md:hidden">
                <button
                  type="button"
                  onClick={() => toggleLayer('showLyrics')}
                  aria-label={
                    showLyrics
                      ? 'Ẩn lời bài hát nổi (Phím L)'
                      : 'Hiện lời bài hát nổi (Phím L)'
                  }
                  aria-pressed={showLyrics}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                    showLyrics
                      ? 'bg-white/20 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Mic2 size={18} strokeWidth={1.7} />
                </button>

                <button
                  type="button"
                  data-pro-customizer-trigger
                  onClick={toggleCustomizer}
                  aria-label="Tùy chỉnh giao diện Pro"
                  aria-expanded={isCustomizerOpen}
                  aria-haspopup="dialog"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                    isCustomizerOpen
                      ? 'bg-white/20 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <SlidersHorizontal size={18} strokeWidth={1.7} />
                </button>

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={
                    isFullscreen
                      ? 'Thoát toàn màn hình (Phím F)'
                      : 'Toàn màn hình (Phím F)'
                  }
                  aria-pressed={isFullscreen}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                    isFullscreen
                      ? 'bg-white/20 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {isFullscreen ? (
                    <Minimize2 size={18} strokeWidth={1.7} />
                  ) : (
                    <Maximize2 size={18} strokeWidth={1.7} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={closeProStage}
                  aria-label="Thu gọn về Bản thường (Phím Esc)"
                  title="Thu gọn về Bản thường (Esc)"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <X size={18} strokeWidth={1.75} />
                </button>

                <button
                  type="button"
                  onClick={logout}
                  aria-label="Đăng xuất về Bản thường"
                  title="Đăng xuất về Bản thường"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <LogOut size={17} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Seekbar */}
            <div className="order-2 flex min-w-0 flex-1 items-center gap-2 font-mono text-xs tabular-nums text-white/75 md:order-2">
              <span className="min-w-[2.5rem] text-right tabular-nums">
                {formatTime(clampedTime)}
              </span>
              <input
                type="range"
                aria-label="Vị trí phát"
                min={0}
                max={seekMax}
                step={0.1}
                disabled={!currentSong}
                value={clampedTime}
                onChange={(e) => seekTo(parseFloat(e.target.value))}
                style={
                  {
                    '--range-progress': `${seekProgressPercent}%`,
                  } as CSSProperties
                }
                className="player-range w-full cursor-pointer accent-white"
              />
              <span className="min-w-[2.5rem] text-left tabular-nums">
                {formatTime(seekMax)}
              </span>
            </div>

            {/* Desktop Volume + Stage utilities */}
            <div className="order-4 hidden items-center gap-1 md:flex md:shrink-0">
              <div className="hidden items-center gap-1.5 lg:flex">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                  aria-pressed={isMuted}
                  title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX size={18} strokeWidth={1.7} />
                  ) : (
                    <Volume2 size={18} strokeWidth={1.7} />
                  )}
                </button>
                <input
                  type="range"
                  aria-label="Âm lượng"
                  min={0}
                  max={1}
                  step={0.01}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  style={
                    {
                      '--range-progress': `${volumeProgressPercent}%`,
                    } as CSSProperties
                  }
                  className="player-range w-20 cursor-pointer accent-white"
                />
              </div>

              <button
                type="button"
                onClick={() => toggleLayer('showLyrics')}
                aria-label={
                  showLyrics
                    ? 'Ẩn lời bài hát nổi (Phím L)'
                    : 'Hiện lời bài hát nổi (Phím L)'
                }
                aria-pressed={showLyrics}
                title="Lời bài hát nổi (L)"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                  showLyrics
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Mic2 size={18} strokeWidth={1.7} />
              </button>

              <button
                type="button"
                data-pro-customizer-trigger
                onClick={toggleCustomizer}
                aria-label="Tùy chỉnh giao diện Pro"
                aria-expanded={isCustomizerOpen}
                aria-haspopup="dialog"
                title="Tùy chỉnh sân khấu Pro"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                  isCustomizerOpen
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <SlidersHorizontal size={18} strokeWidth={1.7} />
              </button>

              <button
                type="button"
                onClick={handleToggleFullscreen}
                aria-label={
                  isFullscreen
                    ? 'Thoát toàn màn hình (Phím F)'
                    : 'Toàn màn hình (Phím F)'
                }
                aria-pressed={isFullscreen}
                title={
                  isFullscreen ? 'Thoát toàn màn hình (F)' : 'Toàn màn hình (F)'
                }
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                  isFullscreen
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                {isFullscreen ? (
                  <Minimize2 size={18} strokeWidth={1.7} />
                ) : (
                  <Maximize2 size={18} strokeWidth={1.7} />
                )}
              </button>

              <button
                type="button"
                onClick={closeProStage}
                aria-label="Thu gọn về Bản thường (Phím Esc)"
                title="Thu gọn về Bản thường (Esc)"
                className="flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <X size={16} strokeWidth={1.75} />
                <span>Bản thường</span>
              </button>

              <button
                type="button"
                onClick={logout}
                aria-label="Đăng xuất về Bản thường"
                title="Đăng xuất về Bản thường"
                className="flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <LogOut size={15} strokeWidth={1.75} />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
