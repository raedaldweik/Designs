/**
 * SYNTHETIC — scripted assistant answers, composed from the same data the dashboard shows so the
 * numbers always agree. In production each answer is a grounded Gemini response with tool calls
 * (SQL over the warehouse, retrieval over reports); the shape of the payload is the same.
 */
import { CRISES, crisisById, HERO_ID } from './crises';
import { RECIPIENTS, aidForCountry } from './aid';
import { ADVISORY, CITIZEN_SQL } from './agents';
import { CITIZEN_CITIES } from './citizens';
import { fmtInt, fmtUsdM } from '../lib/format';

export interface Answer {
  text: string;
  bullets?: string[];
  table?: { head: string[]; rows: (string | number)[][] };
  sql?: string;
  ar?: string;
  cites?: string[];
  kind: 'genai' | 'sql' | 'agent';
  /** optional follow-on action */
  cta?: { label: string; go: 'response' | 'file' | 'executive'; id?: string };
}

export interface QA { id: string; q: string; short: string; a: Answer }

const hero = crisisById(HERO_ID)!;
const sudan = aidForCountry('SD');
const sudanRec = RECIPIENTS.find((r) => r.iso2 === 'SD')!;

export const OPENING: QA = {
  id: 'open',
  short: 'Situation',
  q: 'What is the current situation in İzmir and what do you recommend?',
  a: {
    kind: 'genai',
    text: `A magnitude 6.9 earthquake struck off İzmir Province ${Math.round(hero.detectedMinsAgo / 60)} hours ago. About 3.2 million people felt strong shaking and aftershocks continue. ${hero.citizens.inArea} registered citizens are in the area: ${hero.citizens.safe} are confirmed safe and ${hero.citizens.unreachable} have not yet been reached.`,
    bullets: hero.actions,
    cites: ['emsc', 'usgs', 'gdacs', 'registry'],
    cta: { label: 'Review decisions', go: 'response' },
  },
};

export const QAS: QA[] = [
  {
    id: 'changed',
    short: 'What changed?',
    q: 'What changed in the last 6 hours?',
    a: {
      kind: 'genai',
      text: 'Three developments need attention. Everything else on the board is stable or easing.',
      bullets: [
        'İzmir earthquake (new, Critical): 412 citizens in the area, three decisions awaiting approval.',
        'Lebanon: travel advisory raised to Level 3; 97 citizens have not responded to the check-in.',
        'Bangladesh: Cyclone 05B alert raised to Red, landfall expected in about 18 hours.',
        'Easing: Philippines typhoon downgraded to Orange; London windstorm expected to clear within 9 hours.',
      ],
      cites: ['gdacs', 'advisories', 'registry', 'meteo'],
    },
  },
  {
    id: 'citizens',
    short: 'Citizens near İzmir',
    q: 'How many citizens are within 100 km of the İzmir earthquake?',
    a: {
      kind: 'sql',
      text: `${hero.citizens.inArea} registered citizens across three cities. ${hero.citizens.safe} have confirmed they are safe, ${hero.citizens.assist} asked for help and ${hero.citizens.unreachable} have not yet been reached.`,
      table: {
        head: ['City', 'Citizens'],
        rows: CITIZEN_CITIES.filter((c) => c.crisisId === HERO_ID).sort((a, b) => b.count - a.count).map((c) => [c.city, c.count]),
      },
      sql: CITIZEN_SQL,
      cites: ['registry'],
      cta: { label: 'Open crisis file', go: 'file', id: HERO_ID },
    },
  },
  {
    id: 'advisory',
    short: 'Draft advisory in Arabic',
    q: 'Draft a travel advisory for İzmir in Arabic',
    a: {
      kind: 'agent',
      text: 'Drafted at Level 3 — reconsider travel — for İzmir, Aydın and Manisa provinces, and added to the approval queue. Nothing is published until a duty officer approves it.',
      ar: ADVISORY.ar,
      cites: ['cables', 'gdacs'],
      cta: { label: 'Go to approval queue', go: 'response' },
    },
  },
  {
    id: 'sudan',
    short: 'Sudan aid vs appeal',
    q: 'Compare our aid to Sudan with the UN appeal gap',
    a: {
      kind: 'sql',
      text: `Qatar has committed ${fmtUsdM(sudan.committed)} to Sudan this year, ${Math.round((sudan.disbursed / sudan.committed) * 100)}% of it disbursed, with ${sudan.flights} relief flights delivering ${fmtInt(sudan.tons)} tonnes. The UN-coordinated plan requires ${fmtUsdM(sudanRec.appealReq!)} and is ${Math.round(sudanRec.appealFunded! * 100)}% funded, leaving a gap of ${fmtUsdM(sudanRec.appealReq! * (1 - sudanRec.appealFunded!))}.`,
      bullets: ['Health and food security carry the largest unfunded shares.', 'The Relief Planner suggests a US$4.0M increase for health ahead of the cholera season.'],
      cites: ['ledger', 'fts', 'reliefweb'],
      cta: { label: 'Open Executive Brief', go: 'executive' },
    },
  },
  {
    id: 'exposure',
    short: 'Most citizens at risk',
    q: 'Which crises put the most citizens at risk?',
    a: {
      kind: 'sql',
      text: 'Ranked by registered citizens inside each crisis footprint. London tops the list on exposure alone, although its severity is low.',
      table: {
        head: ['Crisis', 'Severity', 'Citizens'],
        rows: [...CRISES].sort((a, b) => b.citizens.inArea - a.citizens.inArea).slice(0, 5).map((c) => [c.country, c.severity[0].toUpperCase() + c.severity.slice(1), c.citizens.inArea]),
      },
      cites: ['registry'],
    },
  },
];

export const FALLBACK: Answer = {
  kind: 'genai',
  text: 'In this demo I answer from the synthetic incident record, the consular registry and the aid ledger. Try one of the suggested questions below.',
};

export function findAnswer(q: string): Answer {
  const s = q.toLowerCase();
  const pick = (id: string) => QAS.find((x) => x.id === id)!.a;
  if (/(changed|last|new|update|latest)/.test(s)) return pick('changed');
  if (/(advisory|draft|arabic|عرب)/.test(s)) return pick('advisory');
  if (/(sudan|appeal|aid|fund|gap)/.test(s)) return pick('sudan');
  if (/(most|rank|which|exposure)/.test(s)) return pick('exposure');
  if (/(citizen|izmir|i̇zmir|100 km|within|how many)/.test(s)) return pick('citizens');
  return FALLBACK;
}
