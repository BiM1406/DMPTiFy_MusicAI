'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AudioLines, Compass, ChartNoAxesColumn, Library, Plus, Heart, MessageCircle, ListMusic, X, LogIn, User, Shield } from 'lucide-react';
import { useAudioStore, type LibraryView } from '../../store/useAudioStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useOpenAuth } from '../auth/useOpenAuth';
import { usePanelFocus } from '../../hooks/usePanelFocus';

interface SidebarProps { isMobileOpen: boolean; onMobileClose: () => void; playlistsAvailable: boolean | null }

const destinations = [
  { id: 'discover', label: 'Khám phá', Icon: Compass },
  { id: 'charts', label: 'Bảng xếp hạng', Icon: ChartNoAxesColumn },
  { id: 'library', label: 'Thư viện', Icon: Library },
] as const;

export function Sidebar({ isMobileOpen, onMobileClose, playlistsAvailable }: SidebarProps) {
  const view = useAudioStore(s => s.view);
  const likedSection = useAudioStore(s => s.likedSectionActive);
  const activePlaylistId = useAudioStore(s => s.activePlaylistId);
  const playlists = useAudioStore(s => s.playlists);
  const setView = useAudioStore(s => s.setView);
  const selectPlaylist = useAudioStore(s => s.selectPlaylist);
  const createPlaylist = useAudioStore(s => s.createPlaylist);
  const toggleAiDrawer = useAudioStore(s => s.toggleAiDrawer);
  const isAiDrawerOpen = useAudioStore(s => s.isAiDrawerOpen);
  const user = useAuthStore(s => s.user);
  const login = useOpenAuth();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const panel = useRef<HTMLElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  usePanelFocus(panel, isMobileOpen, false, onMobileClose);
  useEffect(() => {
    if (!isMobileOpen) return;
    const media = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => { if (media.matches) onMobileClose(); };
    media.addEventListener('change', closeOnDesktop);
    return () => media.removeEventListener('change', closeOnDesktop);
  }, [isMobileOpen, onMobileClose]);

  const navigate = (destination: LibraryView, liked = false) => { setView(destination, liked); onMobileClose(); };
  const closeForm = () => { setCreating(false); createButton.current?.focus(); };
  return <>
    {isMobileOpen && <button data-panel-backdrop tabIndex={-1} type="button" aria-label="Đóng menu điều hướng" onClick={onMobileClose} className="sidebar-backdrop fixed inset-0 bg-black/40 md:hidden" />}
    <aside data-glass="navigation" ref={panel} role={isMobileOpen ? 'dialog' : undefined} aria-modal={isMobileOpen || undefined}
      tabIndex={-1} aria-label="Menu chính" className={`app-sidebar catalog-sidebar ${isMobileOpen ? 'flex' : 'hidden md:flex'}`}>
      <div className="sidebar-brand"><AudioLines size={24} aria-hidden="true" /><span>DMPTiFy</span>
        <button type="button" title="Đóng menu" aria-label="Đóng menu" onClick={onMobileClose} className="header-action mobile-navigation-trigger"><X size={20} /></button>
      </div>
      <nav aria-label="Điều hướng" className="library-nav">
        {destinations.map(({id, label, Icon}) => {
          const active = view === id && !activePlaylistId && (id !== 'library' || !likedSection);
          return <button type="button" key={id} onClick={() => navigate(id)} aria-current={active ? 'page' : undefined}>
            <Icon size={20} /><span>{label}</span>
          </button>;
        })}
        <button type="button" onClick={() => { onMobileClose(); toggleAiDrawer(); }} aria-expanded={isAiDrawerOpen}><MessageCircle size={20} /><span>Trợ lý AI</span></button>
      </nav>
      <section className="sidebar-library playlist-section" aria-label="Danh sách phát">
        <div className="playlist-heading"><h2>Danh sách phát</h2>
          <button ref={createButton} type="button" title="Tạo danh sách phát" aria-label="Tạo danh sách phát" aria-expanded={creating}
            className="header-action" onClick={() => setCreating(!creating)}>{creating ? <X size={16} /> : <Plus size={16} />}</button>
        </div>
        {creating && <form className="playlist-form" onSubmit={event => {
          event.preventDefault();
          if (!title.trim()) return;
          void createPlaylist(title).then(saved => {
            if (saved) { setTitle(''); closeForm(); onMobileClose(); }
          });
        }}>
          <label htmlFor="playlist-name">Tên danh sách phát</label>
          <input autoFocus id="playlist-name" maxLength={80} required value={title} onChange={event => setTitle(event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeForm(); } }} />
          <small>Danh sách sẽ gồm bài đang chọn.</small>
          <button type="submit" disabled={!title.trim()}>Tạo danh sách</button>
        </form>}
        <div className="library-nav playlist-links">
          {user && <button type="button" aria-current={view === 'library' && likedSection && !activePlaylistId ? 'page' : undefined}
            onClick={() => navigate('library', true)}><Heart size={18} /><span>Bài hát đã thích</span></button>}
          {playlists.map(pl => <button type="button" key={pl.id} title={pl.title} aria-current={activePlaylistId === pl.id ? 'page' : undefined}
            onClick={() => { selectPlaylist(pl.id); onMobileClose(); }}><ListMusic size={18} /><span>{pl.title}</span></button>)}
          {playlists.length === 0 && !creating && <p>{playlistsAvailable === false
            ? 'Danh sách đồng bộ chưa khả dụng. Bạn vẫn có thể tạo danh sách trong phiên.'
            : playlistsAvailable === null ? 'Đang tải danh sách phát…' : 'Chưa có danh sách phát.'}</p>}
        </div>
      </section>
      <div className="sidebar-account">
        {user ? (
          <div className="grid gap-1">
            <Link href="/profile" title={user.fullName} onClick={onMobileClose}>
              <User size={15} /><span>{user.fullName}</span>
            </Link>
            {user.role === 'ADMIN' && (
              <Link href="/admin" onClick={onMobileClose}>
                <Shield size={15} /><span>Quản trị Admin</span>
              </Link>
            )}
          </div>
        ) : <>
          <p>Đăng nhập để đồng bộ thư viện của bạn.</p>
          <button type="button" onClick={() => { onMobileClose(); login('login'); }}><LogIn size={15} />Đăng nhập</button>
        </>}
      </div>
    </aside>
  </>;
}
