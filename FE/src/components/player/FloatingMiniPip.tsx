'use client';

import type { ChangeEventHandler, CSSProperties, ReactNode } from 'react';
import { Heart, ListMusic, Music2, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { CoverImage } from '../common/CoverImage';
import { Popover } from '../common/Popover';
import { PlaybackModeButton } from './PlaybackModeButton';

export function formatPlayerTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function MiniButton({ label, onClick, children, pressed, className = '' }: {
  label: string; onClick: () => void; children: ReactNode; pressed?: boolean; className?: string;
}) {
  return <button type="button" className={`mini-button ${className}`} aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>{children}</button>;
}

function MiniQueue() {
  const queue = useAudioStore(state => state.queue);
  const currentId = useAudioStore(state => state.currentSong?.id);
  const playSong = useAudioStore(state => state.playSong);
  return <Popover label="Hàng đợi phát" trigger={<ListMusic size={18} />} className="mini-button" panelClassName="mini-queue" side="above">
    {close => <><h3>Hàng đợi phát</h3>
      {queue.length ? <ol>{queue.map((song, i) => <li key={song.id + '-' + i}>
        <button type="button" aria-current={song.id === currentId ? 'true' : undefined} onClick={() => { playSong(song); close(); }}>
          <strong>{song.title}</strong><small>{song.artist}</small>
        </button>
      </li>)}</ol> : <p>Hàng đợi đang trống.</p>}
    </>}
  </Popover>;
}

export function FloatingMiniPip({ onClose, onNext, onSeek, standalone }: {
  onClose: () => void; onNext: () => void; onSeek: ChangeEventHandler<HTMLInputElement>; standalone: boolean;
}) {
  const song = useAudioStore(s => s.currentSong);
  const playing = useAudioStore(s => s.isPlaying);
  const time = useAudioStore(s => s.currentTime);
  const duration = useAudioStore(s => s.duration);
  const muted = useAudioStore(s => s.isMuted);
  const volume = useAudioStore(s => s.volume);
  const { togglePlay, prevSong, toggleLike, toggleMute, setVolume } = useAudioStore.getState();
  if (!song) return null;
  const max = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const percent = max ? Math.max(0, Math.min(100, 100 * time / max)) : 0;
  return <aside className={standalone ? 'mini-window' : 'mini-floating'} aria-label="Trình phát thu nhỏ">
    <div className="mini-surface" data-mini-player>
      <header className="mini-heading">
        <span><Music2 size={15} />{standalone ? 'DMPTiFy' : 'Trình phát trong tab'}</span>
        <MiniButton label="Đóng trình phát thu nhỏ" onClick={onClose}><X size={16} /></MiniButton>
      </header>
      <div className="mini-track">
        <div className="mini-cover"><CoverImage src={song.coverUrl} alt="" sizes="(max-height: 380px) 76px, 230px" iconSize={32} /></div>
        <div className="mini-info"><h2 title={song.title}>{song.title}</h2><p title={song.artist}>{song.artist}</p></div>
        <MiniButton className="mini-favorite" pressed={!!song.liked} label={song.liked ? 'Bỏ thích bài hát' : 'Thích bài hát'} onClick={() => toggleLike(song.id)}><Heart size={17} fill={song.liked ? 'currentColor' : 'none'} /></MiniButton>
      </div>
      <div className="mini-seek">
        <span>{formatPlayerTime(time)}</span>
        <input className="player-range" aria-label="Vị trí phát thu nhỏ" type="range" min={0} max={max} step={0.1} disabled={!max} value={Math.min(time,max)} onChange={onSeek} style={{ '--range-progress': percent + '%' } as CSSProperties} />
        <span>{formatPlayerTime(max)}</span>
      </div>
      <div className="mini-transport">
        <PlaybackModeButton kind="shuffle" className="mini-button" />
        <MiniButton label="Bài trước" onClick={prevSong}><SkipBack size={19} /></MiniButton>
        <MiniButton className="mini-play" label={playing ? 'Tạm dừng' : 'Phát nhạc'} onClick={togglePlay}>{playing ? <Pause size={20} /> : <Play size={20} />}</MiniButton>
        <MiniButton label="Bài tiếp theo" onClick={onNext}><SkipForward size={19} /></MiniButton>
        <PlaybackModeButton kind="repeat" className="mini-button" />
      </div>
      <div className="mini-secondary">
        <MiniButton label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} pressed={muted} onClick={toggleMute}>{muted || !volume ? <VolumeX size={16} /> : <Volume2 size={16} />}</MiniButton>
        <input className="player-range" type="range" aria-label="Âm lượng thu nhỏ" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={event => setVolume(Number(event.target.value))} style={{ '--range-progress': (muted ? 0 : volume * 100) + '%' } as CSSProperties} />
        <MiniQueue />
      </div>
    </div>
  </aside>;
}
