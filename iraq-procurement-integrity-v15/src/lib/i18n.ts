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
import { DICT_ASK } from '../i18n/ar-ask';
import { DICT_DATA } from '../i18n/ar-data';
import { DICT_PROJECTS } from '../i18n/ar-projects';
import { DICT_SPENDING } from '../i18n/ar-spending';
import { DICT_TENDERS } from '../i18n/ar-tenders';
import { DICT_V6 } from '../i18n/ar-v6';
import { DICT_AGENTS } from '../i18n/ar-agents';
import { DICT_V8 } from '../i18n/ar-v8';
import { DICT_V9 } from '../i18n/ar-v9';
import { DICT_V9_TENDERS } from '../i18n/ar-v9-tenders';
import { DICT_V9_SUPPLIERS } from '../i18n/ar-v9-suppliers';
import { DICT_V9_DOCS } from '../i18n/ar-v9-docs';
import { DICT_V9_DATA } from '../i18n/ar-v9-data';
import { DICT_V9_ASK } from '../i18n/ar-v9-ask';
import { DICT_V9_AGENTS } from '../i18n/ar-v9-agents';
import { DICT_V10_CHAT } from '../i18n/ar-v10-chat';
import { DICT_V11 } from '../i18n/ar-v11';
import { DICT_V12 } from '../i18n/ar-v12';
import { DICT_V13 } from '../i18n/ar-v13';

/** one dictionary, kept in a file per area of the product */
const DICT: Record<string, string> = { ...SHELL, ...DICT_METHOD, ...DICT_ANALYTICS, ...DICT_OVERVIEW, ...DICT_ASSISTANT, ...DICT_CONTRACTS, ...DICT_TENDERS, ...DICT_PROJECTS, ...DICT_SPENDING, ...DICT_ASK, ...DICT_DATA, ...DICT_AGENTS, ...DICT_V6, ...DICT_V8,
  ...DICT_V9, ...DICT_V9_TENDERS, ...DICT_V9_SUPPLIERS, ...DICT_V9_DOCS, ...DICT_V9_DATA, ...DICT_V9_ASK, ...DICT_V9_AGENTS, ...DICT_V10_CHAT, ...DICT_V11, ...DICT_V12, ...DICT_V13 };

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
