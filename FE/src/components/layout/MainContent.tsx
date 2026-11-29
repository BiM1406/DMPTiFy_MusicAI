'use client';

import React from 'react';
import { Play, Pause, MessageCircle, Music2, SearchX, RotateCcw, LoaderCircle } from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { useAuthStore } from '../../store/useAuthStore';
import { Song } from '../../types/music';
import { CoverImage } from '../common/CoverImage';

import { SongCard } from './SongCard';

const moodChoices = [
  ['all', 'Tất cả'], ['chill', 'Thư giãn & Chill'], ['sad', 'U buồn & Hoài niệm'],
  ['acoustic', 'Mộc mạc & Thư thái'], ['energetic', 'Năng động & Vui vẻ'], ['focus', 'Tập trung cao độ'],
] as const;

function normalizeViSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export const MainContent: React.FC = () => {
  const listener = useAuthStore(state => state.user?.fullName);
  const trends = useAudioStore(state => state.chartsCatalog);
  const [recent, setRecent] = React.useState<Song[]>([]);
  React.useEffect(() => useAudioStore.subscribe((state, previous) => {
    const song = state.currentSong;
    if (state.isPlaying && song && (!previous.isPlaying || previous.currentSong?.id !== song.id)) {
      setRecent(items => [song, ...items.filter(item => item.id !== song.id)].slice(0, 6));
    }
  }), []);
  // Use granular selectors to prevent re-renders on audio timeUpdate
  const currentSong = useAudioStore((s) => s.currentSong);
  const catalog = useAudioStore((s) => s.catalog);
  const queue = useAudioStore((s) => s.queue);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const playSong = useAudioStore((s) => s.playSong);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const toggleLike = useAudioStore((s) => s.toggleLike);
  const selectedMood = useAudioStore((s) => s.selectedMood);
  const setMood = useAudioStore(s => s.setMoodFilter);
  const searchQuery = useAudioStore((s) => s.searchQuery);
  const resetFilters = useAudioStore((s) => s.resetFilters);
  const toggleAiDrawer = useAudioStore((s) => s.toggleAiDrawer);
  const playlists = useAudioStore(s => s.playlists);
  const selectPlaylist = useAudioStore(s => s.selectPlaylist);
  const activePlaylistId = useAudioStore(s => s.activePlaylistId);
  const view = useAudioStore(s => s.view);
  const setView = useAudioStore(s => s.setView);
  const isSearchingRemote = useAudioStore((s) => s.isSearchingRemote);
  const remoteSearchResults = useAudioStore((s) => s.remoteSearchResults);

  // Filter songs based on mood and accent-insensitive Vietnamese search query
  const rawQueryLower = searchQuery.toLowerCase();
  const normalizedQuery = normalizeViSearch(searchQuery);
  const filteredSongs = React.useMemo(() => queue.filter((s) => {
    const matchesMood =
      selectedMood === 'all'
        ? true
        : selectedMood === 'liked'
          ? Boolean(s.liked)
          : s.mood === selectedMood;
    const matchesSearch =
      !normalizedQuery ||
      s.title.toLowerCase().includes(rawQueryLower) ||
      s.artist.toLowerCase().includes(rawQueryLower) ||
      s.moodLabel.toLowerCase().includes(rawQueryLower) ||
      normalizeViSearch(s.title).includes(normalizedQuery) ||
      normalizeViSearch(s.artist).includes(normalizedQuery) ||
      normalizeViSearch(s.moodLabel).includes(normalizedQuery);
    return matchesMood && matchesSearch;
  }), [queue, selectedMood, normalizedQuery, rawQueryLower]);

  const trimmedQuery = searchQuery.trim();
  const isLiveSearchActive =
    trimmedQuery.length >= 2 && remoteSearchResults !== null;

  const displayedSongs = React.useMemo(() => {
    if (!isLiveSearchActive) {
      return filteredSongs;
    }

    const seenIds = new Set(filteredSongs.map((s) => s.id));
    const remoteMatches = remoteSearchResults.filter((s) => {
      if (seenIds.has(s.id)) return false;
      if (selectedMood !== 'all' && selectedMood !== 'liked') {
        return s.mood === selectedMood;
      }
      return true;
    });

    return [...filteredSongs, ...remoteMatches];
  }, [filteredSongs, isLiveSearchActive, remoteSearchResults, selectedMood]);

  const handlePlaySong = (song: Song) => {
    if (currentSong?.id === song.id) {
      togglePlay();
    } else {
      playSong(song);
    }
  };

  const handleResetFilters = () => {
    resetFilters();
  };

  return (
    <main id="main-content" tabIndex={-1} aria-label="Thư viện âm nhạc" className="flex-1 overflow-y-auto min-h-0 spotify-scroll catalog-feed flex flex-col">
      <h1 className="sr-only">{activePlaylistId ? playlists.find(p => p.id === activePlaylistId)?.title : view === 'library' ? 'Thư viện' : view === 'charts' ? 'Bảng xếp hạng' : 'Khám phá âm nhạc'}</h1>
      {/* Hero Banner Section */}
      {view === 'discover' && !activePlaylistId && <section className="catalog-hero">
        <div className="catalog-hero-copy">
          {listener && <p>Xin chào, {listener}</p>}
          <h2>Âm nhạc chạm tới <em>tâm trạng của bạn</em></h2>
          <p>Chọn tâm trạng hoặc trò chuyện cùng trợ lý AI để tìm nhạc cho hôm nay.</p>
          <div className="catalog-hero-actions">
            <button type="button" disabled={!queue.length} onClick={() => queue[0] && handlePlaySong(queue[0])}>
              {isPlaying && currentSong?.id === queue[0]?.id ? <Pause size={16} /> : <Play size={16} />}
              {isPlaying && currentSong?.id === queue[0]?.id ? 'Tạm dừng' : 'Phát nhạc'}
            </button>
            <button type="button" onClick={toggleAiDrawer}><MessageCircle size={16} />Trò chuyện</button>
          </div>
        </div>
        <div className="hero-vinyl" aria-hidden="true"><div><CoverImage src={currentSong?.coverUrl} sizes="80px" /></div></div>
      </section>}
      {view === 'discover' && !activePlaylistId && <div className="catalog-moods" role="group" aria-label="Lọc tâm trạng">
        {moodChoices.map(([id, label]) => <button type="button" key={id} aria-pressed={selectedMood === id}
          onClick={() => setMood(id)}>{label}</button>)}
      </div>}

      {/* Featured Tracks Section */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Music2 className="w-5 h-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {activePlaylistId ? playlists.find(p => p.id === activePlaylistId)?.title : view === 'library' ? 'Bài hát đã thích' : view === 'charts' ? 'Bảng xếp hạng nghe nhiều' : 'Bài hát dành cho bạn'}
            </h2>
          </div>
          <span aria-live="polite" className="text-xs text-slate-600 dark:text-slate-400 font-medium tabular-nums">
            {displayedSongs.length} bài hát
          </span>
        </div>

        {/* Searching or Empty State when no songs match search/mood */}
        {isSearchingRemote && displayedSongs.length === 0 ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-surface-card rounded-2xl p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 border border-dashed border-border-hairline"
          >
            <div className="w-14 h-14 rounded-2xl bg-surface-raised flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <LoaderCircle className="w-7 h-7 animate-spin" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Đang tìm bài hát trên kho nhạc…
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 [overflow-wrap:anywhere]">
                Đang tìm kiếm “{trimmedQuery}” trên thư viện trực tuyến.
              </p>
            </div>
          </div>
        ) : displayedSongs.length === 0 ? (
          <div className="bg-surface-card rounded-2xl p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 border border-dashed border-border-hairline">
            <div className="w-14 h-14 rounded-2xl bg-surface-raised flex items-center justify-center text-slate-500 dark:text-slate-400">
              <SearchX className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {queue.length === 0 ? view === 'library' ? 'Chưa có bài hát yêu thích' : 'Danh sách phát đang trống' : 'Không tìm thấy bài hát phù hợp'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 [overflow-wrap:anywhere]">
                {queue.length === 0 ? view === 'library' ? 'Bấm biểu tượng trái tim trên một bài hát để lưu vào Thư viện.' : 'Khám phá thư viện để chọn bài hát bạn muốn nghe.' : `Không có kết quả cho “${searchQuery}” và bộ lọc tâm trạng hiện tại.`}
              </p>
            </div>
            <button
              type="button"
              onClick={queue.length === 0 ? () => setView('discover') : handleResetFilters}
              className="flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold border border-emerald-500/30 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{queue.length === 0 ? 'Khám phá bài hát' : 'Đặt lại bộ lọc'}</span>
            </button>
          </div>
        ) : (
          <div className="catalog-grid">
            {displayedSongs.map((song, index) => <SongCard key={song.id} song={song} current={currentSong?.id === song.id}
              playing={currentSong?.id === song.id && isPlaying} onPlay={handlePlaySong} onLike={toggleLike}
              rank={view === 'charts' && !activePlaylistId && !trimmedQuery ? index + 1 : undefined} />)}
          </div>
        )}
      </section>

      {view === 'discover' && !activePlaylistId && !trimmedQuery && selectedMood === 'all' && [
        { title: 'Vừa nghe trong phiên này', tracks: recent },
        { title: 'Đang thịnh hành', tracks: trends?.slice(0, 6) ?? [] },
      ].filter(section => section.tracks.length > 0).map(section => (
        <section key={section.title} className="grid gap-3">
          <h2 className="text-xl font-bold">{section.title}</h2>
          <div className="catalog-list-grid">
            {section.tracks.map(track => <button type="button" key={track.id} className="glass-card flex min-w-0 items-center gap-3 border border-border-hairline bg-surface-card p-2 text-left" onClick={() => handlePlaySong(track)}>
              <span className="relative size-12 shrink-0 overflow-hidden rounded-xl"><CoverImage src={track.coverUrl} sizes="48px" /></span>
              <span className="min-w-0 flex-1"><strong title={track.title} className="block truncate">{track.title}</strong><span title={track.artist} className="block truncate text-sm">{track.artist}</span></span>
              {currentSong?.id === track.id && isPlaying ? <Pause size={17} /> : <Play size={17} />}
            </button>)}
          </div>
        </section>
      ))}
      {/* Featured Playlists */}
      <section className="flex flex-col gap-4" hidden={!playlists.length}>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
          Danh sách phát
        </h2>

        <div className="catalog-list-grid">
          {playlists.map((pl) => {
            const firstSongCover = catalog.find((s) => s.id === pl.songIds[0])?.coverUrl;
            const resolvedPlaylistCover =
              (pl.coverUrl && !pl.coverUrl.startsWith('/covers/')
                ? pl.coverUrl
                : firstSongCover) || pl.coverUrl;

            return (
            <button
              type="button"
              key={pl.id}
              onClick={() => selectPlaylist(pl.id)}
              aria-pressed={activePlaylistId === pl.id}
              className="glass-card rounded-2xl border border-border-hairline bg-surface-card hover:border-border-accent hover:bg-surface-card-hover transition-colors p-4 flex items-center gap-4 group text-left"
            >
              <div className="w-16 h-16 rounded-xl relative shrink-0 overflow-hidden bg-surface-raised">
                <CoverImage
                  src={resolvedPlaylistCover}
                  alt=""
                  sizes="64px"
                  iconSize={22}
                />
              </div>

              <div className="flex flex-col gap-1 overflow-hidden">
                <span title={pl.title} className="font-semibold text-slate-900 dark:text-white text-sm line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                  {pl.title}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {pl.description}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400 pt-0.5 tabular-nums">
                  {pl.songIds.length} bài hát
                </span>
              </div>
            </button>
            );
          })}
        </div>
      </section>
    </main>
  );
};
