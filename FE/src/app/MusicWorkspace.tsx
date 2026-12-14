'use client';

import React, { useState } from 'react';
import { useAlbumAmbient } from '../hooks/useAlbumAmbient';
import { Sidebar } from '../components/layout/Sidebar';
import { TopNav } from '../components/layout/TopNav';
import { MainContent } from '../components/layout/MainContent';
import { BottomPlayer } from '../components/player/BottomPlayer';
import { QueuePanel } from '../components/player/QueuePanel';
import { KaraokeLyricsModal } from '../components/player/KaraokeLyricsModal';
import { AiChatDrawer } from '../components/ai/AiChatDrawer';
import { usePathname } from 'next/navigation';
import { JamRoomModal } from '../components/jam/JamRoomModal';
import { useAudioStore } from '../store/useAudioStore';
import { useJamStore } from '../store/useJamStore';
import { canPlayYouTubeVideo } from '../lib/playback-source';
import { useLibraryNavigation } from '../hooks/useLibraryNavigation';
import { useBackendSync } from '../hooks/useBackendSync';
import { useLiveSongSearch } from '../hooks/useLiveSongSearch';
import { useListeningSessions } from '../hooks/useListeningSessions';
import { useAuthStore } from '../store/useAuthStore';

export function MusicWorkspace() {
  const pathname = usePathname();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const lyricsOpen = useAudioStore(state => state.isLyricsOpen && !!state.currentSong);
  React.useEffect(() => {
    if (!lyricsOpen) return;
    const state = useAudioStore.getState();
    if (state.isPlaying && canPlayYouTubeVideo(state.currentSong)) {
      // Never play YouTube inside a hidden container when full-page Lyrics view opens.
      state.pause();
    }
  }, [lyricsOpen]);
  useAlbumAmbient();
  useLibraryNavigation();
  const { status, showcase, playlistsAvailable, retry } = useBackendSync();
  const owner = useAuthStore(state => state.user?.id ?? null);
  const dataError = useAudioStore(state => state.dataError);
  useListeningSessions();
  useLiveSongSearch();
  React.useEffect(() => {
    if (owner) void useJamStore.getState().restoreRoom(owner);
    const unsubscribe = useAudioStore.subscribe((next, previous) => {
      const jam = useJamStore.getState();
      if (!owner || jam.room?.hostId !== owner || !next.currentSong) return;
      if (next.currentSong.id !== previous.currentSong?.id) {
        if (next.isPlaying) void jam.broadcastTrackChange(next.currentSong);
      } else if (next.isPlaying !== previous.isPlaying) {
        if (next.isPlaying) void jam.broadcastPlay(next.currentSong, next.currentTime);
        else void jam.broadcastPause(next.currentTime);
      } else if (next.seekTarget !== null && next.seekTarget !== previous.seekTarget) {
        void jam.broadcastSeek(next.seekTarget);
      }
    });
    return () => { unsubscribe(); useJamStore.getState().resetRoom(); };
  }, [owner]);

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const jamCode = new URLSearchParams(window.location.search).get('jam');
      if (jamCode) {
        useJamStore.getState().openModal(jamCode);
      }
    }
  }, []);

  return (
    <div id="music-app" className={pathname === '/' ? 'app-shell' : 'hidden'} inert={pathname !== '/'}>
      <a href={lyricsOpen ? '#lyrics-panel' : '#main-content'} className="skip-content sr-only focus:not-sr-only">Đến nội dung chính</a>
      <Sidebar
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={() => setIsMobileSidebarOpen(false)}
        playlistsAvailable={playlistsAvailable}
      />

      <div className="app-workspace">
        <TopNav onMenuClick={() => setIsMobileSidebarOpen(true)} />
        <div className="app-page" hidden={lyricsOpen}>
          <MainContent status={status} showcase={showcase} retry={retry} actionError={dataError} />
        </div>
        <KaraokeLyricsModal />
      </div>
      <AiChatDrawer key={owner ?? 'guest'} />
      <QueuePanel />
      <BottomPlayer />
      <div id="overlay-root" className="overlay-root">

        <JamRoomModal />
      </div>
    </div>
  );
}
