import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const feRoot = path.resolve(import.meta.dirname, '..');

function createModuleLoader(globals = {}) {
  const cache = new Map();
  function load(file) {
    file = path.isAbsolute(file) ? file : path.resolve(feRoot, file);
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    cache.set(file, exports);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText;
    vm.runInNewContext(code, {
      URLSearchParams,
      AbortController,
      setTimeout,
      clearTimeout,
      ...globals,
      exports,
      require: (id) => {
        if (!id.startsWith('.')) return nodeRequire(id);
        const resolved = path.resolve(path.dirname(file), id);
        return load(fs.existsSync(resolved) ? resolved : `${resolved}.ts`);
      },
    });
    return exports;
  }
  return load;
}

function loadTsModule(entry, globals = {}) {
  return createModuleLoader(globals)(entry);
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    storage: {
      getItem: (key) => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => map.set(key, String(value)),
      removeItem: (key) => map.delete(key),
      clear: () => map.clear(),
    },
  };
}

test('useProUiStore defaults, clamping, layer toggles, access flow, and effective transition style', () => {
  const { useProUiStore, getEffectiveTransitionStyle } = loadTsModule(
    'src/store/useProUiStore.ts',
  );

  const initial = useProUiStore.getState();
  assert.equal(initial.isProStageOpen, false);
  assert.equal(initial.isUpgradeModalOpen, false);
  assert.equal(initial.isCustomizerOpen, false);
  assert.equal(initial.transitionStyle, 'cinematic-dissolve');
  assert.equal(initial.showMvBackground, true);
  assert.equal(initial.showEdgeLight, true);
  assert.equal(initial.showLyrics, true);
  assert.equal(initial.showClock, true);
  assert.equal(initial.showContinueRail, true);
  assert.equal(initial.showCoverCard, true);
  assert.equal(initial.lowPowerMode, false);
  assert.equal(initial.mvBlur, 4);
  assert.equal(initial.mvDim, 45);
  assert.equal(initial.edgeIntensity, 75);

  // Slider clamping and non-finite guards
  initial.setMvBlur(-5);
  assert.equal(useProUiStore.getState().mvBlur, 0);
  initial.setMvBlur(42);
  assert.equal(useProUiStore.getState().mvBlur, 20);
  initial.setMvBlur(11);
  initial.setMvBlur(Number.NaN);
  assert.equal(useProUiStore.getState().mvBlur, 11);

  initial.setMvDim(5);
  assert.equal(useProUiStore.getState().mvDim, 20);
  initial.setMvDim(99);
  assert.equal(useProUiStore.getState().mvDim, 75);
  initial.setMvDim(55);
  initial.setMvDim(Number.POSITIVE_INFINITY);
  assert.equal(useProUiStore.getState().mvDim, 55);

  initial.setEdgeIntensity(-10);
  assert.equal(useProUiStore.getState().edgeIntensity, 0);
  initial.setEdgeIntensity(180);
  assert.equal(useProUiStore.getState().edgeIntensity, 100);
  initial.setEdgeIntensity(62);
  initial.setEdgeIntensity(Number.NaN);
  assert.equal(useProUiStore.getState().edgeIntensity, 62);

  // Layer toggles
  const layerKeys = [
    'showMvBackground',
    'showEdgeLight',
    'showLyrics',
    'showClock',
    'showContinueRail',
    'showCoverCard',
  ];
  for (const key of layerKeys) {
    assert.equal(useProUiStore.getState()[key], true);
    useProUiStore.getState().toggleLayer(key);
    assert.equal(useProUiStore.getState()[key], false);
    useProUiStore.getState().toggleLayer(key);
    assert.equal(useProUiStore.getState()[key], true);
  }

  // Free / unauthenticated user -> strictly blocked from Pro Stage, opens upgrade modal
  useProUiStore.getState().requestProStage(false);
  assert.equal(useProUiStore.getState().isUpgradeModalOpen, true);
  assert.equal(useProUiStore.getState().isProStageOpen, false);

  // Even if flags were opened previously, requestProStage(false) forces them closed
  useProUiStore.setState({
    isProStageOpen: true,
    isCustomizerOpen: true,
    isUpgradeModalOpen: false,
  });
  useProUiStore.getState().requestProStage(false);
  assert.equal(useProUiStore.getState().isProStageOpen, false);
  assert.equal(useProUiStore.getState().isCustomizerOpen, false);
  assert.equal(useProUiStore.getState().isUpgradeModalOpen, true);

  // resetAccess closes every Pro UI overlay cleanly
  useProUiStore.setState({
    isProStageOpen: true,
    isCustomizerOpen: true,
    isUpgradeModalOpen: true,
  });
  useProUiStore.getState().resetAccess();
  assert.equal(useProUiStore.getState().isProStageOpen, false);
  assert.equal(useProUiStore.getState().isCustomizerOpen, false);
  assert.equal(useProUiStore.getState().isUpgradeModalOpen, false);

  // VIP user -> opens stage directly
  useProUiStore.setState({
    isProStageOpen: false,
    isUpgradeModalOpen: true,
  });
  useProUiStore.getState().requestProStage(true);
  assert.equal(useProUiStore.getState().isProStageOpen, true);
  assert.equal(useProUiStore.getState().isUpgradeModalOpen, false);

  // Toggle stage & customizer
  useProUiStore.getState().toggleProStage();
  assert.equal(useProUiStore.getState().isProStageOpen, false);
  useProUiStore.getState().toggleProStage();
  assert.equal(useProUiStore.getState().isProStageOpen, true);
  useProUiStore.getState().toggleCustomizer();
  assert.equal(useProUiStore.getState().isCustomizerOpen, true);

  // Transition style & effective style fallback
  useProUiStore.getState().setTransitionStyle('cover-flow-3d');
  assert.equal(useProUiStore.getState().transitionStyle, 'cover-flow-3d');
  useProUiStore.getState().setTransitionStyle('invalid-style');
  assert.equal(useProUiStore.getState().transitionStyle, 'cover-flow-3d');

  assert.equal(
    getEffectiveTransitionStyle('cover-flow-3d', false, false),
    'cover-flow-3d',
  );
  assert.equal(
    getEffectiveTransitionStyle('cover-flow-3d', true, false),
    'soft-fade',
  );
  assert.equal(
    getEffectiveTransitionStyle('cinematic-dissolve', false, true),
    'soft-fade',
  );
  assert.equal(
    getEffectiveTransitionStyle('cinematic-dissolve', true, true),
    'soft-fade',
  );
});

test('useProUiStore localStorage persistence, hydration clamping, and SSR safety', () => {
  // SSR-safe without window or localStorage
  const ssr = loadTsModule('src/store/useProUiStore.ts');
  assert.doesNotThrow(() => ssr.useProUiStore.getState().hydrateFromStorage());
  assert.doesNotThrow(() => ssr.useProUiStore.getState().setMvBlur(10));

  // Persist settings under 'dmptify-pro-ui' without open/modal flags
  const mem1 = createMemoryStorage();
  const writer = loadTsModule('src/store/useProUiStore.ts', {
    window: { localStorage: mem1.storage },
    localStorage: mem1.storage,
  });
  writer.useProUiStore.getState().openProStage();
  writer.useProUiStore.getState().setTransitionStyle('cover-flow-3d');
  writer.useProUiStore.getState().toggleLayer('showClock');
  writer.useProUiStore.getState().setLowPowerMode(true);
  writer.useProUiStore.getState().setMvBlur(15);
  writer.useProUiStore.getState().setMvDim(70);
  writer.useProUiStore.getState().setEdgeIntensity(35);

  const rawSaved = mem1.map.get('dmptify-pro-ui');
  assert.ok(rawSaved);
  const saved = JSON.parse(rawSaved);
  assert.equal(saved.transitionStyle, 'cover-flow-3d');
  assert.equal(saved.showClock, false);
  assert.equal(saved.lowPowerMode, true);
  assert.equal(saved.mvBlur, 15);
  assert.equal(saved.mvDim, 70);
  assert.equal(saved.edgeIntensity, 35);
  assert.equal('isProStageOpen' in saved, false);
  assert.equal('isUpgradeModalOpen' in saved, false);
  assert.equal('isCustomizerOpen' in saved, false);

  // Hydrate out-of-range & invalid entries safely
  const mem2 = createMemoryStorage({
    'dmptify-pro-ui': JSON.stringify({
      transitionStyle: 'soft-fade',
      showLyrics: false,
      mvBlur: 99,
      mvDim: 5,
      edgeIntensity: -10,
      isProStageOpen: true,
    }),
  });
  const reader = loadTsModule('src/store/useProUiStore.ts', {
    window: { localStorage: mem2.storage },
    localStorage: mem2.storage,
  });
  reader.useProUiStore.getState().hydrateFromStorage();
  const hydrated = reader.useProUiStore.getState();
  assert.equal(hydrated.transitionStyle, 'soft-fade');
  assert.equal(hydrated.showLyrics, false);
  assert.equal(hydrated.mvBlur, 20);
  assert.equal(hydrated.mvDim, 20);
  assert.equal(hydrated.edgeIntensity, 0);
  assert.equal(hydrated.isProStageOpen, false);

  // Malformed JSON does not throw
  const mem3 = createMemoryStorage({ 'dmptify-pro-ui': '{bad-json' });
  const badReader = loadTsModule('src/store/useProUiStore.ts', {
    window: { localStorage: mem3.storage },
    localStorage: mem3.storage,
  });
  assert.doesNotThrow(() =>
    badReader.useProUiStore.getState().hydrateFromStorage(),
  );
  assert.equal(badReader.useProUiStore.getState().mvBlur, 4);
});

test('color-extractor handles mood palette, non-DOM/CORS fallbacks, pixel extraction, and caching', async () => {
  const noDom = loadTsModule('src/lib/color-extractor.ts');
  assert.deepEqual(
    { ...noDom.MOOD_ACCENT_COLORS },
    {
      chill: '#34d399',
      sad: '#60a5fa',
      energetic: '#fb923c',
      focus: '#2dd4bf',
      acoustic: '#fbbf24',
    },
  );
  assert.equal(noDom.getMoodAccent('chill'), '#34d399');
  assert.equal(noDom.getMoodAccent('sad'), '#60a5fa');
  assert.equal(noDom.getMoodAccent('energetic'), '#fb923c');
  assert.equal(noDom.getMoodAccent('focus'), '#2dd4bf');
  assert.equal(noDom.getMoodAccent('acoustic'), '#fbbf24');
  assert.equal(noDom.getMoodAccent(undefined), '#34d399');

  const noDomAccent = await noDom.extractSongAccent({
    id: 'song-nodom',
    coverUrl: 'https://example.com/cover.jpg',
    mood: 'energetic',
  });
  assert.equal(noDomAccent, '#fb923c');

  // CORS taint SecurityError + onerror + valid Canvas extraction + caching
  let imageCalls = 0;
  let shouldThrowSecurityError = false;
  let shouldErrorImage = false;
  const pixelBuffer = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < pixelBuffer.length; i += 4) {
    pixelBuffer[i] = 240;
    pixelBuffer[i + 1] = 80;
    pixelBuffer[i + 2] = 40;
    pixelBuffer[i + 3] = 255;
  }

  class MockImage {
    constructor() {
      imageCalls += 1;
      this.crossOrigin = '';
      this.onload = null;
      this.onerror = null;
    }
    set src(_value) {
      queueMicrotask(() => {
        if (shouldErrorImage) {
          this.onerror?.();
        } else {
          this.onload?.();
        }
      });
    }
  }

  const mockDocument = {
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      return {
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: () => undefined,
          getImageData: () => {
            if (shouldThrowSecurityError) {
              const err = new Error('Tainted canvas');
              err.name = 'SecurityError';
              throw err;
            }
            return { data: pixelBuffer };
          },
        }),
      };
    },
  };

  const domExtractor = loadTsModule('src/lib/color-extractor.ts', {
    document: mockDocument,
    Image: MockImage,
    queueMicrotask,
  });

  // CORS SecurityError falls back to mood
  shouldThrowSecurityError = true;
  const corsColor = await domExtractor.extractSongAccent({
    id: 'song-cors',
    coverUrl: 'https://cdn.example.com/cors.jpg',
    mood: 'sad',
  });
  assert.equal(corsColor, '#60a5fa');

  // Image error falls back to mood
  shouldThrowSecurityError = false;
  shouldErrorImage = true;
  const errColor = await domExtractor.extractSongAccent({
    id: 'song-err',
    coverUrl: 'https://cdn.example.com/missing.jpg',
    mood: 'acoustic',
  });
  assert.equal(errColor, '#fbbf24');

  // Successful extraction & cache hit by song.id
  shouldErrorImage = false;
  const extracted = await domExtractor.extractSongAccent({
    id: 'song-vibrant',
    coverUrl: 'https://cdn.example.com/vibrant.jpg',
    mood: 'chill',
  });
  assert.equal(extracted, '#f05028');
  const callsAfterExtract = imageCalls;

  const cached = await domExtractor.extractSongAccent({
    id: 'song-vibrant',
    coverUrl: 'https://cdn.example.com/different.jpg',
    mood: 'sad',
  });
  assert.equal(cached, '#f05028');
  assert.equal(imageCalls, callsAfterExtract);
});

test('useAudioStore tracks activeDeck, setActiveDeck, and transitionDirection across next/prev/play', () => {
  const { useAudioStore } = loadTsModule('src/store/useAudioStore.ts');

  assert.equal(useAudioStore.getState().activeDeck, 'A');
  assert.equal(useAudioStore.getState().transitionDirection, 'jump');

  useAudioStore.getState().setActiveDeck('B');
  assert.equal(useAudioStore.getState().activeDeck, 'B');
  useAudioStore.getState().setActiveDeck('A');
  assert.equal(useAudioStore.getState().activeDeck, 'A');

  const queue = useAudioStore.getState().queue;
  assert.ok(queue.length >= 2);

  useAudioStore.getState().nextSong();
  assert.equal(useAudioStore.getState().transitionDirection, 'next');

  // Rewind branch (> 3s) also sets transitionDirection = 'prev'
  useAudioStore.getState().setCurrentTime(12);
  useAudioStore.getState().prevSong();
  assert.equal(useAudioStore.getState().transitionDirection, 'prev');
  assert.equal(useAudioStore.getState().currentTime, 0);

  // Track-switch branch (<= 3s) sets transitionDirection = 'prev'
  useAudioStore.getState().prevSong();
  assert.equal(useAudioStore.getState().transitionDirection, 'prev');

  useAudioStore.getState().playSong(queue[1]);
  assert.equal(useAudioStore.getState().transitionDirection, 'jump');
});

test('createVnpayPaymentUrl posts amountVnd to /v1/payments/vnpay/create-url and handles errors', async () => {
  const requests = [];
  const api = loadTsModule('src/lib/api-client.ts', {
    process: { env: { NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3001/api' } },
    fetch: async (url, init = {}) => {
      requests.push({ url, method: init.method, body: init.body });
      if (requests.length <= 2) {
        const parsed = JSON.parse(init.body || '{}');
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=123',
              txnRef: 'TXN123',
              amountVnd: parsed.amountVnd ?? 49000,
              provider: 'sandbox',
            },
          }),
        };
      }
      return {
        ok: false,
        status: 401,
        json: async () => ({
          success: false,
          error: {
            statusCode: 401,
            message: 'Cần đăng nhập để nâng cấp VIP',
          },
        }),
      };
    },
  });

  const okRes = await api.createVnpayPaymentUrl(49000);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data.txnRef, 'TXN123');
  assert.equal(okRes.data.amountVnd, 49000);
  assert.equal(okRes.data.provider, 'sandbox');
  assert.equal(
    requests[0].url,
    'http://127.0.0.1:3001/api/v1/payments/vnpay/create-url',
  );
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].body, JSON.stringify({ amountVnd: 49000 }));

  const defaultRes = await api.createVnpayPaymentUrl();
  assert.equal(defaultRes.ok, true);
  assert.equal(requests[1].body, JSON.stringify({}));

  const errRes = await api.createVnpayPaymentUrl(49000);
  assert.equal(errRes.ok, false);
  assert.equal(errRes.statusCode, 401);
  assert.equal(errRes.error, 'Cần đăng nhập để nâng cấp VIP');
});

test('Pro Stage architecture invariants hold across BottomPlayer, Pro components, and CSS', () => {
  const bottomPlayerSrc = fs.readFileSync(
    path.resolve(feRoot, 'src/components/player/BottomPlayer.tsx'),
    'utf8',
  );
  const hostIdx = bottomPlayerSrc.indexOf('data-pro-mv-host');
  const footerIdx = bottomPlayerSrc.lastIndexOf('<footer');
  assert.ok(hostIdx !== -1 && footerIdx !== -1);
  assert.ok(
    hostIdx < footerIdx,
    'Dual-deck MV host must be rendered as a sibling outside <footer data-player>',
  );
  assert.equal(
    bottomPlayerSrc.slice(footerIdx).includes('dmptify-yt-player-'),
    false,
    'Dual-deck nodes must not live inside <footer data-player>',
  );
  assert.ok(bottomPlayerSrc.includes('id="dmptify-yt-player-a"'));
  assert.ok(bottomPlayerSrc.includes('id="dmptify-yt-player-b"'));
  assert.ok(bottomPlayerSrc.includes("width: '100%'"));
  assert.ok(bottomPlayerSrc.includes("height: '100%'"));

  const tokensCss = fs.readFileSync(
    path.resolve(feRoot, 'src/app/tokens.css'),
    'utf8',
  );
  assert.ok(tokensCss.includes('@property --pro-edge-color'));

  const globalsCss = fs.readFileSync(
    path.resolve(feRoot, 'src/app/globals.css'),
    'utf8',
  );
  assert.equal(/transition-all|transition:\s*all/.test(globalsCss), false);

  const proDir = path.resolve(feRoot, 'src/components/pro');
  for (const file of fs.readdirSync(proDir)) {
    const src = fs.readFileSync(path.join(proDir, file), 'utf8');
    assert.equal(
      /transition-all|transition:\s*all/.test(src),
      false,
      `${file} must not use transition-all`,
    );
  }

  const edgeSrc = fs.readFileSync(path.join(proDir, 'ProEdgeLight.tsx'), 'utf8');
  assert.ok(edgeSrc.includes('visibilitychange'));
  assert.ok(edgeSrc.includes('isPlaying'));
  assert.ok(edgeSrc.includes('pro-edge-paused'));

  const overlaySrc = fs.readFileSync(
    path.join(proDir, 'ProStageOverlay.tsx'),
    'utf8',
  );
  assert.ok(overlaySrc.includes('isEditableTarget'));
  assert.ok(overlaySrc.includes('isContentEditable'));
});

test('Pro Plan API client helpers (fetchProPlans, checkoutProPlan, saveProPreferences, activateSandboxPro) & useProUiStore.hydrateFromBackend', async () => {
  const { storage } = createMemoryStorage({
    dmptify_access_token: 'jwt-pro-test-token',
  });
  const calls = [];
  const fetchMock = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers, body: init.body });
    if (url.endsWith('/v1/pro/plans')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: [
            {
              code: 'pro-monthly',
              name: 'DMPTiFy Pro · 1 Tháng',
              description: '30 ngày',
              priceVnd: 49000,
              durationDays: 30,
              savingsPercent: 0,
              badgeText: null,
              features: ['Pro Stage'],
              isRecommended: false,
              isActive: true,
              sortOrder: 1,
            },
          ],
        }),
      };
    }
    if (url.endsWith('/v1/pro/checkout')) {
      return {
        ok: true,
        status: 201,
        json: async () => ({
          success: true,
          data: {
            paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=SBX99',
            txnRef: 'SBX99',
            amountVnd: 129000,
            planCode: 'pro-quarterly',
            durationDays: 90,
            provider: 'sandbox',
            plan: { code: 'pro-quarterly', priceVnd: 129000, durationDays: 90 },
          },
        }),
      };
    }
    if (url.endsWith('/v1/pro/sandbox/activate')) {
      return {
        ok: true,
        status: 201,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'user-dat-01',
              email: 'dat.nguyen@dtu.edu.vn',
              fullName: 'Nguyễn Tuấn Đạt',
              role: 'USER',
              planTier: 'VIP',
              vipExpiresAt: '2027-02-18T00:00:00.000Z',
              avatarUrl: null,
            },
            subscription: { id: 'sub-1', planCode: 'pro-quarterly', status: 'ACTIVE' },
            transaction: { id: 'pay-1', txnRef: 'SBX99', amountVnd: 129000, status: 'PAID' },
            status: { planTier: 'VIP', isVip: true, daysRemaining: 90 },
          },
        }),
      };
    }
    if (url.endsWith('/v1/pro/preferences')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            transitionStyle: 'cover-flow-3d',
            showMvBackground: true,
            showEdgeLight: true,
            showLyrics: true,
            showClock: false,
            showContinueRail: true,
            showCoverCard: true,
            lowPowerMode: true,
            mvBlur: 12,
            mvDim: 60,
            edgeIntensity: 90,
          },
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({ success: false }) };
  };

  const api = loadTsModule('src/lib/api-client.ts', {
    process: { env: { NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3001/api' } },
    localStorage: storage,
    fetch: fetchMock,
  });

  const plans = await api.fetchProPlans();
  assert.equal(plans.length, 1);
  assert.equal(plans[0].code, 'pro-monthly');

  const checkoutRes = await api.checkoutProPlan({ planCode: 'pro-quarterly', locale: 'vn' });
  assert.equal(checkoutRes.ok, true);
  assert.equal(checkoutRes.data.txnRef, 'SBX99');

  const actRes = await api.activateSandboxPro({ txnRef: 'SBX99', planCode: 'pro-quarterly' });
  assert.equal(actRes.ok, true);
  assert.equal(actRes.data.user.planTier, 'VIP');

  const prefSave = await api.saveProPreferences({ mvBlur: 12 });
  assert.equal(prefSave.ok, true);
  assert.equal(prefSave.data.transitionStyle, 'cover-flow-3d');

  const { useProUiStore } = loadTsModule('src/store/useProUiStore.ts', {
    process: { env: { NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3001/api' } },
    localStorage: storage,
    fetch: fetchMock,
  });
  await useProUiStore.getState().hydrateFromBackend();
  const hydrated = useProUiStore.getState();
  assert.equal(hydrated.transitionStyle, 'cover-flow-3d');
  assert.equal(hydrated.showClock, false);
  assert.equal(hydrated.lowPowerMode, true);
  assert.equal(hydrated.mvBlur, 12);
  assert.equal(hydrated.mvDim, 60);
  assert.equal(hydrated.edgeIntensity, 90);
});

test('Pro Stage is locked behind authenticated VIP account and auto-toggles between Standard UI and Pro UI', async () => {
  const proDir = path.resolve(feRoot, 'src/components/pro');
  const overlaySrc = fs.readFileSync(
    path.join(proDir, 'ProStageOverlay.tsx'),
    'utf8',
  );
  assert.ok(overlaySrc.includes('if (!isProStageOpen || !isVip)'));

  const bottomPlayerSrc = fs.readFileSync(
    path.resolve(feRoot, 'src/components/player/BottomPlayer.tsx'),
    'utf8',
  );
  assert.ok(bottomPlayerSrc.includes('isVip && isProStageOpen'));

  for (const file of fs.readdirSync(proDir)) {
    const src = fs.readFileSync(path.join(proDir, file), 'utf8');
    assert.equal(src.includes('isProPreviewMode'), false, `${file} leaked preview state`);
    assert.equal(src.includes('startPreview'), false, `${file} leaked preview action`);
  }

  const mem = createMemoryStorage();
  const load = createModuleLoader({
    process: { env: { NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3001/api' } },
    window: { localStorage: mem.storage },
    localStorage: mem.storage,
    fetch: async (url, init = {}) => {
      if (url.includes('/v1/auth/google')) {
        const parsed = JSON.parse(init.body ?? '{}');
        const isProAccount = String(parsed.idToken).includes('pro.dat.nguyen');
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              accessToken: isProAccount ? 'jwt-vip-token' : 'jwt-free-token',
              user: {
                id: isProAccount ? 'user-dat-pro-01' : 'user-dat-01',
                email: isProAccount
                  ? 'pro.dat.nguyen@dtu.edu.vn'
                  : 'dat.nguyen@dtu.edu.vn',
                fullName: 'Nguyễn Tuấn Đạt',
                role: 'USER',
                planTier: isProAccount ? 'VIP' : 'FREE',
                vipExpiresAt: isProAccount ? '2027-11-20T00:00:00.000Z' : null,
                avatarUrl: null,
              },
            },
          }),
        };
      }
      if (url.endsWith('/v1/pro/preferences')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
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
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({ success: false }) };
    },
  });

  const { useAuthStore } = load('src/store/useAuthStore.ts');
  const { useProUiStore } = load('src/store/useProUiStore.ts');

  assert.equal(useAuthStore.getState().user, null);
  assert.equal(useProUiStore.getState().isProStageOpen, false);

  // FREE login keeps Standard UI and never opens Pro Stage
  const freeOk = await useAuthStore
    .getState()
    .loginWithGoogle('mock-google:dat.nguyen@dtu.edu.vn:Nguyễn Tuấn Đạt');
  assert.equal(freeOk, true);
  assert.equal(useAuthStore.getState().user?.planTier, 'FREE');
  assert.equal(useProUiStore.getState().isProStageOpen, false);

  // VIP login detects Pro card and automatically opens Pro Stage
  const vipOk = await useAuthStore
    .getState()
    .loginWithGoogle('mock-google:pro.dat.nguyen@dtu.edu.vn:Nguyễn Tuấn Đạt');
  assert.equal(vipOk, true);
  assert.equal(useAuthStore.getState().user?.planTier, 'VIP');
  assert.equal(useProUiStore.getState().isProStageOpen, true);

  // Logout immediately closes Pro Stage back to Standard UI
  useAuthStore.getState().logout();
  assert.equal(useAuthStore.getState().user, null);
  assert.equal(useProUiStore.getState().isProStageOpen, false);
});
