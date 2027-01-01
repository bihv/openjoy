import { useEffect, useState } from 'react';
import type { ThemeMode } from './types';

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Resolves theme ('system' | 'light' | 'dark') to boolean isDark and listens
 * to system prefers-color-scheme changes live.
 */
export function useResolvedTheme(theme: ThemeMode, applyToDocument = false): boolean {
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDark = theme === 'dark' || (theme === 'system' && systemDark);

  useEffect(() => {
    if (!applyToDocument || typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.classList.toggle('light', !isDark);
    root.style.colorScheme = theme === 'system' ? 'light dark' : isDark ? 'dark' : 'light';
  }, [applyToDocument, isDark, theme]);

  return isDark;
}
