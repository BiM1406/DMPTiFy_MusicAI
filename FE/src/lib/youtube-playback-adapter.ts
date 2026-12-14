import {
  loadYouTubeIframeApi,
  type YouTubePlayerInstance,
} from './youtube';

export type YouTubeAdapterState =
  | 'IDLE'
  | 'LOADING'
  | 'BUFFERING'
  | 'PLAYING'
  | 'PAUSED'
  | 'ENDED'
  | 'ERROR';

export interface YouTubeAdapterCallbacks {
  onStateChange?: (state: YouTubeAdapterState, rawYtState?: number) => void;
  onDuration?: (durationSeconds: number) => void;
  onEnded?: (videoId: string) => void;
  onError?: (code: number, message: string, videoId: string | null) => void;
  onAutoplayBlocked?: (videoId: string) => void;
}

export function describeYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return 'Mã video YouTube không hợp lệ.';
    case 5:
      return 'Trình phát HTML5 không tải được video YouTube này.';
    case 100:
      return 'Video YouTube này đã bị xóa hoặc chuyển sang chế độ riêng tư.';
    case 101:
    case 150:
      return 'Chủ sở hữu không cho phép phát nhúng video này trên ứng dụng bên ngoài.';
    default:
      return 'Không thể phát video YouTube này. Vui lòng chọn bài khác.';
  }
}

export class YouTubePlaybackAdapter {
  private player: YouTubePlayerInstance | null = null;
  private ready = false;
  private initializing = false;
  private hostElement: HTMLElement | null = null;
  private state: YouTubeAdapterState = 'IDLE';
  private currentVideoId: string | null = null;
  private endedDispatchedForKey: string | null = null;
  private playSequence = 0;
  private pendingCommand: {
    mode: 'load' | 'cue';
    videoId: string;
    startSeconds: number;
  } | null = null;
  private pendingVolume = 80;
  private pendingMuted = false;
  private autoplayTimer: ReturnType<typeof setTimeout> | null = null;
  private callbacks: YouTubeAdapterCallbacks = {};

  setCallbacks(callbacks: YouTubeAdapterCallbacks): void {
    this.callbacks = callbacks;
  }

  getAdapterState(): YouTubeAdapterState {
    return this.state;
  }

  getLoadedVideoId(): string | null {
    return this.currentVideoId;
  }

  isReady(): boolean {
    return this.ready && this.player !== null;
  }

  private updateState(next: YouTubeAdapterState, rawYtState?: number): void {
    if (this.state === next && rawYtState === undefined) return;
    this.state = next;
    this.callbacks.onStateChange?.(next, rawYtState);
  }

  private clearAutoplayGuard(): void {
    if (this.autoplayTimer !== null) {
      clearTimeout(this.autoplayTimer);
      this.autoplayTimer = null;
    }
  }

  private armAutoplayGuard(videoId: string, seq: number): void {
    this.clearAutoplayGuard();
    this.autoplayTimer = setTimeout(() => {
      this.autoplayTimer = null;
      if (this.playSequence !== seq || this.currentVideoId !== videoId) return;
      if (!this.player || !this.ready) return;
      const raw = this.getPlayerState();
      // If still UNSTARTED (-1) or CUED (5) after 3.8s, browser blocked autoplay.
      if (raw === -1 || raw === 5) {
        this.updateState('PAUSED', raw);
        this.callbacks.onAutoplayBlocked?.(videoId);
      }
    }, 3800);
  }

  attachHost(host: HTMLElement | null): void {
    if (!host) return;
    if (this.hostElement === host && (this.player || this.initializing)) {
      return;
    }
    if (this.hostElement && this.hostElement !== host && this.player) {
      this.destroy();
    }
    this.hostElement = host;
  }

  private async ensurePlayer(initialVideoId?: string): Promise<boolean> {
    if (this.ready && this.player) return true;
    if (!this.hostElement || typeof window === 'undefined') return false;
    if (this.initializing) return false;

    this.initializing = true;
    this.updateState('LOADING');

    const yt = await loadYouTubeIframeApi();
    if (!yt || typeof yt.Player !== 'function' || !this.hostElement) {
      this.initializing = false;
      this.updateState('ERROR');
      this.callbacks.onError?.(
        -1,
        'Không thể khởi tạo YouTube IFrame Player API. Vui lòng kiểm tra kết nối mạng.',
        initialVideoId ?? this.currentVideoId,
      );
      return false;
    }

    const mountNode = document.createElement('div');
    mountNode.className = 'hero-yt-mount';
    this.hostElement.replaceChildren(mountNode);

    try {
      this.player = new yt.Player(mountNode, {
        width: '100%',
        height: '100%',
        videoId: initialVideoId,
        playerVars: {
          autoplay: 0,
          controls: 1,
          enablejsapi: 1,
          fs: 1,
          origin: window.location.origin,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: (event) => {
            this.initializing = false;
            this.ready = true;
            this.player = event.target;
            this.applyVolumeState();

            if (this.pendingCommand) {
              const cmd = this.pendingCommand;
              this.pendingCommand = null;
              if (cmd.mode === 'load') {
                this.loadVideoById(cmd.videoId, cmd.startSeconds);
              } else {
                this.cueVideoById(cmd.videoId, cmd.startSeconds);
              }
            }
          },
          onStateChange: (event) => {
            const code = event.data;
            if (code === 1) {
              // PLAYING
              this.clearAutoplayGuard();
              this.endedDispatchedForKey = null;
              const dur = this.getDuration();
              if (dur > 0) this.callbacks.onDuration?.(dur);
              this.updateState('PLAYING', code);
            } else if (code === 3) {
              // BUFFERING
              this.clearAutoplayGuard();
              this.updateState('BUFFERING', code);
            } else if (code === 2) {
              // PAUSED
              this.clearAutoplayGuard();
              this.updateState('PAUSED', code);
            } else if (code === 5) {
              // CUED
              const dur = this.getDuration();
              if (dur > 0) this.callbacks.onDuration?.(dur);
              if (this.state !== 'LOADING') {
                this.updateState('PAUSED', code);
              }
            } else if (code === 0) {
              // ENDED — prevent duplicate firing for the same playback cycle
              this.clearAutoplayGuard();
              const endKey = `${this.currentVideoId ?? ''}:${this.playSequence}`;
              if (this.endedDispatchedForKey === endKey) return;
              this.endedDispatchedForKey = endKey;
              this.updateState('ENDED', code);
              if (this.currentVideoId) {
                this.callbacks.onEnded?.(this.currentVideoId);
              }
            }
          },
          onError: (event) => {
            this.clearAutoplayGuard();
            this.updateState('ERROR', event.data);
            this.callbacks.onError?.(
              event.data,
              describeYouTubeError(event.data),
              this.currentVideoId,
            );
          },
        },
      });
      return true;
    } catch {
      this.initializing = false;
      this.updateState('ERROR');
      this.callbacks.onError?.(
        -1,
        'Không thể khởi tạo trình phát YouTube.',
        initialVideoId ?? this.currentVideoId,
      );
      return false;
    }
  }

  private applyVolumeState(): void {
    if (!this.player || !this.ready) return;
    try {
      this.player.setVolume(this.pendingVolume);
      if (this.pendingMuted || this.pendingVolume <= 0) {
        this.player.mute();
      } else {
        this.player.unMute();
      }
    } catch {
      // Ignore transient bridge errors.
    }
  }

  loadVideoById(videoId: string, startSeconds = 0): void {
    const trimmed = videoId.trim();
    if (!trimmed) return;
    this.currentVideoId = trimmed;
    this.playSequence += 1;
    this.endedDispatchedForKey = null;

    if (!this.ready || !this.player) {
      this.pendingCommand = { mode: 'load', videoId: trimmed, startSeconds };
      void this.ensurePlayer(trimmed);
      return;
    }

    this.updateState('LOADING');
    try {
      this.applyVolumeState();
      this.player.loadVideoById(trimmed, Math.max(0, startSeconds));
      this.armAutoplayGuard(trimmed, this.playSequence);
    } catch {
      this.updateState('ERROR');
      this.callbacks.onError?.(-1, 'Không thể tải video YouTube.', trimmed);
    }
  }

  cueVideoById(videoId: string, startSeconds = 0): void {
    const trimmed = videoId.trim();
    if (!trimmed) return;
    this.currentVideoId = trimmed;
    this.playSequence += 1;
    this.endedDispatchedForKey = null;
    this.clearAutoplayGuard();

    if (!this.ready || !this.player) {
      this.pendingCommand = { mode: 'cue', videoId: trimmed, startSeconds };
      void this.ensurePlayer(trimmed);
      return;
    }

    try {
      this.applyVolumeState();
      this.player.cueVideoById(trimmed, Math.max(0, startSeconds));
      this.updateState('PAUSED');
    } catch {
      this.updateState('ERROR');
    }
  }

  playVideo(): void {
    if (!this.ready || !this.player) {
      if (this.currentVideoId) {
        this.loadVideoById(this.currentVideoId, 0);
      }
      return;
    }
    this.playSequence += 1;
    this.endedDispatchedForKey = null;
    try {
      this.applyVolumeState();
      this.player.playVideo();
      if (this.currentVideoId) {
        this.armAutoplayGuard(this.currentVideoId, this.playSequence);
      }
    } catch {
      // Ignore if player is still warming up.
    }
  }

  pauseVideo(): void {
    this.clearAutoplayGuard();
    if (this.pendingCommand && this.pendingCommand.mode === 'load') {
      this.pendingCommand = { ...this.pendingCommand, mode: 'cue' };
    }
    if (!this.ready || !this.player) return;
    try {
      this.player.pauseVideo();
      if (this.state === 'PLAYING' || this.state === 'BUFFERING' || this.state === 'LOADING') {
        this.updateState('PAUSED');
      }
    } catch {
      // Ignore
    }
  }

  stopVideo(): void {
    this.clearAutoplayGuard();
    this.pendingCommand = null;
    if (this.ready && this.player) {
      try {
        this.player.stopVideo();
      } catch {
        // Ignore
      }
    }
    this.updateState('IDLE');
  }

  seekTo(seconds: number, allowSeekAhead = true): void {
    if (!this.ready || !this.player) return;
    try {
      this.player.seekTo(Math.max(0, seconds), allowSeekAhead);
    } catch {
      // Ignore
    }
  }

  setVolume(volume0to100: number): void {
    this.pendingVolume = Math.max(0, Math.min(100, Math.round(volume0to100)));
    if (this.pendingVolume > 0 && !this.pendingMuted) {
      this.applyVolumeState();
    } else {
      this.applyVolumeState();
    }
  }

  mute(): void {
    this.pendingMuted = true;
    this.applyVolumeState();
  }

  unMute(): void {
    this.pendingMuted = false;
    this.applyVolumeState();
  }

  setPlaybackRate(rate: number): void {
    if (!this.ready || !this.player || typeof this.player.setPlaybackRate !== 'function') return;
    try {
      this.player.setPlaybackRate(rate);
    } catch {
      // Ignore rate adjustments unsupported by player instance
    }
  }

  getCurrentTime(): number {
    if (!this.ready || !this.player) return 0;
    try {
      const t = this.player.getCurrentTime();
      return typeof t === 'number' && Number.isFinite(t) && t >= 0 ? t : 0;
    } catch {
      return 0;
    }
  }

  getDuration(): number {
    if (!this.ready || !this.player) return 0;
    try {
      const d = this.player.getDuration();
      return typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : 0;
    } catch {
      return 0;
    }
  }

  getPlayerState(): number {
    if (!this.ready || !this.player) return -1;
    try {
      return this.player.getPlayerState();
    } catch {
      return -1;
    }
  }

  destroy(): void {
    this.clearAutoplayGuard();
    this.pendingCommand = null;
    this.ready = false;
    this.initializing = false;
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // Ignore teardown errors
      }
      this.player = null;
    }
    if (this.hostElement) {
      this.hostElement.replaceChildren();
    }
    this.currentVideoId = null;
    this.endedDispatchedForKey = null;
    this.updateState('IDLE');
  }
}

let singletonAdapter: YouTubePlaybackAdapter | null = null;

export function getYouTubePlaybackAdapter(): YouTubePlaybackAdapter {
  if (!singletonAdapter) {
    singletonAdapter = new YouTubePlaybackAdapter();
  }
  return singletonAdapter;
}
