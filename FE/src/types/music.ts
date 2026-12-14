export type MoodType = 'chill' | 'sad' | 'energetic' | 'focus' | 'acoustic';

export interface LyricLine {
  time: number; // in seconds
  text: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // in seconds
  audioUrl: string;
  coverUrl: string;
  lyricsUrl?: string;
  youtubeVideoId?: string;
  playCount?: number;
  mood: MoodType;
  moodLabel: string;
  bpm: number;
  liked?: boolean;
  isVipOnly?: boolean;
  rank?: number;
  rankDelta?: number;
  isNew?: boolean;
}

export interface Playlist {
  userId?: string | null;
  revision?: number;
  isPublic?: boolean;
  songIds: string[];
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  songsCount: number;
  mood?: MoodType;
  isAiGenerated?: boolean;
}
