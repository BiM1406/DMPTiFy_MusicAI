'use client';

import { useRouter } from 'next/navigation';

export function safeAuthReturn(value: string | null) {
  if (!value || !/^\/(?:[?#]|$)/.test(value) || /[\\\u0000-\u001f]/.test(value)) return '/';
  return value;
}

export function useOpenAuth() {
  const router = useRouter();
  return (mode: 'login' | 'register' = 'login') => {
    const returnTo = safeAuthReturn(location.pathname + location.search + location.hash);
    router.push('/' + mode + '?returnUrl=' + encodeURIComponent(returnTo));
  };
}
