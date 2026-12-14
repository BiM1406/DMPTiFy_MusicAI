'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  CircleAlert,
  Crown,
  History,
  KeyRound,
  Receipt,
  Shield,
  User,
} from 'lucide-react';
import {
  changePasswordApi,
  createVipCheckout,
  fetchBillingHistoryApi,
  fetchListeningHistory,
  updateUserProfileApi,
  uploadUserAvatarApi,
  type BillingTransactionDto,
} from '../../lib/api-client';
import { useAuthStore } from '../../store/useAuthStore';
import { useOpenAuth } from '../../components/auth/useOpenAuth';

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const acceptSession = useAuthStore((s) => s.acceptSession);
  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);
  const openAuth = useOpenAuth();

  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const fullName = fullNameDraft ?? user?.fullName ?? '';
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [listeningHistory, setListeningHistory] = useState<
    Array<{ id: string; songId: string; qualifiedAt: string; song: { title: string; artist: string } }>
  >([]);
  const [billingHistory, setBillingHistory] = useState<BillingTransactionDto[]>([]);
  const [upgradingVip, setUpgradingVip] = useState(false);

  useEffect(() => {
    void hydrateAuth();
  }, [hydrateAuth]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void fetchListeningHistory().then((res) => {
      if (active && res) setListeningHistory(res.items);
    });
    void fetchBillingHistoryApi().then((res) => {
      if (active && res.ok) setBillingHistory(res.data);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (!fullName.trim()) {
      setProfileMsg({ type: 'err', text: 'Họ tên không được để trống.' });
      return;
    }
    setSavingProfile(true);
    const res = await updateUserProfileApi({ fullName: fullName.trim() });
    setSavingProfile(false);
    if (!res.ok) {
      setProfileMsg({ type: 'err', text: res.error });
      return;
    }
    acceptSession(res.data);
    setFullNameDraft(res.data.fullName);
    setProfileMsg({ type: 'ok', text: 'Đã cập nhật thông tin hồ sơ thành công.' });
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileMsg(null);
    if (file.size > 1_500_000) {
      setProfileMsg({ type: 'err', text: 'Ảnh đại diện tối đa 1.5MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataBase64 = typeof reader.result === 'string' ? reader.result : '';
      if (!dataBase64) return;
      setSavingProfile(true);
      const res = await uploadUserAvatarApi({ fileName: file.name, dataBase64 });
      setSavingProfile(false);
      if (!res.ok) {
        setProfileMsg({ type: 'err', text: res.error });
        return;
      }
      acceptSession(res.data);
      setProfileMsg({ type: 'ok', text: 'Đã cập nhật ảnh đại diện mới.' });
    };
    reader.readAsDataURL(file);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword.length < 8) {
      setPasswordMsg({ type: 'err', text: 'Mật khẩu mới tối thiểu 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'err', text: 'Mật khẩu xác nhận chưa trùng khớp.' });
      return;
    }
    setSavingPassword(true);
    const res = await changePasswordApi({ currentPassword, newPassword });
    setSavingPassword(false);
    if (!res.ok) {
      setPasswordMsg({ type: 'err', text: res.error });
      return;
    }
    acceptSession(res.data.user);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordMsg({ type: 'ok', text: 'Đổi mật khẩu thành công. Các phiên đăng nhập cũ đã được thu hồi.' });
  };

  const handleUpgradeVip = async () => {
    setUpgradingVip(true);
    const result = await createVipCheckout();
    setUpgradingVip(false);
    if (!result.ok) {
      setProfileMsg({ type: 'err', text: result.error });
      return;
    }
    window.location.assign(result.data.paymentUrl);
  };

  return (
    <div className="min-h-dvh w-full overflow-y-auto bg-surface-canvas px-4 py-6 text-slate-900 dark:text-white sm:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-4 py-2 text-sm font-semibold hover:bg-surface-card-hover"
          >
            <ArrowLeft size={16} />
            <span>Quay lại DMPTiFy</span>
          </Link>
          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Shield size={16} />
              <span>Mở Admin Portal</span>
            </Link>
          )}
        </div>

        <header className="glass-card rounded-2xl border border-border-hairline bg-surface-card p-6">
          <h1 className="text-2xl font-bold tracking-tight">Hồ sơ cá nhân & Tài khoản</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Quản lý thông tin tài khoản, đổi mật khẩu, lịch sử nghe nhạc và hóa đơn thanh toán VIP.
          </p>
        </header>

        {!user ? (
          <div className="glass-card flex flex-col items-center gap-4 rounded-2xl border border-border-hairline bg-surface-card p-10 text-center">
            <User size={40} className="text-emerald-500" />
            <h2 className="text-lg font-semibold">Bạn chưa đăng nhập</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Vui lòng đăng nhập để xem và chỉnh sửa hồ sơ cá nhân của bạn.
            </p>
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="min-h-11 rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Đăng nhập ngay
            </button>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Profile Info & Avatar */}
            <section className="glass-card flex flex-col gap-5 rounded-2xl border border-border-hairline bg-surface-card p-6">
              <div className="flex items-center gap-4">
                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border-hairline bg-surface-raised">
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={user.avatarUrl} alt={user.fullName} className="h-full w-full object-cover" />
                  ) : (
                    <User size={32} className="text-slate-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-lg font-bold">{user.fullName}</h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        user.planTier === 'VIP'
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-slate-500/20 text-slate-400'
                      }`}
                    >
                      <Crown size={12} />
                      {user.planTier}
                    </span>
                    {user.role === 'ADMIN' && (
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-400">
                        ADMIN
                      </span>
                    )}
                  </div>
                  <p className="truncate text-sm text-slate-600 dark:text-slate-400">{user.email}</p>
                  {user.vipExpiresAt && (
                    <p className="mt-0.5 text-xs text-amber-500">
                      VIP hiệu lực đến: {new Date(user.vipExpiresAt).toLocaleDateString('vi-VN')}
                    </p>
                  )}
                </div>
              </div>

              <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-full border border-border-hairline bg-surface-raised px-4 py-2 text-xs font-semibold hover:bg-surface-card-hover">
                <Camera size={15} />
                <span>Tải ảnh đại diện mới (PNG/JPG/WebP)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={handleAvatarFile}
                />
              </label>

              <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Họ và tên hiển thị
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullNameDraft(e.target.value)}
                    className="min-h-11 rounded-xl border border-border-hairline bg-surface-raised px-3.5 text-sm outline-none focus:border-emerald-500"
                  />
                </label>

                {profileMsg && (
                  <p
                    role="status"
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      profileMsg.type === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {profileMsg.type === 'ok' ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}
                    {profileMsg.text}
                  </p>
                )}

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="min-h-11 rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                  <button
                    type="button"
                    disabled={upgradingVip}
                    onClick={() => void handleUpgradeVip()}
                    className="min-h-11 rounded-full border border-amber-500/40 bg-amber-500/10 px-5 py-2 text-sm font-semibold text-amber-400 hover:bg-amber-500/20 disabled:opacity-50"
                  >
                    {upgradingVip ? 'Đang tạo liên kết VNPay...' : 'Gia hạn / Nâng cấp VIP (VNPay)'}
                  </button>
                </div>
              </form>
            </section>

            {/* Change Password */}
            <section className="glass-card flex flex-col gap-4 rounded-2xl border border-border-hairline bg-surface-card p-6">
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-emerald-500" />
                <h2 className="text-lg font-bold">Đổi mật khẩu & Bảo mật phiên</h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Thay đổi mật khẩu sẽ tự động thu hồi toàn bộ Refresh Token ở các thiết bị khác.
              </p>

              <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Mật khẩu hiện tại
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Bỏ trống nếu tài khoản chỉ đăng nhập Google"
                    className="min-h-11 rounded-xl border border-border-hairline bg-surface-raised px-3.5 text-sm outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Mật khẩu mới
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="min-h-11 rounded-xl border border-border-hairline bg-surface-raised px-3.5 text-sm outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Xác nhận mật khẩu mới
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="min-h-11 rounded-xl border border-border-hairline bg-surface-raised px-3.5 text-sm outline-none focus:border-emerald-500"
                  />
                </label>

                {passwordMsg && (
                  <p
                    role="status"
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      passwordMsg.type === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {passwordMsg.type === 'ok' ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}
                    {passwordMsg.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="mt-1 min-h-11 w-fit rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-50"
                >
                  {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </button>
              </form>
            </section>

            {/* Listening History */}
            <section className="glass-card flex flex-col gap-4 rounded-2xl border border-border-hairline bg-surface-card p-6">
              <div className="flex items-center gap-2">
                <History size={18} className="text-emerald-500" />
                <h2 className="text-lg font-bold">Lịch sử nghe nhạc gần đây</h2>
              </div>
              {listeningHistory.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Chưa có phiên nghe nhạc đủ điều kiện được ghi nhận.
                </p>
              ) : (
                <ul className="divide-y divide-border-hairline">
                  {listeningHistory.slice(0, 10).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{item.song.title}</p>
                        <p className="truncate text-xs text-slate-600 dark:text-slate-400">{item.song.artist}</p>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {item.qualifiedAt ? new Date(item.qualifiedAt).toLocaleString('vi-VN') : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Billing History */}
            <section className="glass-card flex flex-col gap-4 rounded-2xl border border-border-hairline bg-surface-card p-6">
              <div className="flex items-center gap-2">
                <Receipt size={18} className="text-amber-500" />
                <h2 className="text-lg font-bold">Lịch sử giao dịch thanh toán</h2>
              </div>
              {billingHistory.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Bạn chưa có giao dịch nâng cấp VIP nào.
                </p>
              ) : (
                <ul className="divide-y divide-border-hairline">
                  {billingHistory.map((tx) => (
                    <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold">{tx.txnRef}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {new Date(tx.createdAt).toLocaleString('vi-VN')}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{tx.amountVnd.toLocaleString('vi-VN')}đ</p>
                        <span
                          className={`text-xs font-bold ${
                            tx.status === 'PAID'
                              ? 'text-emerald-400'
                              : tx.status === 'FAILED'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
