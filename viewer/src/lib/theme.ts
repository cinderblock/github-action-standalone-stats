/// <reference lib="dom" />
/**
 * The viewer's color theme: follow the system, or force light or dark. The
 * choice is a per-viewer convenience kept in localStorage (it may be
 * unavailable, so every access is guarded); `index.html` applies it before
 * the first paint.
 */
import { useSyncExternalStore } from 'react';

export type Theme = 'auto' | 'light' | 'dark';
export const THEME_KEY = 'standalone-stats:theme';

const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    // Storage blocked: the theme just isn't remembered.
  }
  return 'auto';
}

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === 'auto') delete root.dataset.theme;
  else root.dataset.theme = t;
}

export function setTheme(t: Theme) {
  try {
    if (t === 'auto') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {
    // Applies for this page view only.
  }
  current = t;
  applyTheme(t);
  for (const l of listeners) l();
}

let current: Theme = typeof window === 'undefined' ? 'auto' : read();

export function useTheme(): Theme {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}
