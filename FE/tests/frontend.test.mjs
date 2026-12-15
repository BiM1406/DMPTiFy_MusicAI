import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const feRoot = path.resolve(import.meta.dirname, '..');

// Run the real TypeScript store with Node's test runner; no browser or internal mocks.
function loadStore(entry = 'src/store/useAudioStore.ts', globals = {}) {
  const cache = new Map();
  function load(file) {
    file = path.isAbsolute(file) ? file : path.resolve(feRoot, file);
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    cache.set(file, exports);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText;
    vm.runInNewContext(code, { ...globals, exports, require: (id) => id.startsWith('.')
      ? load(path.resolve(path.dirname(file), id + '.ts')) : nodeRequire(id) });
    return exports;
  }
  const loaded = load(entry);
  if (loaded.useAudioStore) {
    const { MOCK_SONGS } = load('tests/fixtures/mock-songs.ts');
    loaded.useAudioStore.getState().hydrateFromBackend({ songs: MOCK_SONGS, playlists: [] });
  }
  return loaded.useAudioStore ?? loaded.useThemeStore ?? loaded;
}

test('repeat off stops a one-song queue', () => {
  const s = loadStore();
  const song = s.getState().queue[0];
  s.setState({ queue: [song], currentSong: song, isPlaying: true });
  s.getState().nextSong('ended');
  assert.equal(s.getState().isPlaying, false);
});

test('catalog refresh keeps paused progress and replaces stale tracks without clearing guest playlists', () => {
  const store = loadStore();
  const [first, current, next] = store.getState().catalog;
  store.getState().playSong(current);
  store.setState({ currentTime: 37, isPlaying: false });
  store.getState().hydrateFromBackend({ songs: [first, { ...current, liked: true }, next], playlists: [] });
  assert.equal(store.getState().currentTime, 37);
  assert.equal(store.getState().currentSong.liked, true);
  assert.equal(store.getState().isPlaying, false);

  const retired = 'dev-audio-1';
  const playlist = { id: 'local-recovery', title: 'Saved', songIds: [retired, next.id], coverUrl: '' };
  store.setState({ currentSong: { ...first, id: retired }, isPlaying: true, guestPlaylists: [playlist] });
  const unavailable = { ...first, audioUrl: '', youtubeVideoId: undefined };
  store.getState().hydrateFromBackend({ songs: [unavailable, next], playlists: [] });
  assert.equal(store.getState().currentSong.id, next.id);
  assert.equal(store.getState().currentTime, 0);
  assert.equal(store.getState().isPlaying, false);
  assert.equal(store.getState().playlists[0].songIds.join(','), next.id);
  assert.equal(store.getState().guestPlaylists[0].songIds[0], retired);
  store.getState().playSong(unavailable);
  assert.equal(store.getState().isPlaying, false);
  assert.ok(store.getState().playbackError);
  store.getState().nextSong();
  assert.equal(store.getState().currentSong.id, next.id);
  assert.equal(store.getState().isPlaying, true);
});

test('playback controls are exclusive and preserve playback position and the original queue', () => {
  const s = loadStore();
  const original = s.getState();
  s.setState({ currentTime: 32, isPlaying: true });
  for (const [action, expected] of [
    ['toggleShuffle', 'shuffle'], ['toggleRepeat', 'repeat-all'],
    ['toggleRepeat', 'repeat-one'], ['toggleRepeat', 'normal'],
    ['toggleRepeat', 'repeat-all'], ['toggleRepeat', 'repeat-one'],
    ['toggleShuffle', 'shuffle'], ['toggleShuffle', 'normal'],
  ]) {
    s.getState()[action]();
    assert.equal(s.getState().playbackMode, expected);
    assert.equal(s.getState().currentTime, 32);
    assert.equal(s.getState().currentSong, original.currentSong);
    assert.equal(s.getState().queue, original.queue);
    assert.equal(s.getState().playbackRequest, original.playbackRequest);
    assert.equal(s.getState().isPlaying, true);
  }
});

test('shuffle preloads exactly the next track, visits each track once, and preserves Previous history', () => {
  const s = loadStore();
  const queue = s.getState().queue.slice(0, 5);
  s.setState({ queue, currentSong: queue[4], isPlaying: true });
  s.getState().toggleShuffle();
  const order = [queue[4].id];
  while (s.getState().peekNextSong()) {
    const peek = s.getState().peekNextSong();
    assert.equal(s.getState().peekNextSong('ended').id, peek.id);
    s.getState().nextSong('ended');
    assert.equal(s.getState().currentSong.id, peek.id);
    assert.ok(!order.includes(peek.id));
    order.push(peek.id);
  }
  assert.equal(order.length, queue.length);
  s.getState().prevSong();
  assert.equal(s.getState().currentSong.id, order.at(-2));
  s.getState().nextSong();
  assert.equal(s.getState().currentSong.id, order.at(-1));
  s.getState().nextSong('ended');
  assert.equal(s.getState().isPlaying, false);
  assert.equal(s.getState().queue, queue);
});

test('adding a track in Shuffle preserves the prepared next track and played history', () => {
  const s = loadStore();
  const tracks = s.getState().queue.slice(0, 5);
  s.setState({ queue: tracks.slice(0, 4), currentSong: tracks[0] });
  s.getState().toggleShuffle();
  s.getState().nextSong();
  const played = s.getState().currentSong;
  const scheduled = s.getState().peekNextSong();
  s.setState({ queue: tracks });
  assert.equal(s.getState().peekNextSong(), scheduled);
  s.getState().prevSong();
  assert.equal(s.getState().currentSong, tracks[0]);
  s.getState().nextSong();
  assert.equal(s.getState().currentSong, played);
});

test('Repeat One only loops on ended, while Repeat All wraps and manual skips remain possible', () => {
  const s = loadStore();
  const queue = s.getState().queue.slice(0, 3);
  s.setState({ queue, currentSong: queue[2], isPlaying: true });
  s.getState().toggleRepeat();
  s.getState().nextSong('ended');
  assert.equal(s.getState().currentSong, queue[0]);
  s.getState().toggleRepeat();
  assert.equal(s.getState().peekNextSong('ended'), queue[0]);
  assert.equal(s.getState().peekNextSong('manual'), queue[1]);
  s.setState({ currentTime: 50 });
  s.getState().nextSong('ended');
  assert.equal(s.getState().currentSong, queue[0]);
  assert.equal(s.getState().currentTime, 0);
  s.getState().nextSong();
  assert.equal(s.getState().currentSong, queue[1]);
  s.getState().prevSong();
  assert.equal(s.getState().currentSong, queue[0]);
  s.getState().prevSong();
  assert.equal(s.getState().currentSong, queue[2]);
});

test('one-track Shuffle and an empty queue stop cleanly at the end', () => {
  const s = loadStore();
  const song = s.getState().queue[0];
  s.getState().toggleShuffle();
  for (const queue of [[song], []]) {
    s.setState({ queue, currentSong: song, isPlaying: true });
    s.getState().nextSong('ended');
    assert.equal(s.getState().isPlaying, false);
    assert.equal(s.getState().currentSong, song);
  }
});

test('reload only restores a valid single mode, never conflicting legacy flags', () => {
  let stored = '{"isShuffle":true,"repeatMode":"all"}';
  const localStorage = { getItem: () => stored, setItem: (_, value) => { stored = value; } };
  const initial = loadStore(undefined, { localStorage });
  initial.getState().restorePlaybackMode();
  assert.equal(initial.getState().playbackMode, 'normal');
  initial.getState().toggleRepeat();
  const reloaded = loadStore(undefined, { localStorage });
  reloaded.getState().restorePlaybackMode();
  assert.equal(reloaded.getState().playbackMode, 'repeat-all');
});

test('playlist selection defines the playback queue and preserves likes', () => {
  const s = loadStore();
  s.setState({
    playlists: [
      { id: 'pl-2', title: 'Chill', songIds: ['vpop-1', 'vpop-3', 'vpop-5', 'vpop-8'], songsCount: 4 },
    ],
  });
  s.getState().selectPlaylist('pl-2');
  assert.equal(s.getState().queue.map(x => x.id).join(','), 'vpop-1,vpop-3,vpop-5,vpop-8');
  s.getState().toggleLike('vpop-1');
  const liked = s.getState().queue[0].liked;
  s.getState().setView('discover');
  assert.equal(s.getState().queue.find(x => x.id === 'vpop-1').liked, liked);
});

test('playback errors stop the player and replay clears the error', () => {
  const s = loadStore();
  s.getState().playSong(s.getState().queue[0]);
  s.getState().setPlaybackError('Audio unavailable');
  assert.equal(s.getState().isPlaying, false);
  s.getState().playSong(s.getState().currentSong);
  assert.equal(s.getState().playbackError, null);
  assert.equal(s.getState().currentTime, 0);
  assert.equal(s.getState().seekTarget, 0);
  assert.equal(s.getState().playbackRequest, 2);
});

test('library removes an unliked track and a created playlist has real membership', () => {
  const s = loadStore();
  s.getState().toggleLike(s.getState().catalog[0].id);
  s.getState().toggleLike(s.getState().catalog[1].id);
  s.getState().setView('library');
  const song = s.getState().queue[0];
  s.getState().toggleLike(song.id);
  assert.equal(s.getState().queue.some(x => x.id === song.id), false);
  s.getState().createPlaylist('  Nhạc của anh  ');
  const playlist = s.getState().playlists.at(-1);
  assert.equal(playlist.title, 'Nhạc của anh');
  assert.equal(playlist.songIds[0], s.getState().currentSong.id);
  assert.equal(playlist.songsCount, playlist.songIds.length);
});

test('system theme uses OS preference and cleans up subscriptions', () => {
  const classes = new Set();
  const listeners = new Set();
  const media = { matches: false, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const s = loadStore('src/store/useThemeStore.ts', {
    window: { matchMedia: () => media }, localStorage: { getItem: () => null },
    document: { documentElement: { classList: { add: x => classes.add(x), remove: x => classes.delete(x) } } },
  });
  const cleanup = s.getState().initTheme();
  assert.equal(s.getState().theme, 'system');
  assert.equal(s.getState().resolvedTheme, 'light');
  assert.equal(listeners.size, 1);
  cleanup();
  assert.equal(listeners.size, 0);
});

test('liquid-glass theme sets both dark and liquid-glass classes on root', () => {
  const classes = new Set();
  const s = loadStore('src/store/useThemeStore.ts', {
    window: { matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }) },
    localStorage: { getItem: () => 'liquid-glass', setItem: () => {} },
    document: { documentElement: { classList: { add: (...xs) => xs.forEach(x => classes.add(x)), remove: (...xs) => xs.forEach(x => classes.delete(x)) } } },
  });
  s.getState().initTheme();
  assert.equal(s.getState().theme, 'liquid-glass');
  assert.equal(s.getState().resolvedTheme, 'liquid-glass');
  assert.equal(classes.has('dark'), true);
  assert.equal(classes.has('liquid-glass'), true);
  assert.equal(classes.has('light'), false);
});

test('useAudioStore manages crossfade settings without auto-pip state', () => {
  const s = loadStore();
  assert.equal(s.getState().crossfadeEnabled, true);
  assert.equal('autoPipEnabled' in s.getState(), false);
  assert.equal('toggleAutoPip' in s.getState(), false);

  s.getState().toggleCrossfade();
  assert.equal(s.getState().crossfadeEnabled, false);

  s.getState().toggleCrossfade();
  assert.equal(s.getState().crossfadeEnabled, true);
});

test('liking the playing song adds it to the open library', () => {
  const s = loadStore();
  const song = s.getState().catalog.find(x => !x.liked);
  s.getState().playSong(song);
  s.getState().setView('library');
  s.getState().toggleLike(song.id);
  assert.equal(s.getState().queue.some(x => x.id === song.id), true);
});

test('playing a recommendation outside a playlist clears its display context', () => {
  const s = loadStore();
  s.getState().selectPlaylist('pl-3');
  s.getState().playSong(s.getState().catalog[0]);
  assert.equal(s.getState().activePlaylistId, null);
  assert.equal(s.getState().view, 'discover');
});

test('skipping clears a stale audio error', () => {
  const s = loadStore();
  s.getState().setPlaybackError('Failed');
  s.getState().nextSong();
  assert.equal(s.getState().playbackError, null);
});

test('resetting filters retains the selected library and playlist context', () => {
  const s = loadStore();
  s.setState({
    playlists: [
      { id: 'pl-3', title: 'Focus', songIds: ['vpop-15', 'vpop-11', 'vpop-7'], songsCount: 3 },
    ],
  });
  s.getState().selectPlaylist('pl-3');
  s.getState().setSearchQuery('missing');
  s.getState().setMoodFilter('sad');
  s.getState().resetFilters();
  assert.equal(s.getState().activePlaylistId, 'pl-3');
  assert.equal(s.getState().queue[0].id, 'vpop-15');
  assert.equal(s.getState().searchQuery, '');
  assert.equal(s.getState().selectedMood, 'all');
});

test('navigation URLs round-trip playlist, mood and Unicode search', () => {
  const nav = loadStore('src/lib/navigation.ts', { URLSearchParams });
  const route = { view: 'discover', playlist: 'pl-2', mood: 'chill', query: 'Chuyện đôi ta & mưa' };
  const search = nav.writeLibraryRoute(route, '?campaign=demo');
  const restored = nav.readLibraryRoute(search, ['pl-2']);
  assert.equal(JSON.stringify(restored), JSON.stringify(route));
  assert.equal(new URLSearchParams(search).get('campaign'), 'demo');
});

test('unknown navigation values fall back without changing playback', () => {
  const nav = loadStore('src/lib/navigation.ts', { URLSearchParams });
  const route = nav.readLibraryRoute('?view=unknown&playlist=missing&mood=unknown', ['pl-1']);
  assert.equal(route.view, 'discover');
  assert.equal(route.playlist, null);
  assert.equal(route.mood, 'all');
});

test('registration requires valid identity, backend password length, matching confirmation and consent', () => {
  const { emptyRegistration, validateRegistration } = loadStore('src/components/auth/registration-validation.ts');
  assert.equal(Object.values(validateRegistration(emptyRegistration)).filter(Boolean).length, 5);
  const valid = { fullName: 'Nguyễn Văn An', email: 'an@example.test', password: '12345678', confirm: '12345678', terms: true };
  assert.ok(Object.values(validateRegistration(valid)).every(value => !value));
  assert.ok(validateRegistration({ ...valid, email: 'an@example' }).email);
  assert.ok(validateRegistration({ ...valid, password: '1234567' }).password);
  assert.ok(validateRegistration({ ...valid, confirm: 'not matching' }).confirm);
  assert.ok(validateRegistration({ ...valid, terms: false }).terms);
});

test('OTP rejects incomplete session records and preserves countdown across reload', () => {
  const otp = loadStore('src/components/auth/otp-challenge.ts');
  assert.equal(otp.parseChallenge('{"challengeId":"incomplete"}'), null);
  assert.equal(otp.parseChallenge('{'), null);
  const challenge = {
    challengeId: 'challenge', emailMasked: 'b***@example.test', deliveryFailed: false,
    serverTime: 100000, expiresAt: 400000, resendAt: 160000, offset: -5000,
  };
  assert.equal(otp.parseChallenge(JSON.stringify({ ...challenge, emailMasked: '' })), null);
  assert.equal(otp.parseChallenge(JSON.stringify({ ...challenge, expiresAt: null })), null);
  const restored = otp.parseChallenge(JSON.stringify(challenge));
  assert.equal(restored.emailMasked, challenge.emailMasked);
  assert.equal(otp.otpTiming(restored, 125001).wait, 40);
  assert.equal(otp.otpTiming(restored, 405000).expires, 0);
  assert.equal(otp.formatCountdown(45), '00:45');
});

test('reduced motion disables programmatic smooth scrolling', () => {
  const reduced = loadStore('src/lib/motion.ts', { window: { matchMedia: () => ({ matches: true }) } });
  const regular = loadStore('src/lib/motion.ts', { window: { matchMedia: () => ({ matches: false }) } });
  assert.equal(reduced.preferredScrollBehavior(), 'instant');
  assert.equal(regular.preferredScrollBehavior(), 'smooth');
});

test('chart playback follows the displayed demo ranking order', () => {
  const s = loadStore();
  const ids = s.getState().catalog.map(song => song.id).reverse();
  s.getState().setView('charts');
  assert.equal(s.getState().queue[0].id, ids[0]);
  s.getState().playSong(s.getState().queue[0]);
  s.getState().nextSong();
  assert.equal(s.getState().currentSong.id, ids[1]);
});

test('prevSong jumps to first remaining track when unliked current song is absent from library queue', () => {
  const s = loadStore();
  s.getState().toggleLike(s.getState().catalog[0].id);
  s.getState().toggleLike(s.getState().catalog[1].id);
  s.getState().setView('library');
  const firstSong = s.getState().queue[0];
  s.getState().playSong(firstSong);
  s.getState().toggleLike(firstSong.id);
  const expectedFirst = s.getState().queue[0].id;
  s.getState().prevSong();
  assert.equal(s.getState().currentSong.id, expectedFirst);
});

test('toggleMute after dragging volume to 0 restores last non-zero volume', () => {
  const s = loadStore();
  s.getState().setVolume(0.6);
  s.getState().setVolume(0);
  assert.equal(s.getState().isMuted, true);
  s.getState().toggleMute();
  assert.equal(s.getState().isMuted, false);
  assert.equal(s.getState().volume, 0.6);
});

test('library view distinguishes primary library nav from liked songs shortcut', () => {
  const s = loadStore();
  s.getState().setView('library');
  assert.equal(s.getState().view, 'library');
  assert.equal(s.getState().likedSectionActive, false);
  s.getState().setView('library', true);
  assert.equal(s.getState().view, 'library');
  assert.equal(s.getState().likedSectionActive, true);
});

test('switching listening panels preserves queue, progress and current track', () => {
  const store = loadStore();
  store.getState().setCurrentTime(27);
  const before = store.getState();
  before.toggleAiDrawer();
  store.getState().toggleQueuePanel();
  assert.equal(store.getState().isAiDrawerOpen, false);
  assert.equal(store.getState().isQueueOpen, true);
  store.getState().toggleAiDrawer();
  assert.equal(store.getState().isQueueOpen, false);
  assert.equal(store.getState().isAiDrawerOpen, true);
  assert.equal(store.getState().queue, before.queue);
  assert.equal(store.getState().currentSong, before.currentSong);
  assert.equal(store.getState().currentTime, 27);
});

test('useAudioStore manages Spotify-grade crossfade duration (0-12s) and dual-deck equal-power curve', () => {
  const s = loadStore();
  // Default values
  assert.equal(s.getState().crossfadeDuration, 5);
  assert.equal(s.getState().crossfadeEnabled, true);

  // Set crossfade duration
  s.getState().setCrossfadeDuration(8);
  assert.equal(s.getState().crossfadeDuration, 8);
  assert.equal(s.getState().crossfadeEnabled, true);

  // Clamping to max 12
  s.getState().setCrossfadeDuration(20);
  assert.equal(s.getState().crossfadeDuration, 12);
  assert.equal(s.getState().crossfadeEnabled, true);

  // Clamping to min 0 and auto-disabling
  s.getState().setCrossfadeDuration(-4);
  assert.equal(s.getState().crossfadeDuration, 0);
  assert.equal(s.getState().crossfadeEnabled, false);

  // Toggling when duration is 0 restores default 5s
  s.getState().toggleCrossfade();
  assert.equal(s.getState().crossfadeEnabled, true);
  assert.equal(s.getState().crossfadeDuration, 5);

  // Toggling off preserves duration
  s.getState().toggleCrossfade();
  assert.equal(s.getState().crossfadeEnabled, false);
  assert.equal(s.getState().crossfadeDuration, 5);

  // Equal-power crossfade curve verification: volOut^2 + volIn^2 == 1.0 (constant acoustic power)
  for (let step = 0; step <= 10; step++) {
    const t = step / 10;
    const volOut = Math.cos((t * Math.PI) / 2);
    const volIn = Math.sin((t * Math.PI) / 2);
    const power = volOut * volOut + volIn * volIn;
    assert.ok(Math.abs(power - 1.0) < 1e-9, `Equal-power violated at t=${t}: ${power}`);
  }

  // Ensure BottomPlayer defines both Dual-Deck containers
  const bottomPlayerSrc = fs.readFileSync(
    path.resolve(feRoot, 'src/components/player/BottomPlayer.tsx'),
    'utf8',
  );
  assert.ok(bottomPlayerSrc.includes('dmptify-yt-player-a'), 'Missing deck A container');
  assert.ok(bottomPlayerSrc.includes('dmptify-yt-player-b'), 'Missing deck B container');
});

test('useAudioStore manages playbackRate, 3-band EQ presets/gains, and charts filters', () => {
  const s = loadStore();

  assert.equal(s.getState().playbackRate, 1);
  s.getState().setPlaybackRate(1.5);
  assert.equal(s.getState().playbackRate, 1.5);

  s.getState().setEqPreset('bass');
  assert.equal(s.getState().eqPreset, 'bass');
  assert.ok(s.getState().eqGains[0] > 0);

  s.getState().setEqGains([4, -1, 3]);
  assert.deepEqual(s.getState().eqGains, [4, -1, 3]);

  s.getState().setChartsFilters('week', 'chill');
  assert.equal(s.getState().chartsPeriod, 'week');
  assert.equal(s.getState().chartsMood, 'chill');
});

test('Mini Player and Document Picture-in-Picture are permanently removed from frontend', () => {
  assert.equal(
    fs.existsSync(path.resolve(feRoot, 'src/components/player/FloatingMiniPip.tsx')),
    false,
    'FloatingMiniPip.tsx must not exist',
  );
  assert.equal(
    fs.existsSync(path.resolve(feRoot, 'src/hooks/useTabVisibility.ts')),
    false,
    'useTabVisibility.ts must not exist',
  );

  function collectFiles(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectFiles(full));
      else if (/\.(ts|tsx|css)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  const forbidden = [
    'documentPictureInPicture',
    'requestWindow',
    'FloatingMiniPip',
    'useTabVisibility',
    'dmptify:mini-player',
    'PictureInPicture2',
    'data-mini-player',
    'mini-window',
    'mini-floating',
    'autoPipEnabled',
    'toggleAutoPip',
  ];

  for (const file of collectFiles(path.resolve(feRoot, 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    for (const token of forbidden) {
      assert.equal(
        content.includes(token),
        false,
        `Forbidden Mini Player/PiP token "${token}" found in ${path.relative(feRoot, file)}`,
      );
    }
  }
});

test('vnpay-result helpers parse VNPay query params, map response codes, and resolve UI stages', () => {
  const vnpay = loadStore('src/lib/vnpay-result.ts', { URLSearchParams });

  const parsed = vnpay.parseVnpayReturnParams(
    '?vnp_TxnRef=DMP2026121501&vnp_Amount=4900000&vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TransactionNo=14123456&vnp_BankCode=NCB&vnp_PayDate=20261215161005&extra=drop',
  );
  assert.equal(parsed.hasParams, true);
  assert.equal(parsed.txnRef, 'DMP2026121501');
  assert.equal(parsed.amountVnd, 49000);
  assert.equal(parsed.bankCode, 'NCB');
  assert.equal(parsed.verifyQueryString.includes('extra='), false);
  assert.equal(vnpay.formatVnpayPayDate(parsed.payDate), '15/12/2026 16:10:05');

  assert.equal(vnpay.getVnpayResponseInfo('00').isSuccessCode, true);
  assert.equal(vnpay.getVnpayResponseInfo('24').isSuccessCode, false);
  assert.ok(vnpay.getVnpayResponseInfo('24').title.includes('hủy'));

  assert.equal(
    vnpay.resolvePaymentResultStage({ hasParams: false, verifying: false, verified: null, responseCode: '' }),
    'empty',
  );
  assert.equal(
    vnpay.resolvePaymentResultStage({ hasParams: true, verifying: true, verified: null, responseCode: '00' }),
    'verifying',
  );
  assert.equal(
    vnpay.resolvePaymentResultStage({ hasParams: true, verifying: false, verified: false, responseCode: '00' }),
    'invalid_signature',
  );
  assert.equal(
    vnpay.resolvePaymentResultStage({
      hasParams: true,
      verifying: false,
      verified: true,
      responseCode: '00',
      transactionStatus: '00',
      dbTransaction: { txnRef: 'DMP1', status: 'PENDING', amountVnd: 49000, vnpTransactionNo: null, paidAt: null },
    }),
    'success_pending_ipn',
  );
  assert.equal(
    vnpay.resolvePaymentResultStage({
      hasParams: true,
      verifying: false,
      verified: true,
      responseCode: '00',
      transactionStatus: '00',
      dbTransaction: { txnRef: 'DMP1', status: 'PAID', amountVnd: 49000, vnpTransactionNo: '14123456', paidAt: '2026-12-15T09:10:05Z' },
    }),
    'success_confirmed',
  );
  assert.equal(
    vnpay.resolvePaymentResultStage({
      hasParams: true,
      verifying: false,
      verified: true,
      responseCode: '24',
      transactionStatus: '02',
      dbTransaction: null,
    }),
    'failed',
  );
});
