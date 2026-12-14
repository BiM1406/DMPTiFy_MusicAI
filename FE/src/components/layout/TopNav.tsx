'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Ellipsis, LoaderCircle, LogIn, LogOut, Menu, MessageCircle, PictureInPicture2, Search, Shield, User, Users, X } from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useJamStore } from '../../store/useJamStore';
import { useOpenAuth } from '../auth/useOpenAuth';
import { Popover } from '../common/Popover';
import { ThemeChoices, ThemeSwitcher } from './ThemeSwitcher';
import { createVipCheckout, fetchListeningHistory } from '../../lib/api-client';
import './discovery.css';

export function TopNav({ onMenuClick }: { onMenuClick: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const searchQuery = useAudioStore(s => s.searchQuery);
  const setSearchQuery = useAudioStore(s => s.setSearchQuery);
  const searching = useAudioStore(s => s.isSearchingRemote);
  const toggleAiDrawer = useAudioStore(s => s.toggleAiDrawer);
  const isAiDrawerOpen = useAudioStore(s => s.isAiDrawerOpen);
  const hasSong = useAudioStore(s => Boolean(s.currentSong));
  const user = useAuthStore(s => s.user);
  const openAuthModal = useOpenAuth();
  const logout = useAuthStore(s => s.logout);
  const jamRoom = useJamStore(s => s.room);
  const openJamModal = useJamStore(s => s.openModal);
  const setDataError = useAudioStore(s => s.setDataError);
  const actions = [
    { label: 'Trợ lý AI', Icon: MessageCircle, run: toggleAiDrawer, active: isAiDrawerOpen },
    { label: 'Trình phát thu nhỏ', Icon: PictureInPicture2, run: () => window.dispatchEvent(new Event('dmptify:mini-player')), disabled: !hasSong },
    { label: jamRoom ? `Phòng nghe chung · ${jamRoom.code}` : 'Phòng nghe chung', Icon: Users, run: () => openJamModal(), active: Boolean(jamRoom) },
  ];
  return <header data-glass="toolbar" className="app-header discovery-header">
    <button type="button" className="header-action mobile-navigation-trigger" title="Mở menu điều hướng" aria-label="Mở menu điều hướng" onClick={onMenuClick}><Menu size={20} /></button>
    <div className="catalog-search" role="search">
      {searching ? <LoaderCircle size={18} aria-hidden="true" className="animate-spin" /> : <Search size={18} aria-hidden="true" />}
      <input ref={input} type="search" aria-label="Tìm bài hát, nghệ sĩ hoặc tâm trạng" placeholder="Tìm bài hát, nghệ sĩ, tâm trạng…" value={searchQuery}
        onChange={event => setSearchQuery(event.target.value)} />
      {searchQuery && <button type="button" title="Xóa từ khóa tìm kiếm" aria-label="Xóa từ khóa tìm kiếm"
        onClick={() => { setSearchQuery(''); input.current?.focus(); }}><X size={16} /></button>}
    </div>
    <div className="header-utilities">
      <div className="header-wide-actions">
        {actions.map(({ label, Icon, run, active, disabled }) => <button type="button" className="header-action" key={Icon.displayName} aria-label={label}
          title={label} aria-pressed={active} disabled={disabled} onClick={run}><Icon size={18} /></button>)}
        <ThemeSwitcher />
      </div>
      <span className="header-compact-actions">
        <Popover label="Tùy chọn nghe nhạc và giao diện" className="header-action" trigger={<Ellipsis size={20} />}>
          {close => <div className="header-menu-group">
            {actions.map(({ label, Icon, run, active, disabled }) => <button type="button" key={Icon.displayName} aria-pressed={active} disabled={disabled}
              onClick={() => { close(); run(); }}><Icon size={16} />{label}</button>)}
            <p>Giao diện</p><ThemeChoices close={close} />
          </div>}
        </Popover>
      </span>
      {user ? <Popover label="Tài khoản của tôi" className="header-action account-action" trigger={<User size={18} />}>
        {close => <div className="header-menu-group account-menu">
          <div><strong>{user.fullName}</strong><span>{user.email}</span><span>{user.role === 'ADMIN' ? 'ADMIN · ' : ''}{user.planTier}</span></div>
          <Link href="/profile" onClick={close}><User size={16} />Hồ sơ & Lịch sử</Link>
          {user.role === 'ADMIN' && (
            <Link href="/admin" onClick={close}><Shield size={16} />Bảng điều khiển Admin</Link>
          )}
          <AccountActions key={user.id} onError={setDataError} />
          <button type="button" onClick={() => { close(); void logout(); }}><LogOut size={16} />Đăng xuất</button>
        </div>}
      </Popover> : <button type="button" className="login-action" title="Đăng nhập" aria-label="Đăng nhập" onClick={() => openAuthModal('login')}>
        <LogIn size={17} /><span>Đăng nhập</span>
      </button>}
    </div>
  </header>;
}

function AccountActions({ onError }: { onError: (message: string) => void }) {
  const [history, setHistory] = useState<Awaited<ReturnType<typeof fetchListeningHistory>>>(null);
  const [busy, setBusy] = useState(false);
  async function viewHistory(cursor?: string) {
    setBusy(true);
    const result = await fetchListeningHistory(cursor);
    setBusy(false);
    if (!result) { onError('Không tải được lịch sử nghe.'); return; }
    setHistory(previous => cursor && previous ? { ...result, items: [...previous.items, ...result.items] } : result);
  }
  async function checkout() {
    setBusy(true);
    const result = await createVipCheckout();
    setBusy(false);
    if (!result.ok) { onError(result.error); return; }
    const url = new URL(result.data.paymentUrl);
    if (url.protocol !== 'https:') { onError('Địa chỉ thanh toán không hợp lệ.'); return; }
    window.location.assign(url.href);
  }
  return <>
    <button type="button" disabled={busy} onClick={() => void viewHistory()}>Lịch sử nghe</button>
    {history && (history.items.length ? <ul>{history.items.map(item => <li key={item.id}>{item.song.title}</li>)}</ul>
      : <p>Chưa có lượt nghe đủ điều kiện.</p>)}
    {history?.nextCursor && <button type="button" disabled={busy} onClick={() => void viewHistory(history.nextCursor ?? undefined)}>Xem thêm</button>}
    <button type="button" disabled={busy} onClick={() => void checkout()}>Nâng cấp VIP qua VNPay</button>
  </>;
}
