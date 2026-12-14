'use client';

import { useEffect, useState } from 'react';
import { fetchCharts, fetchPlaylistStatus, fetchCatalogStatus, fetchPlaybackPreferences, savePlaybackPreferences, type PlaybackPreferencesDto } from '../lib/api-client';
import { useAudioStore } from '../store/useAudioStore';
import type { PlaybackMode } from '../store/useAudioStore';
import { useAuthStore } from '../store/useAuthStore';

export type CatalogStatus = 'loading' | 'ready' | 'empty' | 'unavailable' | 'error';

export function useBackendSync() {
  const [initializing, setInitializing] = useState(true);
  const owner = useAuthStore(state => state.user?.id);
  const [reload, setReload] = useState(0);
  const [status, setStatus] = useState<CatalogStatus>('loading');
  const [playlistsAvailable, setPlaylistsAvailable] = useState<boolean | null>(null);
  const [showcase, setShowcase] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void useAuthStore.getState().hydrateAuth(controller.signal).then(() => {
      if (!controller.signal.aborted) setInitializing(false);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (initializing) return;
    const controller = new AbortController();
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setStatus('loading');
      const [songs, charts, playlists] = await Promise.all([
        fetchCatalogStatus(controller.signal),
        fetchCharts(controller.signal),
        fetchPlaylistStatus(controller.signal),
      ]);
      if (controller.signal.aborted || useAuthStore.getState().user?.id !== owner) return;
      const audio = useAudioStore.getState();
      setPlaylistsAvailable(playlists.ok);
      setShowcase(!playlists.ok && playlists.code === 'AI_ONLY');
      if (songs.ok && Array.isArray(songs.data)) {
        const retained = audio.playlists.filter(item => !audio.guestPlaylists.some(local => local.id === item.id));
        audio.hydrateFromBackend({ songs: songs.data, playlists: playlists.ok && Array.isArray(playlists.data) ? playlists.data : retained, charts: charts ?? undefined });
        setStatus(songs.data.length ? 'ready' : 'empty');
      } else {
        setStatus(!songs.ok && (!songs.statusCode || songs.statusCode === 503) ? 'unavailable' : 'error');
      }
    });
    return () => controller.abort();
  }, [initializing, owner, reload]);

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const store = useAudioStore;
    const modes: Record<PlaybackPreferencesDto['mode'], PlaybackMode> = {
      NORMAL: 'normal', SHUFFLE: 'shuffle', REPEAT_ALL: 'repeat-all', REPEAT_ONE: 'repeat-one',
    };
    const value = (state: ReturnType<typeof store.getState>): PlaybackPreferencesDto => ({
      volume: state.volume, crossfadeEnabled: state.crossfadeEnabled, crossfadeDuration: state.crossfadeDuration,
      mode: state.playbackMode.toUpperCase().replaceAll('-', '_') as PlaybackPreferencesDto['mode'],
    });
    let local = value(store.getState());
    let dirty = false;
    let applying = false;
    const unsubscribe = store.subscribe(state => {
      const next = value(state);
      if (applying || JSON.stringify(next) === JSON.stringify(local)) return;
      local = next;
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (controller.signal.aborted || useAuthStore.getState().user?.id !== owner) return;
        void savePlaybackPreferences(next).then(result => {
          if (!result.ok && !controller.signal.aborted) store.getState().setDataError(result.error);
        });
      }, 500);
    });
    void fetchPlaybackPreferences().then(preferences => {
      if (!preferences || dirty || controller.signal.aborted) return;
      applying = true;
      store.getState().applyPlaybackMode(modes[preferences.mode]);
      store.setState({ volume: preferences.volume, lastVolume: preferences.volume || 0.75,
        crossfadeEnabled: preferences.crossfadeEnabled, crossfadeDuration: preferences.crossfadeDuration });
      local = value(store.getState());
      applying = false;
    });
    return () => { controller.abort(); clearTimeout(timer); unsubscribe(); };
  }, [owner]);
  return { status, showcase, playlistsAvailable, retry: () => setReload(value => value + 1) };
}
