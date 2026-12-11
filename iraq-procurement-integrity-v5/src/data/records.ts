import { L } from '../lib/i18n';
import { EVIDENCE, LINKS, NODES, ROTATION, type GLink, type GNode } from './network';

/** Synthetic. The record behind one link in the graph: where it was read, under which reference, and what it says. */
export type SourceRecord = {
  title: string;
  source: string;
  ref: string;
  /** confidence of the entity match, where the link rests on one; a recorded outcome carries none */
  conf?: number;
  rows: [string, string][];
};

const node = (id: string) => NODES.find((n) => n.id === id)!;
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const serial = (s: string, len = 5) => String(hash(s) % 10 ** len).padStart(len, '0');

const F = {
  company: L('Supplier', 'المجهّز'),
  person: L('Person', 'الشخص'),
  role: L('Role', 'الصفة'),
  holding: L('Holding', 'الحصة'),
  address: L('Address', 'العنوان'),
  number: L('Number', 'الرقم'),
  account: L('Account', 'الحساب'),
  also: L('Also on this record', 'يرد أيضاً في السجل'),
  tender: L('Tender', 'المناقصة'),
  outcome: L('Outcome', 'النتيجة'),
  date: L('Date', 'التاريخ'),
  value: L('Value', 'القيمة'),
  gap: L('Above the winning bid', 'الزيادة على العطاء الفائز'),
  member: L('Member', 'العضو'),
  detail: L('Shared detail', 'البيان المشترك'),
};

/** Every other supplier or person tied to the same shared detail. */
const others = (attr: string, self: string) =>
  LINKS.filter((l) => (l.s === attr || l.t === attr) && l.s !== self && l.t !== self)
    .map((l) => node(l.s === attr ? l.t : l.s))
    .map((n) => n.short ?? n.label)
    .join(L(', ', '، '));

export function recordFor(l: GLink): SourceRecord {
  const a = node(l.s);
  const b = node(l.t);
  const key = `${l.s}-${l.t}-${l.kind}`;
  // an authored confidence where the evidence list carries one for this pair, a steady generated one otherwise
  const authored = EVIDENCE.find((e) => e.kind === l.kind && e.link.includes(l.s) && e.link.includes(l.t))?.conf;
  const conf = authored ?? 0.86 + (hash(key) % 12) / 100;
  const pick = (kind: GNode['kind']) => (a.kind === kind ? a : b);

  if (l.kind === 'director' || l.kind === 'owner') {
    const co = pick('company');
    const pe = pick('person');
    return {
      title: l.kind === 'director' ? L('Director on the company record', 'مدير مفوّض في سجل الشركة') : L('Shareholder on the company record', 'مساهم في سجل الشركة'),
      source: L('Company registry', 'دائرة تسجيل الشركات'),
      ref: `CR-${serial(co.id)}/${serial(key, 3)}`,
      conf,
      rows: [
        [F.company, co.label],
        [F.person, pe.label],
        l.kind === 'director' ? [F.role, L('Authorised director', 'مدير مفوّض')] : [F.holding, `${20 + (hash(key) % 5) * 10}%`],
      ],
    };
  }
  if (l.kind === 'address' || l.kind === 'phone' || l.kind === 'account') {
    const attr = [a, b].find((n) => n.kind === l.kind);
    if (!attr) {
      // two people tied by a detail rather than through a company
      return {
        title: L('Shared detail between two people', 'بيان مشترك بين شخصين'),
        source: L('Civil status and company registry', 'الأحوال المدنية ودائرة تسجيل الشركات'),
        ref: `ER-${serial(key)}`,
        conf,
        rows: [
          [F.person, a.label],
          [F.person, b.label],
          [F.detail, L('Same family name and registered address', 'اللقب نفسه والعنوان المسجّل نفسه')],
        ],
      };
    }
    const co = attr === a ? b : a;
    const also = others(attr.id, co.id);
    const by = {
      address: { title: L('Registered address', 'العنوان المسجّل'), source: L('Company registry · tax file', 'دائرة تسجيل الشركات · الملف الضريبي'), field: F.address, code: 'TX' },
      phone: { title: L('Contact number on a bid form', 'رقم الاتصال في استمارة العطاء'), source: L('Bid documents', 'وثائق العطاءات'), field: F.number, code: 'BD' },
      account: { title: L('Account receiving payments', 'الحساب المستلِم للمدفوعات'), source: L('Treasury payments', 'مدفوعات الخزينة'), field: F.account, code: 'TP' },
    }[l.kind];
    return {
      title: by.title,
      source: by.source,
      ref: `${by.code}-${serial(key)}`,
      conf,
      rows: [[F.company, co.label], [by.field, attr.label], ...(also ? ([[F.also, also]] as [string, string][]) : [])],
    };
  }
  if (l.kind === 'committee') {
    const te = pick('tender');
    const pe = pick('person');
    return {
      title: L('Committee membership', 'عضوية اللجنة'),
      source: L('Committee formation order', 'أمر تشكيل اللجنة'),
      ref: `CO-${serial(key)}`,
      rows: [
        [F.tender, `${te.label} · ${te.sub ?? ''}`],
        [F.member, pe.label],
        [F.role, pe.sub ?? ''],
      ],
    };
  }
  // won or bid: an outcome read from the tender's own record
  const te = pick('tender');
  const co = pick('company');
  const rot = ROTATION.rows.find((r) => r.id === te.label);
  const inRing = Boolean(co.ring && co.ring === te.ring);
  const rows: [string, string][] = [
    [F.tender, `${te.label} · ${te.sub ?? ''}`],
    [F.company, co.label],
    [F.outcome, l.kind === 'won' ? L('Won', 'فاز') : L('Bid and lost', 'تقدّم ولم يفز')],
  ];
  if (rot) rows.push([F.date, rot.when]);
  if (rot && l.kind === 'bid' && inRing) rows.push([F.gap, `+${rot.margin.toFixed(1)}%`]);
  return {
    title: l.kind === 'won' ? L('Award decision', 'قرار الإحالة') : L('Bid opening record', 'محضر فتح العطاءات'),
    source: l.kind === 'won' ? L('Award records', 'سجلات الإحالة') : L('Bid opening minutes', 'محاضر فتح العطاءات'),
    ref: `${l.kind === 'won' ? 'AW' : 'BO'}-${te.label.replace('T-', '')}/${serial(key, 3)}`,
    rows,
  };
}
