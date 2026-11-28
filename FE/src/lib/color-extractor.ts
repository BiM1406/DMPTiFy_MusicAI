import type { MoodType, Song } from '../types/music';

export const MOOD_ACCENT_COLORS: Record<MoodType, string> = {
  chill: '#34d399',
  sad: '#60a5fa',
  energetic: '#fb923c',
  focus: '#2dd4bf',
  acoustic: '#fbbf24',
};

const SAMPLE_SIZE = 16;
const EXTRACTION_TIMEOUT_MS = 4000;
const accentCache = new Map<string, string>();
const inFlightExtractions = new Map<string, Promise<string>>();

export function getMoodAccent(mood: MoodType | undefined): string {
  if (mood && mood in MOOD_ACCENT_COLORS) {
    return MOOD_ACCENT_COLORS[mood];
  }
  return MOOD_ACCENT_COLORS.chill;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function pickDominantVibrantHex(data: ArrayLike<number>): string | null {
  const bucketCount = 12;
  const weights = new Float64Array(bucketCount);
  const sumR = new Float64Array(bucketCount);
  const sumG = new Float64Array(bucketCount);
  const sumB = new Float64Array(bucketCount);

  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 128) {
      continue;
    }

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    // Skip near-black or washed-out white pixels so the edge glow keeps rich color.
    if (max < 28 || min > 240) {
      continue;
    }

    const saturation = max === 0 ? 0 : delta / max;
    if (saturation < 0.15) {
      continue;
    }

    let hue = 0;
    if (delta > 0) {
      if (max === r) {
        hue = ((g - b) / delta) % 6;
      } else if (max === g) {
        hue = (b - r) / delta + 2;
      } else {
        hue = (r - g) / delta + 4;
      }
      hue *= 60;
      if (hue < 0) {
        hue += 360;
      }
    }

    const bucket = Math.floor(hue / 30) % bucketCount;
    const brightnessBoost = 0.4 + Math.min(1, max / 255);
    const weight = saturation * saturation * brightnessBoost;

    weights[bucket] += weight;
    sumR[bucket] += r * weight;
    sumG[bucket] += g * weight;
    sumB[bucket] += b * weight;
  }

  let bestBucket = -1;
  let bestWeight = 0;
  for (let b = 0; b < bucketCount; b++) {
    if (weights[b] > bestWeight) {
      bestWeight = weights[b];
      bestBucket = b;
    }
  }

  if (bestBucket === -1 || bestWeight <= 0) {
    return null;
  }

  return rgbToHex(
    sumR[bestBucket] / bestWeight,
    sumG[bestBucket] / bestWeight,
    sumB[bestBucket] / bestWeight,
  );
}

function sampleImageToHex(img: HTMLImageElement): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const imageData = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    return pickDominantVibrantHex(imageData.data);
  } catch {
    // External hosts without CORS headers taint the canvas and throw SecurityError.
    return null;
  }
}

export async function extractSongAccent(
  song: Pick<Song, 'id' | 'coverUrl'> & { mood?: MoodType },
): Promise<string> {
  const fallback = getMoodAccent(song.mood);
  const songId = song.id?.trim() ?? '';

  if (songId && accentCache.has(songId)) {
    return accentCache.get(songId)!;
  }

  if (
    !song.coverUrl ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    if (songId) {
      accentCache.set(songId, fallback);
    }
    return fallback;
  }

  if (songId && inFlightExtractions.has(songId)) {
    return inFlightExtractions.get(songId)!;
  }

  const job = new Promise<string>((resolve) => {
    let settled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const img = new Image();

    const finish = (color: string) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timerId !== null && typeof clearTimeout === 'function') {
        clearTimeout(timerId);
      }
      img.onload = null;
      img.onerror = null;
      if (songId) {
        accentCache.set(songId, color);
        inFlightExtractions.delete(songId);
      }
      resolve(color);
    };

    if (typeof setTimeout === 'function') {
      timerId = setTimeout(() => finish(fallback), EXTRACTION_TIMEOUT_MS);
    }

    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const extracted = sampleImageToHex(img);
      finish(extracted ?? fallback);
    };
    img.onerror = () => finish(fallback);

    try {
      img.src = song.coverUrl;
    } catch {
      finish(fallback);
    }
  });

  if (songId) {
    inFlightExtractions.set(songId, job);
  }

  return job;
}
