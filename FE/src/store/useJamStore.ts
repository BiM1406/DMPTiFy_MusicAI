'use client';

import { create } from 'zustand';
import {
  createJamRoomApi, getApiBaseUrl, getJamRoomApi, joinJamRoomApi, leaveJamRoomApi, sendJamActionApi,
  type JamRoomDto, type JamActionPayload,
} from '../lib/api-client';
import { useAudioStore } from './useAudioStore';
import { useAuthStore } from './useAuthStore';
import type { Song } from '../types/music';

interface JamStore {
  room: JamRoomDto | null;
  isModalOpen: boolean;
  myMemberId: string;
  myName: string;
  initialCode: string;
  isConnecting: boolean;
  streamStatus: 'connecting' | 'online' | 'reconnecting';
  error: string | null;
  openModal: (code?: string) => void;
  closeModal: () => void;
  setMyName: (name: string) => void;
  createRoom: () => Promise<JamRoomDto | null>;
  joinRoom: (code: string, name?: string) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  restoreRoom: (userId: string) => Promise<void>;
  resetRoom: () => void;
  broadcastPlay: (song: Song, time: number) => Promise<void>;
  broadcastPause: (time: number) => Promise<void>;
  broadcastSeek: (time: number) => Promise<void>;
  broadcastTrackChange: (song: Song) => Promise<void>;
  broadcastReaction: (emoji: string) => Promise<void>;
  broadcastQueueAdd: (song: Song) => Promise<void>;
}

let stream: EventSource | null = null;
let lastSongId: string | null = null;
const key = (userId: string) => 'dmptify-jam-room:' + userId;

function connect(code: string, userId: string, update: (room: JamRoomDto) => void) {
  stream?.close();
  lastSongId = null;
  const source = new EventSource(getApiBaseUrl() + '/v1/jam/rooms/' + encodeURIComponent(code) + '/stream',
    { withCredentials: true });
  stream = source;
  source.onopen = () => { if (stream === source) useJamStore.setState({ streamStatus: 'online' }); };
  source.onerror = () => { if (stream === source) useJamStore.setState({ streamStatus: 'reconnecting' }); };
  source.onmessage = ({ data }) => {
    if (stream !== source) return;
    let message: JamRoomDto & { error?: string };
    try { message = JSON.parse(data); } catch { return; }
    if (message.error) {
      useJamStore.getState().resetRoom();
      useJamStore.setState({ error: 'Phòng đã đóng hoặc hết hạn.' });
      return;
    }
    if (!message.code) return;
    update(message);
    const song = message.currentSong;
    if (message.hostId === userId || !song) return;
    const audio = useAudioStore.getState();
    const elapsed = message.isPlaying ? Math.max(0, Date.now() - message.lastUpdated) / 1000 : 0;
    const position = Math.min(song.duration, message.currentTime + elapsed);
    if (song.id !== lastSongId || audio.currentSong?.id !== song.id) {
      lastSongId = song.id;
      audio.playSong(song as Song);
      audio.seekTo(position);
      if (!message.isPlaying) audio.pause();
    } else {
      if (message.isPlaying !== audio.isPlaying) {
        if (message.isPlaying) audio.resume();
        else audio.pause();
      }
      if (Math.abs(audio.currentTime - position) > 2.5) audio.seekTo(position);
    }
  };
}

export const useJamStore = create<JamStore>((set, get) => {
  const enter = (room: JamRoomDto, userId: string) => {
    set({ room, myMemberId: userId, streamStatus: 'connecting', error: null });
    try { sessionStorage.setItem(key(userId), room.code); } catch { /* Optional browser storage. */ }
    connect(room.code, userId, updated => set({ room: updated }));
  };
  let command = Promise.resolve();
  async function send(action: JamActionPayload) {
    const { room, myMemberId } = get();
    if (!room) return;
    command = command.then(async () => {
      if (get().room?.id !== room.id || useAuthStore.getState().user?.id !== myMemberId) return;
      const result = await sendJamActionApi(room.code, action, myMemberId);
      if (!result.ok && get().room?.id === room.id) set({ error: result.error });
    });
    await command;
  }
  return {
    room: null, isModalOpen: false, myMemberId: '', myName: '', initialCode: '', isConnecting: false,
    streamStatus: 'connecting', error: null,
    openModal: (code = '') => set({ isModalOpen: true, initialCode: code, error: null }),
    closeModal: () => set({ isModalOpen: false }),
    setMyName: name => set({ myName: name }),
    createRoom: async () => {
      const user = useAuthStore.getState().user;
      if (!user) { set({ error: 'Đăng nhập để tạo phòng Jam.' }); return null; }
      set({ isConnecting: true, error: null });
      const audio = useAudioStore.getState();
      const result = await createJamRoomApi({
        hostId: user.id, hostName: user.fullName, initialSong: audio.currentSong,
      });
      set({ isConnecting: false });
      if (!result.ok) { set({ error: result.error }); return null; }
      if (useAuthStore.getState().user?.id !== user.id) return null;
      enter(result.data, user.id);
      if (audio.currentSong && audio.isPlaying) void send({ type: 'PLAY', time: audio.currentTime });
      return result.data;
    },
    joinRoom: async (code) => {
      const user = useAuthStore.getState().user;
      if (!user) { set({ error: 'Đăng nhập để vào phòng Jam.' }); return false; }
      set({ isConnecting: true, error: null });
      const result = await joinJamRoomApi(code.trim(), { memberId: user.id, memberName: user.fullName });
      set({ isConnecting: false });
      if (!result.ok) { set({ error: result.error }); return false; }
      if (useAuthStore.getState().user?.id !== user.id) return false;
      enter(result.data, user.id);
      return true;
    },
    leaveRoom: async () => {
      const { room, myMemberId } = get();
      if (!room) return;
      const response = await leaveJamRoomApi(room.code, myMemberId);
      if (!response.ok) { set({ error: response.error }); return; }
      try { sessionStorage.removeItem(key(myMemberId)); } catch { /* Optional browser storage. */ }
      get().resetRoom();
      set({ isModalOpen: false });
    },
    resetRoom: () => {
      stream?.close();
      stream = null;
      lastSongId = null;
      set({ room: null, myMemberId: '', error: null });
    },
    restoreRoom: async userId => {
      let code: string | null = null;
      try { code = sessionStorage.getItem(key(userId)); } catch { /* Optional browser storage. */ }
      if (!code) return;
      const room = await getJamRoomApi(code);
      if (room && useAuthStore.getState().user?.id === userId && !get().room) enter(room, userId);
    },
    broadcastPlay: (_song, time) => send({ type: 'PLAY', time }),
    broadcastPause: time => send({ type: 'PAUSE', time }),
    broadcastSeek: time => send({ type: 'SEEK', time }),
    broadcastTrackChange: song => send({ type: 'TRACK_CHANGE', song }),
    broadcastReaction: emoji => send({ type: 'REACTION', emoji }),
    broadcastQueueAdd: song => send({ type: 'QUEUE_ADD', song }),
  };
});
