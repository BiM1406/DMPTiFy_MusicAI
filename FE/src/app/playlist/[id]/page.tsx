'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Globe, Lock, Music2, Play, Trash2 } from 'lucide-react';
import { fetchPlaylistDetail } from '../../../lib/api-client';
import { useAudioStore } from '../../../store/useAudioStore';
import { useAuthStore } from '../../../store/useAuthStore';
import type { Playlist, Song } from '../../../types/music';
import { CoverImage } from '../../../components/common/CoverImage';

function PlaylistDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = typeof params?.id === 'string' ? params.id : '';
  const user = useAuthStore((s) => s.user);
  const playSong = useAudioStore((s) => s.playSong);
  const savePlaylistSongs = useAudioStore((s) => s.savePlaylistSongs);
  const setPlaylistVisibility = useAudioStore((s) => s.setPlaylistVisibility);

  const [playlist, setPlaylist] = useState<(Playlist & { songs: Song[] }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = Boolean(id) && loadedId !== id;

  useEffect(() => {
    if (!id) return;
    let active = true;
    const controller = new AbortController();
    void fetchPlaylistDetail(id, controller.signal).then((res) => {
      if (!active) return;
      setLoadedId(id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPlaylist(res.data);
      setError(null);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [id]);

  const isOwner = Boolean(user && playlist && playlist.userId === user.id);

  const handlePlayInApp = (song: Song) => {
    playSong(song);
    router.push('/');
  };

  const handleRemoveTrack = async (songId: string) => {
    if (!playlist) return;
    const nextIds = playlist.songIds.filter((s) => s !== songId);
    await savePlaylistSongs(playlist, nextIds);
    setPlaylist((prev) =>
      prev
        ? {
            ...prev,
            songIds: nextIds,
            songsCount: nextIds.length,
            songs: prev.songs.filter((s) => s.id !== songId),
          }
        : null,
    );
  };

  const handleToggleVisibility = async () => {
    if (!playlist) return;
    const nextPublic = !playlist.isPublic;
    await setPlaylistVisibility(playlist, nextPublic);
    setPlaylist((prev) => (prev ? { ...prev, isPublic: nextPublic } : null));
  };

  return (
    <div className="min-h-dvh w-full overflow-y-auto bg-surface-canvas px-4 py-6 text-slate-900 dark:text-white sm:px-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-4 py-2 text-sm font-semibold hover:bg-surface-card-hover"
        >
          <ArrowLeft size={16} />
          <span>Quay lại trình phát</span>
        </Link>

        {loading ? (
          <div className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-8 text-center text-sm text-slate-500">
            Đang tải chi tiết danh sách phát...
          </div>
        ) : error || !playlist ? (
          <div className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-8 text-center">
            <h1 className="text-lg font-bold">Không tìm thấy danh sách phát</h1>
            <p className="mt-1 text-sm text-slate-500">{error ?? 'Danh sách phát không tồn tại hoặc ở chế độ riêng tư.'}</p>
          </div>
        ) : (
          <>
            <header className="glass-card flex flex-col gap-5 rounded-2xl border border-border-hairline bg-surface-card p-6 sm:flex-row sm:items-center">
              <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-2xl bg-surface-raised">
                <CoverImage src={playlist.songs[0]?.coverUrl || playlist.coverUrl} sizes="128px" iconSize={36} />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-2.5 py-1 font-semibold">
                    {playlist.isPublic ? <Globe size={13} /> : <Lock size={13} />}
                    {playlist.isPublic ? 'Công khai' : 'Riêng tư'}
                  </span>
                  <span>{playlist.songs.length} bài hát</span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight">{playlist.title}</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">{playlist.description}</p>
                <div className="flex flex-wrap gap-2 pt-2">
                  {playlist.songs[0] && (
                    <button
                      type="button"
                      onClick={() => handlePlayInApp(playlist.songs[0])}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      <Play size={16} fill="currentColor" />
                      <span>Phát ngay</span>
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => void handleToggleVisibility()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-raised px-4 py-2 text-xs font-semibold hover:bg-surface-card-hover"
                    >
                      {playlist.isPublic ? 'Chuyển sang riêng tư' : 'Công khai danh sách'}
                    </button>
                  )}
                </div>
              </div>
            </header>

            <section className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-4 sm:p-6">
              <div className="mb-3 flex items-center gap-2">
                <Music2 size={18} className="text-emerald-500" />
                <h2 className="text-lg font-bold">Danh sách bài hát</h2>
              </div>
              {playlist.songs.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">Danh sách phát chưa có bài hát nào.</p>
              ) : (
                <ul className="divide-y divide-border-hairline">
                  {playlist.songs.map((song, idx) => (
                    <li key={song.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-6 text-center text-xs font-semibold tabular-nums text-slate-500">
                          {idx + 1}
                        </span>
                        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-raised">
                          <CoverImage src={song.coverUrl} sizes="44px" iconSize={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{song.title}</p>
                          <p className="truncate text-xs text-slate-600 dark:text-slate-400">{song.artist}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handlePlayInApp(song)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface-raised px-3.5 py-1.5 text-xs font-semibold hover:bg-emerald-500 hover:text-slate-950"
                        >
                          <Play size={14} />
                          <span>Phát</span>
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            aria-label={`Xóa ${song.title}`}
                            onClick={() => void handleRemoveTrack(song.id)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-rose-400 hover:bg-rose-500/15"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default function PlaylistDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh w-full bg-surface-canvas" />}>
      <PlaylistDetailContent />
    </Suspense>
  );
}
