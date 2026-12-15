import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const feRoot = path.resolve(import.meta.dirname, '..');

function loadTsModule(entry, globals = {}) {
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
      require: (id) =>
        id.startsWith('.')
          ? load(path.resolve(path.dirname(file), id + '.ts'))
          : nodeRequire(id),
    });
    return exports;
  }
  return load(entry);
}

const SAMPLE_SONGS = [
  {
    id: 'song-a',
    title: 'Mưa Tháng Sáu',
    artist: 'Văn Mai Hương',
    album: 'Single',
    duration: 30,
    audioUrl: '/audio/song-2.wav',
    coverUrl: '/covers/cover-2.svg',
    mood: 'sad',
    moodLabel: 'U buồn & Hoài niệm',
    bpm: 68,
    liked: true,
  },
  {
    id: 'song-b',
    title: 'Chuyện Đôi Ta',
    artist: 'Emcee L',
    album: 'Acoustic',
    duration: 30,
    audioUrl: '/audio/song-1.wav',
    coverUrl: '/covers/cover-1.svg',
    mood: 'chill',
    moodLabel: 'Thư giãn & Chill',
    bpm: 78,
    liked: false,
  },
];

const SAMPLE_PLAYLISTS = [
  {
    id: 'pl-backend-1',
    title: 'Backend Playlist',
    description: 'Synced from NestJS',
    coverUrl: '/covers/cover-1.svg',
    songIds: ['song-a', 'song-b'],
    songsCount: 2,
    mood: 'chill',
    isAiGenerated: false,
  },
];

test('api-client fetches songs, charts, playlists and posts play/like/playlist/chat with mocked fetch', async () => {
  const calls = [];
  const mockFetch = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.includes('/v1/songs/charts')) {
      return {
        ok: true,
        json: async () => ({ success: true, data: [SAMPLE_SONGS[1], SAMPLE_SONGS[0]] }),
      };
    }
    if (url.includes('/v1/songs/song-a/play')) {
      return {
        ok: true,
        json: async () => ({ success: true, data: { ...SAMPLE_SONGS[0], playCount: 99 } }),
      };
    }
    if (url.includes('/v1/songs/song-a/like')) {
      return {
        ok: true,
        json: async () => ({ success: true, data: { songId: 'song-a', liked: false } }),
      };
    }
    if (url.includes('/v1/songs')) {
      return {
        ok: true,
        json: async () => ({ success: true, data: SAMPLE_SONGS }),
      };
    }
    if (url.includes('/v1/playlists') && init.method === 'POST') {
      const parsed = JSON.parse(init.body);
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            id: 'pl-created-1',
            title: parsed.title,
            description: 'Danh sách phát cá nhân',
            coverUrl: '/covers/cover-1.svg',
            songIds: parsed.songIds ?? [],
            songsCount: (parsed.songIds ?? []).length,
          },
        }),
      };
    }
    if (url.includes('/v1/playlists')) {
      return {
        ok: true,
        json: async () => ({ success: true, data: SAMPLE_PLAYLISTS }),
      };
    }
    if (url.includes('/v1/ai/chat')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            replyText: 'Nghe nhạc êm dịu nhé anh',
            detectedMood: 'U Buồn & Hoài Niệm',
            moodCode: 'sad',
            targetBpm: 68,
            provider: 'fallback-engine',
            recommendedSongs: [SAMPLE_SONGS[0]],
            generatedPlaylist: null,
          },
        }),
      };
    }
    return { ok: false, json: async () => ({ success: false }) };
  };

  const api = loadTsModule('src/lib/api-client.ts', {
    fetch: mockFetch,
    process: { env: { NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3001/api/' } },
  });

  assert.equal(api.getApiBaseUrl(), 'http://127.0.0.1:3001/api');

  const songs = await api.fetchSongs({ mood: 'sad', q: 'Mưa', view: 'discover' });
  assert.equal(songs.length, 2);
  assert.ok(calls[0].url.includes('http://127.0.0.1:3001/api/v1/songs?'));
  assert.ok(calls[0].url.includes('mood=sad'));
  assert.ok(calls[0].url.includes('view=discover'));

  const charts = await api.fetchCharts();
  assert.equal(charts[0].id, 'song-b');

  const playlists = await api.fetchPlaylists();
  assert.equal(playlists[0].id, 'pl-backend-1');

  const played = await api.recordSongPlay('song-a');
  assert.equal(played.id, 'song-a');

  const liked = await api.toggleSongLike('song-a');
  assert.deepEqual(liked, { songId: 'song-a', liked: false });

  const createdPl = await api.createBackendPlaylist({
    title: 'My Mix',
    songIds: ['song-a'],
  });
  assert.equal(createdPl.id, 'pl-created-1');
  assert.equal(createdPl.title, 'My Mix');

  const chat = await api.sendAiMoodChat('Mưa buồn quá');
  assert.equal(chat.moodCode, 'sad');
  assert.equal(chat.targetBpm, 68);
  assert.equal(chat.recommendedSongs[0].id, 'song-a');
});

test('api-client returns null cleanly when offline, HTTP error, or fetch/process missing', async () => {
  const offlineApi = loadTsModule('src/lib/api-client.ts', {
    fetch: async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:3001');
    },
  });

  assert.equal(offlineApi.getApiBaseUrl(), 'http://localhost:3001/api');
  assert.equal(await offlineApi.fetchSongs(), null);
  assert.equal(await offlineApi.fetchCharts(), null);
  assert.equal(await offlineApi.fetchPlaylists(), null);
  assert.equal(await offlineApi.recordSongPlay('song-1'), null);
  assert.equal(await offlineApi.toggleSongLike('song-1'), null);
  assert.equal(await offlineApi.createBackendPlaylist({ title: 'Test' }), null);
  assert.equal(await offlineApi.sendAiMoodChat('Buồn'), null);

  const errorApi = loadTsModule('src/lib/api-client.ts', {
    fetch: async () => ({
      ok: false,
      status: 500,
      json: async () => ({ success: false }),
    }),
  });
  assert.equal(await errorApi.fetchSongs(), null);
  assert.equal(await errorApi.sendAiMoodChat('Test'), null);

  const noFetchApi = loadTsModule('src/lib/api-client.ts', {});
  assert.equal(await noFetchApi.fetchSongs(), null);
  assert.equal(await noFetchApi.recordSongPlay('song-1'), null);
});

test('useAudioStore isolates guest playlists and keeps account favorites consistent after a failed write', async () => {
  const postCalls = [];
  const { useAudioStore } = loadTsModule('src/store/useAudioStore.ts', {
    fetch: async (url, init = {}) => {
      postCalls.push({ url, method: init.method });
      if (url.includes('/v1/playlists') && init.method === 'POST') {
        const body = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              id: 'pl-server-99',
              title: body.title,
              description: 'Synced playlist',
              coverUrl: '/covers/cover-1.svg',
              songIds: body.songIds ?? [],
              songsCount: (body.songIds ?? []).length,
            },
          }),
        };
      }
      throw new Error('Network offline');
    },
  });

  const store = useAudioStore;
  assert.equal(store.getState().chartsCatalog, null);

  assert.equal(await store.getState().createPlaylist('Session Local'), true);
  assert.match(store.getState().playlists.at(-1).id, /^local-/);
  assert.equal(postCalls.length, 0);
  store.getState().setLibraryOwner('owner');
  assert.equal(await store.getState().createPlaylist('Saved on server'), true);
  assert.equal(store.getState().playlists.at(-1).id, 'pl-server-99');

  const chartsOrder = [SAMPLE_SONGS[1], SAMPLE_SONGS[0]];
  store.getState().hydrateFromBackend({
    songs: SAMPLE_SONGS,
    playlists: SAMPLE_PLAYLISTS,
    charts: chartsOrder,
  });

  assert.equal(store.getState().catalog.length, 2);
  assert.equal(store.getState().chartsCatalog.map((s) => s.id).join(','), 'song-b,song-a');
  assert.equal(store.getState().playlists[0].id, 'pl-backend-1');

  store.getState().setView('charts');
  assert.equal(store.getState().queue.map((s) => s.id).join(','), 'song-b,song-a');

  // Playback continues independently of an account library failure.
  store.getState().playSong(SAMPLE_SONGS[0]);
  assert.equal(store.getState().currentSong.id, 'song-a');
  assert.equal(store.getState().isPlaying, true);

  store.getState().toggleLike('song-a');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(store.getState().catalog.find((s) => s.id === 'song-a').liked, true);
  assert.equal(store.getState().chartsCatalog.find((s) => s.id === 'song-a').liked, true);
  assert.ok(store.getState().dataError);
  assert.ok(postCalls.some((c) => c.url.includes('/v1/songs/song-a/like') && c.method === 'PUT'));
});

test('fetchSongLyrics fetches parsed LRC lines from backend', async () => {
  const api = loadTsModule('src/lib/api-client.ts', {
    fetch: async (url) => {
      if (url.includes('/v1/songs/song-1/lyrics')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              songId: 'song-1',
              rawLrc: '[00:00.00]Chuyện Đôi Ta',
              lines: [{ time: 0, text: 'Chuyện Đôi Ta' }],
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({ success: false }) };
    },
  });

  const lyrics = await api.fetchSongLyrics('song-1');
  assert.equal(lyrics.songId, 'song-1');
  assert.deepEqual(lyrics.lines, [{ time: 0, text: 'Chuyện Đôi Ta' }]);
  assert.equal(await api.fetchSongLyrics('missing'), null);
});

test('useAuthStore handles login, register, Google OAuth, hydrateAuth, 401 cleanup, and logout', async () => {
  const storeMap = new Map();
  const mockStorage = {
    getItem: (k) => storeMap.get(k) ?? null,
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: (k) => storeMap.delete(k),
  };

  let authMeStatus = 200;
  const authRequests = [];
  const { useAuthStore } = loadTsModule('src/store/useAuthStore.ts', {
    window: { localStorage: mockStorage },
    localStorage: mockStorage,
    fetch: async (url, init = {}) => {
      authRequests.push({ url, headers: init.headers ?? {}, body: init.body, credentials: init.credentials });
      if (url.includes('/v1/auth/logout')) {
        return { ok: true, json: async () => ({ success: true, data: { revoked: true } }) };
      }
      if (url.includes('/v1/auth/google')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              accessToken: 'jwt-google-123',
              user: {
                id: 'user-dat-01',
                email: 'dat.nguyen@dtu.edu.vn',
                fullName: 'Nguyễn Tuấn Đạt',
                role: 'USER',
                planTier: 'FREE',
                vipExpiresAt: null,
                avatarUrl: null,
              },
            },
          }),
        };
      }
      if (url.includes('/v1/auth/login')) {
        const parsed = JSON.parse(init.body);
        if (parsed.password !== 'secret123') {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: { statusCode: 401, message: 'Invalid email or password' },
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              accessToken: 'jwt-login-456',
              user: {
                id: 'user-2',
                email: parsed.email,
                fullName: 'Nguyễn Văn A',
                role: 'USER',
                planTier: 'FREE',
                vipExpiresAt: null,
                avatarUrl: null,
              },
            },
          }),
        };
      }
      if (url.includes('/v1/auth/register')) {
        const parsed = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              accessToken: 'jwt-reg-789',
              user: {
                id: 'user-3',
                email: parsed.email,
                fullName: parsed.fullName,
                role: 'USER',
                planTier: 'FREE',
                vipExpiresAt: null,
                avatarUrl: null,
              },
            },
          }),
        };
      }
      if (url.includes('/v1/auth/me')) {
        if (authMeStatus !== 200) {
          return {
            ok: false,
            status: authMeStatus,
            json: async () => ({ success: false, error: { statusCode: authMeStatus } }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              id: 'user-dat-01',
              email: 'dat.nguyen@dtu.edu.vn',
              fullName: 'Nguyễn Tuấn Đạt',
              role: 'USER',
              planTier: 'FREE',
              vipExpiresAt: null,
              avatarUrl: null,
            },
          }),
        };
      }
      if (url.includes('/v1/songs/charts') || url.includes('/v1/songs')) {
        return { ok: true, json: async () => ({ success: true, data: SAMPLE_SONGS }) };
      }
      if (url.includes('/v1/playlists')) {
        return { ok: true, json: async () => ({ success: true, data: SAMPLE_PLAYLISTS }) };
      }
      return { ok: false, status: 404, json: async () => ({ success: false }) };
    },
  });

  useAuthStore.getState().openAuthModal('login');
  assert.equal(useAuthStore.getState().isAuthModalOpen, true);

  const badLogin = await useAuthStore.getState().login('dat@dtu.edu.vn', 'wrong');
  assert.equal(badLogin, false);
  assert.equal(useAuthStore.getState().authError, 'Invalid email or password');
  assert.equal(storeMap.has('dmptify_access_token'), false);

  const goodLogin = await useAuthStore.getState().login('nguyenvana@dtu.edu.vn', 'secret123');
  assert.equal(goodLogin, true);
  assert.equal(storeMap.has('dmptify_access_token'), false);
  assert.equal(useAuthStore.getState().isAuthModalOpen, false);
  assert.equal(useAuthStore.getState().user.fullName, 'Nguyễn Văn A');

  const regOk = await useAuthStore.getState().register('Nguyễn Văn B', 'b@dtu.edu.vn', 'secret123');
  assert.equal(regOk, false);
  assert.equal(storeMap.has('dmptify_access_token'), false);

  assert.equal(await useAuthStore.getState().loginWithGoogle(), false);
  const googleOk = await useAuthStore.getState().loginWithGoogle('test-identity');
  assert.equal(googleOk, true);
  assert.equal(storeMap.has('dmptify_access_token'), false);
  assert.equal(useAuthStore.getState().user.email, 'dat.nguyen@dtu.edu.vn');

  const hydrated = await useAuthStore.getState().hydrateAuth();
  assert.equal(hydrated.fullName, 'Nguyễn Tuấn Đạt');

  authMeStatus = 401;
  const expired = await useAuthStore.getState().hydrateAuth();
  assert.equal(expired, null);
  assert.equal(storeMap.has('dmptify_access_token'), false);

  await useAuthStore.getState().logout();
  assert.equal(useAuthStore.getState().user, null);
  assert.ok(authRequests.some((r) => r.url.includes('/v1/auth/me') && r.credentials === 'include'));
  assert.ok(authRequests.some((r) => r.url.includes('/v1/auth/logout')));
});

test('portal auth sends consent, remember preference, and preserves leading zeroes in OTP', async () => {
  const calls = [];
  const api = loadTsModule('src/lib/api-client.ts', {
    fetch: async (url, init) => {
      calls.push({ path: new URL(url).pathname, body: JSON.parse(init.body) });
      return { ok: true, json: async () => ({ success: true, data: {} }) };
    },
  });
  await api.startRegistration({ fullName: 'Listener', email: 'listener@example.test', password: 'sample password', acceptTerms: true });
  await api.loginAccount({ email: 'listener@example.test', password: 'sample password', rememberMe: false });
  await api.submitAuthOtp('challenge', '012345', 'replacement password');
  assert.equal(calls[0].body.acceptTerms, true);
  assert.equal(calls[1].body.rememberMe, false);
  assert.equal(calls[2].path, '/api/v1/auth/reset-password');
  assert.equal(calls[2].body.otp, '012345');
});

test('jam api methods handle create, get, join, and action', async () => {
  const requests = [];
  const api = loadTsModule('src/lib/api-client.ts', {
    fetch: async (url, init = {}) => {
      requests.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
      if (url.includes('/v1/jam/rooms/DMPT-TEST/join')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: { id: 'room-1', code: 'DMPT-TEST', hostName: 'Host', members: [{ id: 'm1', name: 'Member' }] },
          }),
        };
      }
      if (url.includes('/v1/jam/rooms/DMPT-TEST/action')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: { id: 'room-1', code: 'DMPT-TEST', isPlaying: true, currentTime: 15 },
          }),
        };
      }
      if (url.includes('/v1/jam/rooms')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: { id: 'room-1', code: 'DMPT-TEST', hostName: 'Host', members: [] },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({ success: false }) };
    },
  });

  const created = await api.createJamRoomApi({ hostName: 'Host' });
  assert.equal(created.ok, true);
  assert.equal(created.data.code, 'DMPT-TEST');

  const joined = await api.joinJamRoomApi('DMPT-TEST', { memberName: 'Member' });
  assert.equal(joined.ok, true);
  assert.equal(joined.data.members.length, 1);

  const actionRes = await api.sendJamActionApi('DMPT-TEST', { type: 'PLAY', time: 15 });
  assert.equal(actionRes.ok, true);
  assert.equal(actionRes.data.isPlaying, true);
});

test('api-client retries once after 401 by calling /v1/auth/refresh', async () => {
  const calls = [];
  let profileAttempts = 0;
  const api = loadTsModule('src/lib/api-client.ts', {
    fetch: async (url, init = {}) => {
      calls.push({ url, method: init.method ?? 'GET', credentials: init.credentials });
      if (url.includes('/v1/auth/refresh')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { refreshed: true } }),
        };
      }
      if (url.includes('/v1/users/profile')) {
        profileAttempts += 1;
        if (profileAttempts === 1) {
          return {
            ok: false,
            status: 401,
            json: async () => ({ success: false, message: 'Token expired' }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 'u1', email: 'dat@dtu.edu.vn', fullName: 'Nguyễn Tuấn Đạt', role: 'USER', planTier: 'VIP' },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({ success: false }) };
    },
  });

  const res = await api.updateUserProfileApi({ fullName: 'Nguyễn Tuấn Đạt' });
  assert.equal(res.ok, true);
  assert.equal(res.data.fullName, 'Nguyễn Tuấn Đạt');
  assert.equal(calls.filter((c) => c.url.includes('/v1/auth/refresh')).length, 1);
  assert.equal(calls.filter((c) => c.url.includes('/v1/users/profile')).length, 2);
});

test('api-client covers charts filters, playlist detail, profile, and admin endpoints', async () => {
  const requests = [];
  const api = loadTsModule('src/lib/api-client.ts', {
    fetch: async (url, init = {}) => {
      requests.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null });
      if (url.includes('/v1/songs/charts')) {
        return { ok: true, json: async () => ({ success: true, data: [SAMPLE_SONGS[0]] }) };
      }
      if (url.includes('/v1/playlists/pl-1')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: { ...SAMPLE_PLAYLISTS[0], id: 'pl-1', songs: SAMPLE_SONGS },
          }),
        };
      }
      if (url.includes('/v1/users/change-password')) {
        return { ok: true, json: async () => ({ success: true, data: { updated: true } }) };
      }
      if (url.includes('/v1/admin/overview')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: { stats: { totalUsers: 5, vipUsers: 2, totalSongs: 15, totalRevenueVnd: 99000 }, topSongs: [], moodDistribution: [], recentPayments: [] },
          }),
        };
      }
      if (url.includes('/v1/admin/songs')) {
        return { ok: true, json: async () => ({ success: true, data: { ...SAMPLE_SONGS[0], id: 'song-new' } }) };
      }
      return { ok: true, json: async () => ({ success: true, data: {} }) };
    },
  });

  const charts = await api.fetchCharts(undefined, { period: 'week', mood: 'chill' });
  assert.equal(charts.length, 1);
  assert.ok(requests[0].url.includes('/v1/songs/charts'));
  assert.ok(requests[0].url.includes('period=week'));
  assert.ok(requests[0].url.includes('mood=chill'));

  const detail = await api.fetchPlaylistDetail('pl-1');
  assert.equal(detail.ok, true);
  assert.equal(detail.data.id, 'pl-1');
  assert.equal(detail.data.songs.length, 2);

  const pwRes = await api.changePasswordApi({ currentPassword: 'old', newPassword: 'newpassword123' });
  assert.equal(pwRes.ok, true);

  const overview = await api.fetchAdminOverviewApi();
  assert.equal(overview.ok, true);
  assert.equal(overview.data.stats.totalUsers, 5);

  const createdSong = await api.createAdminSongApi({
    title: 'Bài mới',
    artist: 'Ca sĩ',
    audioUrl: 'https://example.com/song.mp3',
    isVipOnly: true,
  });
  assert.equal(createdSong.ok, true);
  assert.equal(createdSong.data.id, 'song-new');
});

test('searchYouTubeMusic maps tracks, pagination metadata, structured errors, and abort signal', async () => {
  const api = loadTsModule('src/lib/api-client.ts', {
    fetch: async (url, init = {}) => {
      if (init.signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      if (url.includes('q=disabled')) {
        return {
          ok: false,
          status: 503,
          json: async () => ({
            success: false,
            error: {
              statusCode: 503,
              code: 'YOUTUBE_DISABLED',
              message: 'Tính năng tìm kiếm YouTube hiện đang tắt.',
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: [
            {
              id: 'yt-abc123XYZ89',
              videoId: 'abc123XYZ89',
              title: 'Em Của Ngày Hôm Qua',
              channelTitle: 'Sơn Tùng M-TP Official',
              thumbnailUrl: 'https://i.ytimg.com/vi/abc123XYZ89/hqdefault.jpg',
              durationSeconds: 232,
              embeddable: true,
              available: true,
              publishedAt: '2014-01-19T00:00:00Z',
              sourceType: 'youtube-video',
              playableDirect: false,
              youtubeUrl: 'https://www.youtube.com/watch?v=abc123XYZ89',
            },
          ],
          meta: {
            nextPageToken: 'CAUQAA',
            totalResults: 120,
          },
        }),
      };
    },
  });

  const okRes = await api.searchYouTubeMusic({ q: 'Em Của Ngày Hôm Qua', pageToken: 'CAAQAA', maxResults: 10 });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.items.length, 1);
  assert.equal(okRes.items[0].id, 'yt-abc123XYZ89');
  assert.equal(okRes.items[0].youtubeVideoId, 'abc123XYZ89');
  assert.equal(okRes.items[0].title, 'Em Của Ngày Hôm Qua');
  assert.equal(okRes.items[0].artist, 'Sơn Tùng M-TP Official');
  assert.equal(okRes.items[0].duration, 232);
  assert.equal(okRes.nextPageToken, 'CAUQAA');
  assert.equal(okRes.totalResults, 120);

  const disabledRes = await api.searchYouTubeMusic({ q: 'disabled' });
  assert.equal(disabledRes.ok, false);
  assert.equal(disabledRes.code, 'YOUTUBE_DISABLED');
  assert.equal(disabledRes.error, 'Tính năng tìm kiếm YouTube hiện đang tắt.');

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => api.searchYouTubeMusic({ q: 'abort', signal: controller.signal }));
});

test('conversation-api classifies all 10 AI error codes, Retry eligibility, and ignores trailing read failure after done event', async () => {
  const conv = loadTsModule('src/lib/conversation-api.ts', {
    TextDecoder,
    DOMException,
    fetch: async (_url, init) => {
      const parsed = JSON.parse(init.body);
      if (parsed.message === 'disabled') {
        return {
          ok: false,
          status: 503,
          json: async () => ({ error: { code: 'AI_CHAT_DISABLED', message: 'Trợ lý AI đang tắt.' } }),
        };
      }
      if (parsed.message === 'quota') {
        return {
          ok: false,
          status: 429,
          json: async () => ({ error: { code: 'GEMINI_QUOTA_EXCEEDED' } }),
        };
      }
      if (parsed.message === 'timeout') {
        return {
          ok: false,
          status: 504,
          json: async () => ({ error: { code: 'GEMINI_TIMEOUT' } }),
        };
      }
      if (parsed.message === 'network') {
        throw new Error('ECONNREFUSED');
      }
      // Stream emits delta + recommendations + done, then throws on trailing read
      let step = 0;
      const encoder = new TextEncoder();
      return {
        ok: true,
        status: 200,
        body: {
          getReader: () => ({
            read: async () => {
              step += 1;
              if (step === 1) {
                const payload =
                  JSON.stringify({ type: 'intent', intent: 'MUSIC_RECOMMENDATION' }) + '\n' +
                  JSON.stringify({ type: 'delta', text: 'Gợi ý **Bánh Mì Không - Đạt G**' }) + '\n' +
                  JSON.stringify({ type: 'recommendations', tracks: [{ id: 'yt-12345678901', videoId: '12345678901', title: 'Bánh Mì Không', channelTitle: 'Đạt G', thumbnailUrl: '', durationSeconds: 245, embeddable: true, available: true, publishedAt: '', sourceType: 'youtube-video', playableDirect: false, youtubeUrl: 'https://www.youtube.com/watch?v=12345678901' }] }) + '\n' +
                  JSON.stringify({ type: 'done', provider: 'gemini', intent: 'MUSIC_RECOMMENDATION' }) + '\n';
                return { done: false, value: encoder.encode(payload) };
              }
              throw new Error('Socket closed abruptly after done');
            },
            cancel: async () => undefined,
            releaseLock: () => undefined,
          }),
        },
      };
    },
  });

  // Verify non-retryable classifications
  assert.equal(conv.classifyAiError('AI_CHAT_DISABLED', 503).code, 'AI_DISABLED');
  assert.equal(conv.classifyAiError('AI_CHAT_DISABLED', 503).retryable, false);
  assert.equal(conv.classifyAiError('GEMINI_API_KEY_MISSING', 503).code, 'API_KEY_MISSING');
  assert.equal(conv.classifyAiError('GEMINI_API_KEY_MISSING', 503).retryable, false);
  assert.equal(conv.classifyAiError('GEMINI_API_KEY_INVALID', 503).code, 'API_KEY_INVALID');
  assert.equal(conv.classifyAiError('GEMINI_API_KEY_INVALID', 503).retryable, false);
  assert.equal(conv.classifyAiError('GEMINI_MODEL_NOT_FOUND', 503).code, 'MODEL_NOT_FOUND');
  assert.equal(conv.classifyAiError('GEMINI_MODEL_NOT_FOUND', 503).retryable, false);
  assert.equal(conv.classifyAiError('GEMINI_QUOTA_EXCEEDED', 429).code, 'QUOTA_EXCEEDED');
  assert.equal(conv.classifyAiError('GEMINI_QUOTA_EXCEEDED', 429).retryable, false);

  // Verify retryable classifications
  assert.equal(conv.classifyAiError('GEMINI_RATE_LIMITED', 429).code, 'RATE_LIMITED');
  assert.equal(conv.classifyAiError('GEMINI_RATE_LIMITED', 429).retryable, true);
  assert.equal(conv.classifyAiError('NETWORK_ERROR', 503).code, 'NETWORK_ERROR');
  assert.equal(conv.classifyAiError('NETWORK_ERROR', 503).retryable, true);
  assert.equal(conv.classifyAiError('GEMINI_TIMEOUT', 504).code, 'TIMEOUT');
  assert.equal(conv.classifyAiError('GEMINI_TIMEOUT', 504).retryable, true);
  assert.equal(conv.classifyAiError('STREAM_INTERRUPTED', 502).code, 'STREAM_INTERRUPTED');
  assert.equal(conv.classifyAiError('STREAM_INTERRUPTED', 502).retryable, true);
  assert.equal(conv.classifyAiError('INTERNAL_SERVER_ERROR', 500).code, 'INTERNAL_SERVER_ERROR');
  assert.equal(conv.classifyAiError('INTERNAL_SERVER_ERROR', 500).retryable, true);

  // Verify disabled does not allow retry
  const signal = new AbortController().signal;
  await assert.rejects(
    () => conv.streamConversation('conv-1234567890123456', 'disabled', [], signal, () => {}),
    (err) => err.code === 'AI_DISABLED' && err.retryable === false,
  );

  // Verify quota exceeded
  await assert.rejects(
    () => conv.streamConversation('conv-1234567890123456', 'quota', [], signal, () => {}),
    (err) => err.code === 'QUOTA_EXCEEDED' && err.retryable === false,
  );

  // Verify network error is retryable
  await assert.rejects(
    () => conv.streamConversation('conv-1234567890123456', 'network', [], signal, () => {}),
    (err) => err.code === 'NETWORK_ERROR' && err.retryable === true,
  );

  // Verify completion stops cleanly without throwing even if socket drops afterwards
  let collected = '';
  let recs = [];
  const intent = await conv.streamConversation(
    'conv-1234567890123456',
    'ok',
    [],
    signal,
    (chunk) => { collected += chunk; },
    (tracks) => { recs = tracks; },
  );
  assert.equal(intent, 'MUSIC_RECOMMENDATION');
  assert.equal(collected, 'Gợi ý **Bánh Mì Không - Đạt G**');
  assert.equal(recs.length, 1);
  assert.equal(recs[0].videoId, '12345678901');
});
