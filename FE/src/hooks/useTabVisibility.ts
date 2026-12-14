'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { canPlayNativeAudio } from '../lib/playback-source';
import { useAudioStore } from '../store/useAudioStore';

interface DocumentPip {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

function prepareDocument(target: Document) {
  const base = target.createElement('base');
  base.href = document.baseURI;
  target.head.append(base);
  for (const sheet of Array.from(document.styleSheets)) {
    if (sheet.disabled) continue;
    if (sheet.href) {
      const link = target.createElement('link');
      link.rel = 'stylesheet';
      link.href = sheet.href;
      link.media = sheet.media.mediaText;
      target.head.append(link);
    } else {
      const style = target.createElement('style');
      try {
        style.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join('\n');
      } catch {
        style.textContent = sheet.ownerNode?.textContent || '';
      }
      style.media = sheet.media.mediaText;
      target.head.append(style);
    }
  }
  const syncTheme = () => {
    const source = document.documentElement;
    const root = target.documentElement;
    root.className = source.className;
    root.lang = source.lang;
    root.style.cssText = source.style.cssText;
    if (source.dataset.theme) root.dataset.theme = source.dataset.theme;
    else delete root.dataset.theme;
    target.body.className = document.body.className;
  };
  syncTheme();
  target.body.dataset.miniWindow = '';
  const observer = new MutationObserver(syncTheme);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'lang', 'data-theme'] });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

export function useTabVisibility() {
  const song = useAudioStore(s => s.currentSong);
  const isPlaying = useAudioStore(s => s.isPlaying);
  const autoPipEnabled = useAudioStore(s => s.autoPipEnabled);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [showInTabMiniPlayer, setShowInTabMiniPlayer] = useState(false);
  const activeWindow = useRef<Window | null>(null);
  const release = useRef<(() => void) | null>(null);
  const pending = useRef(false);
  const mounted = useRef(true);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      release.current?.();
      activeWindow.current?.close();
      activeWindow.current = null;
    };
  }, []);

  useEffect(() => {
    const originalTitle = document.title;
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      clearInterval(timer);
      document.title = originalTitle;
      if (!document.hidden || !isPlaying || !song) return;
      let step = 0;
      const title = `▶ ${song.title} — ${song.artist} • DMPTiFy   `;
      timer = setInterval(() => {
        document.title = (title.slice(step) + title.slice(0, step)).slice(0, 30);
        step = (step + 1) % title.length;
      }, 800);
    };
    const onVisibility = () => {
      update();
      if (
        document.hidden &&
        isPlaying &&
        song &&
        canPlayNativeAudio(song) &&
        autoPipEnabled &&
        !pending.current &&
        !activeWindow.current
      ) {
        setShowInTabMiniPlayer(true);
      }
    };
    update();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.title = originalTitle;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [song, isPlaying, autoPipEnabled]);

  useEffect(() => {
    const win = activeWindow.current;
    if (win && !win.closed) win.document.title = song ? `${song.title} · DMPTiFy` : 'DMPTiFy';
  }, [pipWindow, song]);

  const closeMiniPlayer = useCallback(() => {
    setShowInTabMiniPlayer(false);
    activeWindow.current?.close();
    opener.current?.focus({ preventScroll: true });
  }, []);

  const openDocumentPip = useCallback(async () => {
    if (pending.current || !useAudioStore.getState().currentSong) return;
    if (activeWindow.current || showInTabMiniPlayer) {
      closeMiniPlayer();
      return;
    }
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const api = (window as Window & { documentPictureInPicture?: DocumentPip }).documentPictureInPicture;
    if (!api?.requestWindow) {
      setShowInTabMiniPlayer(true);
      return;
    }
    pending.current = true;
    try {
      const win = await api.requestWindow({ width: 420, height: 280 });
      if (!mounted.current) {
        win.close();
        return;
      }
      activeWindow.current = win;
      const disconnect = prepareDocument(win.document);
      const onHide = () => {
        disconnect();
        win.removeEventListener('pagehide', onHide);
        release.current = null;
        activeWindow.current = null;
        if (mounted.current) {
          setPipWindow(null);
          opener.current?.focus({ preventScroll: true });
        }
      };
      win.addEventListener('pagehide', onHide, { once: true });
      release.current = () => {
        disconnect();
        win.removeEventListener('pagehide', onHide);
      };
      setShowInTabMiniPlayer(false);
      setPipWindow(win);
    } catch {
      activeWindow.current?.close();
      activeWindow.current = null;
      if (mounted.current) setShowInTabMiniPlayer(true);
    } finally {
      pending.current = false;
    }
  }, [closeMiniPlayer, showInTabMiniPlayer]);

  useEffect(() => {
    window.addEventListener('dmptify:mini-player', openDocumentPip);
    return () => window.removeEventListener('dmptify:mini-player', openDocumentPip);
  }, [openDocumentPip]);

  return { pipWindow, showInTabMiniPlayer, openDocumentPip, closeMiniPlayer };
}
