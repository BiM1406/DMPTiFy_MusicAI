'use client';

import { useEffect } from 'react';
import { useThemeStore } from '../../store/useThemeStore';

export function ThemeLifecycle() {
  const initTheme = useThemeStore(s => s.initTheme);
  useEffect(() => initTheme(), [initTheme]);
  return null;
}
