/**
 * Colour themes. The palettes themselves are in styles/themes.css; this only chooses one and
 * remembers the choice. A theme is a set of CSS tokens, so changing it needs no reload.
 */

/** In the order they are offered. The first is the default. `swatch` is the dot shown in the picker. */
export const THEMES = [
  { id: 'navy', name: 'Navy', swatch: '#1d3f80' },
  { id: 'teal', name: 'Teal', swatch: '#125666' },
  { id: 'green', name: 'Green', swatch: '#17593f' },
  { id: 'purple', name: 'Purple', swatch: '#5a2c61' },
  { id: 'black', name: 'Black', swatch: '#101012' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

const KEY = 'pi.theme';
const known = (v: string | null): v is ThemeId => THEMES.some((t) => t.id === v);

function initial(): ThemeId {
  try {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (known(q)) return q;
    const s = window.localStorage.getItem(KEY);
    if (known(s)) return s;
  } catch {
    /* storage can be unavailable when the file is opened from disk */
  }
  return THEMES[0].id;
}

let current: ThemeId = initial();
const listeners = new Set<() => void>();

function apply() {
  const root = document.documentElement;
  root.dataset.theme = current;
  // the browser's own chrome follows the page colour
  const page = getComputedStyle(root).getPropertyValue('--bg-1').trim();
  if (page) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page);
}
apply();

export const getTheme = (): ThemeId => current;

export function setTheme(id: ThemeId) {
  current = id;
  apply();
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
}

export function onTheme(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
