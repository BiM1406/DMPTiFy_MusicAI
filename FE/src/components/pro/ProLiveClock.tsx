'use client';

import React, { useEffect, useState } from 'react';
import { useProUiStore } from '../../store/useProUiStore';

const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

function formatClockParts(timestampMs: number) {
  const date = new Date(timestampMs);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const weekday = WEEKDAYS_VI[date.getDay()];
  const day = date.getDate();
  const month = date.getMonth() + 1;

  return {
    hoursMinutes: `${hours}:${minutes}`,
    seconds,
    dateLine: `${weekday}, ${day} tháng ${month}`,
    iso: date.toISOString(),
  };
}

/**
 * Floating translucent digital clock for Pro Stage with 1s updates while stage is open.
 */
export const ProLiveClock: React.FC = () => {
  const showClock = useProUiStore((s) => s.showClock);
  const isProStageOpen = useProUiStore((s) => s.isProStageOpen);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (!isProStageOpen || !showClock) return;

    const syncTimer = window.setTimeout(() => {
      setNowMs(Date.now());
    }, 0);

    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearTimeout(syncTimer);
      window.clearInterval(interval);
    };
  }, [isProStageOpen, showClock]);

  if (!showClock) return null;

  const parts = nowMs !== null ? formatClockParts(nowMs) : null;

  return (
    <div
      aria-label="Đồng hồ hiện tại"
      className="pro-glass inline-flex flex-col gap-1 px-4 py-3 text-white select-none"
    >
      <time dateTime={parts?.iso} className="flex flex-col gap-0.5">
        <span className="flex items-baseline gap-1.5 tabular-nums leading-none">
          <span className="text-3xl sm:text-4xl font-medium text-white drop-shadow-sm">
            {parts ? parts.hoursMinutes : '--:--'}
          </span>
          <span className="text-sm font-normal text-white/65">
            {parts ? `:${parts.seconds}` : ':--'}
          </span>
        </span>
        <span className="text-xs font-normal text-white/75 drop-shadow-sm">
          {parts ? parts.dateLine : '\u00A0'}
        </span>
      </time>
    </div>
  );
};
