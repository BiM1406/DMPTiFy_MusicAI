'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  CircleAlert,
  Crown,
  Disc3,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import {
  createAdminSongApi,
  deleteAdminSongApi,
  fetchAdminOverviewApi,
  fetchAdminPaymentsApi,
  fetchAdminSongsApi,
  fetchAdminUsersApi,
  updateAdminSongApi,
  updateAdminUserApi,
  type AdminOverviewDto,
  type AdminUserDto,
  type BillingTransactionDto,
} from '../../lib/api-client';
import { useAuthStore } from '../../store/useAuthStore';
import { useOpenAuth } from '../../components/auth/useOpenAuth';
import type { Song } from '../../types/music';

type AdminTab = 'overview' | 'songs' | 'users' | 'payments';

const MOOD_OPTIONS = ['chill', 'energy', 'focus', 'melancholic', 'romance'];

function formatCurrencyVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('vi-VN');
}

export default function AdminPortalPage() {
  const user = useAuthStore((s) => s.user);
  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);
  const openAuth = useOpenAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewDto | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [payments, setPayments] = useState<BillingTransactionDto[]>([]);

  // Song filters & create form
  const [songQuery, setSongQuery] = useState('');
  const [songMoodFilter, setSongMoodFilter] = useState('');
  const [songVipOnlyFilter, setSongVipOnlyFilter] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newAlbum, setNewAlbum] = useState('Single');
  const [newDuration, setNewDuration] = useState('210');
  const [newAudioUrl, setNewAudioUrl] = useState('');
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [newMood, setNewMood] = useState('chill');
  const [newBpm, setNewBpm] = useState('110');
  const [newIsVipOnly, setNewIsVipOnly] = useState(false);
  const [creatingSong, setCreatingSong] = useState(false);

  // User filters
  const [userQuery, setUserQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userPlanFilter, setUserPlanFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');

  // Payment filter
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');

  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    void hydrateAuth();
  }, [hydrateAuth]);

  const loadAllAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    const [overviewRes, songsRes, usersRes, paymentsRes] = await Promise.all([
      fetchAdminOverviewApi(),
      fetchAdminSongsApi({
        q: songQuery || undefined,
        mood: songMoodFilter || undefined,
        vipOnly: songVipOnlyFilter || undefined,
      }),
      fetchAdminUsersApi({
        q: userQuery || undefined,
        role: userRoleFilter || undefined,
        planTier: userPlanFilter || undefined,
        status: userStatusFilter || undefined,
      }),
      fetchAdminPaymentsApi(paymentStatusFilter || undefined),
    ]);

    if (overviewRes.ok) setOverview(overviewRes.data);
    if (songsRes.ok) setSongs(songsRes.data);
    if (usersRes.ok) setUsers(usersRes.data);
    if (paymentsRes.ok) setPayments(paymentsRes.data);

    const firstError =
      (!overviewRes.ok && overviewRes.error) ||
      (!songsRes.ok && songsRes.error) ||
      (!usersRes.ok && usersRes.error) ||
      (!paymentsRes.ok && paymentsRes.error);
    if (firstError) {
      setBanner({ type: 'err', text: firstError });
    }
    setLoading(false);
  }, [
    isAdmin,
    songQuery,
    songMoodFilter,
    songVipOnlyFilter,
    userQuery,
    userRoleFilter,
    userPlanFilter,
    userStatusFilter,
    paymentStatusFilter,
  ]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void Promise.all([
      fetchAdminOverviewApi(),
      fetchAdminSongsApi({
        q: songQuery || undefined,
        mood: songMoodFilter || undefined,
        vipOnly: songVipOnlyFilter || undefined,
      }),
      fetchAdminUsersApi({
        q: userQuery || undefined,
        role: userRoleFilter || undefined,
        planTier: userPlanFilter || undefined,
        status: userStatusFilter || undefined,
      }),
      fetchAdminPaymentsApi(paymentStatusFilter || undefined),
    ]).then(([overviewRes, songsRes, usersRes, paymentsRes]) => {
      if (!active) return;
      if (overviewRes.ok) setOverview(overviewRes.data);
      if (songsRes.ok) setSongs(songsRes.data);
      if (usersRes.ok) setUsers(usersRes.data);
      if (paymentsRes.ok) setPayments(paymentsRes.data);
    });
    return () => {
      active = false;
    };
  }, [
    isAdmin,
    songQuery,
    songMoodFilter,
    songVipOnlyFilter,
    userQuery,
    userRoleFilter,
    userPlanFilter,
    userStatusFilter,
    paymentStatusFilter,
  ]);

  const maxMoodPlays = useMemo(() => {
    if (!overview?.moodDistribution.length) return 1;
    return Math.max(1, ...overview.moodDistribution.map((item) => item.plays || item.count));
  }, [overview]);

  const handleCreateSong = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!newTitle.trim() || !newArtist.trim() || !newAudioUrl.trim()) {
      setBanner({ type: 'err', text: 'Vui lòng nhập Tên bài hát, Nghệ sĩ và URL nguồn phát.' });
      return;
    }
    setCreatingSong(true);
    const res = await createAdminSongApi({
      title: newTitle.trim(),
      artist: newArtist.trim(),
      album: newAlbum.trim() || 'Single',
      duration: Number(newDuration) || 180,
      audioUrl: newAudioUrl.trim(),
      coverUrl: newCoverUrl.trim() || undefined,
      mood: newMood,
      bpm: Number(newBpm) || 110,
      isVipOnly: newIsVipOnly,
    });
    setCreatingSong(false);
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error });
      return;
    }
    setNewTitle('');
    setNewArtist('');
    setNewAudioUrl('');
    setNewCoverUrl('');
    setNewIsVipOnly(false);
    setBanner({ type: 'ok', text: `Đã thêm bài hát "${res.data.title}" vào thư viện.` });
    await loadAllAdminData();
  };

  const handleToggleSongVip = async (song: Song) => {
    setBanner(null);
    const nextVip = !song.isVipOnly;
    const res = await updateAdminSongApi(song.id, { isVipOnly: nextVip });
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error });
      return;
    }
    setSongs((prev) => prev.map((item) => (item.id === song.id ? { ...item, isVipOnly: nextVip } : item)));
    setBanner({
      type: 'ok',
      text: `Đã cập nhật "${song.title}" sang chế độ ${nextVip ? 'VIP Only' : 'Miễn phí'}.`,
    });
  };

  const handleDeleteSong = async (song: Song) => {
    setBanner(null);
    const res = await deleteAdminSongApi(song.id);
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error });
      return;
    }
    setSongs((prev) => prev.filter((item) => item.id !== song.id));
    setBanner({ type: 'ok', text: `Đã xóa bài hát "${song.title}".` });
    void fetchAdminOverviewApi().then((overviewRes) => {
      if (overviewRes.ok) setOverview(overviewRes.data);
    });
  };

  const handleUpdateUser = async (
    target: AdminUserDto,
    payload: {
      role?: 'USER' | 'ADMIN';
      planTier?: 'FREE' | 'VIP';
      status?: 'ACTIVE' | 'SUSPENDED';
      vipDays?: number;
    },
  ) => {
    setBanner(null);
    const res = await updateAdminUserApi(target.id, payload);
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error });
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === target.id ? res.data : u)));
    setBanner({ type: 'ok', text: `Đã cập nhật tài khoản ${target.email}.` });
    void fetchAdminOverviewApi().then((overviewRes) => {
      if (overviewRes.ok) setOverview(overviewRes.data);
    });
  };

  return (
    <div className="min-h-dvh w-full overflow-y-auto bg-surface-canvas px-4 py-6 text-slate-900 dark:text-white sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-4 py-2 text-sm font-semibold hover:bg-surface-card-hover"
            >
              <ArrowLeft size={16} />
              <span>Quay lại DMPTiFy</span>
            </Link>
            <Link
              href="/profile"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-4 py-2 text-sm font-semibold hover:bg-surface-card-hover"
            >
              <span>Hồ sơ cá nhân</span>
            </Link>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={loading}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-4 py-2 text-sm font-semibold hover:bg-surface-card-hover disabled:opacity-60"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              <span>Làm mới dữ liệu</span>
            </button>
          )}
        </div>

        <header className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-500">
                <Shield size={24} />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">DMPTiFy Admin Portal</h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Quản trị thống kê KPI, kho bài hát, phân quyền người dùng và lịch sử giao dịch VNPay.
                </p>
              </div>
            </div>
            {isAdmin && (
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-500">
                <Shield size={14} />
                <span>{user.email}</span>
              </div>
            )}
          </div>
        </header>

        {!user ? (
          <div className="glass-card flex flex-col items-center gap-4 rounded-2xl border border-border-hairline bg-surface-card p-10 text-center">
            <Shield size={40} className="text-emerald-500" />
            <h2 className="text-lg font-semibold">Yêu cầu đăng nhập Quản trị viên</h2>
            <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
              Vui lòng đăng nhập bằng tài khoản có quyền ADMIN để truy cập bảng điều khiển quản trị.
            </p>
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="min-h-11 rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Đăng nhập ngay
            </button>
          </div>
        ) : !isAdmin ? (
          <div className="glass-card flex flex-col items-center gap-4 rounded-2xl border border-rose-500/30 bg-surface-card p-10 text-center">
            <CircleAlert size={40} className="text-rose-500" />
            <h2 className="text-lg font-semibold">403 · Không đủ quyền truy cập</h2>
            <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
              Tài khoản <span className="font-semibold">{user.email}</span> đang ở quyền{' '}
              <span className="font-semibold">{user.role}</span>. Chỉ tài khoản ADMIN mới được phép truy cập Admin
              Portal.
            </p>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Về trang nghe nhạc
            </Link>
          </div>
        ) : (
          <>
            {banner && (
              <div
                role="status"
                className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
                  banner.type === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                }`}
              >
                {banner.type === 'ok' ? <CheckCircle2 size={16} /> : <CircleAlert size={16} />}
                <span>{banner.text}</span>
              </div>
            )}

            <nav aria-label="Tab quản trị" className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'overview', label: 'Tổng quan KPI', icon: BarChart3 },
                  { id: 'songs', label: `Kho bài hát (${songs.length})`, icon: Disc3 },
                  { id: 'users', label: `Người dùng (${users.length})`, icon: Users },
                  { id: 'payments', label: `Thanh toán (${payments.length})`, icon: Receipt },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                      selected
                        ? 'border-emerald-500/40 bg-emerald-500 text-slate-950'
                        : 'border-border-hairline bg-surface-card text-slate-700 hover:bg-surface-card-hover dark:text-slate-200'
                    }`}
                  >
                    <Icon size={16} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {activeTab === 'overview' && (
              <section className="flex flex-col gap-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: 'Tổng người dùng',
                      value: overview?.stats.totalUsers ?? 0,
                      sub: `${overview?.stats.vipUsers ?? 0} VIP · ${overview?.stats.suspendedUsers ?? 0} bị khóa`,
                    },
                    {
                      label: 'Kho bài hát',
                      value: overview?.stats.totalSongs ?? 0,
                      sub: `${overview?.stats.vipSongs ?? 0} bài VIP Only · ${overview?.stats.totalPlaylists ?? 0} playlist`,
                    },
                    {
                      label: 'Tổng lượt phát',
                      value: (overview?.stats.totalPlays ?? 0).toLocaleString('vi-VN'),
                      sub: 'Tính trên toàn hệ thống',
                    },
                    {
                      label: 'Doanh thu VIP',
                      value: formatCurrencyVnd(overview?.stats.totalRevenueVnd ?? 0),
                      sub: `${overview?.stats.paidTransactions ?? 0} giao dịch thành công`,
                    },
                  ].map((card) => (
                    <div
                      key={card.label}
                      className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-5"
                    >
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {card.label}
                      </p>
                      <p className="mt-2 text-2xl font-bold">{card.value}</p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6">
                    <h2 className="text-base font-bold">Top bài hát nhiều lượt nghe nhất</h2>
                    <div className="mt-4 divide-y divide-border-hairline">
                      {(overview?.topSongs ?? []).map((item, idx) => (
                        <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-6 text-center text-sm font-bold text-slate-400">#{idx + 1}</span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">{item.title}</p>
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {item.artist} · {item.mood}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {item.isVipOnly && (
                              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                                VIP
                              </span>
                            )}
                            <span className="text-xs font-semibold tabular-nums text-emerald-500">
                              {item.playCount.toLocaleString('vi-VN')} lượt
                            </span>
                          </div>
                        </div>
                      ))}
                      {(!overview || overview.topSongs.length === 0) && (
                        <p className="py-4 text-sm text-slate-500">Chưa có dữ liệu bài hát.</p>
                      )}
                    </div>
                  </div>

                  <div className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6">
                    <h2 className="text-base font-bold">Phân bố theo Mood</h2>
                    <div className="mt-4 flex flex-col gap-3">
                      {(overview?.moodDistribution ?? []).map((item) => {
                        const pct = Math.round(((item.plays || item.count) / maxMoodPlays) * 100);
                        return (
                          <div key={item.mood} className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span className="capitalize">{item.mood}</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {item.count} bài · {item.plays.toLocaleString('vi-VN')} lượt
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${Math.max(8, pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                      {(!overview || overview.moodDistribution.length === 0) && (
                        <p className="py-4 text-sm text-slate-500">Chưa có dữ liệu phân bố mood.</p>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'songs' && (
              <section className="flex flex-col gap-6">
                <form
                  onSubmit={handleCreateSong}
                  className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6"
                >
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <Plus size={18} className="text-emerald-500" />
                    <span>Thêm bài hát mới</span>
                  </h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Tên bài hát *"
                      aria-label="Tên bài hát mới"
                      className="min-h-11 rounded-xl border border-border-hairline bg-transparent px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={newArtist}
                      onChange={(e) => setNewArtist(e.target.value)}
                      placeholder="Nghệ sĩ *"
                      aria-label="Nghệ sĩ mới"
                      className="min-h-11 rounded-xl border border-border-hairline bg-transparent px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={newAudioUrl}
                      onChange={(e) => setNewAudioUrl(e.target.value)}
                      placeholder="URL nguồn phát / YouTube ID *"
                      aria-label="URL nguồn phát mới"
                      className="min-h-11 rounded-xl border border-border-hairline bg-transparent px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={newCoverUrl}
                      onChange={(e) => setNewCoverUrl(e.target.value)}
                      placeholder="URL ảnh bìa (tùy chọn)"
                      aria-label="URL ảnh bìa mới"
                      className="min-h-11 rounded-xl border border-border-hairline bg-transparent px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={newAlbum}
                      onChange={(e) => setNewAlbum(e.target.value)}
                      placeholder="Album"
                      aria-label="Album"
                      className="min-h-11 rounded-xl border border-border-hairline bg-transparent px-3 text-sm"
                    />
                    <select
                      value={newMood}
                      onChange={(e) => setNewMood(e.target.value)}
                      aria-label="Mood bài hát mới"
                      className="min-h-11 rounded-xl border border-border-hairline bg-surface-card px-3 text-sm"
                    >
                      {MOOD_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          Mood: {m}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        value={newDuration}
                        onChange={(e) => setNewDuration(e.target.value)}
                        placeholder="Giây"
                        aria-label="Thời lượng giây"
                        className="min-h-11 w-1/2 rounded-xl border border-border-hairline bg-transparent px-3 text-sm"
                      />
                      <input
                        type="number"
                        min={40}
                        max={220}
                        value={newBpm}
                        onChange={(e) => setNewBpm(e.target.value)}
                        placeholder="BPM"
                        aria-label="BPM"
                        className="min-h-11 w-1/2 rounded-xl border border-border-hairline bg-transparent px-3 text-sm"
                      />
                    </div>
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border-hairline px-3 text-sm">
                      <input
                        type="checkbox"
                        checked={newIsVipOnly}
                        onChange={(e) => setNewIsVipOnly(e.target.checked)}
                      />
                      <span>Chỉ dành cho VIP</span>
                    </label>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingSong}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                    >
                      <Plus size={16} />
                      <span>{creatingSong ? 'Đang thêm...' : 'Thêm bài hát'}</span>
                    </button>
                  </div>
                </form>

                <div className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-bold">Danh sách bài hát</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search
                          size={15}
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="search"
                          value={songQuery}
                          onChange={(e) => setSongQuery(e.target.value)}
                          placeholder="Tìm tên, nghệ sĩ..."
                          aria-label="Tìm bài hát"
                          className="min-h-11 rounded-full border border-border-hairline bg-transparent pl-9 pr-4 text-sm"
                        />
                      </div>
                      <select
                        value={songMoodFilter}
                        onChange={(e) => setSongMoodFilter(e.target.value)}
                        aria-label="Lọc mood"
                        className="min-h-11 rounded-full border border-border-hairline bg-surface-card px-3 text-sm"
                      >
                        <option value="">Tất cả mood</option>
                        {MOOD_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border-hairline px-3 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={songVipOnlyFilter}
                          onChange={(e) => setSongVipOnlyFilter(e.target.checked)}
                        />
                        <span>Chỉ VIP Only</span>
                      </label>
                    </div>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-border-hairline text-xs uppercase text-slate-500">
                        <tr>
                          <th className="py-3 pr-4">Bài hát</th>
                          <th className="py-3 pr-4">Mood</th>
                          <th className="py-3 pr-4">Lượt nghe</th>
                          <th className="py-3 pr-4">Quyền</th>
                          <th className="py-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hairline">
                        {songs.map((song) => (
                          <tr key={song.id}>
                            <td className="py-3 pr-4">
                              <p className="font-semibold">{song.title}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {song.artist} · {song.album}
                              </p>
                            </td>
                            <td className="py-3 pr-4 capitalize">{song.mood}</td>
                            <td className="py-3 pr-4 tabular-nums">{(song.playCount ?? 0).toLocaleString('vi-VN')}</td>
                            <td className="py-3 pr-4">
                              <button
                                type="button"
                                onClick={() => void handleToggleSongVip(song)}
                                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                                  song.isVipOnly
                                    ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                                    : 'bg-slate-500/15 text-slate-400 hover:bg-slate-500/25'
                                }`}
                              >
                                <Crown size={12} />
                                <span>{song.isVipOnly ? 'VIP Only' : 'Free'}</span>
                              </button>
                            </td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDeleteSong(song)}
                                aria-label={`Xóa bài hát ${song.title}`}
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-rose-500/30 text-rose-400 hover:bg-rose-500/15"
                              >
                                <Trash2 size={15} />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {songs.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-500">
                              Không tìm thấy bài hát phù hợp.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'users' && (
              <section className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold">Danh sách người dùng</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="search"
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      placeholder="Tìm email hoặc họ tên..."
                      aria-label="Tìm người dùng"
                      className="min-h-11 rounded-full border border-border-hairline bg-transparent px-4 text-sm"
                    />
                    <select
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value)}
                      aria-label="Lọc vai trò"
                      className="min-h-11 rounded-full border border-border-hairline bg-surface-card px-3 text-sm"
                    >
                      <option value="">Tất cả Role</option>
                      <option value="USER">USER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                    <select
                      value={userPlanFilter}
                      onChange={(e) => setUserPlanFilter(e.target.value)}
                      aria-label="Lọc gói"
                      className="min-h-11 rounded-full border border-border-hairline bg-surface-card px-3 text-sm"
                    >
                      <option value="">Tất cả Gói</option>
                      <option value="FREE">FREE</option>
                      <option value="VIP">VIP</option>
                    </select>
                    <select
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value)}
                      aria-label="Lọc trạng thái"
                      className="min-h-11 rounded-full border border-border-hairline bg-surface-card px-3 text-sm"
                    >
                      <option value="">Tất cả Trạng thái</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                    </select>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-hairline text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-3 pr-4">Tài khoản</th>
                        <th className="py-3 pr-4">Vai trò</th>
                        <th className="py-3 pr-4">Gói cước</th>
                        <th className="py-3 pr-4">Trạng thái</th>
                        <th className="py-3 text-right">Hành động nhanh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline">
                      {users.map((target) => (
                        <tr key={target.id}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold">{target.fullName}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{target.email}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateUser(target, {
                                  role: target.role === 'ADMIN' ? 'USER' : 'ADMIN',
                                })
                              }
                              className={`min-h-11 rounded-full px-3 py-1 text-xs font-bold ${
                                target.role === 'ADMIN'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'bg-slate-500/15 text-slate-400'
                              }`}
                            >
                              {target.role}
                            </button>
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateUser(target, {
                                  planTier: target.planTier === 'VIP' ? 'FREE' : 'VIP',
                                  vipDays: target.planTier === 'VIP' ? undefined : 30,
                                })
                              }
                              className={`inline-flex min-h-11 items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                                target.planTier === 'VIP'
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-slate-500/15 text-slate-400'
                              }`}
                            >
                              <Crown size={12} />
                              <span>{target.planTier}</span>
                            </button>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                                target.status === 'ACTIVE'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-rose-500/15 text-rose-400'
                              }`}
                            >
                              {target.status}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateUser(target, {
                                  status: target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                                })
                              }
                              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                                target.status === 'ACTIVE'
                                  ? 'border-rose-500/30 text-rose-400 hover:bg-rose-500/15'
                                  : 'border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/15'
                              }`}
                            >
                              {target.status === 'ACTIVE' ? <UserX size={14} /> : <UserCheck size={14} />}
                              <span>{target.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                      {users.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            Không có tài khoản nào khớp bộ lọc.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {activeTab === 'payments' && (
              <section className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold">Lịch sử giao dịch VNPay</h2>
                  <select
                    value={paymentStatusFilter}
                    onChange={(e) => setPaymentStatusFilter(e.target.value)}
                    aria-label="Lọc trạng thái thanh toán"
                    className="min-h-11 rounded-full border border-border-hairline bg-surface-card px-3 text-sm"
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="PAID">PAID</option>
                    <option value="PENDING">PENDING</option>
                    <option value="FAILED">FAILED</option>
                  </select>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-hairline text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-3 pr-4">Mã giao dịch</th>
                        <th className="py-3 pr-4">Người dùng</th>
                        <th className="py-3 pr-4">Số tiền</th>
                        <th className="py-3 pr-4">Trạng thái</th>
                        <th className="py-3">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline">
                      {payments.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 pr-4 font-mono text-xs">{tx.txnRef}</td>
                          <td className="py-3 pr-4">
                            <p className="font-medium">{tx.userFullName ?? tx.userId}</p>
                            {tx.userEmail && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">{tx.userEmail}</p>
                            )}
                          </td>
                          <td className="py-3 pr-4 font-semibold tabular-nums">
                            {formatCurrencyVnd(tx.amountVnd)}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                                tx.status === 'PAID'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : tx.status === 'PENDING'
                                    ? 'bg-amber-500/15 text-amber-400'
                                    : 'bg-rose-500/15 text-rose-400'
                              }`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td className="py-3 text-xs text-slate-500 dark:text-slate-400">
                            {formatDateTime(tx.paidAt ?? tx.createdAt)}
                          </td>
                        </tr>
                      ))}
                      {payments.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            Chưa có giao dịch thanh toán nào.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
