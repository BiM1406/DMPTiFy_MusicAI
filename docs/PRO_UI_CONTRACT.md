# Pro UI — Shared Contract (binding for all swarm workers)

Source plan: `docs/PRO_UI_PLAN.md` (read sections 3–7). This file fixes the interfaces so workers can build in parallel.
If you need a contract change, ask its owner on the board — never edit another worker's file.

## Global rules
- Frontend only (`FE/`). Do NOT touch `BE/`. Do NOT git commit/push. Do NOT start dev servers on port 3000/3001.
- Next.js app router, React 19, Tailwind v4, Zustand, lucide-react icons. All new components: `'use client'`, named exports, **no props** (read stores directly) unless stated.
- UI copy in Vietnamese, sentence case, no emoji icons, no exclamation marks.
- Motion: animate only `transform` / `opacity` (and CSS custom property color transitions). No `transition: all`, no animating width/height/top/left/box-shadow. Respect `prefers-reduced-motion` and `lowPowerMode` → fall back to soft fade.
- Accessibility: buttons have `aria-label`, min 44px hit targets in dock, focus-visible ring already global.
- VIP check: `useAuthStore(s => s.user?.planTier === 'VIP')`.

## Owner map (one owner per file)
| Owner | Files |
| --- | --- |
| foundation | `FE/src/store/useProUiStore.ts`, `FE/src/lib/color-extractor.ts`, `FE/src/hooks/useSongAccentColor.ts`, `FE/src/hooks/useSongLyrics.ts`, `FE/src/components/player/KaraokeLyricsModal.tsx`, `FE/src/app/tokens.css`, `FE/src/app/globals.css`, `FE/src/store/useAudioStore.ts`, `FE/src/lib/api-client.ts` |
| stage | `FE/src/components/player/BottomPlayer.tsx`, `FE/src/components/pro/ProStageOverlay.tsx`, `FE/src/components/pro/ProEdgeLight.tsx` |
| widgets | `FE/src/components/pro/ProLiveClock.tsx`, `ProGlassCoverCard.tsx`, `ProContinueRail.tsx`, `ProRisingLyrics.tsx` (all in `FE/src/components/pro/`) |
| controls | `FE/src/components/pro/ProGlassDock.tsx`, `ProCustomizerPopover.tsx`, `ProUpgradeModal.tsx`, `FE/src/components/layout/TopNav.tsx`, `FE/src/app/page.tsx` |
| verifier | `FE/tests/pro-ui.test.mjs` (+ read-only review of everything) |

## 1. `FE/src/store/useProUiStore.ts` (foundation)
```ts
export type ProTransitionStyle = 'cinematic-dissolve' | 'cover-flow-3d' | 'soft-fade';
export type ProLayerKey = 'showMvBackground' | 'showEdgeLight' | 'showLyrics' | 'showClock' | 'showContinueRail' | 'showCoverCard';
export interface ProUiState {
  isProStageOpen: boolean;
  isProPreviewMode: boolean;      // free users may preview
  isUpgradeModalOpen: boolean;
  isCustomizerOpen: boolean;
  transitionStyle: ProTransitionStyle;          // default 'cinematic-dissolve'
  showMvBackground: boolean; showEdgeLight: boolean; showLyrics: boolean;
  showClock: boolean; showContinueRail: boolean; showCoverCard: boolean; // all default true
  lowPowerMode: boolean;                        // default false
  mvBlur: number;        // 0–20, default 4
  mvDim: number;         // 20–75, default 45 (percent darkness of scrim)
  edgeIntensity: number; // 0–100, default 75
  openProStage(): void; closeProStage(): void; toggleProStage(): void;
  requestProStage(isVip: boolean): void; // VIP or preview → open stage; else open upgrade modal
  startPreview(): void;                  // sets isProPreviewMode=true, closes modal, opens stage
  openUpgradeModal(): void; closeUpgradeModal(): void;
  setCustomizerOpen(open: boolean): void; toggleCustomizer(): void;
  setTransitionStyle(style: ProTransitionStyle): void;
  toggleLayer(key: ProLayerKey): void;
  setLowPowerMode(v: boolean): void;
  setMvBlur(v: number): void; setMvDim(v: number): void; setEdgeIntensity(v: number): void; // clamp to ranges
  hydrateFromStorage(): void; // SSR-safe; persists settings (not open/modal flags) under localStorage key 'dmptify-pro-ui'
}
export const useProUiStore: UseBoundStore<StoreApi<ProUiState>>;
export function getEffectiveTransitionStyle(style: ProTransitionStyle, lowPower: boolean, reducedMotion: boolean): ProTransitionStyle; // → 'soft-fade' when lowPower||reducedMotion
```

## 2. `useAudioStore.ts` additions (foundation)
```ts
activeDeck: 'A' | 'B';                 // default 'A'
setActiveDeck(deck: 'A' | 'B'): void;
transitionDirection: 'next' | 'prev' | 'jump'; // set 'next' in nextSong, 'prev' in prevSong, 'jump' in playSong
```
Existing `isCrossfading` (true during the 2-phase handshake) stays the transition clock.

## 3. Color (foundation)
```ts
// FE/src/lib/color-extractor.ts
export const MOOD_ACCENT_COLORS: Record<MoodType, string>; // chill #34d399, sad #60a5fa, energetic #fb923c, focus #2dd4bf, acoustic #fbbf24
export function getMoodAccent(mood: MoodType | undefined): string;
export function extractSongAccent(song: Pick<Song,'id'|'coverUrl'|'mood'>): Promise<string>; // hex, cached by id, CORS-safe fallback to mood
// FE/src/hooks/useSongAccentColor.ts
export function useSongAccentColor(song: Song | null): string; // returns mood color immediately, then extracted color
```

## 4. Lyrics (foundation)
```ts
// FE/src/hooks/useSongLyrics.ts
export function useSongLyrics(song: Song | null, enabled: boolean): {
  lines: LyricLine[]; plainLines: string[]; isSynced: boolean;
  status: 'idle' | 'loading' | 'ready' | 'error';
  activeIndex: number;            // computed from useAudioStore currentTime + offset; -1 if none
  offset: number; adjustOffset(delta: number): void; resetOffset(): void; retry(): void;
};
```
`KaraokeLyricsModal.tsx` must be refactored to use it with identical behavior.

## 5. Tokens & CSS (foundation, in tokens.css / globals.css)
CSS custom properties (defaults on `:root`): `--pro-edge-color` (#34d399), `--pro-edge-opacity` (0.75), `--pro-beat-duration` (0.8s), `--pro-mv-blur` (4px), `--pro-mv-dim` (0.45), `--pro-glass-bg`, `--pro-glass-border`, `--pro-transition-ms` (700ms).
Register `--pro-edge-color` via `@property` (syntax `<color>`) so it can transition.
Utility classes:
- `.pro-glass` — translucent glass panel (bg `--pro-glass-bg`, 1px border `--pro-glass-border`, backdrop-filter blur, radius 20px).
- `.pro-edge-pulse` — keyframes `pro-edge-pulse` (opacity/scale) using `animation-duration: var(--pro-beat-duration)`; `.pro-edge-paused` sets `animation-play-state: paused`.
- Enter animations (one-shot, `var(--pro-transition-ms)`): `.pro-enter-next`, `.pro-enter-prev`, `.pro-enter-jump`, `.pro-enter-fade`, `.pro-rise-in` (translateY+opacity), and stagger helpers `.pro-stagger-1/2/3` (animation-delay 0/60/120ms).
- Under `[data-pro-transition="soft-fade"]` or `prefers-reduced-motion`, all `.pro-enter-*` collapse to `.pro-enter-fade`.

## 6. API (foundation)
```ts
// FE/src/lib/api-client.ts
export interface VnpayPaymentUrlResult { paymentUrl: string; txnRef: string; amountVnd: number; provider: 'vnpay' | 'sandbox'; }
export function createVnpayPaymentUrl(amountVnd?: number): Promise<ApiMutationResult<VnpayPaymentUrlResult>>; // POST /v1/payments/vnpay/create-url {amountVnd}
```

## 7. Stage composition (stage owns overlay; others export these)
`ProStageOverlay` is always mounted (registers shortcuts P / Esc / F / L even when closed) and renders nothing visible when `isProStageOpen` is false. When open it renders, in order:
- L1 fallback artwork (z-56), L2 scrim (z-57, opacity `--pro-mv-dim`), `<ProEdgeLight/>` (z-60),
- L4 (z-65): `<ProLiveClock/>`, `<ProContinueRail/>`, `<ProGlassCoverCard/>`, `<ProRisingLyrics/>` — each self-hides by its toggle,
- L5 (z-70): `<ProGlassDock/>` (dock renders `<ProCustomizerPopover/>` itself when `isCustomizerOpen`).
Overlay root sets `data-pro-transition={effectiveStyle}` and the `--pro-*` CSS variables (accent color via `useSongAccentColor`, `--pro-beat-duration = 60/bpm s`, blur/dim/edge from store).
Widgets get transition timing from: `useAudioStore` `currentSong.id` (key for re-mount enter animation), `transitionDirection` (`next`→`.pro-enter-next`, `prev`→`.pro-enter-prev`, `jump`→`.pro-enter-jump`), `isCrossfading` (phase-1 fade-out: apply opacity ~0.35 + slight translate while true).
L0 MV backdrop lives in `BottomPlayer.tsx` (stage): deck host must be rendered **outside the `[data-player]` footer** (permanent `createPortal` to `document.body` — the footer has backdrop-filter which breaks `position:fixed`) and must **never be remounted/moved after first mount**; only classes change. Standard mode: 160x90, opacity 0.01, z -1. Pro + showMvBackground + !lowPowerMode + youtube video: `fixed inset-0 z-[55]` cover-cropped 16:9, active deck opacity 1 / standby 0 with 700ms opacity transition, blur from store.
`ProUpgradeModal` is mounted in `page.tsx` next to the overlay.
