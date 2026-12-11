/**
 * Two languages, chosen once per page load. Switching reloads the page, so every module,
 * including the sample data, can read the language at import time.
 */
import { DICT as SHELL } from '../i18n/ar';
import { DICT_ANALYTICS } from '../i18n/ar-analytics';
import { DICT_ASSISTANT } from '../i18n/ar-assistant';
import { DICT_CONTRACTS } from '../i18n/ar-contracts';
import { DICT_METHOD } from '../i18n/ar-method';
import { DICT_OVERVIEW } from '../i18n/ar-overview';

/** one dictionary, kept in a file per area of the product */
const DICT: Record<string, string> = { ...SHELL, ...DICT_METHOD, ...DICT_ANALYTICS, ...DICT_OVERVIEW, ...DICT_ASSISTANT, ...DICT_CONTRACTS };

export type Lang = 'en' | 'ar';

function initial(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'ar' || q === 'en') return q;
    const s = window.localStorage.getItem('pi.lang');
    if (s === 'ar' || s === 'en') return s;
  } catch {
    /* storage can be unavailable when the file is opened from disk */
  }
  return 'en';
}

export const LANG: Lang = initial();
export const AR = LANG === 'ar';
export const DIR: 'ltr' | 'rtl' = AR ? 'rtl' : 'ltr';

document.documentElement.lang = LANG;
document.documentElement.dir = DIR;

/** An inline pair, for sample data and one-off strings. */
export const L = (en: string, ar: string): string => (AR ? ar : en);

const missing = new Set<string>();
/** An interface string, looked up by its English text. {name} placeholders are filled from vars. */
export function tr(en: string, vars?: Record<string, string | number>): string {
  let s = en;
  if (AR) {
    const hit = DICT[en];
    if (hit === undefined) missing.add(en);
    else s = hit;
  }
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')) : s;
}
/** Strings shown in Arabic mode that have no translation yet; read by the check script. */
(window as unknown as { __missing: Set<string> }).__missing = missing;

export function switchLang(to: Lang) {
  try {
    window.localStorage.setItem('pi.lang', to);
  } catch {
    /* ignore */
  }
  const u = new URL(window.location.href);
  u.searchParams.set('lang', to);
  window.location.replace(u.toString());
}
