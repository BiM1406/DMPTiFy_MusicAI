'use client';

import { create } from 'zustand';
import { Song, Playlist } from '../types/music';
import {
  createBackendPlaylist,
  toggleSongLike,
  updateBackendPlaylist,
  updatePlaylistVisibility,
} from '../lib/api-client';
import { canPlaySong } from '../lib/playback-source';
import type { YouTubeAdapterState } from '../lib/youtube-playback-adapter';

export type LibraryView = 'discover' | 'charts' | 'library';
export type PlaybackMode = 'normal' | 'shuffle' | 'repeat-all' | 'repeat-one';
export type EqPreset = 'flat' | 'bass' | 'vocal' | 'treble' | 'chill';
export type ChartsPeriod = 'all' | 'week' | 'day';
export const EQ_PRESETS: Record<EqPreset, { label: string; gains: [number, number, number] }> = {
  flat: { label: 'Chuẩn', gains: [0, 0, 0] },
  bass: { label: 'Bass Boost', gains: [7, 1, -1] },
  vocal: { label: 'Giọng hát', gains: [-2, 6, 3] },
  treble: { label: 'Sáng & Treble', gains: [-1, 2, 7] },
  chill: { label: 'Thư giãn', gains: [3, -1, -3] },
};
type AdvanceReason = 'manual' | 'ended';
const playbackModeKey = 'dmptify-playback-mode';

interface ShufflePlan {
  queueIds: string[];
  order: string[];
  cursor: number;
}

function makeShufflePlan(queueIds: string[], currentId?: string): ShufflePlan {
  const order = queueIds.filter(id => id !== currentId);
  for (let index = order.length - 1; index > 0; index--) {
    const pick = Math.floor(Math.random() * (index + 1));
    [order[index], order[pick]] = [order[pick], order[index]];
  }
  const startsAtCurrent = currentId !== undefined && queueIds.includes(currentId);
  if (startsAtCurrent) order.unshift(currentId);
  return { queueIds, order, cursor: startsAtCurrent ? 0 : -1 };
}

interface AudioStore {
  // Playback state
  currentSong: Song | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  seekTarget: number | null;
  volume: number;
  lastVolume: number;
  isMuted: boolean;
  playbackMode: PlaybackMode;
  queue: Song[];
  catalog: Song[];
  libraryOwner: string | null;
  dataError: string | null;
  setLibraryOwner: (owner: string | null) => void;
  setDataError: (message: string | null) => void;
  chartsCatalog: Song[] | null;
  playlists: Playlist[];
  guestPlaylists: Playlist[];
  activePlaylistId: string | null;
  view: LibraryView;
  likedSectionActive: boolean;
  playbackError: string | null;
  playbackRequest: number;
  ytPlayerState: YouTubeAdapterState;
  setYtPlayerState: (state: YouTubeAdapterState) => void;
  setPlaybackError: (error: string | null) => void;
  setView: (view: LibraryView, likedSection?: boolean) => void;
  selectPlaylist: (id: string) => void;
  createPlaylist: (title: string) => Promise<boolean>;
  savePlaylistSongs: (playlist: Playlist, songIds: string[]) => Promise<void>;
  setPlaylistVisibility: (playlist: Playlist, isPublic: boolean) => Promise<void>;
  applyPlaybackMode: (mode: PlaybackMode) => void;
  hydrateFromBackend: (payload: {
    songs: Song[];
    playlists: Playlist[];
    charts?: Song[];
  }) => void;
  resetFilters: () => void;

  // UI state
  isLyricsOpen: boolean;
  isAiDrawerOpen: boolean;
  isQueueOpen: boolean;
  toggleQueuePanel: () => void;
  selectedMood: string;
  searchQuery: string;
  isSearchingRemote: boolean;
  isLoadingMoreRemote: boolean;
  remoteSearchResults: Song[] | null;
  remoteSearchError: string | null;
  remoteNextPageToken: string | null;
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  isCrossfading: boolean;
  playbackRate: number;
  eqPreset: EqPreset;
  eqGains: [number, number, number];
  chartsPeriod: ChartsPeriod;
  chartsMood: string;

  // Actions
  setCurrentSong: (song: Song) => void;
  playSong: (song: Song) => void;
  togglePlay: () => void;
  pause: () => void;
  resume: () => void;
  seekTo: (time: number) => void;
  clearSeekTarget: () => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  restorePlaybackMode: () => void;
  peekNextSong: (reason?: AdvanceReason) => Song | null;
  nextSong: (reason?: AdvanceReason) => void;
  prevSong: () => void;
  toggleLike: (songId: string) => void;
  toggleCrossfade: () => void;
  setCrossfadeDuration: (seconds: number) => void;
  setIsCrossfading: (isCrossfading: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setEqPreset: (preset: EqPreset) => void;
  setEqGains: (gains: [number, number, number]) => void;
  setChartsFilters: (period: ChartsPeriod, mood: string) => void;
  setChartsCatalog: (charts: Song[] | null) => void;

  // Modals & search sync
  toggleLyrics: () => void;
  toggleAiDrawer: () => void;
  setMoodFilter: (mood: string) => void;
  setSearchQuery: (query: string) => void;
  setRemoteSearchState: (
    searching: boolean,
    results: Song[] | null,
    options?: {
      error?: string | null;
      nextPageToken?: string | null;
      append?: boolean;
      loadingMore?: boolean;
    },
  ) => void;
  mergeSongsIntoCatalog: (songs: Song[]) => void;
}

export const useAudioStore = create<AudioStore>((set, get) => {
  let shufflePlan: ShufflePlan | null = null;
  let restoredMode = false;

  function setMode(playbackMode: PlaybackMode) {
    restoredMode = true;
    shufflePlan = null;
    set({ playbackMode });
    try { globalThis.localStorage?.setItem(playbackModeKey, playbackMode); } catch { /* Storage is optional. */ }
  }

  function currentShufflePlan() {
    const { queue, currentSong } = get();
    const queueIds = Array.from(new Set(queue.filter(song => canPlaySong(song)).map(song => song.id)));
    const currentId = currentSong?.id;
    const currentMatches = shufflePlan && (shufflePlan.cursor === -1
      ? !currentId || !queueIds.includes(currentId)
      : shufflePlan.order[shufflePlan.cursor] === currentId);
    if (!shufflePlan || !currentMatches) {
      shufflePlan = makeShufflePlan(queueIds, currentId);
    } else if (queueIds.length !== shufflePlan.queueIds.length ||
        queueIds.some((id, index) => id !== shufflePlan?.queueIds[index])) {
      const available = new Set(queueIds);
      const planned = new Set(shufflePlan.order);
      const played = shufflePlan.order.slice(0, shufflePlan.cursor + 1)
        .filter(id => available.has(id) || id === currentId);
      const upcoming = shufflePlan.order.slice(shufflePlan.cursor + 1)
        .filter(id => available.has(id));
      const additions = makeShufflePlan(queueIds.filter(id => !planned.has(id))).order;
      shufflePlan = { queueIds, order: [...played, ...upcoming, ...additions], cursor: played.length - 1 };
    }
    return shufflePlan;
  }

  function changeTrack(song: Song) {
    set(state => ({
      currentSong: song, isPlaying: true, currentTime: 0, duration: song.duration, seekTarget: 0,
      playbackError: null, playbackRequest: state.playbackRequest + 1,
    }));
  }

  return ({
  currentSong: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  seekTarget: null,
  volume: 0.8,
  lastVolume: 0.8,
  isMuted: false,
  playbackMode: 'normal',
  queue: [],
  catalog: [],
  chartsCatalog: null,
  playlists: [],
  guestPlaylists: [],
  libraryOwner: null,
  dataError: null,
  setDataError: (dataError) => set({ dataError }),
  setLibraryOwner: (libraryOwner) => {
    if (get().libraryOwner === libraryOwner) return;
    const clear = (song: Song) => ({ ...song, liked: false });
    set(state => ({
      libraryOwner, dataError: null, activePlaylistId: null,
      playlists: [...state.playlists.filter(p => p.isPublic), ...(libraryOwner ? [] : state.guestPlaylists)],
      catalog: state.catalog.map(clear), queue: state.queue.map(clear),
      chartsCatalog: state.chartsCatalog?.map(clear) ?? null,
      remoteSearchResults: null,
      currentSong: state.currentSong && clear(state.currentSong),
    }));
  },
  activePlaylistId: null,
  view: 'discover',
  likedSectionActive: false,
  playbackError: null,
  playbackRequest: 0,
  ytPlayerState: 'IDLE',
  setYtPlayerState: (ytPlayerState) => set({ ytPlayerState }),
  crossfadeEnabled: true,
  crossfadeDuration: 5,
  isCrossfading: false,
  playbackRate: 1,
  eqPreset: 'flat',
  eqGains: [0, 0, 0],
  chartsPeriod: 'all',
  chartsMood: 'all',
  setPlaybackError: (playbackError) => set({ playbackError, ...(playbackError ? { isPlaying: false } : {}) }),
  setView: (view, likedSection = false) => set((s) => ({
    view,
    isLyricsOpen: false,
    likedSectionActive: view === 'library' && Boolean(likedSection),
    activePlaylistId: null,
    selectedMood: 'all',
    searchQuery: '',
    isSearchingRemote: false,
    isLoadingMoreRemote: false,
    remoteSearchResults: null,
    remoteSearchError: null,
    remoteNextPageToken: null,
    queue: view === 'library'
      ? s.catalog.filter(x => x.liked)
      : view === 'charts'
        ? (s.chartsCatalog ?? [...s.catalog].reverse())
        : s.catalog,
  })),
  selectPlaylist: (id) => set((s) => {
    const playlist = s.playlists.find(p => p.id === id);
    if (!playlist) return {};
    return {
      activePlaylistId: id,
      isLyricsOpen: false,
      view: 'discover',
      likedSectionActive: false,
      selectedMood: 'all',
      searchQuery: '',
      isSearchingRemote: false,
      isLoadingMoreRemote: false,
      remoteSearchResults: null,
      remoteSearchError: null,
      remoteNextPageToken: null,
      queue: playlist.songIds.flatMap(songId => s.catalog.filter(song => song.id === songId)),
    };
  }),
  createPlaylist: async (title) => {
    const trimmed = title.trim();
    if (!trimmed) return false;
    const normalizedTitle = trimmed.slice(0, 80);
    const id = `local-${Date.now()}-${get().playlists.length}`;
    const initialSong = get().currentSong;
    const initialSongIds = initialSong ? [initialSong.id] : [];
    const owner = get().libraryOwner;
    if (owner) {
      const created = await createBackendPlaylist({ title: normalizedTitle, songIds: initialSongIds });
      if (get().libraryOwner !== owner) return false;
      if (!created) {
        set({ dataError: 'Không lưu được danh sách phát. Vui lòng thử lại.' });
        return false;
      }
      set(state => ({ playlists: [...state.playlists, created], dataError: null }));
      return true;
    }

    set((s) => ({
      playlists: [
        ...s.playlists,
        {
          id,
          title: normalizedTitle,
          description: 'Danh sách cá nhân',
          coverUrl: s.currentSong?.coverUrl ?? s.catalog[0]?.coverUrl ?? '',
          songIds: s.currentSong ? [s.currentSong.id] : [],
          songsCount: s.currentSong ? 1 : 0,
        },
      ],
      guestPlaylists: [...s.guestPlaylists, {
        id, title: normalizedTitle, description: 'Danh sách cá nhân',
        coverUrl: s.currentSong?.coverUrl ?? s.catalog[0]?.coverUrl ?? '',
        songIds: initialSongIds, songsCount: initialSongIds.length,
      }],
      activePlaylistId: id,
      view: 'discover',
      likedSectionActive: false,
      selectedMood: 'all',
      searchQuery: '',
      queue: s.currentSong ? [s.currentSong] : [],
    }));

    return true;
  },
  savePlaylistSongs: async (playlist, songIds) => {
    const owner = get().libraryOwner;
    const result = await updateBackendPlaylist(playlist, songIds);
    if (get().libraryOwner !== owner) return;
    if (!result.ok) { set({ dataError: result.error }); return; }
    set(state => ({ playlists: state.playlists.map(p => p.id === playlist.id ? result.data : p), dataError: null }));
  },
  setPlaylistVisibility: async (playlist, isPublic) => {
    const owner = get().libraryOwner;
    const result = await updatePlaylistVisibility(playlist, isPublic);
    if (get().libraryOwner !== owner) return;
    if (!result.ok) { set({ dataError: result.error }); return; }
    set(state => ({ playlists: state.playlists.map(p => p.id === playlist.id ? result.data : p), dataError: null }));
  },
  hydrateFromBackend: (payload) => set((s) => {
    const songs = payload.songs;
    const charts =
      payload.charts && payload.charts.length > 0 ? payload.charts : null;
    const backendIds = new Set(payload.playlists.map((p) => p.id));
    const byId = new Map(songs.map(song => [song.id, song]));
    const localPlaylists = s.libraryOwner ? [] : s.guestPlaylists.filter(p => !backendIds.has(p.id)).map(playlist => {
      const songIds = playlist.songIds.filter(id => byId.has(id));
      return { ...playlist, songIds, songsCount: songIds.length, coverUrl: byId.get(songIds[0])?.coverUrl ?? '' };
    });
    const playlists = [...payload.playlists, ...localPlaylists];
    const activePlaylist = s.activePlaylistId
      ? playlists.find((p) => p.id === s.activePlaylistId)
      : undefined;
    const refreshedTrack = s.currentSong ? byId.get(s.currentSong.id) : undefined;
    const sameMedia = Boolean(
      refreshedTrack &&
      refreshedTrack.audioUrl === s.currentSong?.audioUrl &&
      refreshedTrack.youtubeVideoId === s.currentSong?.youtubeVideoId &&
      canPlaySong(refreshedTrack),
    );
    const currentSong = refreshedTrack && canPlaySong(refreshedTrack)
      ? refreshedTrack
      : songs.find(song => canPlaySong(song)) ?? songs[0] ?? null;
    const queue = activePlaylist
      ? activePlaylist.songIds.flatMap((id) =>
          songs.filter((song) => song.id === id),
        )
      : s.view === 'library'
        ? songs.filter((x) => x.liked)
        : s.view === 'charts'
          ? (charts ?? [...songs].reverse())
          : songs;

    const refreshedQueue = s.queue.flatMap(track => byId.get(track.id) ?? []);
    return {
      catalog: songs, chartsCatalog: charts, playlists, currentSong,
      queue: sameMedia && s.searchQuery.trim() && refreshedQueue.length ? refreshedQueue : queue,
      ...(sameMedia ? {} : {
        isPlaying: false, currentTime: 0, duration: currentSong?.duration ?? 0,
        seekTarget: null, playbackError: null,
      }),
    };
  }),

  isLyricsOpen: false,
  isAiDrawerOpen: false,
  isQueueOpen: false,
  selectedMood: 'all',
  searchQuery: '',
  isSearchingRemote: false,
  isLoadingMoreRemote: false,
  remoteSearchResults: null,
  remoteSearchError: null,
  remoteNextPageToken: null,

  setCurrentSong: (song) => set({ currentSong: song }),

  playSong: (song) => {
    set((state) => {
      const existing = state.catalog.find((s) => s.id === song.id);
      const resolvedSong = existing ? { ...existing, ...song } : song;
      const catalog = existing
        ? state.catalog.map((s) => (s.id === song.id ? resolvedSong : s))
        : [...state.catalog, resolvedSong];
      const chartsCatalog = state.chartsCatalog
        ? state.chartsCatalog.map((s) => (s.id === song.id ? { ...s, ...song } : s))
        : null;
      const remoteSearchResults = state.remoteSearchResults
        ? state.remoteSearchResults.map((s) => (s.id === song.id ? resolvedSong : s))
        : null;
      const inQueue = state.queue.some((s) => s.id === song.id);
      const isPlayingRemoteSearchResult =
        state.searchQuery.trim().length >= 2 &&
        Boolean(remoteSearchResults?.some((s) => s.id === song.id));
      const nextQueue = inQueue
        ? state.queue.map((s) => (s.id === song.id ? { ...s, ...song } : s))
        : isPlayingRemoteSearchResult && remoteSearchResults
          ? remoteSearchResults
          : catalog;

      const playable = canPlaySong(resolvedSong);
      return {
        catalog,
        chartsCatalog,
        remoteSearchResults,
        currentSong: resolvedSong,
        isPlaying: playable,
        playbackError: playable ? null : 'Nguồn phát gốc của bài hát hiện không khả dụng.',
        playbackRequest: state.playbackRequest + 1,
        queue: nextQueue,
        ...(!inQueue
          ? isPlayingRemoteSearchResult
            ? {
                activePlaylistId: null,
                view: 'discover' as const,
                likedSectionActive: false,
              }
            : {
                activePlaylistId: null,
                view: 'discover' as const,
                likedSectionActive: false,
                selectedMood: 'all',
                searchQuery: '',
                isSearchingRemote: false,
                remoteSearchResults: null,
              }
          : {}),
        currentTime: 0,
        duration: resolvedSong.duration,
        seekTarget: 0,
      };
    });

  },

  togglePlay: () => set((state) => !state.currentSong ? {} : !canPlaySong(state.currentSong)
    ? { isPlaying: false, playbackError: 'Nguồn phát gốc của bài hát hiện không khả dụng.' }
    : { isPlaying: !state.isPlaying, playbackError: null }),

  pause: () => set({ isPlaying: false }),
  resume: () => set({ isPlaying: true }),

  seekTo: (time) => set({ currentTime: time, seekTarget: time }),
  clearSeekTarget: () => set({ seekTarget: null }),
  setCurrentTime: (time) => set({ currentTime: time }),
  setDuration: (duration) => set({ duration: duration }),

  setVolume: (volume) => set((state) => ({
    volume,
    isMuted: volume === 0,
    ...(volume > 0 ? { lastVolume: volume } : { lastVolume: state.lastVolume }),
  })),
  toggleMute: () => set((state) => {
    if (state.isMuted) {
      const restored = state.volume > 0 ? state.volume : (state.lastVolume > 0 ? state.lastVolume : 0.8);
      return { isMuted: false, volume: restored };
    }
    return { isMuted: true };
  }),

  restorePlaybackMode: () => {
    if (restoredMode) return;
    restoredMode = true;
    try {
      const mode = globalThis.localStorage?.getItem(playbackModeKey);
      if (mode === 'normal' || mode === 'shuffle' || mode === 'repeat-all' || mode === 'repeat-one') {
        set({ playbackMode: mode });
      }
    } catch { /* Use the default when storage is blocked. */ }
  },
  applyPlaybackMode: setMode,
  toggleShuffle: () => setMode(get().playbackMode === 'shuffle' ? 'normal' : 'shuffle'),
  toggleRepeat: () => {
    const mode = get().playbackMode;
    setMode(mode === 'repeat-all' ? 'repeat-one' : mode === 'repeat-one' ? 'normal' : 'repeat-all');
  },
  peekNextSong: (reason = 'manual') => {
    const { queue, currentSong, playbackMode } = get();
    if (playbackMode === 'repeat-one' && reason === 'ended') return canPlaySong(currentSong) ? currentSong : null;
    if (playbackMode === 'shuffle') {
      const plan = currentShufflePlan();
      return queue.find(song => song.id === plan.order[plan.cursor + 1]) ?? null;
    }
    const currentIndex = queue.findIndex(song => song.id === currentSong?.id);
    return queue.slice(currentIndex + 1).find(song => canPlaySong(song)) ??
      (playbackMode === 'repeat-all' || playbackMode === 'repeat-one' ? queue.find(song => canPlaySong(song)) ?? null : null);
  },
  nextSong: (reason = 'manual') => {
    const state = get();
    const upcoming = state.peekNextSong(reason);
    if (!upcoming) {
      if (state.queue.length || reason === 'ended') {
        set({ isPlaying: false, currentTime: 0, seekTarget: 0, playbackError: null });
      }
      return;
    }
    if (state.playbackMode === 'shuffle') currentShufflePlan().cursor++;
    changeTrack(upcoming);
  },

  prevSong: () => {
    const { queue, currentSong, currentTime, playbackMode } = get();
    if (currentTime > 3) {
      set(state => ({ currentTime: 0, seekTarget: 0, playbackError: null, playbackRequest: state.playbackRequest + 1 }));
      return;
    }
    if (!queue.length) return;
    if (playbackMode === 'shuffle') {
      const plan = currentShufflePlan();
      const previous = queue.find(song => song.id === plan.order[plan.cursor - 1]);
      if (previous) {
        plan.cursor--;
        changeTrack(previous);
      } else if (plan.cursor === -1) get().nextSong();
      else set({ currentTime: 0, seekTarget: 0, playbackError: null });
      return;
    }
    const currentIdx = queue.findIndex((s) => s.id === currentSong?.id);
    if (currentIdx < 0) {
      const first = queue.find(song => canPlaySong(song));
      if (first) changeTrack(first);
      return;
    }
    const wraps = playbackMode === 'repeat-all' || playbackMode === 'repeat-one';
    const previous = queue.slice(0, currentIdx).findLast(song => canPlaySong(song)) ??
      (wraps ? queue.findLast(song => canPlaySong(song)) : canPlaySong(currentSong) ? currentSong : queue.find(song => canPlaySong(song)));
    if (previous) changeTrack(previous);
  },

  toggleLike: (songId) => {
    const source = get();
    const owner = source.libraryOwner;
    const song = source.catalog.find(s => s.id === songId) ?? source.remoteSearchResults?.find(s => s.id === songId) ??
      (source.currentSong?.id === songId ? source.currentSong : undefined);
    const desired = !song?.liked;
    const update = () => {
    set((state) => {
      const catalog = state.catalog.map(s => s.id === songId ? { ...s, liked: desired } : s);
      const chartsCatalog = state.chartsCatalog
        ? state.chartsCatalog.map(s => s.id === songId ? { ...s, liked: desired } : s)
        : null;
      const remoteSearchResults = state.remoteSearchResults
        ? state.remoteSearchResults.map(s => s.id === songId ? { ...s, liked: desired } : s)
        : null;
      return {
        catalog,
        chartsCatalog,
        remoteSearchResults,
        queue: state.view === 'library' ? catalog.filter(s => s.liked) : state.queue.map((s) =>
          s.id === songId ? { ...s, liked: desired } : s
        ),
        currentSong:
          state.currentSong?.id === songId
            ? { ...state.currentSong, liked: desired }
            : state.currentSong,
      };
    });

    };
    if (!owner) { update(); return; }
    void toggleSongLike(songId, desired).then(result => {
      if (get().libraryOwner !== owner) return;
      if (result) update();
      else set({ dataError: 'Không lưu được bài yêu thích. Vui lòng thử lại.' });
    });
  },

  toggleLyrics: () =>
    set((state) => ({
      isLyricsOpen: !state.isLyricsOpen,
    })),
  toggleAiDrawer: () =>
    set((state) => ({
      isAiDrawerOpen: !state.isAiDrawerOpen,
      isQueueOpen: false,
    })),
  toggleQueuePanel: () => set(state => ({
    isQueueOpen: !state.isQueueOpen,
    isAiDrawerOpen: false,
  })),
  setMoodFilter: (mood) => {
    if (mood === 'liked') { get().setView('library', true); return; }
    set({ selectedMood: mood });
  },
  setSearchQuery: (query) =>
    set({
      searchQuery: query,
      ...(query.trim().length < 2
        ? {
            isSearchingRemote: false,
            isLoadingMoreRemote: false,
            remoteSearchResults: null,
            remoteSearchError: null,
            remoteNextPageToken: null,
          }
        : {}),
    }),
  setRemoteSearchState: (isSearchingRemote, remoteSearchResults, options) =>
    set((state) => {
      const nextResults =
        options?.append && Array.isArray(remoteSearchResults)
          ? [
              ...(state.remoteSearchResults ?? []),
              ...remoteSearchResults.filter(
                (item) => !(state.remoteSearchResults ?? []).some((existing) => existing.id === item.id),
              ),
            ]
          : remoteSearchResults;
      return {
        isSearchingRemote,
        isLoadingMoreRemote: options?.loadingMore ?? false,
        remoteSearchResults: nextResults,
        remoteSearchError: options?.error !== undefined ? options.error : null,
        remoteNextPageToken:
          options?.nextPageToken !== undefined
            ? options.nextPageToken
            : remoteSearchResults === null
              ? null
              : state.remoteNextPageToken,
      };
    }),
  mergeSongsIntoCatalog: (songs) => {
    if (!Array.isArray(songs) || songs.length === 0) {
      return;
    }
    set((state) => {
      const byId = new Map<string, Song>();
      for (let i = 0; i < songs.length; i++) {
        const song = songs[i];
        if (song && typeof song.id === 'string' && song.id) {
          byId.set(song.id, song);
        }
      }
      if (byId.size === 0) {
        return {};
      }

      const mergeSong = (existing: Song): Song => {
        const incoming = byId.get(existing.id);
        return incoming ? { ...existing, ...incoming } : existing;
      };

      const existingIds = new Set(state.catalog.map((s) => s.id));
      const catalog = state.catalog.map(mergeSong);
      byId.forEach((incoming) => {
        if (!existingIds.has(incoming.id)) {
          catalog.push(incoming);
        }
      });

      return {
        catalog,
        currentSong: state.currentSong ? mergeSong(state.currentSong) : null,
        queue: state.queue.map(mergeSong),
        chartsCatalog: state.chartsCatalog
          ? state.chartsCatalog.map(mergeSong)
          : null,
        remoteSearchResults: state.remoteSearchResults
          ? state.remoteSearchResults.map(mergeSong)
          : null,
      };
    });
  },
  toggleCrossfade: () =>
    set((state) => {
      const nextEnabled = !state.crossfadeEnabled;
      return {
        crossfadeEnabled: nextEnabled,
        crossfadeDuration:
          nextEnabled && state.crossfadeDuration === 0
            ? 5
            : state.crossfadeDuration,
      };
    }),
  setCrossfadeDuration: (seconds: number) =>
    set(() => {
      const clamped = Math.max(0, Math.min(12, Math.round(Number(seconds) || 0)));
      return {
        crossfadeDuration: clamped,
        crossfadeEnabled: clamped > 0,
      };
    }),
  setIsCrossfading: (isCrossfading: boolean) => set({ isCrossfading }),
  setPlaybackRate: (rate: number) => {
    const allowed = [0.75, 1, 1.25, 1.5, 2];
    const next = allowed.includes(rate) ? rate : 1;
    set({ playbackRate: next });
  },
  setEqPreset: (eqPreset: EqPreset) =>
    set({ eqPreset, eqGains: [...EQ_PRESETS[eqPreset].gains] as [number, number, number] }),
  setEqGains: (gains: [number, number, number]) =>
    set({
      eqGains: gains.map((g) => Math.max(-12, Math.min(12, Math.round(g)))) as [number, number, number],
    }),
  setChartsFilters: (chartsPeriod: ChartsPeriod, chartsMood: string) =>
    set({ chartsPeriod, chartsMood }),
  setChartsCatalog: (chartsCatalog: Song[] | null) =>
    set((s) => ({
      chartsCatalog,
      ...(s.view === 'charts' && chartsCatalog ? { queue: chartsCatalog } : {}),
    })),
  resetFilters: () =>
    set({
      searchQuery: '',
      selectedMood: 'all',
      isSearchingRemote: false,
      isLoadingMoreRemote: false,
      remoteSearchResults: null,
      remoteSearchError: null,
      remoteNextPageToken: null,
    }),
  });
});
