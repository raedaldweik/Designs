import { fmtInt, iqd } from '../../lib/format';
import { L, tr } from '../../lib/i18n';

/** points, signed, as a change: +2.1 pts */
export const pts = (v: number, digits = 1) => {
  const r = Number((v * 100).toFixed(digits));
  return tr('{n} pts', { n: `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(digits)}` });
};
/** points, unsigned: 29.7 pts */
export const ptsBare = (v: number, digits = 1) => tr('{n} pts', { n: (v * 100).toFixed(digits) });
export const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtInt(Math.abs(v))}`;
export const signedIqd = (v: number) => `${v > 0.05 ? '+' : v < -0.05 ? '−' : ''}${iqd(Math.abs(v))}`;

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
