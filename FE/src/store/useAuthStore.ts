'use client';

import { create } from 'zustand';
import {
  fetchCurrentUserDetailed,
  loginAccount,
  loginWithGoogleToken,
  logoutAccount,
  registerAccount,
  setStoredAccessToken,
  type AuthUser,
} from '../lib/api-client';
import { useAudioStore } from './useAudioStore';

export type AuthModalMode = 'login' | 'register';

interface AuthStore {
  acceptSession: (user: AuthUser) => void;
  user: AuthUser | null;
  isAuthModalOpen: boolean;
  authMode: AuthModalMode;
  isSubmitting: boolean;
  authError: string | null;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  setAuthMode: (mode: AuthModalMode) => void;
  clearAuthError: () => void;
  hydrateAuth: (signal?: AbortSignal) => Promise<AuthUser | null>;
  login: (email: string, password: string) => Promise<boolean>;
  register: (fullName: string, email: string, password: string) => Promise<boolean>;
  loginWithGoogle: (idToken?: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  acceptSession: (user) => {
    setStoredAccessToken(null);
    useAudioStore.getState().setLibraryOwner(user.id);
    set({ user });
  },
  user: null,
  isAuthModalOpen: false,
  authMode: 'login',
  isSubmitting: false,
  authError: null,

  openAuthModal: (mode = 'login') =>
    set({ isAuthModalOpen: true, authMode: mode, authError: null }),

  closeAuthModal: () => set({ isAuthModalOpen: false, authError: null }),

  setAuthMode: (mode) => set({ authMode: mode, authError: null }),

  clearAuthError: () => set({ authError: null }),

  hydrateAuth: async (signal) => {
    const identity = get().user;
    setStoredAccessToken(null);
    const res = await fetchCurrentUserDetailed(signal);
    if (signal?.aborted || get().user !== identity) return get().user;
    if (res.ok) {
      get().acceptSession(res.data);
      return res.data;
    }

    if (res.statusCode === 401 || res.statusCode === 403 || res.statusCode === 404) {
      setStoredAccessToken(null);
      useAudioStore.getState().setLibraryOwner(null);
      set({ user: null });
    }
    return null;
  },

  login: async (email, password) => {
    set({ isSubmitting: true, authError: null });
    const res = await loginAccount({ email, password });
    if (!res.ok) {
      set({ isSubmitting: false, authError: res.error });
      return false;
    }

    get().acceptSession(res.data.user);
    set({
      user: res.data.user,
      isAuthModalOpen: false,
      isSubmitting: false,
      authError: null,
    });
    return true;
  },

  register: async (fullName, email, password) => {
    set({ isSubmitting: true, authError: null });
    const res = await registerAccount({ fullName, email, password });
    if (!res.ok) {
      set({ isSubmitting: false, authError: res.error });
      return false;
    }

    set({ isSubmitting: false, authError: 'Hãy xác thực email qua cổng đăng ký.' });
    return false;
  },

  loginWithGoogle: async (idToken) => {
    set({ isSubmitting: true, authError: null });
    if (!idToken) {
      set({ isSubmitting: false, authError: 'Google Identity chưa được cấu hình.' });
      return false;
    }
    const res = await loginWithGoogleToken(idToken);
    if (!res.ok) {
      set({ isSubmitting: false, authError: res.error });
      return false;
    }

    get().acceptSession(res.data.user);
    set({
      user: res.data.user,
      isAuthModalOpen: false,
      isSubmitting: false,
      authError: null,
    });
    return true;
  },

  logout: async () => {
    const result = await logoutAccount();
    if (!result.ok && result.statusCode !== 401) {
      useAudioStore.getState().setDataError(result.error);
      return;
    }
    setStoredAccessToken(null);
    useAudioStore.getState().setLibraryOwner(null);
    set({ user: null, authError: null });
  },
}));
