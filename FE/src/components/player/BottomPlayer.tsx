'use client';

import React, { useRef, useEffect, type CSSProperties } from 'react';
import {
  CircleAlert,
  ExternalLink,
  Gauge,
  Heart,
  Layers,
  MessageCircle,
  Mic2,
  Pause,
  PictureInPicture2,
  Play,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { EQ_PRESETS, type EqPreset, useAudioStore } from '../../store/useAudioStore';
import { CoverImage } from '../common/CoverImage';
import { resolveEmbeddableSong } from '../../lib/api-client';
import { useTabVisibility } from '../../hooks/useTabVisibility';
import { FloatingMiniPip } from './FloatingMiniPip';
import { PlaybackModeButton } from './PlaybackModeButton';
import { Popover } from '../common/Popover';
import './player.css';
import { extractYoutubeVideoId } from '../../lib/youtube';
import {
  canOpenExternal,
  canPlayNativeAudio,
  canPlayYouTubeVideo,
  getExternalYouTubeUrl,
  getPlaybackCapabilities,
  isUnavailable,
} from '../../lib/playback-source';
import { getYouTubePlaybackAdapter } from '../../lib/youtube-playback-adapter';

const YT_RECOVERY_ERROR_CODES = new Set([2, 5, 100, 101, 150]);
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

function SpeedAndEqControl({ isNativeAudio }: { isNativeAudio: boolean }) {
  const playbackRate = useAudioStore((s) => s.playbackRate);
  const setPlaybackRate = useAudioStore((s) => s.setPlaybackRate);
  const eqPreset = useAudioStore((s) => s.eqPreset);
  const eqGains = useAudioStore((s) => s.eqGains);
  const setEqPreset = useAudioStore((s) => s.setEqPreset);
  const setEqGains = useAudioStore((s) => s.setEqGains);

  return (
    <Popover
      label="Tốc độ phát và Equalizer"
      className="player-crossfade"
      panelClassName="player-eq-settings"
      side="above"
      pressed={playbackRate !== 1 || eqPreset !== 'flat'}
      trigger={
        <>
          <SlidersHorizontal size={17} />
          <small>{playbackRate}x</small>
        </>
      }
    >
      <div className="player-eq-section">
        <p className="player-eq-heading"><Gauge size={14} /> Tốc độ phát ({playbackRate}x)</p>
        <div className="player-speed-pills" role="group" aria-label="Chọn tốc độ phát">
          {SPEED_OPTIONS.map((rate) => (
            <button
              key={rate}
              type="button"
              aria-pressed={playbackRate === rate}
              onClick={() => setPlaybackRate(rate)}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>

      <div className="player-eq-section">
        <p className="player-eq-heading">Equalizer {!isNativeAudio && <small>(chỉ áp dụng Audio trực tiếp)</small>}</p>
        <div className="player-speed-pills" role="group" aria-label="Preset Equalizer">
          {(Object.keys(EQ_PRESETS) as EqPreset[]).map((presetKey) => (
            <button
              key={presetKey}
              type="button"
              disabled={!isNativeAudio}
              aria-pressed={eqPreset === presetKey}
              onClick={() => setEqPreset(presetKey)}
            >
              {EQ_PRESETS[presetKey].label}
            </button>
          ))}
        </div>
        <div className="player-eq-bands">
          {(['Bass (120Hz)', 'Mid (1kHz)', 'Treble (8kHz)'] as const).map((bandLabel, idx) => (
            <label key={bandLabel} className="player-eq-band">
              <span>{bandLabel} ({eqGains[idx] > 0 ? `+${eqGains[idx]}` : eqGains[idx]} dB)</span>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                disabled={!isNativeAudio}
                value={eqGains[idx]}
                onChange={(e) => {
                  const next = [...eqGains] as [number, number, number];
                  next[idx] = Number(e.target.value);
                  setEqGains(next);
                }}
              />
            </label>
          ))}
        </div>
      </div>
    </Popover>
  );
}

function CrossfadeControl({ disabled = false }: { disabled?: boolean }) {
  const enabled = useAudioStore((s) => s.crossfadeEnabled);
  const seconds = useAudioStore((s) => s.crossfadeDuration);
  const toggle = useAudioStore((s) => s.toggleCrossfade);
  const setDuration = useAudioStore((s) => s.setCrossfadeDuration);

  if (disabled) {
    return (
      <button
        type="button"
        disabled
        aria-pressed={false}
        aria-label="Crossfade không khả dụng cho nguồn YouTube"
        title="Crossfade chỉ hỗ trợ nguồn âm thanh trực tiếp, không áp dụng cho YouTube"
        className="player-crossfade"
      >
        <Layers size={17} />
        <small>0s</small>
      </button>
    );
  }

  return (
    <Popover
      label="Cài đặt chuyển bài mượt Crossfade"
      className="player-crossfade"
      panelClassName="player-crossfade-settings"
      side="above"
      pressed={enabled && seconds > 0}
      trigger={
        <>
          <Layers size={17} />
          <small>{enabled ? seconds : 0}s</small>
        </>
      }
    >
      <label>
        Thời gian hòa âm · {enabled ? seconds + ' giây' : 'Tắt'}
        <input
          type="range"
          min={0}
          max={12}
          step={1}
          value={enabled ? seconds : 0}
          onChange={(event) => setDuration(Number(event.target.value))}
          aria-label="Thời gian hòa âm Crossfade (giây)"
          className="player-range"
          style={
            {
              '--range-progress': (enabled ? (seconds / 12) * 100 : 0) + '%',
            } as CSSProperties
          }
        />
      </label>
      <button type="button" onClick={toggle} aria-pressed={enabled}>
        {enabled ? 'Tắt hòa âm' : 'Bật hòa âm'}
      </button>
    </Popover>
  );
}

export const BottomPlayer: React.FC = () => {
  const toolsRef = useRef<HTMLDetailsElement>(null);
  // Dual-Deck Native Audio Elements (preserved for licensed/native audio crossfade)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const standbyAudioRef = useRef<HTMLAudioElement | null>(null);
  const nativeFadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nativeCrossfadeSongIdRef = useRef<string | null>(null);
  const eqChainRef = useRef<{
    ctx: AudioContext;
    low: BiquadFilterNode;
    mid: BiquadFilterNode;
    high: BiquadFilterNode;
  } | null>(null);
  const playbackRate = useAudioStore((s) => s.playbackRate);
  const eqGains = useAudioStore((s) => s.eqGains);

  const recoveryAttemptedSongIdRef = useRef<string | null>(null);
  const lastHandledRequestRef = useRef<number>(-1);

  const { pipWindow, showInTabMiniPlayer, openDocumentPip, closeMiniPlayer } =
    useTabVisibility();

  const currentSong = useAudioStore((s) => s.currentSong);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const ytPlayerState = useAudioStore((s) => s.ytPlayerState);
  const currentTime = useAudioStore((s) => s.currentTime);
  const duration = useAudioStore((s) => s.duration);
  const volume = useAudioStore((s) => s.volume);
  const isMuted = useAudioStore((s) => s.isMuted);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const prevSong = useAudioStore((s) => s.prevSong);
  const setCurrentTime = useAudioStore((s) => s.setCurrentTime);
  const setDuration = useAudioStore((s) => s.setDuration);
  const setVolume = useAudioStore((s) => s.setVolume);
  const toggleMute = useAudioStore((s) => s.toggleMute);
  const toggleLike = useAudioStore((s) => s.toggleLike);
  const toggleLyrics = useAudioStore((s) => s.toggleLyrics);
  const isLyricsOpen = useAudioStore((s) => s.isLyricsOpen);
  const toggleAiDrawer = useAudioStore((s) => s.toggleAiDrawer);
  const isAiDrawerOpen = useAudioStore((s) => s.isAiDrawerOpen);
  const seekTarget = useAudioStore((s) => s.seekTarget);
  const clearSeekTarget = useAudioStore((s) => s.clearSeekTarget);
  const playbackError = useAudioStore((s) => s.playbackError);
  const setPlaybackError = useAudioStore((s) => s.setPlaybackError);
  const playbackRequest = useAudioStore((s) => s.playbackRequest);

  const songId = currentSong?.id;
  const ytVideoId = extractYoutubeVideoId(currentSong);
  const isYtSource = canPlayYouTubeVideo(currentSong);
  const isNativeSource = canPlayNativeAudio(currentSong);
  const capabilities = getPlaybackCapabilities(currentSong);

  useEffect(() => useAudioStore.getState().restorePlaybackMode(), []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
    if (standbyAudioRef.current) standbyAudioRef.current.playbackRate = playbackRate;
    if (isYtSource) {
      getYouTubePlaybackAdapter().setPlaybackRate(playbackRate);
    }
  }, [playbackRate, isYtSource, songId]);

  useEffect(() => {
    if (!isNativeSource || !audioRef.current) return;
    if (!eqChainRef.current && isPlaying && typeof window !== 'undefined' && 'AudioContext' in window) {
      try {
        const ctx = new AudioContext();
        const source = ctx.createMediaElementSource(audioRef.current);
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 120;
        const mid = ctx.createBiquadFilter();
        mid.type = 'peaking';
        mid.frequency.value = 1000;
        mid.Q.value = 1;
        const high = ctx.createBiquadFilter();
        high.type = 'highshelf';
        high.frequency.value = 8000;
        source.connect(low);
        low.connect(mid);
        mid.connect(high);
        high.connect(ctx.destination);
        eqChainRef.current = { ctx, low, mid, high };
      } catch {
        // Gracefully skip Web Audio EQ in restricted browser/test contexts
      }
    }
    const chain = eqChainRef.current;
    if (chain) {
      if (isPlaying && chain.ctx.state === 'suspended') {
        void chain.ctx.resume().catch(() => {});
      }
      chain.low.gain.value = eqGains[0];
      chain.mid.gain.value = eqGains[1];
      chain.high.gain.value = eqGains[2];
    }
  }, [isNativeSource, isPlaying, eqGains]);

  // Register singleton YouTubePlaybackAdapter callbacks once
  useEffect(() => {
    const adapter = getYouTubePlaybackAdapter();
    adapter.setCallbacks({
      onStateChange: (nextState) => {
        const store = useAudioStore.getState();
        store.setYtPlayerState(nextState);
        if (
          nextState === 'PAUSED' &&
          store.isPlaying &&
          adapter.getLoadedVideoId() === extractYoutubeVideoId(store.currentSong) &&
          adapter.getCurrentTime() > 0
        ) {
          store.pause();
        }
      },
      onDuration: (reportedDuration) => {
        if (reportedDuration > 0) {
          useAudioStore.getState().setDuration(reportedDuration);
        }
      },
      onEnded: (endedVideoId) => {
        const store = useAudioStore.getState();
        if (endedVideoId === extractYoutubeVideoId(store.currentSong)) {
          store.nextSong('ended');
        }
      },
      onError: async (errorCode, message, failedVideoId) => {
        const store = useAudioStore.getState();
        const failingSong = store.currentSong;
        if (!failingSong || extractYoutubeVideoId(failingSong) !== failedVideoId) {
          return;
        }

        if (
          YT_RECOVERY_ERROR_CODES.has(errorCode) &&
          recoveryAttemptedSongIdRef.current !== failingSong.id
        ) {
          recoveryAttemptedSongIdRef.current = failingSong.id;
          const recovered = await resolveEmbeddableSong(failingSong.id);
          const latest = useAudioStore.getState();
          const recoveredYtId = extractYoutubeVideoId(recovered);
          if (recovered && recoveredYtId && recoveredYtId !== failedVideoId) {
            latest.mergeSongsIntoCatalog([recovered]);
            if (latest.currentSong?.id === failingSong.id) {
              latest.playSong(recovered);
            }
            return;
          }
        }

        if (useAudioStore.getState().currentSong?.id === failingSong.id) {
          useAudioStore.getState().setPlaybackError(message);
        }
      },
      onAutoplayBlocked: (blockedVideoId) => {
        const store = useAudioStore.getState();
        if (blockedVideoId === extractYoutubeVideoId(store.currentSong)) {
          store.pause();
          store.setPlaybackError(
            'Trình duyệt tạm chặn tự động phát. Bấm Play trên khung video ở Hero Banner để bắt đầu.',
          );
        }
      },
    });
  }, []);

  // Policy-compliant tab visibility handling for YouTube (no hidden background playback)
  useEffect(() => {
    if (!isYtSource) return;
    const handleVisibilityChange = () => {
      if (document.hidden) {
        const store = useAudioStore.getState();
        if (store.isPlaying && canPlayYouTubeVideo(store.currentSong)) {
          getYouTubePlaybackAdapter().pauseVideo();
          store.pause();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isYtSource]);

  // Reset per-song recovery state and seed duration metadata on track change
  useEffect(() => {
    recoveryAttemptedSongIdRef.current = null;
    nativeCrossfadeSongIdRef.current = null;
    const activeSong = useAudioStore.getState().currentSong;
    if (activeSong && activeSong.duration > 0) {
      setDuration(activeSong.duration);
    }
  }, [songId, setDuration]);

  // Synchronize YouTubePlaybackAdapter with store state (track switches, play/pause, replay)
  useEffect(() => {
    const adapter = getYouTubePlaybackAdapter();

    if (!isYtSource || !ytVideoId) {
      if (adapter.getAdapterState() !== 'IDLE') {
        adapter.stopVideo();
      }
      if (useAudioStore.getState().ytPlayerState !== 'IDLE') {
        useAudioStore.getState().setYtPlayerState('IDLE');
      }
      return;
    }

    // Ensure native audio never plays concurrently with YouTube
    audioRef.current?.pause();
    standbyAudioRef.current?.pause();

    const store = useAudioStore.getState();
    const isNewRequest = lastHandledRequestRef.current !== playbackRequest;
    lastHandledRequestRef.current = playbackRequest;

    const loadedId = adapter.getLoadedVideoId();
    const startSeconds =
      store.seekTarget !== null && store.seekTarget >= 0 ? store.seekTarget : 0;

    if (loadedId !== ytVideoId) {
      if (!isPlaying || document.hidden) {
        // Lazy initialization: keep Vinyl visible & create 0 YouTube iframes until user starts playback
        if (adapter.isReady() && loadedId) {
          adapter.cueVideoById(ytVideoId, startSeconds);
        }
        return;
      }
      if (store.seekTarget !== null) store.clearSeekTarget();
      adapter.loadVideoById(ytVideoId, startSeconds);
      return;
    }

    if (isPlaying && !document.hidden) {
      if (isNewRequest && store.seekTarget !== null) {
        const target = store.seekTarget;
        store.clearSeekTarget();
        adapter.seekTo(target, true);
      }
      if (adapter.getAdapterState() === 'ERROR' || adapter.getAdapterState() === 'ENDED') {
        adapter.loadVideoById(ytVideoId, startSeconds);
      } else if (adapter.getPlayerState() !== 1 && adapter.getPlayerState() !== 3) {
        adapter.playVideo();
      }
    } else {
      adapter.pauseVideo();
    }
  }, [isYtSource, ytVideoId, isPlaying, playbackRequest, songId]);

  // Poll real currentTime from YouTube Player ONLY when state === 'PLAYING' (never fake currentTime)
  useEffect(() => {
    if (!isYtSource || ytPlayerState !== 'PLAYING') return;
    const adapter = getYouTubePlaybackAdapter();

    const syncClock = () => {
      if (adapter.getLoadedVideoId() !== ytVideoId) return;
      if (adapter.getPlayerState() !== 1) return;
      const realTime = adapter.getCurrentTime();
      setCurrentTime(realTime);
      const realDuration = adapter.getDuration();
      if (realDuration > 0 && Math.abs(useAudioStore.getState().duration - realDuration) > 0.5) {
        setDuration(realDuration);
      }
    };

    syncClock();
    const timer = setInterval(syncClock, 200);
    return () => clearInterval(timer);
  }, [isYtSource, ytPlayerState, ytVideoId, setCurrentTime, setDuration]);

  // Sync external seekTarget (Karaoke lyrics click, Jam Room sync, prevSong rewind)
  useEffect(() => {
    if (seekTarget === null) return;
    if (isYtSource) {
      const adapter = getYouTubePlaybackAdapter();
      if (adapter.isReady() && adapter.getLoadedVideoId() === ytVideoId) {
        adapter.seekTo(seekTarget, true);
        clearSeekTarget();
      }
      return;
    }
    if (isNativeSource && audioRef.current) {
      audioRef.current.currentTime = seekTarget;
      clearSeekTarget();
    }
  }, [seekTarget, clearSeekTarget, isYtSource, isNativeSource, ytVideoId]);

  // Sync Native <audio> play/pause (preserved with Dual-Deck Crossfade support)
  useEffect(() => {
    if (!audioRef.current) return;
    if (!isNativeSource) {
      audioRef.current.pause();
      standbyAudioRef.current?.pause();
      return;
    }

    let cancelled = false;
    if (isPlaying) {
      if (audioRef.current.error) audioRef.current.load();
      audioRef.current.play().catch((err) => {
        if (!cancelled && err.name !== 'AbortError') {
          setPlaybackError(
            'Không phát được bài hát. Vui lòng thử phát lại hoặc chọn bài khác.',
          );
        }
      });
    } else {
      audioRef.current.pause();
      standbyAudioRef.current?.pause();
    }
    return () => {
      cancelled = true;
    };
  }, [isPlaying, isNativeSource, songId, playbackRequest, setPlaybackError]);

  // Sync Volume & Mute across both YouTubePlaybackAdapter and Native <audio>
  useEffect(() => {
    const effectiveVolume = isMuted ? 0 : volume;
    if (audioRef.current) {
      audioRef.current.volume = effectiveVolume;
    }
    const adapter = getYouTubePlaybackAdapter();
    adapter.setVolume(Math.round(volume * 100));
    if (isMuted || volume === 0) {
      adapter.mute();
    } else {
      adapter.unMute();
    }
  }, [volume, isMuted]);

  // MediaSession integration for OS/hardware media keys
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentSong) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentSong.title,
        artist: currentSong.artist,
        album: currentSong.album || 'DMPTiFy',
        artwork: currentSong.coverUrl ? [{ src: currentSong.coverUrl }] : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => useAudioStore.getState().resume());
      navigator.mediaSession.setActionHandler('pause', () => useAudioStore.getState().pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => useAudioStore.getState().prevSong());
      navigator.mediaSession.setActionHandler('nexttrack', () => useAudioStore.getState().nextSong());
    } catch {
      // Ignore partial MediaSession implementations.
    }
  }, [currentSong, isPlaying]);

  useEffect(
    () => () => {
      if (nativeFadeTimerRef.current) clearInterval(nativeFadeTimerRef.current);
    },
    [],
  );

  // Equal-power dual-deck crossfade for Native/Licensed Audio
  const triggerNativeCrossfade = (upcomingUrl: string, xfSeconds: number) => {
    const primary = audioRef.current;
    const standby = standbyAudioRef.current;
    if (!primary || !standby) return;

    standby.src = upcomingUrl;
    standby.volume = 0;
    void standby.play().catch(() => undefined);
    useAudioStore.getState().setIsCrossfading(true);

    const durationMs = Math.max(500, xfSeconds * 1000);
    const startedAt = Date.now();
    if (nativeFadeTimerRef.current) clearInterval(nativeFadeTimerRef.current);

    nativeFadeTimerRef.current = setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / durationMs);
      const state = useAudioStore.getState();
      const baseVol = state.isMuted ? 0 : state.volume;
      // Equal-power curve: cos(p * pi/2) / sin(p * pi/2)
      primary.volume = baseVol * Math.cos((progress * Math.PI) / 2);
      standby.volume = baseVol * Math.sin((progress * Math.PI) / 2);

      if (progress >= 1) {
        if (nativeFadeTimerRef.current) clearInterval(nativeFadeTimerRef.current);
        nativeFadeTimerRef.current = null;
        standby.pause();
        primary.volume = baseVol;
        state.setIsCrossfading(false);
      }
    }, 40);
  };

  const handleTimeUpdate = () => {
    const el = audioRef.current;
    if (!el || !isNativeSource) return;
    const t = el.currentTime;
    setCurrentTime(t);

    const state = useAudioStore.getState();
    const xf = state.crossfadeDuration;
    if (
      state.crossfadeEnabled &&
      xf > 0 &&
      state.playbackMode !== 'repeat-one' &&
      state.duration > xf * 2 &&
      t >= state.duration - xf &&
      nativeCrossfadeSongIdRef.current !== songId
    ) {
      const next = state.peekNextSong('ended');
      if (next && canPlayNativeAudio(next) && next.audioUrl) {
        nativeCrossfadeSongIdRef.current = songId ?? null;
        triggerNativeCrossfade(next.audioUrl, Math.min(xf, state.duration - t));
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current && isNativeSource) {
      setDuration(audioRef.current.duration || 30);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = parseFloat(e.target.value);
    if (isYtSource) {
      getYouTubePlaybackAdapter().seekTo(newTime, true);
    } else if (isNativeSource && audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
    setCurrentTime(newTime);
  };

  const handleEnded = () => {
    const state = useAudioStore.getState();
    if (isNativeSource && state.isPlaying && state.currentSong?.id === songId) {
      state.nextSong('ended');
    }
  };

  const handleManualNext = () => {
    useAudioStore.getState().nextSong();
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs)) return '0:00';
    const mins = Math.floor(secs / 60);
    const remainingSecs = Math.floor(secs % 60);
    return `${mins}:${remainingSecs < 10 ? '0' : ''}${remainingSecs}`;
  };

  if (!currentSong) {
    return (
      <footer data-glass="player" className="app-player idle-player" aria-label="Trình phát nhạc">
        <span className="idle-player-icon" aria-hidden="true">
          <Play size={18} />
        </span>
        <div>
          <strong>Chưa chọn bài hát</strong>
          <p>Chọn một bài có nguồn phát để bắt đầu.</p>
        </div>
        <div className="idle-player-controls">
          <button type="button" disabled aria-label="Bài trước">
            <SkipBack size={17} />
          </button>
          <button type="button" disabled aria-label="Phát nhạc">
            <Play size={17} />
          </button>
          <button type="button" disabled aria-label="Bài tiếp theo">
            <SkipForward size={17} />
          </button>
        </div>
      </footer>
    );
  }

  const seekMax = duration > 0 ? duration : 30;
  const seekProgressPercent = Math.min(100, Math.max(0, (currentTime / seekMax) * 100));
  const volumeProgressPercent = Math.min(100, Math.max(0, (isMuted ? 0 : volume) * 100));
  const externalYoutubeUrl = getExternalYouTubeUrl(currentSong);
  const trackUnavailable = isUnavailable(currentSong);

  // Reflect actual playback state: for YouTube, avoid showing fake Pause icon before video starts or after error
  const showActivePlaying = isYtSource
    ? isPlaying && (ytPlayerState === 'PLAYING' || ytPlayerState === 'BUFFERING' || ytPlayerState === 'LOADING')
    : isPlaying;

  const actions = (
    <>
      <SpeedAndEqControl isNativeAudio={isNativeSource} />
      <CrossfadeControl disabled={!capabilities.crossfade} />
      <button
        type="button"
        onClick={openDocumentPip}
        aria-label="Thu nhỏ trình phát nổi (Picture-in-Picture)"
        title="Picture-in-Picture khi đổi tab"
        className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5 transition-colors"
      >
        <PictureInPicture2 size={18} />
      </button>
      <button
        type="button"
        onClick={toggleLyrics}
        aria-label="Lời bài hát Karaoke"
        aria-expanded={isLyricsOpen}
        className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors ${
          isLyricsOpen
            ? 'bg-emerald-500 text-slate-950'
            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5'
        }`}
      >
        <Mic2 size={18} />
      </button>
      <button
        type="button"
        onClick={toggleAiDrawer}
        aria-label="Trò chuyện"
        aria-expanded={isAiDrawerOpen}
        className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors ${
          isAiDrawerOpen
            ? 'bg-slate-200 text-slate-900 dark:bg-white/10 dark:text-white'
            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5'
        }`}
      >
        <MessageCircle size={18} />
      </button>
      <div className="hidden lg:flex items-center gap-2">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          aria-pressed={isMuted}
          className="flex h-11 w-11 items-center justify-center text-slate-600 dark:text-slate-400"
        >
          {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <input
          type="range"
          aria-label="Âm lượng"
          min={0}
          max={1}
          step={0.01}
          value={isMuted ? 0 : volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          style={{ '--range-progress': `${volumeProgressPercent}%` } as CSSProperties}
          className="player-range w-20 cursor-pointer accent-emerald-500"
        />
      </div>
    </>
  );

  return (
    <footer
      data-player
      data-glass="player"
      aria-label="Thanh phát nhạc"
      className="app-player relative grid h-player select-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-t border-border-hairline bg-surface-chrome px-3 transition-colors sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] sm:gap-x-3 lg:gap-x-4 lg:px-6"
    >
      {playbackError && (
        <div role="alert" data-glass="dropdown" className="player-toast">
          <CircleAlert size={17} className="player-toast-icon" aria-hidden="true" />
          <span className="player-toast-text">{playbackError}</span>
          <div className="player-toast-actions">
            {trackUnavailable && (
              <button
                type="button"
                className="player-toast-btn"
                onClick={() => {
                  setPlaybackError(null);
                  useAudioStore.getState().setView('discover');
                  useAudioStore.getState().setSearchQuery(`${currentSong.title} ${currentSong.artist}`);
                }}
              >
                <Search size={13} />
                <span>Tìm trên YouTube</span>
              </button>
            )}
            {canOpenExternal(currentSong) && externalYoutubeUrl && (
              <a
                href={externalYoutubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="player-toast-btn"
              >
                <ExternalLink size={13} />
                <span>Mở YouTube</span>
              </a>
            )}
            {isNativeSource && currentSong.audioUrl && (
              <button
                type="button"
                className="player-toast-btn"
                onClick={() => useAudioStore.getState().playSong(currentSong)}
              >
                <span>Thử lại</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Đóng thông báo"
              title="Đóng thông báo"
              className="player-toast-close"
              onClick={() => setPlaybackError(null)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Dual-Deck Native Audio Elements (only active for direct/licensed audio sources) */}
      <audio
        id="dmptify-yt-player-a"
        ref={audioRef}
        src={isNativeSource ? currentSong.audioUrl || undefined : undefined}
        onTimeUpdate={isNativeSource ? handleTimeUpdate : undefined}
        onLoadedMetadata={isNativeSource ? handleLoadedMetadata : undefined}
        onEnded={isNativeSource ? handleEnded : undefined}
        onError={
          isNativeSource
            ? () =>
                setPlaybackError(
                  'Không tải được nguồn âm thanh trực tiếp. Vui lòng thử lại hoặc chọn bài khác.',
                )
            : undefined
        }
      />
      <audio id="dmptify-yt-player-b" ref={standbyAudioRef} preload="none" />

      {/* Left: Track Information */}
      <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2.5">
        <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-lg overflow-hidden bg-surface-raised shrink-0 ring-1 ring-border-hairline">
          <CoverImage
            src={currentSong.coverUrl}
            alt=""
            sizes="48px"
            iconSize={18}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
          <span
            title={currentSong.title}
            className="font-semibold text-slate-900 dark:text-white text-sm truncate"
          >
            {currentSong.title}
          </span>
          <span
            title={currentSong.artist}
            className="hidden sm:block text-xs text-slate-600 dark:text-slate-400 truncate"
          >
            {currentSong.artist}
          </span>
        </div>

        <button
          type="button"
          aria-label={
            currentSong.liked ? 'Bỏ thích bài đang phát' : 'Thích bài đang phát'
          }
          aria-pressed={Boolean(currentSong.liked)}
          onClick={() => toggleLike(currentSong.id)}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400 hover:text-rose-500 transition-colors shrink-0"
        >
          <Heart
            className={`w-4 h-4 ${
              currentSong.liked ? 'text-rose-500 fill-rose-500' : ''
            }`}
          />
        </button>
      </div>

      <details
        ref={toolsRef}
        className="player-tools relative col-start-2 row-start-1 justify-self-end sm:col-start-3 xl:hidden"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            event.currentTarget.open = false;
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && toolsRef.current) {
            toolsRef.current.open = false;
            toolsRef.current.querySelector('summary')?.focus();
          }
        }}
      >
        <summary className="flex min-h-11 items-center rounded-full px-3 text-sm font-semibold">
          Tùy chọn
        </summary>
        <div
          data-glass="dropdown"
          className="absolute bottom-full right-0 mb-2 flex flex-wrap items-center justify-center gap-1 p-2"
        >
          {actions}
        </div>
      </details>

      {/* Center: Controls & Seekbar */}
      <div className="col-span-2 row-start-2 flex w-full max-w-xl min-w-0 flex-col items-center justify-center justify-self-center sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <div className="relative z-10 flex items-center justify-center gap-1.5 sm:gap-2">
          <PlaybackModeButton
            kind="shuffle"
            className="flex h-11 w-11 items-center justify-center rounded-lg transition-colors"
          />

          <button
            type="button"
            onClick={prevSong}
            aria-label="Bài trước"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          {/* Master Play / Pause Button */}
          <button
            type="button"
            onClick={togglePlay}
            aria-label={showActivePlaying ? 'Tạm dừng' : 'Phát nhạc'}
            className="group flex h-11 w-11 items-center justify-center rounded-full"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500 text-slate-950 transition-colors group-hover:bg-emerald-400">
              {showActivePlaying ? (
                <Pause className="w-5 h-5 fill-slate-950" />
              ) : (
                <Play className="w-5 h-5 fill-slate-950 translate-x-0.5" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={handleManualNext}
            aria-label="Bài tiếp theo"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          <PlaybackModeButton
            kind="repeat"
            className="flex h-11 w-11 items-center justify-center rounded-lg transition-colors"
          />
        </div>

        {/* Progress Seekbar */}
        <div className="-my-3 flex w-full items-center gap-2.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 sm:-mt-3.5 sm:-mb-3">
          <span className="min-w-[2.5rem] text-right">
            {formatTime(currentTime)}
          </span>
          <div className="relative flex-1 flex items-center">
            <input
              type="range"
              aria-label="Vị trí phát"
              min={0}
              max={duration || 30}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              disabled={!capabilities.seek}
              style={
                {
                  '--range-progress': `${seekProgressPercent}%`,
                } as CSSProperties
              }
              className="player-range w-full cursor-pointer accent-emerald-500"
            />
          </div>
          <span className="min-w-[2.5rem] text-left">
            {formatTime(duration)}
          </span>
        </div>
      </div>

      <div className="hidden min-w-0 items-center justify-end gap-1.5 sm:col-start-3 sm:row-start-1 xl:flex lg:gap-2">
        {actions}
      </div>
      {showInTabMiniPlayer && (
        <FloatingMiniPip
          onClose={closeMiniPlayer}
          onNext={handleManualNext}
          onSeek={handleSeek}
          standalone={false}
        />
      )}
      {pipWindow &&
        createPortal(
          <FloatingMiniPip
            onClose={closeMiniPlayer}
            onNext={handleManualNext}
            onSeek={handleSeek}
            standalone
          />,
          pipWindow.document.body,
        )}
    </footer>
  );
};
