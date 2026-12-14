'use client';

import { useEffect } from 'react';
import { completeListening, fetchCharts, recordSongPlay } from '../lib/api-client';
import { useAudioStore } from '../store/useAudioStore';

export function useListeningSessions() {
  useEffect(() => {
    type Session = NonNullable<Awaited<ReturnType<typeof recordSongPlay>>>;
    type Run = { session: Session | null; seconds: number; sending: boolean; key: string; retryAt: number };
    let run: Run | null = null;
    let lastSample = performance.now();
    let active = true;
    const unsubscribe = useAudioStore.subscribe((next, previous) => {
      const now = performance.now();
      const elapsed = (now - lastSample) / 1000;
      lastSample = now;
      if (!next.currentSong || next.currentSong.id !== previous.currentSong?.id ||
          next.playbackRequest !== previous.playbackRequest || next.libraryOwner !== previous.libraryOwner) run = null;
      if (!next.isPlaying || !next.currentSong || typeof crypto.randomUUID !== 'function') return;
      if (!run && (next.currentTime > 0 || next.currentTime !== previous.currentTime || !previous.isPlaying)) {
        const created: Run = { session: null, seconds: 0, sending: true, key: crypto.randomUUID(), retryAt: 0 };
        run = created;
        void recordSongPlay(next.currentSong.id, created.key).then(session => {
          if (run === created) { created.session = session; created.sending = false; }
        });
        return;
      }
      if (!run || !previous.isPlaying || next.seekTarget !== previous.seekTarget || next.seekTarget !== null) return;
      const delta = next.currentTime - previous.currentTime;
      if (delta > 0 && delta <= 2 && delta <= elapsed + 0.35) run.seconds += delta;
      if (!run.session && !run.sending && delta > 0 && now >= run.retryAt) {
        const pending = run;
        const songId = next.currentSong.id;
        pending.sending = true;
        pending.retryAt = now + 5000;
        void recordSongPlay(songId, pending.key).then(session => {
          if (run === pending) { pending.session = session; pending.sending = false; }
        });
        return;
      }
      if (run.sending || !run.session || run.session.qualified || now < run.retryAt ||
          run.seconds < run.session.thresholdSeconds) return;
      const current = run;
      current.sending = true;
      current.retryAt = now + 5000;
      void completeListening(run.session.id, Math.min(next.currentSong.duration, Math.floor(run.seconds))).then(result => {
        if (run !== current || !current.session) return;
        current.sending = false;
        if (!result.ok) return;
        current.session.qualified = result.data.qualified;
        void fetchCharts().then(charts => {
          if (active && charts && useAudioStore.getState().libraryOwner === next.libraryOwner) {
            useAudioStore.setState({ chartsCatalog: charts });
          }
        });
      });
    });
    return () => { active = false; unsubscribe(); };
  }, []);
}
