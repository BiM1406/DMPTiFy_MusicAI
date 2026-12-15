import type { LyricLine, MoodType, Playlist, Song } from '../types/music';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  success: false;
  error?: {
    statusCode?: number;
    message?: string;
    code?: string;
  };
}

export interface FetchSongsParams {
  mood?: string;
  q?: string;
  view?: string;
  signal?: AbortSignal;
}

export interface CreateBackendPlaylistInput {
  title: string;
  description?: string;
  coverUrl?: string;
  mood?: MoodType;
  songIds?: string[];
}

export interface ToggleSongLikeResult {
  songId: string;
  liked: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  planTier: 'FREE' | 'VIP';
  vipExpiresAt: string | null;
  avatarUrl: string | null;
}

export interface AuthSessionResult {
  accessToken: string;
  user: AuthUser;
}

export interface SongLyricsResult {
  songId: string;
  rawLrc: string;
  lines: LyricLine[];
  isSynced?: boolean;
  plainLyrics?: string | null;
}

export type ApiMutationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; statusCode?: number; code?: string };

export interface AiMoodChatResult {
  replyText: string;
  detectedMood: string;
  moodCode: MoodType;
  targetBpm: number;
  provider: 'gemini-2.5-flash' | 'fallback-engine';
  recommendedSongs: Song[];
  generatedPlaylist: Playlist | null;
  conversationId?: string;
}

const DEFAULT_API_BASE_URL = 'http://localhost:3001/api';
const ACCESS_TOKEN_STORAGE_KEY = 'dmptify_access_token';

export function getApiBaseUrl(): string {
  const envUrl =
    typeof process !== 'undefined' && process.env
      ? process.env.NEXT_PUBLIC_API_URL
      : undefined;
  const trimmed =
    typeof envUrl === 'string' ? envUrl.trim().replace(/\/+$/, '') : '';
  if (trimmed) {
    return trimmed;
  }

  if (typeof window !== 'undefined') {
    const winUrl = (
      window as unknown as { __DMPTIFY_API_URL__?: unknown }
    ).__DMPTIFY_API_URL__;
    if (typeof winUrl === 'string' && winUrl.trim()) {
      return winUrl.trim().replace(/\/+$/, '');
    }
  }

  return DEFAULT_API_BASE_URL;
}

function getStorage(): Storage | null {
  if (typeof window !== 'undefined') {
    try {
      return window.localStorage ?? null;
    } catch {
      return null;
    }
  }
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      return (globalThis as unknown as { localStorage?: Storage }).localStorage ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

export function getStoredAccessToken(): string | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    const token = (typeof window !== 'undefined' ? window.sessionStorage?.getItem(ACCESS_TOKEN_STORAGE_KEY) : null)
      ?? storage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredAccessToken(token: string | null): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    const session = typeof window !== 'undefined' ? window.sessionStorage : null;
    session?.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    storage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    if (token && token.trim()) {
      session?.setItem(ACCESS_TOKEN_STORAGE_KEY, token.trim());
    }
  } catch {
    // Storage access can fail in restricted browser contexts.
  }
}

function getOptionalAuthHeaders(): Record<string, string> {
  const token = getStoredAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function buildSongsPath(params?: FetchSongsParams): string {
  if (!params) {
    return '/v1/songs';
  }
  const entries: Array<[string, string]> = [];
  if (params.mood && params.mood !== 'all') {
    entries.push(['mood', params.mood]);
  }
  if (params.q && params.q.trim()) {
    entries.push(['q', params.q.trim()]);
  }
  if (params.view) {
    entries.push(['view', params.view]);
  }
  if (!entries.length) {
    return '/v1/songs';
  }
  if (typeof URLSearchParams !== 'undefined') {
    return `/v1/songs?${new URLSearchParams(entries).toString()}`;
  }
  const queryString = entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  return `/v1/songs?${queryString}`;
}

async function requestApiDetailed<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
    headers?: Record<string, string>;
    skipRefresh?: boolean;
  } = {},
): Promise<ApiMutationResult<T>> {
  if (typeof fetch !== 'function') {
    return { ok: false, error: 'Trình duyệt không hỗ trợ kết nối API.' };
  }
  if (options.signal?.aborted) {
    return { ok: false, error: 'Yêu cầu đã bị hủy.' };
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const onExternalAbort = () => {
    controller?.abort();
  };

  if (controller && options.signal) {
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  if (controller && typeof setTimeout === 'function') {
    const timeoutMs = options.timeoutMs ?? 6000;
    timerId = setTimeout(() => controller.abort(), timeoutMs);
  }

  try {
    const headers: Record<string, string> = {
      ...getOptionalAuthHeaders(),
      ...options.headers,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      ...(controller ? { signal: controller.signal } : {}),
    });

    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: T;
      error?: ApiErrorEnvelope['error'];
    } | null;

    if (!response.ok) {
      if (
        response.status === 401 &&
        !options.skipRefresh &&
        !path.startsWith('/v1/auth/')
      ) {
        try {
          const refreshRes = await fetch(`${getApiBaseUrl()}/v1/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (refreshRes.ok) {
            return requestApiDetailed<T>(path, { ...options, skipRefresh: true });
          }
        } catch {
          // Ignore refresh network failures and surface original 401
        }
      }
      const errorMsg =
        typeof payload?.error?.message === 'string' && payload.error.message.trim()
          ? payload.error.message
          : `Yêu cầu thất bại (HTTP ${response.status})`;
      return { ok: false, error: errorMsg, statusCode: response.status, code: payload?.error?.code };
    }

    if (!payload || payload.success !== true || !('data' in payload)) {
      return { ok: false, error: 'Dữ liệu phản hồi từ máy chủ không hợp lệ.' };
    }

    return { ok: true, data: payload.data as T };
  } catch {
    return {
      ok: false,
      error: 'Không thể kết nối máy chủ Backend. Anh kiểm tra lại dịch vụ cổng 3001 nhé.',
    };
  } finally {
    if (timerId !== null && typeof clearTimeout === 'function') {
      clearTimeout(timerId);
    }
    if (controller && options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function requestApi<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
    headers?: Record<string, string>;
  } = {},
): Promise<T | null> {
  const result = await requestApiDetailed<T>(path, options);
  return result.ok ? result.data : null;
}

export async function fetchSongs(
  params?: FetchSongsParams,
): Promise<Song[] | null> {
  const data = await requestApi<Song[]>(buildSongsPath(params), {
    signal: params?.signal,
    ...(params?.q?.trim() ? { timeoutMs: 10000 } : {}),
  });
  return Array.isArray(data) ? data : null;
}

export const fetchCatalogStatus = (signal?: AbortSignal) =>
  requestApiDetailed<Song[]>('/v1/songs', { signal });

export const fetchPlaylistStatus = (signal?: AbortSignal) =>
  requestApiDetailed<Playlist[]>('/v1/playlists', { signal });

export async function fetchCharts(
  signal?: AbortSignal,
  filters?: { period?: string; mood?: string },
): Promise<Song[] | null> {
  const params = new URLSearchParams();
  if (filters?.period && filters.period !== 'all') params.set('period', filters.period);
  if (filters?.mood && filters.mood !== 'all') params.set('mood', filters.mood);
  const qs = params.toString();
  const data = await requestApi<Song[]>(`/v1/songs/charts${qs ? `?${qs}` : ''}`, { signal });
  return Array.isArray(data) ? data : null;
}

export async function fetchPlaylistDetail(
  id: string,
  signal?: AbortSignal,
): Promise<ApiMutationResult<Playlist & { songs: Song[] }>> {
  return requestApiDetailed<Playlist & { songs: Song[] }>(
    `/v1/playlists/${encodeURIComponent(id)}`,
    { signal },
  );
}

export async function fetchPlaylists(
  signal?: AbortSignal,
): Promise<Playlist[] | null> {
  const data = await requestApi<Playlist[]>('/v1/playlists', { signal });
  return Array.isArray(data) ? data : null;
}

export async function fetchSongLyrics(
  songId: string,
  signal?: AbortSignal,
): Promise<SongLyricsResult | null> {
  if (!songId.trim()) {
    return null;
  }
  return requestApi<SongLyricsResult>(
    `/v1/songs/${encodeURIComponent(songId)}/lyrics`,
    { signal },
  );
}

export async function resolveEmbeddableSong(
  songId: string,
): Promise<Song | null> {
  if (!songId.trim()) {
    return null;
  }
  return requestApi<Song>(
    `/v1/songs/${encodeURIComponent(songId)}/resolve-embeddable`,
    {
      method: 'POST',
      timeoutMs: 10000,
    },
  );
}

export async function recordSongPlay(songId: string, requestKey: string) {
  if (!songId.trim()) {
    return null;
  }
  return requestApi<{ id: string; thresholdSeconds: number; qualified: boolean }>(`/v1/songs/${encodeURIComponent(songId)}/play`, {
    method: 'POST', body: { requestKey }, headers: guestHeaders(),
  });
}

let guestId: string | null = null;
function guestHeaders() {
  if (typeof window !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function') {
    try {
      guestId ??= window.sessionStorage.getItem('dmptify-listening-guest') || globalThis.crypto.randomUUID();
      window.sessionStorage.setItem('dmptify-listening-guest', guestId);
    } catch { guestId ??= globalThis.crypto.randomUUID(); }
  }
  return guestId ? { 'X-Guest-Id': guestId } : undefined;
}

export const completeListening = (id: string, listenedSeconds: number) =>
  requestApiDetailed<{ qualified: boolean }>(`/v1/listening/${encodeURIComponent(id)}/complete`, {
    method: 'POST', body: { listenedSeconds }, headers: guestHeaders(),
  });

export interface PlaybackPreferencesDto {
  volume: number;
  mode: 'NORMAL' | 'SHUFFLE' | 'REPEAT_ALL' | 'REPEAT_ONE';
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
}

export const fetchPlaybackPreferences = () => requestApi<PlaybackPreferencesDto>('/v1/users/me/playback-preferences');
export const savePlaybackPreferences = (body: PlaybackPreferencesDto) =>
  requestApiDetailed<PlaybackPreferencesDto>('/v1/users/me/playback-preferences', { method: 'PATCH', body });
export const fetchListeningHistory = (cursor?: string) =>
  requestApi<{ items: { id: string; songId: string; qualifiedAt: string; song: { title: string; artist: string } }[]; nextCursor: string | null }>(
    '/v1/listening/history' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
  );
export const createVipCheckout = () =>
  requestApiDetailed<{ paymentUrl: string; txnRef: string }>('/v1/payments/vnpay/create-url', { method: 'POST', body: {} });

export interface VnpayReturnVerificationDto {
  verified: boolean;
  code: string;
  txnRef: string;
}

export function verifyVnpayReturnApi(
  queryString: string,
): Promise<ApiMutationResult<VnpayReturnVerificationDto>> {
  const params = new URLSearchParams(queryString);
  params.set('format', 'json');
  return requestApiDetailed<VnpayReturnVerificationDto>(
    `/v1/payments/vnpay/return?${params.toString()}`,
  );
}

export async function toggleSongLike(
  songId: string,
  liked?: boolean,
): Promise<ToggleSongLikeResult | null> {
  if (!songId.trim()) {
    return null;
  }
  return requestApi<ToggleSongLikeResult>(
    `/v1/songs/${encodeURIComponent(songId)}/like`,
    liked === undefined ? { method: 'POST' } : { method: 'PUT', body: { liked } },
  );
}

export async function createBackendPlaylist(
  input: CreateBackendPlaylistInput,
): Promise<Playlist | null> {
  const title = input.title.trim();
  if (!title) {
    return null;
  }
  return requestApi<Playlist>('/v1/playlists', {
    method: 'POST',
    body: {
      title: title.slice(0, 80),
      ...(input.description ? { description: input.description } : {}),
      ...(input.coverUrl ? { coverUrl: input.coverUrl } : {}),
      ...(input.mood ? { mood: input.mood } : {}),
      ...(input.songIds ? { songIds: input.songIds } : {}),
    },
  });
}

export const updateBackendPlaylist = (playlist: Playlist, songIds: string[]) =>
  requestApiDetailed<Playlist>(`/v1/playlists/${encodeURIComponent(playlist.id)}/songs`, {
    method: 'PATCH', body: { songIds, revision: playlist.revision },
  });

export const updatePlaylistVisibility = (playlist: Playlist, isPublic: boolean) =>
  requestApiDetailed<Playlist>(`/v1/playlists/${encodeURIComponent(playlist.id)}/visibility`, {
    method: 'PATCH', body: { visibility: isPublic ? 'PUBLIC' : 'PRIVATE' },
  });

export async function sendAiMoodChat(
  message: string,
  options?: { createPlaylist?: boolean; signal?: AbortSignal; conversationId?: string },
): Promise<AiMoodChatResult | null> {
  const trimmed = message.trim();
  if (!trimmed) {
    return null;
  }
  return requestApi<AiMoodChatResult>('/v1/ai/chat', {
    method: 'POST',
    body: {
      message: trimmed,
      conversationId: options?.conversationId,
      ...(options?.createPlaylist !== undefined
        ? { createPlaylist: options.createPlaylist }
        : {}),
    },
    signal: options?.signal,
    timeoutMs: 10000,
  });
}

export interface ConversationDto { id: string; title: string; }
export const fetchConversations = () => requestApi<ConversationDto[]>('/v1/ai/conversations');
export const fetchConversation = (id: string) =>
  requestApi<ConversationDto & { turns: { id: string; userMessage: string; aiReply: string; detectedMood: string; targetBpm: number }[] }>(
    `/v1/ai/conversations/${encodeURIComponent(id)}`,
  );
export const deleteConversation = (id: string) =>
  requestApiDetailed<{ deleted: boolean }>(`/v1/ai/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });

export async function loginAccount(input: {
  rememberMe?: boolean;
  email: string;
  password: string;
}): Promise<ApiMutationResult<AuthSessionResult>> {
  return requestApiDetailed<AuthSessionResult>('/v1/auth/login', {
    method: 'POST',
    body: {
      email: input.email.trim(),
      password: input.password,
      rememberMe: input.rememberMe,
    },
  });
}

export interface OtpChallenge {
  challengeId: string;
  emailMasked: string;
  expiresAt: number;
  resendAt: number;
  serverTime: number;
  deliveryFailed: boolean;
}

export const startRegistration = (body: { fullName: string; email: string; password: string; acceptTerms: boolean }) =>
  requestApiDetailed<OtpChallenge>('/v1/auth/register', { method: 'POST', body, timeoutMs: 25000 });
export const startPasswordReset = (email: string) =>
  requestApiDetailed<OtpChallenge>('/v1/auth/forgot-password', { method: 'POST', body: { email } });
export const resendAuthOtp = (challengeId: string, reset: boolean) =>
  requestApiDetailed<OtpChallenge>(reset ? '/v1/auth/resend-reset-otp' : '/v1/auth/resend-otp', {
    method: 'POST', body: { challengeId }, timeoutMs: 25000,
  });
export const submitAuthOtp = (challengeId: string, otp: string, newPassword?: string) =>
  requestApiDetailed<{ verified: boolean }>(newPassword === undefined ? '/v1/auth/verify-email' : '/v1/auth/reset-password', {
    method: 'POST', body: { challengeId, otp, newPassword },
  });

export async function registerAccount(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<ApiMutationResult<AuthSessionResult>> {
  return requestApiDetailed<AuthSessionResult>('/v1/auth/register', {
    method: 'POST',
    body: {
      fullName: input.fullName.trim(),
      email: input.email.trim(),
      password: input.password,
    },
  });
}

export async function loginWithGoogleToken(
  idToken: string,
): Promise<ApiMutationResult<AuthSessionResult>> {
  return requestApiDetailed<AuthSessionResult>('/v1/auth/google', {
    method: 'POST',
    body: { idToken: idToken.trim() },
  });
}

export async function fetchCurrentUserDetailed(
  signal?: AbortSignal,
): Promise<ApiMutationResult<AuthUser>> {
  return requestApiDetailed<AuthUser>('/v1/auth/me', { signal });
}

export const logoutAccount = () => requestApiDetailed<{ revoked: boolean }>('/v1/auth/logout', { method: 'POST' });

export async function fetchCurrentUser(
  signal?: AbortSignal,
): Promise<AuthUser | null> {
  const res = await fetchCurrentUserDetailed(signal);
  return res.ok ? res.data : null;
}

export interface JamMemberDto {
  id: string;
  name: string;
  avatar?: string;
  isHost: boolean;
  joinedAt: number;
}

export interface JamReactionDto {
  id: string;
  emoji: string;
  sender: string;
  timestamp: number;
}

export interface JamRoomDto {
  revision?: number;
  id: string;
  code: string;
  hostId: string;
  hostName: string;
  currentSong: Song | null;
  currentTime: number;
  isPlaying: boolean;
  lastUpdated: number;
  members: JamMemberDto[];
  queue: Song[];
  reactions: JamReactionDto[];
}

export async function createJamRoomApi(
  payload: {
    hostName?: string;
    hostId?: string;
    initialSong?: Song | null;
    isPlaying?: boolean;
    currentTime?: number;
  },
): Promise<ApiMutationResult<JamRoomDto>> {
  return requestApiDetailed<JamRoomDto>('/v1/jam/rooms', {
    method: 'POST',
    body: payload,
  });
}

export async function getJamRoomApi(code: string): Promise<JamRoomDto | null> {
  const res = await requestApiDetailed<JamRoomDto>(
    `/v1/jam/rooms/${encodeURIComponent(code)}`,
  );
  return res.ok ? res.data : null;
}

export async function joinJamRoomApi(
  code: string,
  payload: { memberName?: string; memberId?: string },
): Promise<ApiMutationResult<JamRoomDto>> {
  return requestApiDetailed<JamRoomDto>(
    `/v1/jam/rooms/${encodeURIComponent(code)}/join`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function leaveJamRoomApi(
  code: string,
  memberId: string,
): Promise<ApiMutationResult<JamRoomDto>> {
  return requestApiDetailed<JamRoomDto>(
    `/v1/jam/rooms/${encodeURIComponent(code)}/leave`,
    {
      method: 'POST',
      body: { memberId },
    },
  );
}

export interface JamActionPayload {
    type: string;
    time?: number;
    song?: Song;
    emoji?: string;
    senderName?: string;
}

export async function sendJamActionApi(
  code: string,
  action: JamActionPayload,
  memberId?: string,
): Promise<ApiMutationResult<JamRoomDto>> {
  return requestApiDetailed<JamRoomDto>(
    `/v1/jam/rooms/${encodeURIComponent(code)}/action`,
    {
      method: 'POST',
      body: { action, memberId },
    },
  );
}

export interface YouTubeTrackDto {
  id: string;
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number;
  embeddable: boolean;
  available: boolean;
  publishedAt: string;
  sourceType: 'native-audio' | 'licensed-audio' | 'youtube-video' | 'metadata-only' | 'unavailable';
  playableDirect: boolean;
  youtubeUrl: string;
}

export type YouTubeSearchResult =
  | {
      ok: true;
      items: Song[];
      nextPageToken: string | null;
      totalResults: number;
    }
  | {
      ok: false;
      error: string;
      code?: string;
    };

export function mapYouTubeTrackToSong(track: YouTubeTrackDto): Song {
  return {
    id: track.id,
    title: track.title,
    artist: track.channelTitle,
    album: '',
    duration: track.durationSeconds,
    audioUrl: track.youtubeUrl,
    youtubeVideoId: track.videoId,
    coverUrl: track.thumbnailUrl,
    mood: 'chill',
    moodLabel: 'YouTube',
    bpm: 0,
  };
}

export async function searchYouTubeMusic(params: {
  q: string;
  pageToken?: string;
  maxResults?: number;
  signal?: AbortSignal;
}): Promise<YouTubeSearchResult> {
  if (typeof fetch !== 'function') {
    return { ok: false, error: 'Trình duyệt không hỗ trợ tìm kiếm trực tuyến.' };
  }
  const search = new URLSearchParams();
  search.set('q', params.q);
  if (params.pageToken) search.set('pageToken', params.pageToken);
  if (params.maxResults) search.set('maxResults', String(params.maxResults));

  try {
    const response = await fetch(`${getApiBaseUrl()}/v1/music/search?${search.toString()}`, {
      method: 'GET',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      signal: params.signal,
    });
    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: YouTubeTrackDto[];
      meta?: { nextPageToken?: string | null; totalResults?: number };
      error?: { message?: string; code?: string };
    } | null;

    if (!response.ok || !payload?.success || !Array.isArray(payload.data)) {
      return {
        ok: false,
        error: payload?.error?.message ?? 'Không thể tìm kiếm bài hát trên YouTube.',
        code: payload?.error?.code,
      };
    }

    return {
      ok: true,
      items: payload.data.map(mapYouTubeTrackToSong),
      nextPageToken: payload.meta?.nextPageToken ?? null,
      totalResults: payload.meta?.totalResults ?? payload.data.length,
    };
  } catch (error) {
    if (params.signal?.aborted) {
      throw error;
    }
    return {
      ok: false,
      error: 'Không thể kết nối máy chủ để tìm kiếm trên YouTube.',
    };
  }
}

export interface BillingTransactionDto {
  id: string;
  txnRef: string;
  userId: string;
  amountVnd: number;
  status: 'PENDING' | 'PAID' | 'FAILED';
  vnpTransactionNo: string | null;
  paidAt: string | null;
  createdAt: string;
  userEmail?: string;
  userFullName?: string;
}

export interface AdminUserDto extends AuthUser {
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
}

export interface AdminOverviewDto {
  stats: {
    totalUsers: number;
    vipUsers: number;
    suspendedUsers: number;
    totalSongs: number;
    vipSongs: number;
    totalPlaylists: number;
    totalPlays: number;
    paidTransactions: number;
    totalRevenueVnd: number;
  };
  topSongs: Array<{
    id: string;
    title: string;
    artist: string;
    mood: string;
    playCount: number;
    isVipOnly: boolean;
    coverUrl: string;
  }>;
  moodDistribution: Array<{ mood: string; count: number; plays: number }>;
  recentPayments: BillingTransactionDto[];
}

export async function updateUserProfileApi(payload: {
  fullName?: string;
  avatarUrl?: string | null;
}): Promise<ApiMutationResult<AuthUser>> {
  return requestApiDetailed<AuthUser>('/v1/users/profile', {
    method: 'PATCH',
    body: payload,
  });
}

export async function uploadUserAvatarApi(payload: {
  fileName: string;
  dataBase64: string;
}): Promise<ApiMutationResult<AuthUser>> {
  return requestApiDetailed<AuthUser>('/v1/users/avatar', {
    method: 'POST',
    body: payload,
  });
}

export async function changePasswordApi(payload: {
  currentPassword?: string;
  newPassword: string;
}): Promise<ApiMutationResult<{ changed: true; user: AuthUser }>> {
  return requestApiDetailed<{ changed: true; user: AuthUser }>('/v1/users/change-password', {
    method: 'POST',
    body: payload,
  });
}

export async function fetchBillingHistoryApi(): Promise<ApiMutationResult<BillingTransactionDto[]>> {
  return requestApiDetailed<BillingTransactionDto[]>('/v1/users/me/billing-history');
}

export async function fetchAdminOverviewApi(): Promise<ApiMutationResult<AdminOverviewDto>> {
  return requestApiDetailed<AdminOverviewDto>('/v1/admin/overview');
}

export async function fetchAdminUsersApi(params?: {
  q?: string;
  role?: string;
  planTier?: string;
  status?: string;
}): Promise<ApiMutationResult<AdminUserDto[]>> {
  const qs = new URLSearchParams();
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  if (params?.role) qs.set('role', params.role);
  if (params?.planTier) qs.set('planTier', params.planTier);
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString();
  return requestApiDetailed<AdminUserDto[]>(`/v1/admin/users${query ? `?${query}` : ''}`);
}

export async function updateAdminUserApi(
  userId: string,
  payload: { role?: 'USER' | 'ADMIN'; planTier?: 'FREE' | 'VIP'; status?: 'ACTIVE' | 'SUSPENDED'; vipDays?: number },
): Promise<ApiMutationResult<AdminUserDto>> {
  return requestApiDetailed<AdminUserDto>(`/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function fetchAdminSongsApi(params?: {
  q?: string;
  mood?: string;
  vipOnly?: boolean;
}): Promise<ApiMutationResult<Song[]>> {
  const qs = new URLSearchParams();
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  if (params?.mood && params.mood !== 'all') qs.set('mood', params.mood);
  if (params?.vipOnly !== undefined) qs.set('vipOnly', String(params.vipOnly));
  const query = qs.toString();
  return requestApiDetailed<Song[]>(`/v1/admin/songs${query ? `?${query}` : ''}`);
}

export async function createAdminSongApi(payload: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  audioUrl: string;
  coverUrl?: string;
  mood?: string;
  bpm?: number;
  isVipOnly?: boolean;
}): Promise<ApiMutationResult<Song>> {
  return requestApiDetailed<Song>('/v1/admin/songs', {
    method: 'POST',
    body: payload,
  });
}

export async function updateAdminSongApi(
  songId: string,
  payload: Partial<{
    title: string;
    artist: string;
    album: string;
    duration: number;
    audioUrl: string;
    coverUrl: string;
    mood: string;
    bpm: number;
    isVipOnly: boolean;
  }>,
): Promise<ApiMutationResult<Song>> {
  return requestApiDetailed<Song>(`/v1/admin/songs/${encodeURIComponent(songId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteAdminSongApi(
  songId: string,
): Promise<ApiMutationResult<{ deleted: true; id: string }>> {
  return requestApiDetailed<{ deleted: true; id: string }>(`/v1/admin/songs/${encodeURIComponent(songId)}`, {
    method: 'DELETE',
  });
}

export async function fetchAdminPaymentsApi(
  status?: string,
): Promise<ApiMutationResult<BillingTransactionDto[]>> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return requestApiDetailed<BillingTransactionDto[]>(`/v1/admin/payments${qs}`);
}
