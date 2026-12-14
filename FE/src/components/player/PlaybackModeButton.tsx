'use client';

import { Repeat, Repeat1, Shuffle } from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';

export function PlaybackModeButton({ kind, className = '' }: { kind: 'shuffle' | 'repeat'; className?: string }) {
  const mode = useAudioStore(s => s.playbackMode);
  const toggle = useAudioStore(s => kind === 'shuffle' ? s.toggleShuffle : s.toggleRepeat);
  const repeat = mode === 'repeat-one' || mode === 'repeat-all';
  const pressed = kind === 'shuffle' ? mode === 'shuffle' : repeat;
  const label = kind === 'shuffle'
    ? `Phát ngẫu nhiên: ${pressed ? 'bật' : 'tắt'}`
    : `Lặp: ${mode === 'repeat-one' ? 'một bài' : mode === 'repeat-all' ? 'tất cả' : 'tắt'}`;
  const Icon = kind === 'shuffle' ? Shuffle : mode === 'repeat-one' ? Repeat1 : Repeat;
  return <button type="button" data-playback-control={kind} className={`playback-mode-button ${className}`}
    aria-pressed={pressed} aria-label={label} title={label} onClick={toggle}>
    <Icon size={17} aria-hidden="true" />
  </button>;
}
