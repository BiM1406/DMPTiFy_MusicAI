'use client';

import { create } from 'zustand';
import {
  fetchProPreferences,
  getStoredAccessToken,
  saveProPreferences,
} from '../lib/api-client';

export type ProTransitionStyle = 'cinematic-dissolve' | 'cover-flow-3d' | 'soft-fade';
export type ProLayerKey =
  | 'showMvBackground'
  | 'showEdgeLight'
  | 'showLyrics'
  | 'showClock'
  | 'showContinueRail'
  | 'showCoverCard';

const PRO_UI_STORAGE_KEY = 'dmptify-pro-ui';

const VALID_TRANSITION_STYLES = new Set<ProTransitionStyle>([
  'cinematic-dissolve',
  'cover-flow-3d',
  'soft-fade',
]);

const VALID_LAYER_KEYS = new Set<ProLayerKey>([
  'showMvBackground',
  'showEdgeLight',
  'showLyrics',
  'showClock',
  'showContinueRail',
  'showCoverCard',
]);

interface PersistedProSettings {
  transitionStyle: ProTransitionStyle;
  showMvBackground: boolean;
  showEdgeLight: boolean;
  showLyrics: boolean;
  showClock: boolean;
  showContinueRail: boolean;
  showCoverCard: boolean;
  lowPowerMode: boolean;
  mvBlur: number;
  mvDim: number;
  edgeIntensity: number;
}

const DEFAULT_SETTINGS: PersistedProSettings = {
  transitionStyle: 'cinematic-dissolve',
  showMvBackground: true,
  showEdgeLight: true,
  showLyrics: true,
  showClock: true,
  showContinueRail: true,
  showCoverCard: true,
  lowPowerMode: false,
  mvBlur: 4,
  mvDim: 45,
  edgeIntensity: 75,
};

export interface ProUiState extends PersistedProSettings {
  isProStageOpen: boolean;
  isUpgradeModalOpen: boolean;
  isCustomizerOpen: boolean;
  openProStage(): void;
  closeProStage(): void;
  toggleProStage(): void;
  requestProStage(isVip: boolean): void;
  resetAccess(): void;
  openUpgradeModal(): void;
  closeUpgradeModal(): void;
  setCustomizerOpen(open: boolean): void;
  toggleCustomizer(): void;
  setTransitionStyle(style: ProTransitionStyle): void;
  toggleLayer(key: ProLayerKey): void;
  setLowPowerMode(v: boolean): void;
  setMvBlur(v: number): void;
  setMvDim(v: number): void;
  setEdgeIntensity(v: number): void;
  hydrateFromStorage(): void;
  hydrateFromBackend(signal?: AbortSignal): Promise<void>;
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      return localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  return null;
}

function pickPersistedSettings(state: ProUiState): PersistedProSettings {
  return {
    transitionStyle: state.transitionStyle,
    showMvBackground: state.showMvBackground,
    showEdgeLight: state.showEdgeLight,
    showLyrics: state.showLyrics,
    showClock: state.showClock,
    showContinueRail: state.showContinueRail,
    showCoverCard: state.showCoverCard,
    lowPowerMode: state.lowPowerMode,
    mvBlur: state.mvBlur,
    mvDim: state.mvDim,
    edgeIntensity: state.edgeIntensity,
  };
}

function saveSettingsToStorage(state: ProUiState): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(
      PRO_UI_STORAGE_KEY,
      JSON.stringify(pickPersistedSettings(state)),
    );
  } catch {
    // Ignore quota or serialization errors.
  }
}

let preferenceSyncTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleBackendPreferenceSync(getState: () => ProUiState): void {
  if (!getStoredAccessToken() || typeof setTimeout !== 'function') {
    return;
  }
  if (preferenceSyncTimer) {
    clearTimeout(preferenceSyncTimer);
  }
  preferenceSyncTimer = setTimeout(() => {
    preferenceSyncTimer = null;
    if (!getStoredAccessToken()) {
      return;
    }
    void saveProPreferences(pickPersistedSettings(getState())).catch(
      () => undefined,
    );
  }, 400);
}

export function getEffectiveTransitionStyle(
  style: ProTransitionStyle,
  lowPower: boolean,
  reducedMotion: boolean,
): ProTransitionStyle {
  if (lowPower || reducedMotion) {
    return 'soft-fade';
  }
  return style;
}

export const useProUiStore = create<ProUiState>((set, get) => ({
  isProStageOpen: false,
  isUpgradeModalOpen: false,
  isCustomizerOpen: false,
  ...DEFAULT_SETTINGS,

  openProStage: () =>
    set({
      isProStageOpen: true,
      isUpgradeModalOpen: false,
    }),

  closeProStage: () =>
    set({
      isProStageOpen: false,
      isCustomizerOpen: false,
    }),

  toggleProStage: () =>
    set((state) =>
      state.isProStageOpen
        ? { isProStageOpen: false, isCustomizerOpen: false }
        : { isProStageOpen: true, isUpgradeModalOpen: false },
    ),

  requestProStage: (isVip: boolean) =>
    set(() => {
      if (isVip) {
        return { isProStageOpen: true, isUpgradeModalOpen: false };
      }
      return {
        isProStageOpen: false,
        isCustomizerOpen: false,
        isUpgradeModalOpen: true,
      };
    }),

  resetAccess: () =>
    set({
      isProStageOpen: false,
      isCustomizerOpen: false,
      isUpgradeModalOpen: false,
    }),

  openUpgradeModal: () => set({ isUpgradeModalOpen: true }),

  closeUpgradeModal: () => set({ isUpgradeModalOpen: false }),

  setCustomizerOpen: (open: boolean) => set({ isCustomizerOpen: Boolean(open) }),

  toggleCustomizer: () =>
    set((state) => ({ isCustomizerOpen: !state.isCustomizerOpen })),

  setTransitionStyle: (style: ProTransitionStyle) => {
    if (!VALID_TRANSITION_STYLES.has(style)) {
      return;
    }
    set({ transitionStyle: style });
    saveSettingsToStorage(get());
    scheduleBackendPreferenceSync(get);
  },

  toggleLayer: (key: ProLayerKey) => {
    if (!VALID_LAYER_KEYS.has(key)) {
      return;
    }
    set((state) => ({ [key]: !state[key] }));
    saveSettingsToStorage(get());
    scheduleBackendPreferenceSync(get);
  },

  setLowPowerMode: (v: boolean) => {
    set({ lowPowerMode: Boolean(v) });
    saveSettingsToStorage(get());
    scheduleBackendPreferenceSync(get);
  },

  setMvBlur: (v: number) => {
    set((state) => ({ mvBlur: clampNumber(v, 0, 20, state.mvBlur) }));
    saveSettingsToStorage(get());
    scheduleBackendPreferenceSync(get);
  },

  setMvDim: (v: number) => {
    set((state) => ({ mvDim: clampNumber(v, 20, 75, state.mvDim) }));
    saveSettingsToStorage(get());
    scheduleBackendPreferenceSync(get);
  },

  setEdgeIntensity: (v: number) => {
    set((state) => ({
      edgeIntensity: clampNumber(v, 0, 100, state.edgeIntensity),
    }));
    saveSettingsToStorage(get());
    scheduleBackendPreferenceSync(get);
  },

  hydrateFromStorage: () => {
    const storage = getStorage();
    if (!storage) {
      return;
    }
    try {
      const raw = storage.getItem(PRO_UI_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return;
      }

      set((state) => ({
        transitionStyle:
          typeof parsed.transitionStyle === 'string' &&
          VALID_TRANSITION_STYLES.has(parsed.transitionStyle as ProTransitionStyle)
            ? (parsed.transitionStyle as ProTransitionStyle)
            : state.transitionStyle,
        showMvBackground:
          typeof parsed.showMvBackground === 'boolean'
            ? parsed.showMvBackground
            : state.showMvBackground,
        showEdgeLight:
          typeof parsed.showEdgeLight === 'boolean'
            ? parsed.showEdgeLight
            : state.showEdgeLight,
        showLyrics:
          typeof parsed.showLyrics === 'boolean'
            ? parsed.showLyrics
            : state.showLyrics,
        showClock:
          typeof parsed.showClock === 'boolean'
            ? parsed.showClock
            : state.showClock,
        showContinueRail:
          typeof parsed.showContinueRail === 'boolean'
            ? parsed.showContinueRail
            : state.showContinueRail,
        showCoverCard:
          typeof parsed.showCoverCard === 'boolean'
            ? parsed.showCoverCard
            : state.showCoverCard,
        lowPowerMode:
          typeof parsed.lowPowerMode === 'boolean'
            ? parsed.lowPowerMode
            : state.lowPowerMode,
        mvBlur: clampNumber(parsed.mvBlur, 0, 20, state.mvBlur),
        mvDim: clampNumber(parsed.mvDim, 20, 75, state.mvDim),
        edgeIntensity: clampNumber(
          parsed.edgeIntensity,
          0,
          100,
          state.edgeIntensity,
        ),
      }));
    } catch {
      // Ignore malformed stored JSON.
    }
  },

  hydrateFromBackend: async (signal) => {
    if (!getStoredAccessToken()) {
      return;
    }
    const res = await fetchProPreferences(signal);
    if (!res.ok) {
      return;
    }
    const remote = res.data;
    set((state) => ({
      transitionStyle: VALID_TRANSITION_STYLES.has(remote.transitionStyle)
        ? remote.transitionStyle
        : state.transitionStyle,
      showMvBackground:
        typeof remote.showMvBackground === 'boolean'
          ? remote.showMvBackground
          : state.showMvBackground,
      showEdgeLight:
        typeof remote.showEdgeLight === 'boolean'
          ? remote.showEdgeLight
          : state.showEdgeLight,
      showLyrics:
        typeof remote.showLyrics === 'boolean'
          ? remote.showLyrics
          : state.showLyrics,
      showClock:
        typeof remote.showClock === 'boolean'
          ? remote.showClock
          : state.showClock,
      showContinueRail:
        typeof remote.showContinueRail === 'boolean'
          ? remote.showContinueRail
          : state.showContinueRail,
      showCoverCard:
        typeof remote.showCoverCard === 'boolean'
          ? remote.showCoverCard
          : state.showCoverCard,
      lowPowerMode:
        typeof remote.lowPowerMode === 'boolean'
          ? remote.lowPowerMode
          : state.lowPowerMode,
      mvBlur: clampNumber(remote.mvBlur, 0, 20, state.mvBlur),
      mvDim: clampNumber(remote.mvDim, 20, 75, state.mvDim),
      edgeIntensity: clampNumber(
        remote.edgeIntensity,
        0,
        100,
        state.edgeIntensity,
      ),
    }));
    saveSettingsToStorage(get());
  },
}));
