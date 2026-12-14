'use client';

import { useEffect } from 'react';
import { useAudioStore } from '../store/useAudioStore';

const palette = new Map<string, string>();
const fallback = '#598f87';

export function useAlbumAmbient() {
  const cover = useAudioStore(state => state.currentSong?.coverUrl);
  useEffect(() => {
    const root = document.documentElement;
    const apply = (color: string) => root.style.setProperty('--album-tint', color);
    const cached = cover && palette.get(cover);
    if (!cover || cached) {
      apply(cached || fallback);
      return;
    }
    let active = true;
    const image = new Image();
    const finish = (color: string) => {
      if (!active) return;
      if (palette.size >= 96) palette.delete(palette.keys().next().value!);
      palette.set(cover, color);
      apply(color);
    };
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 8;
        const context = canvas.getContext('2d');
        if (!context) return finish(fallback);
        context.drawImage(image, 0, 0, 8, 8);
        const { data } = context.getImageData(0, 0, 8, 8);
        const rgb = [0, 0, 0];
        let weight = 0;
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b] = data.subarray(i, i + 3);
          const w = (Math.max(r, g, b) - Math.min(r, g, b)) * data[i + 3] / 255;
          rgb[0] += r * w;
          rgb[1] += g * w;
          rgb[2] += b * w;
          weight += w;
        }
        finish(weight ? 'rgb(' + rgb.map(value => Math.round(value / weight)).join(' ') + ')' : fallback);
      } catch {
        finish(fallback);
      }
    };
    image.onerror = () => finish(fallback);
    image.src = cover;
    return () => {
      active = false;
      image.onload = image.onerror = null;
    };
  }, [cover]);
}
