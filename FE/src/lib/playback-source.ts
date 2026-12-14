import { extractYoutubeVideoId } from './youtube';

export type ResolvedMusicSourceKind =
  | 'YOUTUBE_VIDEO'
  | 'NATIVE_AUDIO'
  | 'LICENSED_AUDIO'
  | 'METADATA_ONLY'
  | 'UNAVAILABLE';

export interface PlaybackCapabilities {
  sourceKind: ResolvedMusicSourceKind;
  playPause: boolean;
  nextPrevious: boolean;
  seek: boolean;
  volume: boolean;
  shuffle: boolean;
  repeat: boolean;
  crossfade: boolean;
  dualDeck: boolean;
  backgroundPlayback: boolean;
}

export interface SongSourceLike {
  audioUrl?: string | null;
  youtubeVideoId?: string | null;
}

export function resolveMusicSourceKind(
  song?: SongSourceLike | null,
): ResolvedMusicSourceKind {
  if (!song) return 'UNAVAILABLE';
  const ytId = extractYoutubeVideoId({
    youtubeVideoId: song.youtubeVideoId ?? undefined,
    audioUrl: song.audioUrl ?? undefined,
  });
  if (ytId) return 'YOUTUBE_VIDEO';
  const rawAudio = typeof song.audioUrl === 'string' ? song.audioUrl.trim() : '';
  if (rawAudio) {
    return rawAudio.startsWith('http://') || rawAudio.startsWith('https://')
      ? 'LICENSED_AUDIO'
      : 'NATIVE_AUDIO';
  }
  return 'UNAVAILABLE';
}

export function canPlayYouTubeVideo(song?: SongSourceLike | null): boolean {
  return resolveMusicSourceKind(song) === 'YOUTUBE_VIDEO';
}

export function canPlayNativeAudio(song?: SongSourceLike | null): boolean {
  const kind = resolveMusicSourceKind(song);
  return kind === 'NATIVE_AUDIO' || kind === 'LICENSED_AUDIO';
}

export function canPlaySong(song?: SongSourceLike | null): boolean {
  return canPlayYouTubeVideo(song) || canPlayNativeAudio(song);
}

export function canOpenExternal(song?: SongSourceLike | null): boolean {
  return canPlayYouTubeVideo(song);
}

export function isUnavailable(song?: SongSourceLike | null): boolean {
  return !canPlaySong(song);
}

export function getExternalYouTubeUrl(song?: SongSourceLike | null): string | null {
  if (!song) return null;
  const ytId = extractYoutubeVideoId({
    youtubeVideoId: song.youtubeVideoId ?? undefined,
    audioUrl: song.audioUrl ?? undefined,
  });
  return ytId ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}` : null;
}

export function getPlaybackCapabilities(
  song?: SongSourceLike | null,
): PlaybackCapabilities {
  const sourceKind = resolveMusicSourceKind(song);
  if (sourceKind === 'YOUTUBE_VIDEO') {
    return {
      sourceKind,
      playPause: true,
      nextPrevious: true,
      seek: true,
      volume: true,
      shuffle: true,
      repeat: true,
      crossfade: false,
      dualDeck: false,
      backgroundPlayback: false,
    };
  }
  if (sourceKind === 'NATIVE_AUDIO' || sourceKind === 'LICENSED_AUDIO') {
    return {
      sourceKind,
      playPause: true,
      nextPrevious: true,
      seek: true,
      volume: true,
      shuffle: true,
      repeat: true,
      crossfade: true,
      dualDeck: true,
      backgroundPlayback: true,
    };
  }
  return {
    sourceKind,
    playPause: false,
    nextPrevious: true,
    seek: false,
    volume: true,
    shuffle: true,
    repeat: true,
    crossfade: false,
    dualDeck: false,
    backgroundPlayback: false,
  };
}
