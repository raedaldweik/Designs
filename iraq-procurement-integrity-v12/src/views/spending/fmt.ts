import { fmtInt, iqd, iqdParts } from '../../lib/format';
import { AR, L, tr } from '../../lib/i18n';

/** a signed figure keeps its sign on its left in Arabic too: it is isolated as a left-to-right run */
export const iso = (s: string) => (AR ? `\u2066${s}\u2069` : s);
const sign = (r: number) => (r > 0 ? '+' : r < 0 ? '−' : '');

/** points, signed, as a change: +2.1 pts */
export const pts = (v: number, digits = 1) => {
  const r = Number((v * 100).toFixed(digits));
  return tr('{n} pts', { n: iso(`${sign(r)}${Math.abs(r).toFixed(digits)}`) });
};
/** points, unsigned: 29.7 pts */
export const ptsBare = (v: number, digits = 1) => tr('{n} pts', { n: (v * 100).toFixed(digits) });
export const signed = (v: number) => iso(`${sign(v)}${fmtInt(Math.abs(v))}`);
export const signedIqd = (v: number) => {
  const r = Math.abs(v) >= 1000 ? v : Math.round(v);
  if (!AR) return `${sign(r)}${iqd(Math.abs(r))}`;
  const p = iqdParts(Math.abs(r));
  return `${iso(`${sign(r)}${p.v}`)} ${p.unit} د.ع`;
};

/** the days the charts read out */
export const DAY_LABEL: Record<number, string> = {
  343: L('9 Dec', '9 ك1'),
  346: L('12 Dec', '12 ك1'),
  350: L('16 Dec', '16 ك1'),
  353: L('19 Dec', '19 ك1'),
  357: L('23 Dec', '23 ك1'),
  360: L('26 Dec', '26 ك1'),
  365: L('31 Dec', '31 ك1'),
};

/** a fraction of a billion, as written in the assumptions: IQD 0.35 bn */
export const iqdSmall = (bn: number) => (AR ? `${bn} مليار د.ع` : `IQD ${bn} bn`);
