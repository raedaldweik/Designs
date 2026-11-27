/**
 * SYNTHETIC — humanitarian aid ledger.
 * Mirrors a future BigQuery fact table `aid.fact_commitments` at month × recipient × channel × sector grain,
 * reconciled against OCHA FTS / IATI for the external view. Amounts are US$ millions.
 * Everything on the Executive tab is aggregated from these rows, so every chart and KPI reconciles.
 */
import { rng } from '../lib/rng';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];

export const CHANNELS = [
  { key: 'QFFD', name: 'Qatar Fund for Development', color: 'var(--s1)', w: 0.37 },
  { key: 'QRCS', name: 'Qatar Red Crescent', color: 'var(--s2)', w: 0.21 },
  { key: 'QC', name: 'Qatar Charity', color: 'var(--s3)', w: 0.17 },
  { key: 'UN', name: 'UN & multilateral', color: 'var(--s4)', w: 0.16 },
  { key: 'AIR', name: 'In-kind air bridge', color: 'var(--s5)', w: 0.09 },
] as const;

export const SECTORS = [
  { key: 'Health', w: 0.24 },
  { key: 'Food security', w: 0.22 },
  { key: 'Shelter & NFI', w: 0.19 },
  { key: 'WASH', w: 0.11 },
  { key: 'Education', w: 0.09 },
  { key: 'Logistics', w: 0.09 },
  { key: 'Protection', w: 0.06 },
] as const;

/** YTD committed per recipient (US$ M), relief flights, tonnes delivered, and UN appeal context. */
export interface Recipient {
  iso2: string;
  country: string;
  committed: number;
  disbursedShare: number;
  flights: number;
  tons: number;
  /** UN-coordinated appeal for this country: requirement (US$ M) and share funded by all donors. */
  appealReq?: number;
  appealFunded?: number;
  /** month index (0 = Jan) from which funding starts; lets sudden-onset crises appear late in the year */
  from?: number;
}

export const RECIPIENTS: Recipient[] = [
  { iso2: 'SD', country: 'Sudan', committed: 94.5, disbursedShare: 0.75, flights: 31, tons: 1240, appealReq: 4160, appealFunded: 0.38 },
  { iso2: 'AF', country: 'Afghanistan', committed: 36.8, disbursedShare: 0.82, flights: 9, tons: 410, appealReq: 2420, appealFunded: 0.41 },
  { iso2: 'SO', country: 'Somalia', committed: 31.0, disbursedShare: 0.72, flights: 4, tons: 520, appealReq: 1430, appealFunded: 0.31 },
  { iso2: 'LB', country: 'Lebanon', committed: 28.4, disbursedShare: 0.67, flights: 6, tons: 210, appealReq: 370, appealFunded: 0.46 },
  { iso2: 'PK', country: 'Pakistan', committed: 18.6, disbursedShare: 0.53, flights: 5, tons: 386, appealReq: 460, appealFunded: 0.29, from: 7 },
  { iso2: 'ET', country: 'Ethiopia', committed: 7.2, disbursedShare: 0.64, flights: 1, tons: 62, appealReq: 2000, appealFunded: 0.27 },
  { iso2: 'BD', country: 'Bangladesh', committed: 6.5, disbursedShare: 0.18, flights: 1, tons: 48, appealReq: 930, appealFunded: 0.44, from: 9 },
  { iso2: 'HT', country: 'Haiti', committed: 5.5, disbursedShare: 0.8, flights: 0, tons: 0, appealReq: 910, appealFunded: 0.24 },
  { iso2: 'TR', country: 'Türkiye', committed: 5.0, disbursedShare: 0.0, flights: 0, tons: 0, from: 10 },
  { iso2: 'PH', country: 'Philippines', committed: 4.0, disbursedShare: 0.45, flights: 1, tons: 36, from: 9 },
  { iso2: 'CD', country: 'DR Congo', committed: 3.8, disbursedShare: 0.71, flights: 1, tons: 28, appealReq: 2540, appealFunded: 0.22 },
  { iso2: 'ID', country: 'Indonesia', committed: 0.3, disbursedShare: 1, flights: 0, tons: 0, from: 10 },
  { iso2: 'XX', country: 'Other responses (14)', committed: 146.4, disbursedShare: 0.76, flights: 22, tons: 890 },
];

export interface AidRow {
  month: number;
  iso2: string;
  channel: string;
  sector: string;
  committed: number;
  disbursed: number;
}

function build(): AidRow[] {
  const r = rng(20261127);
  const rows: AidRow[] = [];
  for (const rec of RECIPIENTS) {
    const start = rec.from ?? 0;
    const n = MONTHS.length - start;
    // monthly shape: irregular, slightly back-loaded
    const mw = Array.from({ length: n }, (_, i) => 0.6 + r() * 0.9 + (i / Math.max(1, n)) * 0.35);
    const mwSum = mw.reduce((a, b) => a + b, 0);
    const monthAmt = mw.map((w) => (rec.committed * w) / mwSum);
    // older commitments are more fully paid out than recent ones; scaled so the YTD ratio equals disbursedShare
    const lag = monthAmt.map((_, i) => 1.25 - ((start + i) / (MONTHS.length - 1)) * 0.6);
    const rawPaid = monthAmt.reduce((s, a, i) => s + a * lag[i], 0);
    const k = rawPaid > 0 ? (rec.committed * rec.disbursedShare) / rawPaid : 0;
    for (let i = 0; i < n; i++) {
      const ratio = rec.disbursedShare >= 0.98 ? 1 : Math.min(1, lag[i] * k);
      const cw = CHANNELS.map((c) => c.w * (0.55 + r() * 0.9));
      const cwSum = cw.reduce((a, b) => a + b, 0);
      CHANNELS.forEach((ch, ci) => {
        const chAmt = (monthAmt[i] * cw[ci]) / cwSum;
        const sw = SECTORS.map((s) => s.w * (0.5 + r()));
        const swSum = sw.reduce((a, b) => a + b, 0);
        SECTORS.forEach((s, si) => {
          const committed = (chAmt * sw[si]) / swSum;
          rows.push({ month: start + i, iso2: rec.iso2, channel: ch.key, sector: s.key, committed, disbursed: committed * ratio });
        });
      });
    }
  }
  return rows;
}

export const AID_ROWS: AidRow[] = build();

export function sumBy<T extends string | number>(rows: AidRow[], key: (r: AidRow) => T) {
  const m = new Map<T, { committed: number; disbursed: number }>();
  for (const r of rows) {
    const k = key(r);
    const cur = m.get(k) ?? { committed: 0, disbursed: 0 };
    cur.committed += r.committed;
    cur.disbursed += r.disbursed;
    m.set(k, cur);
  }
  return m;
}

export const aidForCountry = (iso2: string) => {
  const rec = RECIPIENTS.find((x) => x.iso2 === iso2);
  const rows = AID_ROWS.filter((x) => x.iso2 === iso2);
  return {
    committed: rows.reduce((s, x) => s + x.committed, 0),
    disbursed: rows.reduce((s, x) => s + x.disbursed, 0),
    flights: rec?.flights ?? 0,
    tons: rec?.tons ?? 0,
    appealReq: rec?.appealReq,
    appealFunded: rec?.appealFunded,
  };
};

/** People reached by Qatar-funded assistance, by month (millions, cumulative within the year is the sum). */
export const REACHED_MONTHLY = [0.52, 0.58, 0.66, 0.61, 0.72, 0.69, 0.74, 0.88, 0.93, 0.81, 0.79];

export const REACHED_AGE_SEX = [
  { band: '0–4', female: 0.068, male: 0.071 },
  { band: '5–17', female: 0.142, male: 0.149 },
  { band: '18–59', female: 0.271, male: 0.219 },
  { band: '60+', female: 0.044, male: 0.036 },
];

export const REACHED_STATUS = [
  { key: 'Internally displaced', share: 0.46 },
  { key: 'Host community', share: 0.28 },
  { key: 'Refugees', share: 0.17 },
  { key: 'Returnees', share: 0.09 },
];

/** Consular assistance cases by month (citizens assisted) and evacuations. */
export const ASSISTED_MONTHLY = [212, 188, 240, 265, 231, 318, 402, 436, 297, 344, 479];
export const EVACUATED_MONTHLY = [0, 0, 64, 0, 0, 0, 212, 0, 0, 38, 0];

/** Response-speed benchmarks: manual baseline vs. AI-assisted (minutes, median). Illustrative. */
export const RESPONSE_SPEED = [
  { key: 'Detect incident', before: 47, after: 4 },
  { key: 'Verify across sources', before: 190, after: 11 },
  { key: 'Locate exposed citizens', before: 240, after: 6 },
  { key: 'First SITREP to leadership', before: 360, after: 15 },
  { key: 'Travel advisory issued', before: 300, after: 38 },
];

/** 30-day escalation outlook from the conflict-risk model (probability of a step-up in severity). */
export const RISK_OUTLOOK = [
  { iso2: 'SD', country: 'Sudan', p: 0.81, d: 0.04 },
  { iso2: 'LB', country: 'Lebanon', p: 0.66, d: 0.12 },
  { iso2: 'HT', country: 'Haiti', p: 0.58, d: 0.02 },
  { iso2: 'ET', country: 'Ethiopia', p: 0.47, d: -0.03 },
  { iso2: 'CD', country: 'DR Congo', p: 0.44, d: 0.06 },
  { iso2: 'SO', country: 'Somalia', p: 0.39, d: 0.01 },
  { iso2: 'AF', country: 'Afghanistan', p: 0.27, d: -0.02 },
  { iso2: 'PK', country: 'Pakistan', p: 0.18, d: -0.05 },
];
