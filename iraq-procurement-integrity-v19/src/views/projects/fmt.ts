import type { Project } from '../../data/spend';
import { fmtPct } from '../../lib/format';
import { AR } from '../../lib/i18n';

/** a quantity as the page writes it: kilometres to one decimal, everything else whole */
export const qty = (p: Project, v: number) => (p.kind === 'road' ? v.toFixed(1).replace(/\.0$/, '') : String(Math.round(v)));

/** A percentage inside a sentence. In Arabic it sits in a left-to-right isolate, so the sign stays after the digits. */
export const pctIn = (v: number) => (AR ? `⁦${fmtPct(v)}⁩` : fmtPct(v));
