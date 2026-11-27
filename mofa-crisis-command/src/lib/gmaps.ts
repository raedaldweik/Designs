/**
 * Loader for Google Maps Platform "3D Maps" (Map3DElement, photorealistic globe).
 * The key comes from VITE_GOOGLE_MAPS_API_KEY at build time, or from the browser's local storage when
 * the presenter connects one at run time (so the single-file build needs no rebuild).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Maps3d {
  Map3DElement: any;
  Marker3DElement: any;
  Marker3DInteractiveElement: any;
  Polyline3DElement: any;
  Polygon3DElement: any;
  PinElement: any;
}

const LS_KEY = 'ccc.gmapsKey';
const LS_PREF = 'ccc.globe';
const ENV_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

const ls = {
  get: (k: string) => {
    try { return window.localStorage.getItem(k) ?? ''; } catch { return ''; }
  },
  set: (k: string, v: string | null) => {
    try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* storage unavailable */ }
  },
};

export const hasEnvKey = () => ENV_KEY.length > 0;
export const getMapsKey = () => ENV_KEY || ls.get(LS_KEY).trim();
export const saveMapsKey = (k: string | null) => ls.set(LS_KEY, k && k.trim() ? k.trim() : null);
export type GlobePref = 'google' | 'offline';
export const getGlobePref = (): GlobePref => (ls.get(LS_PREF) === 'offline' ? 'offline' : 'google');
export const saveGlobePref = (p: GlobePref) => ls.set(LS_PREF, p);

const authListeners = new Set<() => void>();
/**
 * Subscribe to key rejections. Classic maps call window.gm_authFailure; 3D maps emit no event at all
 * for an invalid, restricted or unbilled key — the only signal is Google's console error — so that is
 * watched too.
 */
export function onAuthFailure(cb: () => void) {
  authListeners.add(cb);
  return () => { authListeners.delete(cb); };
}
let consoleHooked = false;
function watchConsoleForMapsErrors() {
  if (consoleHooked) return;
  consoleHooked = true;
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    original(...args);
    if (typeof args[0] === 'string' && args[0].includes('Google Maps JavaScript API error')) authListeners.forEach((cb) => cb());
  };
}

let pending: Promise<Maps3d> | null = null;

export function loadMaps3d(key: string): Promise<Maps3d> {
  if (pending) return pending;
  pending = new Promise<Maps3d>((resolve, reject) => {
    const w = window as any;
    w.gm_authFailure = () => authListeners.forEach((cb) => cb());
    watchConsoleForMapsErrors();
    const cbName = '__cccMapsReady';
    w[cbName] = async () => {
      try {
        const g = w.google.maps;
        const [m3, mk] = await Promise.all([g.importLibrary('maps3d'), g.importLibrary('marker')]);
        resolve({
          Map3DElement: m3.Map3DElement,
          Marker3DElement: m3.Marker3DElement,
          Marker3DInteractiveElement: m3.Marker3DInteractiveElement ?? m3.Marker3DElement,
          Polyline3DElement: m3.Polyline3DElement,
          Polygon3DElement: m3.Polygon3DElement,
          PinElement: mk.PinElement ?? m3.PinElement,
        });
      } catch (e) {
        reject(e);
      }
    };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&libraries=maps3d,marker&callback=${cbName}`;
    s.async = true;
    s.onerror = () => reject(new Error('Google Maps script could not be loaded'));
    document.head.appendChild(s);
  });
  return pending;
}
