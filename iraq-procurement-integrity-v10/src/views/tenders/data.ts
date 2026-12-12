/**
 * What the tender pages add to the shared storyline in data/imaging.ts: short names for the sample tenders the
 * price chart labels, the file's title in the other language, and the imaging firms by name. Synthetic.
 */
import { AR, L } from '../../lib/i18n';
import { HERO_ID } from '../../data/tenders';
import { T1162 } from '../../data/imaging';
import { SUPPLIERS } from '../../data/suppliers';

/** short names for the tenders the price chart labels */
export const SHORT_NAME: Record<string, string> = {
  [HERO_ID]: L('GIS substations, Basra North', 'محطات GIS، شمال البصرة'),
  [T1162.id]: T1162.shortTitle,
  'MOC-2025-C-0342': L('Fibre backbone', 'الكابل الضوئي'),
  'MOCH-2026-T-0592': L('Water treatment units, Maysan', 'وحدات تصفية المياه، ميسان'),
};

/** the title of T-1162 in the other language, under the headline */
export const T1162_ALT = L('أجهزة الرنين المغناطيسي والمفراس لستة مستشفيات تعليمية', 'MRI and CT systems for six teaching hospitals');

/** the three imaging firms; the names come from the supplier register where it has them */
const FALLBACK: Record<string, { name: string; short: string }> = {
  lam: { name: T1162.bidderName, short: L('Lamassu', 'لاماسو') },
  nim: { name: L('Nimrud Scientific Supplies', 'نمرود للتجهيزات العلمية'), short: L('Nimrud', 'نمرود') },
  ash: { name: L('Ashur Diagnostics Trading', 'آشور لتجارة أجهزة التشخيص'), short: L('Ashur', 'آشور') },
};
export const firmName = (id: string) => SUPPLIERS.find((s) => s.id === id)?.name ?? FALLBACK[id]?.name ?? id;
export const firmShort = (id: string) => FALLBACK[id]?.short ?? firmName(id);

/** In Arabic a signed percentage keeps its sign before the digits only inside a left-to-right isolate. */
export const iso = (s: string) => (AR ? `⁦${s}⁩` : s);
/** a price index against the median of comparable contracts, as "+42%" or "−18%" */
export const signedIdx = (v: number) => iso(`${v >= 100 ? '+' : '−'}${Math.abs(Math.round(v - 100))}%`);
/** IQD bn with one decimal, as the storyline writes it: 64.2, 45.2, 19.0 */
export const bn1 = (v: number) => v.toFixed(1);
/** "IQD 19.0 bn" · "19.0 مليار د.ع", keeping the storyline's decimal */
export const iqd1 = (v: number) => (AR ? `${bn1(v)} مليار د.ع` : `IQD ${bn1(v)} bn`);
