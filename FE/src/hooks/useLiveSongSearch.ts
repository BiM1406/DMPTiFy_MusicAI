'use client';

import { useEffect } from 'react';
import { searchYouTubeMusic } from '../lib/api-client';
import { useAudioStore } from '../store/useAudioStore';

/**
 * Debounced (500ms) live YouTube Data API v3 search with request cancellation.
 * Preserves the 15 existing catalog songs without overwriting their IDs or metadata.
 */
export function useLiveSongSearch(): void {
  const searchQuery = useAudioStore((s) => s.searchQuery);
  const setRemoteSearchState = useAudioStore((s) => s.setRemoteSearchState);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setRemoteSearchState(false, null, { error: null, nextPageToken: null, loadingMore: false });
      return;
    }

    let cancelled = false;
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;

    setRemoteSearchState(true, null, { error: null, nextPageToken: null, loadingMore: false });

    const timerId = setTimeout(() => {
      if (cancelled) {
        return;
      }

      void searchYouTubeMusic({
        q: trimmed,
        signal: controller?.signal,
      })
        .then((result) => {
          if (cancelled || controller?.signal.aborted) {
            return;
          }
          if (result.ok) {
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
        })
        .catch(() => {
          if (!cancelled && !controller?.signal.aborted) {
            setRemoteSearchState(false, [], {
              error: 'Không thể kết nối máy chủ để tìm kiếm trên YouTube.',
              nextPageToken: null,
              loadingMore: false,
            });
          }
        });
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
      controller?.abort();
    };
  }, [searchQuery, setRemoteSearchState]);
}

export async function loadMoreYouTubeSearch(): Promise<void> {
  const state = useAudioStore.getState();
  const trimmed = state.searchQuery.trim();
  if (trimmed.length < 2 || !state.remoteNextPageToken || state.isLoadingMoreRemote) {
    return;
  }

  state.setRemoteSearchState(false, state.remoteSearchResults, {
    loadingMore: true,
    error: null,
    nextPageToken: state.remoteNextPageToken,
  });

  try {
    const result = await searchYouTubeMusic({
      q: trimmed,
      pageToken: state.remoteNextPageToken,
    });
    const latest = useAudioStore.getState();
    if (latest.searchQuery.trim() !== trimmed) return;

    if (result.ok) {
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
    latest.setRemoteSearchState(false, latest.remoteSearchResults, {
      error: 'Không thể tải thêm kết quả từ YouTube.',
      nextPageToken: latest.remoteNextPageToken,
      loadingMore: false,
    });
  }
}
