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
import { useLibraryNavigation } from '../hooks/useLibraryNavigation';
import { useBackendSync } from '../hooks/useBackendSync';
import { useLiveSongSearch } from '../hooks/useLiveSongSearch';

export function MusicWorkspace() {
  const pathname = usePathname();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const lyricsOpen = useAudioStore(state => state.isLyricsOpen && !!state.currentSong);
  useAlbumAmbient();
  useLibraryNavigation();
  useBackendSync();
  useLiveSongSearch();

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
      />

      <div className="app-workspace">
        <TopNav onMenuClick={() => setIsMobileSidebarOpen(true)} />
        <div className="app-page" hidden={lyricsOpen}><MainContent /></div>
        <KaraokeLyricsModal />
      </div>
      <AiChatDrawer />
      <QueuePanel />
      <BottomPlayer />
      <div id="overlay-root" className="overlay-root">

        <JamRoomModal />
      </div>
    </div>
  );
}
