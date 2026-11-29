'use client';

import { useRef } from 'react';
import { ListMusic, X } from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { usePanelFocus } from '../../hooks/usePanelFocus';
import { useDockedPanel } from '../../hooks/useDockedPanel';
import { CoverImage } from '../common/CoverImage';
import type { Song } from '../../types/music';

function Track({ song }: { song: Song }) {
  return <>
    <span className="queue-cover"><CoverImage src={song.coverUrl} sizes="44px" /></span>
    <span className="queue-label"><strong>{song.title}</strong><small>{song.artist}</small></span>
  </>;
}

export function QueuePanel() {
  const ref = useRef<HTMLElement>(null);
  const docked = useDockedPanel();
  const open = useAudioStore(s => s.isQueueOpen);
  const close = useAudioStore(s => s.toggleQueuePanel);
  const queue = useAudioStore(s => s.queue);
  const current = useAudioStore(s => s.currentSong);
  const play = useAudioStore(s => s.playSong);
  usePanelFocus(ref, open && !docked, true, close);
  if (!open) return null;
  const currentIndex = queue.findIndex(song => song.id === current?.id);
  const upcoming = queue.slice(currentIndex + 1);
  return <>
    {!docked && <button type="button" tabIndex={-1} data-panel-backdrop className="chat-backdrop" aria-label="Đóng hàng phát" onClick={close} />}
    <aside id="queue-panel" ref={ref} tabIndex={-1} className="app-chat queue-panel" data-glass="drawer"
      role={docked ? 'complementary' : 'dialog'} aria-labelledby="queue-heading"
      onKeyDown={event => { if (docked && event.key === 'Escape') close(); }}>
      <header><ListMusic size={20} /><h2 id="queue-heading">Hàng phát</h2>
        <button type="button" aria-label="Đóng hàng phát" title="Đóng hàng phát" onClick={close}><X size={20} /></button>
      </header>
      <div className="queue-scroll">
        {current && <><h3>Bài hiện tại</h3><div className="queue-current"><Track song={current} /></div></>}
        <h3>Tiếp theo trong danh sách</h3>
        {upcoming.length ? <ol>{upcoming.map(song => <li key={song.id}>
          <button type="button" onClick={() => play(song)} title={song.title}><Track song={song} /></button>
        </li>)}</ol> : <p>Đã đến cuối danh sách phát.</p>}
      </div>
    </aside>
  </>;
}
