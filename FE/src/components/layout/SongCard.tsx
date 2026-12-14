'use client';

import { Crown, Disc, Heart, Pause, Play } from 'lucide-react';
import { CoverImage } from '../common/CoverImage';
import type { Song } from '../../types/music';

const shortMoods: Record<Song['mood'], string> = {
  chill: 'Thư giãn', sad: 'Hoài niệm', acoustic: 'Mộc mạc', energetic: 'Năng động', focus: 'Tập trung',
};

interface SongCardProps {
  song: Song;
  current: boolean;
  playing: boolean;
  rank?: number;
  onPlay: (song: Song) => void;
  onLike: (id: string) => void;
}

export function SongCard({ song, current, playing, rank, onPlay, onLike }: SongCardProps) {
  const playLabel = `${playing ? 'Tạm dừng' : 'Phát'} ${song.title}`;
  const likeLabel = `${song.liked ? 'Bỏ thích' : 'Thích'} ${song.title}`;
  const delta = song.rankDelta ?? 0;
  return <article className="catalog-track" data-current={current || undefined}>
    <div className="track-art">
      <button className="track-cover" type="button" title={playLabel} aria-label={playLabel} onClick={() => onPlay(song)}>
        <CoverImage src={song.coverUrl} sizes="(max-width: 540px) 45vw, 200px" iconSize={32} />
        <span className="cover-play">{playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}</span>
      </button>
      {playing ? (
        <span className="track-status"><Disc size={14} />Đang phát</span>
      ) : rank ? (
        <span className="track-status">
          #{rank}
          {song.isNew ? (
            <small className="rank-delta-new">NEW</small>
          ) : delta > 0 ? (
            <small className="rank-delta-up">▲{delta}</small>
          ) : delta < 0 ? (
            <small className="rank-delta-down">▼{Math.abs(delta)}</small>
          ) : null}
        </span>
      ) : song.isVipOnly ? (
        <span className="track-status track-vip-badge"><Crown size={13} />VIP</span>
      ) : null}
      <button className="cover-favorite" type="button" title={likeLabel} aria-label={likeLabel} aria-pressed={Boolean(song.liked)} onClick={() => onLike(song.id)}>
        <Heart size={16} fill={song.liked ? 'currentColor' : 'none'} />
      </button>
    </div>
    <div className="track-copy"><h3><button type="button" title={song.title} onClick={() => onPlay(song)}>{song.title}</button></h3>
      <p title={song.artist}>{song.artist}</p></div>
    <div className="track-meta">
      <span title={song.moodLabel} aria-label={song.moodLabel}>{shortMoods[song.mood] ?? song.moodLabel}</span>
      {song.bpm > 0 && <small>{song.bpm} BPM</small>}
    </div>
  </article>;
}
