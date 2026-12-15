'use client';

import { useEffect } from 'react';
import { searchYouTubeMusic } from '../lib/api-client';
import { useAudioStore } from '../store/useAudioStore';
import type { Song } from '../types/music';

interface CachedSearchPage {
  items: Song[];
  nextPageToken: string | null;
  expiresAt: number;
}

const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CLIENT_CACHE_ENTRIES = 50;
const clientSearchCache = new Map<string, CachedSearchPage>();

let activeSearchSeq = 0;
let activeController: AbortController | null = null;

function makeCacheKey(q: string, pageToken?: string): string {
  return `${q.toLowerCase()}::${pageToken ?? ''}`;
}

function getCachedPage(q: string, pageToken?: string): CachedSearchPage | null {
  const key = makeCacheKey(q, pageToken);
  const entry = clientSearchCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    clientSearchCache.delete(key);
    return null;
  }
  return entry;
}

function setCachedPage(q: string, pageToken: string | undefined, items: Song[], nextPageToken: string | null): void {
  if (clientSearchCache.size >= MAX_CLIENT_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of clientSearchCache) {
      if (v.expiresAt <= now) clientSearchCache.delete(k);
    }
    if (clientSearchCache.size >= MAX_CLIENT_CACHE_ENTRIES) {
      const oldestKey = clientSearchCache.keys().next().value;
      if (oldestKey) clientSearchCache.delete(oldestKey);
    }
  }
  clientSearchCache.set(makeCacheKey(q, pageToken), {
    items,
    nextPageToken,
    expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
  });
}

async function executeRemoteSearch(trimmed: string, seq: number, signal?: AbortSignal, bypassCache = false): Promise<void> {
  const setRemoteSearchState = useAudioStore.getState().setRemoteSearchState;

  if (!bypassCache) {
    const cached = getCachedPage(trimmed);
    if (cached) {
      if (seq !== activeSearchSeq || signal?.aborted) return;
      setRemoteSearchState(false, cached.items, {
        error: null,
        nextPageToken: cached.nextPageToken,
        loadingMore: false,
      });
      return;
    }
  } else {
    clientSearchCache.delete(makeCacheKey(trimmed));
  }

  try {
    const result = await searchYouTubeMusic({
      q: trimmed,
      signal,
    });
    if (seq !== activeSearchSeq || signal?.aborted || useAudioStore.getState().searchQuery.trim() !== trimmed) {
      return;
    }
    if (result.ok) {
      setCachedPage(trimmed, undefined, result.items, result.nextPageToken);
      setRemoteSearchState(false, result.items, {
        error: null,
        nextPageToken: result.nextPageToken,
        loadingMore: false,
      });
    } else {
      setRemoteSearchState(false, [], {
        error: result.error,
        nextPageToken: null,
        loadingMore: false,
      });
    }
  } catch {
    if (seq !== activeSearchSeq || signal?.aborted || useAudioStore.getState().searchQuery.trim() !== trimmed) {
      return;
    }
    setRemoteSearchState(false, [], {
      error: 'Không thể kết nối máy chủ để tìm kiếm trên YouTube.',
      nextPageToken: null,
      loadingMore: false,
    });
  }
}

/**
 * Debounced (500ms) live YouTube Data API v3 search with request cancellation and quota-saving cache.
 * Preserves the 15 existing catalog songs without overwriting their IDs or metadata.
 */
export function useLiveSongSearch(): void {
  const searchQuery = useAudioStore((s) => s.searchQuery);
  const setRemoteSearchState = useAudioStore((s) => s.setRemoteSearchState);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    activeController?.abort();
    activeController = null;
    const seq = ++activeSearchSeq;

    if (trimmed.length < 2) {
      setRemoteSearchState(false, null, { error: null, nextPageToken: null, loadingMore: false });
      return;
    }

    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeController = controller;

    setRemoteSearchState(true, null, { error: null, nextPageToken: null, loadingMore: false });

    const timerId = setTimeout(() => {
      if (seq !== activeSearchSeq || controller?.signal.aborted) {
        return;
      }
      void executeRemoteSearch(trimmed, seq, controller?.signal, false);
    }, 500);

    return () => {
      clearTimeout(timerId);
      controller?.abort();
      if (activeController === controller) {
        activeController = null;
      }
    };
  }, [searchQuery, setRemoteSearchState]);
}

export async function retryYouTubeSearch(): Promise<void> {
  const state = useAudioStore.getState();
  const trimmed = state.searchQuery.trim();
  if (trimmed.length < 2) return;

  activeController?.abort();
  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  activeController = controller;
  const seq = ++activeSearchSeq;

  state.setRemoteSearchState(true, null, {
    error: null,
    nextPageToken: null,
    loadingMore: false,
  });

  await executeRemoteSearch(trimmed, seq, controller?.signal, true);
}

export async function loadMoreYouTubeSearch(): Promise<void> {
  const state = useAudioStore.getState();
  const trimmed = state.searchQuery.trim();
  const pageToken = state.remoteNextPageToken;
  if (trimmed.length < 2 || !pageToken || state.isLoadingMoreRemote) {
    return;
  }

  const seqAtStart = activeSearchSeq;

  const cached = getCachedPage(trimmed, pageToken);
  if (cached) {
    state.setRemoteSearchState(false, cached.items, {
      append: true,
      error: null,
      nextPageToken: cached.nextPageToken,
      loadingMore: false,
    });
    return;
  }

  state.setRemoteSearchState(false, state.remoteSearchResults, {
    loadingMore: true,
    error: null,
    nextPageToken: pageToken,
  });

  try {
    const result = await searchYouTubeMusic({
      q: trimmed,
      pageToken,
      signal: activeController?.signal,
    });
    const latest = useAudioStore.getState();
    if (seqAtStart !== activeSearchSeq || latest.searchQuery.trim() !== trimmed) return;

    if (result.ok) {
      setCachedPage(trimmed, pageToken, result.items, result.nextPageToken);
      latest.setRemoteSearchState(false, result.items, {
        append: true,
        error: null,
        nextPageToken: result.nextPageToken,
        loadingMore: false,
      });
    } else {
      latest.setRemoteSearchState(false, latest.remoteSearchResults, {
        error: result.error,
        nextPageToken: latest.remoteNextPageToken,
        loadingMore: false,
      });
    }
  } catch {
    const latest = useAudioStore.getState();
    if (seqAtStart !== activeSearchSeq || latest.searchQuery.trim() !== trimmed) return;
    latest.setRemoteSearchState(false, latest.remoteSearchResults, {
      error: 'Không thể tải thêm kết quả từ YouTube.',
      nextPageToken: latest.remoteNextPageToken,
      loadingMore: false,
    });
  }
}
