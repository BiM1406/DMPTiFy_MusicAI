'use client';

import React from 'react';
import Link from 'next/link';
import { Play, Pause, MessageCircle, Music2, SearchX, RotateCcw, LoaderCircle, CircleAlert, Sparkles, ExternalLink } from 'lucide-react';
import type { CatalogStatus } from '../../hooks/useBackendSync';
import { useAudioStore, type ChartsPeriod } from '../../store/useAudioStore';
import { useAuthStore } from '../../store/useAuthStore';
import { loadMoreYouTubeSearch, retryYouTubeSearch } from '../../hooks/useLiveSongSearch';
import { fetchCharts } from '../../lib/api-client';
import { canPlaySong, canPlayYouTubeVideo } from '../../lib/playback-source';
import { getYouTubePlaybackAdapter } from '../../lib/youtube-playback-adapter';
import { Song } from '../../types/music';
import { CoverImage } from '../common/CoverImage';

import { SongCard } from './SongCard';

const moodChoices = [
  ['all', 'Tất cả'], ['chill', 'Thư giãn & Chill'], ['sad', 'U buồn & Hoài niệm'],
  ['acoustic', 'Mộc mạc & Thư thái'], ['energetic', 'Năng động & Vui vẻ'], ['focus', 'Tập trung cao độ'],
] as const;

const moodHubCards = [
  { id: 'chill', title: 'Thư giãn & Chill', desc: 'Nhịp 75–90 BPM thả lỏng cuối ngày', tone: 'linear-gradient(135deg, rgba(16,185,129,0.22), rgba(6,78,59,0.28))' },
  { id: 'sad', title: 'U buồn & Hoài niệm', desc: 'Ballad & Indie lắng đọng cảm xúc', tone: 'linear-gradient(135deg, rgba(59,130,246,0.22), rgba(30,58,138,0.28))' },
  { id: 'acoustic', title: 'Mộc mạc & Thư thái', desc: 'Guitar & Piano nhẹ nhàng, tinh khôi', tone: 'linear-gradient(135deg, rgba(245,158,11,0.22), rgba(120,53,15,0.28))' },
  { id: 'energetic', title: 'Năng động & Vui vẻ', desc: 'Bùng nổ nhịp điệu >105 BPM', tone: 'linear-gradient(135deg, rgba(236,72,153,0.22), rgba(131,24,67,0.28))' },
  { id: 'focus', title: 'Tập trung cao độ', desc: 'Lofi & Nhạc không lời giúp sâu tư duy', tone: 'linear-gradient(135deg, rgba(139,92,246,0.22), rgba(76,29,149,0.28))' },
] as const;

const chartPeriods: Array<{ id: ChartsPeriod; label: string }> = [
  { id: 'all', label: 'Mọi thời đại' },
  { id: 'week', label: 'Tuần này' },
  { id: 'day', label: 'Hôm nay' },
];

function normalizeViSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

interface MainContentProps {
  status: CatalogStatus;
  showcase: boolean;
  retry: () => void;
  actionError: string | null;
}

export const MainContent: React.FC<MainContentProps> = ({ status, showcase, retry, actionError }) => {
  const listener = useAuthStore(state => state.user?.fullName);
  const trends = useAudioStore(state => state.chartsCatalog);
  const chartsPeriod = useAudioStore(state => state.chartsPeriod);
  const chartsMood = useAudioStore(state => state.chartsMood);
  const setChartsFilters = useAudioStore(state => state.setChartsFilters);
  const setChartsCatalog = useAudioStore(state => state.setChartsCatalog);
  const greeting = React.useSyncExternalStore(
    () => () => {},
    () => {
      const hour = new Date().getHours();
      return hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    },
    () => 'Chào mừng trở lại',
  );
  const [recent, setRecent] = React.useState<Song[]>([]);
  React.useEffect(() => useAudioStore.subscribe((state, previous) => {
    const song = state.currentSong;
    if (state.isPlaying && song && (!previous.isPlaying || previous.currentSong?.id !== song.id)) {
      setRecent(items => [song, ...items.filter(item => item.id !== song.id)].slice(0, 6));
    }
  }), []);
  // Use granular selectors to prevent re-renders on audio timeUpdate
  const currentSong = useAudioStore((s) => s.currentSong);
  const ytPlayerState = useAudioStore((s) => s.ytPlayerState);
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
  const owner = useAudioStore(s => s.libraryOwner);
  const savePlaylistSongs = useAudioStore(s => s.savePlaylistSongs);
  const setPlaylistVisibility = useAudioStore(s => s.setPlaylistVisibility);
  const activePlaylist = playlists.find(playlist => playlist.id === activePlaylistId);
  const view = useAudioStore(s => s.view);
  const isSearchingRemote = useAudioStore((s) => s.isSearchingRemote);
  const isLoadingMoreRemote = useAudioStore((s) => s.isLoadingMoreRemote);
  const remoteSearchResults = useAudioStore((s) => s.remoteSearchResults);
  const remoteSearchError = useAudioStore((s) => s.remoteSearchError);
  const remoteNextPageToken = useAudioStore((s) => s.remoteNextPageToken);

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
      if (view === 'library' || selectedMood === 'liked') {
        return Boolean(s.liked);
      }
      return true;
    });

    return [...filteredSongs, ...remoteMatches];
  }, [filteredSongs, isLiveSearchActive, remoteSearchResults, selectedMood, view]);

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
  const playable = queue.find(song => canPlaySong(song));
  const isYtTrack = canPlayYouTubeVideo(currentSong);
  const showHeroYouTube =
    isYtTrack &&
    (isPlaying ||
      ytPlayerState === 'LOADING' ||
      ytPlayerState === 'BUFFERING' ||
      ytPlayerState === 'PLAYING' ||
      ytPlayerState === 'PAUSED');
  const showHeroSection = (view === 'discover' && !activePlaylistId) || showHeroYouTube;

  const attachHeroYoutubeHost = React.useCallback((node: HTMLDivElement | null) => {
    if (node) {
      getYouTubePlaybackAdapter().attachHost(node);
    }
  }, []);
  const rankingUnavailable = showcase && view === 'charts';
  const waitingForCatalog = status === 'loading' && !catalog.length;
  const catalogFailed = status === 'unavailable' || status === 'error';
  const canShowTracks = !rankingUnavailable && !waitingForCatalog && (!catalogFailed || displayedSongs.length > 0);

  const handleChartsFilterChange = async (nextPeriod: ChartsPeriod, nextMood: string) => {
    setChartsFilters(nextPeriod, nextMood);
    const updated = await fetchCharts(undefined, { period: nextPeriod, mood: nextMood });
    if (updated) {
      setChartsCatalog(updated);
    }
  };

  return (
    <main id="main-content" tabIndex={-1} aria-label="Thư viện âm nhạc" className="flex-1 overflow-y-auto min-h-0 spotify-scroll catalog-feed flex flex-col">
      <h1 className="sr-only">{activePlaylistId ? playlists.find(p => p.id === activePlaylistId)?.title : view === 'library' ? 'Thư viện' : view === 'charts' ? 'Bảng xếp hạng' : 'Khám phá âm nhạc'}</h1>
      {(status === 'loading' || catalogFailed || rankingUnavailable) && <div className="library-status" role={catalogFailed ? 'alert' : 'status'}>
        {status === 'loading' ? <LoaderCircle className="animate-spin" size={20} /> : <CircleAlert size={20} />}
        <div>
          <strong>{status === 'loading' ? 'Đang tải thư viện…' : rankingUnavailable ? 'Chưa có bảng xếp hạng' :
            status === 'error' ? 'Không tải được dữ liệu thư viện' : 'Thư viện tạm thời không khả dụng'}</strong>
          {status !== 'loading' && <p>{rankingUnavailable ? 'Danh mục hiện có chỉ dùng để khám phá. Bảng xếp hạng cần dữ liệu lượt nghe.' :
            'Bạn vẫn có thể trò chuyện với DMPTiFy AI trong lúc chờ kết nối thư viện.'}</p>}
        </div>
        {catalogFailed && <button type="button" onClick={retry}><RotateCcw size={16} /> Thử lại</button>}
      </div>}
      {actionError && actionError !== 'Không tải được thư viện từ máy chủ.' &&
        <p className="library-status" role="alert"><CircleAlert size={20} />{actionError}</p>}
      {/* Hero Banner Section (hosts official YouTube IFrame Player when playing YouTube) */}
      {showHeroSection && <section className="catalog-hero" data-video-active={showHeroYouTube || undefined}>
        <div className="catalog-hero-copy">
          <p>{listener ? `${greeting}, ${listener}` : `${greeting} · DMPTiFy Music AI`}</p>
          <h2>Âm nhạc chạm tới <em>tâm trạng của bạn</em></h2>
          <p>{showHeroYouTube && currentSong
            ? `Đang mở trình phát YouTube chính thức: ${currentSong.title} — ${currentSong.artist}`
            : 'Chọn tâm trạng hoặc trò chuyện cùng trợ lý AI để tìm nhạc cho hôm nay.'}</p>
          <div className="catalog-hero-actions">
            <button
              type="button"
              disabled={!playable && !canPlaySong(currentSong)}
              onClick={() => {
                const target = showHeroYouTube && currentSong ? currentSong : playable;
                if (target) handlePlaySong(target);
              }}
            >
              {isPlaying && (showHeroYouTube || currentSong?.id === playable?.id) ? <Pause size={16} /> : <Play size={16} />}
              {isPlaying && (showHeroYouTube || currentSong?.id === playable?.id) ? 'Tạm dừng' : 'Phát nhạc'}
            </button>
            <button type="button" onClick={toggleAiDrawer}><MessageCircle size={16} />Trò chuyện</button>
            {showHeroYouTube && !isPlaying && (
              <button
                type="button"
                onClick={() => {
                  getYouTubePlaybackAdapter().stopVideo();
                  useAudioStore.getState().setYtPlayerState('IDLE');
                }}
              >
                Thu về đĩa Vinyl
              </button>
            )}
          </div>
          {!playable && !canPlaySong(currentSong) && <p>Chưa có bài hát có nguồn phát khả dụng.</p>}
        </div>
        <div className="hero-media">
          <div
            ref={attachHeroYoutubeHost}
            className="hero-youtube-stage"
            data-testid="hero-youtube-stage"
            hidden={!showHeroYouTube}
          />
          {!showHeroYouTube && (
            <div className="hero-vinyl" aria-hidden="true">
              <div><CoverImage src={currentSong?.coverUrl} sizes="80px" /></div>
            </div>
          )}
        </div>
      </section>}
      {view === 'discover' && !activePlaylistId && <div className="catalog-moods" role="group" aria-label="Lọc tâm trạng">
        {moodChoices.map(([id, label]) => <button type="button" key={id} aria-pressed={selectedMood === id}
          onClick={() => setMood(id)}>{label}</button>)}
      </div>}

      {view === 'discover' && !activePlaylistId && !trimmedQuery && (
        <section className="mood-hub-section" aria-label="Không gian tâm trạng Mood Hub">
          <div className="mood-hub-header">
            <Sparkles size={17} />
            <h2>Không gian tâm trạng (Mood Hub)</h2>
          </div>
          <div className="mood-hub-grid">
            {moodHubCards.map((card) => (
              <button
                key={card.id}
                type="button"
                aria-pressed={selectedMood === card.id}
                onClick={() => setMood(selectedMood === card.id ? 'all' : card.id)}
                className="mood-hub-card"
                style={{ backgroundImage: card.tone }}
              >
                <strong>{card.title}</strong>
                <span>{card.desc}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {view === 'charts' && !activePlaylistId && !rankingUnavailable && (
        <div className="charts-filter-bar" aria-label="Bộ lọc bảng xếp hạng">
          <div className="charts-filter-group" role="group" aria-label="Kỳ thống kê">
            {chartPeriods.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={chartsPeriod === p.id}
                onClick={() => void handleChartsFilterChange(p.id, chartsMood)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="charts-filter-group" role="group" aria-label="Lọc tâm trạng BXH">
            {moodChoices.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={chartsMood === id}
                onClick={() => void handleChartsFilterChange(chartsPeriod, id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Featured Tracks Section */}
      {canShowTracks && <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Music2 className="w-5 h-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {activePlaylistId ? playlists.find(p => p.id === activePlaylistId)?.title : view === 'library' ? 'Bài hát đã thích' : view === 'charts' ? 'Bảng xếp hạng nghe nhiều' : 'Bài hát dành cho bạn'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {activePlaylistId && (
              <Link
                href={`/playlist/${encodeURIComponent(activePlaylistId)}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border-hairline bg-surface-card px-3.5 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-surface-card-hover dark:text-emerald-400"
              >
                <span>Xem trang chi tiết</span>
                <ExternalLink size={13} />
              </Link>
            )}
            <span aria-live="polite" className="text-xs text-slate-600 dark:text-slate-400 font-medium tabular-nums">
              {displayedSongs.length} bài hát
            </span>
          </div>
        </div>

        {activePlaylist && owner && activePlaylist.userId === owner && <details>
          <summary>Chỉnh sửa danh sách phát</summary>
          <button type="button" onClick={() => void setPlaylistVisibility(activePlaylist, !activePlaylist.isPublic)}>
            {activePlaylist.isPublic ? 'Chuyển sang riêng tư' : 'Công khai danh sách'}
          </button>
          <select aria-label="Thêm bài vào danh sách" value="" onChange={event => {
            if (event.target.value) void savePlaylistSongs(activePlaylist, [...activePlaylist.songIds, event.target.value]);
          }}>
            <option value="">Thêm bài hát</option>
            {catalog.filter(song => !activePlaylist.songIds.includes(song.id)).map(song =>
              <option key={song.id} value={song.id}>{song.title}</option>)}
          </select>
          <ol>{activePlaylist.songIds.map((id, index) => <li key={id}>
            {catalog.find(song => song.id === id)?.title ?? id}{' '}
            <button type="button" disabled={index === 0} onClick={() => {
              const reordered = [...activePlaylist.songIds];
              [reordered[index - 1], reordered[index]] = [reordered[index], reordered[index - 1]];
              void savePlaylistSongs(activePlaylist, reordered);
            }}>Lên</button>{' '}
            <button type="button" onClick={() => void savePlaylistSongs(activePlaylist, activePlaylist.songIds.filter(songId => songId !== id))}>Xóa</button>
          </li>)}</ol>
        </details>}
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
        ) : remoteSearchError && displayedSongs.length === 0 ? (
          <div
            role="alert"
            className="bg-surface-card rounded-2xl p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 border border-dashed border-border-hairline"
          >
            <div className="w-14 h-14 rounded-2xl bg-surface-raised flex items-center justify-center text-rose-500">
              <CircleAlert className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Không thể tìm kiếm trên YouTube
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 [overflow-wrap:anywhere]">
                {remoteSearchError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void retryYouTubeSearch()}
              className="flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold border border-emerald-500/30 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : displayedSongs.length === 0 ? (
          <div className="bg-surface-card rounded-2xl p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 border border-dashed border-border-hairline">
            <div className="w-14 h-14 rounded-2xl bg-surface-raised flex items-center justify-center text-slate-500 dark:text-slate-400">
              <SearchX className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {trimmedQuery || selectedMood !== 'all' ? 'Không tìm thấy bài hát phù hợp' : view === 'library'
                  ? 'Chưa có bài hát yêu thích' : activePlaylistId ? 'Danh sách phát đang trống' : 'Thư viện chưa có bài hát'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 [overflow-wrap:anywhere]">
                {trimmedQuery || selectedMood !== 'all' ? 'Hãy thử thay đổi từ khóa hoặc bộ lọc tâm trạng.' :
                  view === 'library' ? 'Bấm biểu tượng trái tim trên một bài hát để lưu vào Thư viện.' : 'Bài hát sẽ xuất hiện ở đây khi có dữ liệu.'}
              </p>
            </div>
            {(trimmedQuery || selectedMood !== 'all') && <button
              type="button"
              onClick={handleResetFilters}
              className="flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold border border-emerald-500/30 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại bộ lọc</span>
            </button>}
          </div>
        ) : (
          <div className="catalog-grid">
            {displayedSongs.map((song, index) => <SongCard key={song.id} song={song} current={currentSong?.id === song.id}
              playing={currentSong?.id === song.id && isPlaying} onPlay={handlePlaySong} onLike={toggleLike}
              rank={view === 'charts' && !activePlaylistId && !trimmedQuery ? index + 1 : undefined} />)}
          </div>
        )}
        {trimmedQuery.length >= 2 && displayedSongs.length > 0 && isSearchingRemote && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 pt-2 text-xs text-slate-600 dark:text-slate-400"
          >
            <LoaderCircle className="h-4 w-4 animate-spin text-emerald-700 dark:text-emerald-400" />
            <span>Đang tìm thêm kết quả trên YouTube…</span>
          </div>
        )}
        {trimmedQuery.length >= 2 && displayedSongs.length > 0 && !isSearchingRemote && remoteSearchError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-dashed border-border-hairline bg-surface-card px-4 py-3 text-xs text-slate-600 dark:text-slate-400"
          >
            <span className="inline-flex items-center gap-1.5 text-rose-500 font-medium">
              <CircleAlert className="h-4 w-4 shrink-0" />
              <span>{remoteSearchError}</span>
            </span>
            <button
              type="button"
              onClick={() => void retryYouTubeSearch()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-emerald-500/10 px-3.5 py-1.5 font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/30 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        )}
        {isLiveSearchActive && remoteNextPageToken && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={isLoadingMoreRemote}
              onClick={() => void loadMoreYouTubeSearch()}
              className="flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-5 py-2 text-sm font-medium hover:bg-surface-card-hover transition-colors disabled:opacity-50"
            >
              {isLoadingMoreRemote && <LoaderCircle className="h-4 w-4 animate-spin" />}
              <span>{isLoadingMoreRemote ? 'Đang tải thêm…' : 'Tải thêm kết quả YouTube'}</span>
            </button>
          </div>
        )}
      </section>}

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
