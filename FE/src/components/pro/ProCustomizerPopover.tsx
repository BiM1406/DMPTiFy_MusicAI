'use client';

import React, { useEffect, useRef, type CSSProperties } from 'react';
import {
  Clock,
  Disc3,
  ListMusic,
  Mic2,
  MonitorPlay,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  useProUiStore,
  type ProLayerKey,
  type ProTransitionStyle,
} from '../../store/useProUiStore';

interface LayerOption {
  key: ProLayerKey;
  label: string;
  Icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
  }>;
}

const LAYER_OPTIONS: ReadonlyArray<LayerOption> = [
  { key: 'showMvBackground', label: 'Nền MV trực tiếp', Icon: MonitorPlay },
  { key: 'showEdgeLight', label: 'Ánh sáng viền', Icon: Sparkles },
  { key: 'showLyrics', label: 'Lời bài hát nổi', Icon: Mic2 },
  { key: 'showClock', label: 'Đồng hồ', Icon: Clock },
  { key: 'showContinueRail', label: 'Danh sách tiếp theo', Icon: ListMusic },
  { key: 'showCoverCard', label: 'Thẻ bìa đĩa', Icon: Disc3 },
];

const TRANSITION_OPTIONS: ReadonlyArray<{
  id: ProTransitionStyle;
  label: string;
}> = [
  { id: 'cinematic-dissolve', label: 'Điện ảnh mượt' },
  { id: 'cover-flow-3d', label: 'Cover Flow 3D' },
  { id: 'soft-fade', label: 'Tối giản' },
];

function SliderField({
  id,
  label,
  value,
  unit,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  const span = max - min;
  const percent = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-normal text-white/85">
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-white/75">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--range-progress': `${percent}%` } as CSSProperties}
        className="player-range w-full cursor-pointer accent-white"
      />
    </div>
  );
}

export const ProCustomizerPopover: React.FC = () => {
  const isCustomizerOpen = useProUiStore((s) => s.isCustomizerOpen);
  const setCustomizerOpen = useProUiStore((s) => s.setCustomizerOpen);
  const showMvBackground = useProUiStore((s) => s.showMvBackground);
  const showEdgeLight = useProUiStore((s) => s.showEdgeLight);
  const showLyrics = useProUiStore((s) => s.showLyrics);
  const showClock = useProUiStore((s) => s.showClock);
  const showContinueRail = useProUiStore((s) => s.showContinueRail);
  const showCoverCard = useProUiStore((s) => s.showCoverCard);
  const transitionStyle = useProUiStore((s) => s.transitionStyle);
  const lowPowerMode = useProUiStore((s) => s.lowPowerMode);
  const mvBlur = useProUiStore((s) => s.mvBlur);
  const mvDim = useProUiStore((s) => s.mvDim);
  const edgeIntensity = useProUiStore((s) => s.edgeIntensity);
  const toggleLayer = useProUiStore((s) => s.toggleLayer);
  const setTransitionStyle = useProUiStore((s) => s.setTransitionStyle);
  const setLowPowerMode = useProUiStore((s) => s.setLowPowerMode);
  const setMvBlur = useProUiStore((s) => s.setMvBlur);
  const setMvDim = useProUiStore((s) => s.setMvDim);
  const setEdgeIntensity = useProUiStore((s) => s.setEdgeIntensity);

  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isCustomizerOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        popoverRef.current?.contains(target) ||
        target?.closest('[data-pro-customizer-trigger]')
      ) {
        return;
      }
      setCustomizerOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setCustomizerOpen(false);
      const trigger = document.querySelector<HTMLElement>(
        '[data-pro-customizer-trigger]',
      );
      trigger?.focus({ preventScroll: true });
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isCustomizerOpen, setCustomizerOpen]);

  if (!isCustomizerOpen) {
    return null;
  }

  const layerState: Record<ProLayerKey, boolean> = {
    showMvBackground,
    showEdgeLight,
    showLyrics,
    showClock,
    showContinueRail,
    showCoverCard,
  };

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby="pro-customizer-title"
      className="pro-glass absolute bottom-full right-0 z-[75] mb-3 w-[min(calc(100vw-1.5rem),26rem)] max-h-[calc(100dvh-9rem)] overflow-y-auto spotify-scroll bg-black/85 p-4 text-white"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h2
            id="pro-customizer-title"
            className="text-sm font-medium text-white"
          >
            Tùy chỉnh sân khấu Pro
          </h2>
          <p className="mt-0.5 text-xs text-white/65">
            Bật tắt lớp hiển thị và chỉnh độ mượt nền MV
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCustomizerOpen(false)}
          aria-label="Đóng bảng tùy chỉnh"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 active:scale-[0.98]"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      {/* 6 lớp hiển thị độc lập */}
      <div className="mt-3 flex flex-col gap-1.5">
        <p className="text-xs font-medium text-white/70">Lớp hiển thị</p>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {LAYER_OPTIONS.map(({ key, label, Icon }) => {
            const enabled = layerState[key];
            return (
              <button
                key={key}
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => toggleLayer(key)}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 active:scale-[0.98] ${
                  enabled
                    ? 'border-white/30 bg-white/15 text-white'
                    : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    size={16}
                    strokeWidth={1.6}
                    className={enabled ? 'shrink-0 text-white' : 'shrink-0 text-white/55'}
                  />
                  <span className="truncate font-normal">{label}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-white/20 transition-colors ${
                    enabled ? 'bg-white/35' : 'bg-white/10'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150 motion-reduce:transition-none ${
                      enabled ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 phong cách chuyển bài */}
      <div className="mt-4 flex flex-col gap-2">
        <p className="text-xs font-medium text-white/70">
          Phong cách chuyển bài
        </p>
        <div
          role="group"
          aria-label="Chọn phong cách chuyển bài"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1"
        >
          {TRANSITION_OPTIONS.map((style) => {
            const active = transitionStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTransitionStyle(style.id)}
                className={`min-h-11 rounded-lg px-2 py-1.5 text-center text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 active:scale-[0.98] ${
                  active
                    ? 'bg-white text-black'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                {style.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 thanh trượt tinh chỉnh */}
      <div className="mt-4 flex flex-col gap-1 border-t border-white/10 pt-3">
        <SliderField
          id="pro-mv-blur"
          label="Độ mờ nền MV"
          value={mvBlur}
          unit="px"
          min={0}
          max={20}
          onChange={setMvBlur}
        />
        <SliderField
          id="pro-mv-dim"
          label="Độ tối nền"
          value={mvDim}
          unit="%"
          min={20}
          max={75}
          onChange={setMvDim}
        />
        <SliderField
          id="pro-edge-intensity"
          label="Cường độ ánh sáng viền"
          value={edgeIntensity}
          unit="%"
          min={0}
          max={100}
          onChange={setEdgeIntensity}
        />
      </div>

      {/* Chế độ tiết kiệm pin */}
      <div className="mt-2 flex flex-col gap-1.5 border-t border-white/10 pt-3">
        <button
          type="button"
          role="switch"
          aria-checked={lowPowerMode}
          aria-describedby="pro-low-power-desc"
          onClick={() => setLowPowerMode(!lowPowerMode)}
          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 active:scale-[0.98] ${
            lowPowerMode
              ? 'border-white/35 bg-white/15 text-white'
              : 'border-white/10 bg-white/5 text-white/85 hover:bg-white/10'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2 whitespace-nowrap">
            <Zap
              size={16}
              strokeWidth={1.6}
              className={lowPowerMode ? 'shrink-0 text-white' : 'shrink-0 text-white/60'}
            />
            <span className="text-xs font-medium text-white">
              Chế độ tiết kiệm pin
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-white/20 transition-colors ${
              lowPowerMode ? 'bg-white/35' : 'bg-white/10'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150 motion-reduce:transition-none ${
                lowPowerMode ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
        <p id="pro-low-power-desc" className="px-1 text-xs text-white/65">
          Tắt nền MV, tắt ánh sáng viền và dùng chuyển cảnh tối giản
        </p>
      </div>
    </div>
  );
};
