import { HERO_ID } from './tenders';

/** Scripted. The assistant in this build replays authored answers; nothing is generated. */
export type Turn = { q: string; ar?: boolean; a: { lead: string; points?: string[]; close?: string }; cites: string[] };

export const TURNS: Record<string, Turn> = {
  pause: {
    q: 'Which awards should be paused this week?',
    a: {
      lead: '23 high-risk awards are recommended but not yet signed, worth IQD 612 bn. Three matter most:',
      points: [
        '**Basra North substations**, IQD 186.4 bn, score 94. The specification admits one model and two rival bidders share a director. The objection period closes in three days.',
        '**MRI and CT systems**, IQD 64.2 bn, score 88. Unit prices are 42% above comparable contracts and one distributor stands behind all three bids.',
        '**Dhi Qar pumping stations**, IQD 28.3 bn, score 77. Four firms have rotated wins across nine tenders.',
      ],
      close: 'These are leads for review. A hold on the first is drafted and waiting for an officer.',
    },
    cites: [HERO_ID, 'MOH-2026-T-1162', 'MOWR-2026-T-0388'],
  },
  why: {
    q: 'Why is the Basra substation tender scored 94?',
    a: {
      lead: 'Six indicators from four independent methods point the same way:',
      points: [
        '**Document.** Clauses 4.2.3 and 4.2.4 require one model and one laboratory.',
        '**Network.** The winner and the second bidder share a director and an address.',
        '**Pricing.** The losing bids track the winner across 212 lines; the price is 31% over benchmark.',
        '**Timeline.** Nine days to bid and one day to evaluate; the winner was registered five months earlier.',
      ],
    },
    cites: [HERO_ID, 'Clause 4.2.3', 'Ring · Southern substations'],
  },
  ar: {
    q: 'ما أبرز المخاطر في عقود وزارة الكهرباء هذا الشهر؟',
    ar: true,
    a: {
      lead: 'رُصدت هذا الشهر ٢٩ مناقصة لوزارة الكهرباء عليها مؤشر واحد على الأقل، وأبرزها:',
      points: [
        '**محطات شمال البصرة** بقيمة ١٨٦٫٤ مليار دينار ودرجة خطورة ٩٤: مواصفة فنية تنطبق على طراز واحد، ومتنافسان يشتركان في مدير مفوّض.',
        '**نمط تناوب** بين أربع شركات فازت بست إحالات في البصرة وميسان وذي قار منذ آذار ٢٠٢٥.',
        '**مدد تقديم قصيرة**: ١٤ مناقصة أُعطيت أقل من نصف المدة المعتادة.',
      ],
      close: 'هذه مؤشرات تستدعي المراجعة وليست استنتاجات.',
    },
    cites: [HERO_ID, 'MOE · November'],
  },
};
export const SUGGESTIONS: { id: keyof typeof TURNS; label: string; ar?: boolean }[] = [
  { id: 'pause', label: 'Awards to pause this week' },
  { id: 'why', label: 'Why is T-0417 scored 94?' },
  { id: 'ar', label: 'مخاطر عقود الكهرباء', ar: true },
];
