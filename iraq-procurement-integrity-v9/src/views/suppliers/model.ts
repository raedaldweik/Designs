import { Building2, FileText, Landmark, MapPin, Phone, User } from 'lucide-react';
import { EVIDENCE, LINK_LABEL, LINKS, NODES, RINGS, type GLink, type GNode, type LinkKind, type NodeKind } from '../../data/network';
import { recordFor, type SourceRecord } from '../../data/records';
import { SUPPLIERS, tendersOf, type SupplierRow, type SupplierTender, type TenderOutcome } from '../../data/suppliers';
import { L, tr } from '../../lib/i18n';

/** Synthetic. What the supplier workspace reads off the graph: an entity's links, the records behind them, its tenders. */

export const IDENTITY: LinkKind[] = ['director', 'owner', 'address', 'phone', 'account', 'committee'];
export const TENDER_LINK: LinkKind[] = ['won', 'rec', 'bid'];
/** the line style of a link: a shared person or detail, an award, a recommendation, a bid */
export const lineClass = (k: LinkKind) => (k === 'committee' ? 'committee' : IDENTITY.includes(k) ? 'tie' : k);

export const KIND_ICON: Record<NodeKind, typeof User> = { company: Building2, person: User, address: MapPin, phone: Phone, account: Landmark, tender: FileText };
export const KIND_LABEL: Record<NodeKind, string> = { company: tr('Supplier'), person: tr('Person'), address: tr('Address'), phone: tr('Phone'), account: tr('Bank account'), tender: tr('Tender') };
export const OUTCOME: Record<TenderOutcome, string> = {
  won: tr('Won'), rec: tr('Recommended, not signed'), eval: tr('In evaluation'), notrec: tr('Not recommended'), lost: tr('Lost'),
};
/** Where a tender stands: a recommendation or an evaluation is named as that, never as an award. */
export const stageOf = (n: GNode) => (n.state === 'recommended' ? tr('Recommended, not signed') : n.state === 'evaluation' ? tr('In evaluation') : tr('Awarded, contract signed'));

export const nodeById = (id: string | null | undefined) => (id ? NODES.find((n) => n.id === id) : undefined);
/** the register row of a firm in the graph, and the graph mark of a register row */
export const rowOfNode = (id: string) => SUPPLIERS.find((s) => (s.node ?? s.id) === id);
export const nodeOfRow = (s: SupplierRow) => NODES.find((n) => n.id === (s.node ?? s.id));
export const ringOf = (id: string | undefined) => RINGS.find((r) => r.id === id);

/** In the imaging group the person on the three company records is their authorised signatory, as the query names it. */
export function linkName(l: GLink): string {
  if (l.kind === 'director' && nodeById(l.s)?.ring === 'imaging') return tr('Signatory');
  return LINK_LABEL[l.kind];
}

export type Source = SourceRecord & { text?: string };
/**
 * The record a link rests on. Authored evidence names its own record where it has one. The shared builder knows two
 * outcomes, won and lost; a recommendation, and a bid on a tender not awarded yet, are worded here as what they are.
 */
export function sourceOf(l: GLink): Source {
  const rec = recordFor(l);
  const ev = EVIDENCE.find((e) => e.kind === l.kind && e.link.includes(l.s) && e.link.includes(l.t));
  if (ev) {
    // in the imaging group the registry records the person as the firms' authorised signatory
    const rows = ev.ring === 'imaging' && l.kind === 'director' ? rec.rows.map((r): [string, string] => (r[1] === L('Authorised director', 'مدير مفوّض') ? [r[0], tr('Authorised signatory')] : r)) : rec.rows;
    return { ...rec, rows, title: ev.title ?? rec.title, source: ev.source, ref: ev.ref ?? rec.ref, conf: ev.conf, text: ev.text };
  }
  const t = nodeById(l.t);
  if (!t || t.kind !== 'tender' || !t.state || (l.kind !== 'rec' && l.kind !== 'bid')) return rec;
  const outcome = l.kind === 'rec' ? tr('Recommended for award; contract not signed') : t.state === 'recommended' ? tr('Bid; not recommended') : tr('Bid; evaluation under way');
  const rows = rec.rows.map((r, i): [string, string] => (i === 2 ? [r[0], outcome] : i > 2 && r[1].startsWith('+') ? [tr('Above the recommended bid'), r[1]] : r));
  if (l.kind !== 'rec') return { ...rec, rows };
  return { ...rec, rows, title: tr('Award recommendation'), source: tr('Evaluation committee report'), ref: rec.ref.replace(/^BO/, 'ER') };
}

export type Tie = { link: GLink; other: GNode; name: string; src: Source };
/** An entity's links: for a tender its bidders, for anything else the people and details it shares. */
export function tiesOf(n: GNode): Tie[] {
  const kinds = n.kind === 'tender' ? TENDER_LINK.concat('committee') : IDENTITY;
  const order: LinkKind[] = ['rec', 'won', 'bid', 'committee', 'director', 'owner', 'phone', 'address', 'account'];
  return LINKS.filter((l) => (l.s === n.id || l.t === n.id) && kinds.includes(l.kind))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map((l) => ({ link: l, other: nodeById(l.s === n.id ? l.t : l.s)!, name: linkName(l), src: sourceOf(l) }));
}

/** The firms a person or a shared detail ties together. */
export const firmsOf = (n: GNode) => tiesOf(n).map((t) => t.other).filter((o) => o.kind === 'company');

export type TenderLine = SupplierTender & { firm?: GNode };
/** A firm's tenders; for a person or a shared detail, the tenders of the firms it ties, each named with its firm. */
export function tendersFor(n: GNode): TenderLine[] {
  if (n.kind === 'company') return tendersOf(rowOfNode(n.id) ?? { id: n.id });
  if (n.kind === 'tender') return [];
  const seen = new Set<string>();
  return firmsOf(n).flatMap((f) =>
    tendersOf(rowOfNode(f.id) ?? { id: f.id })
      .filter((t) => !seen.has(`${f.id}${t.ref}`) && seen.add(`${f.id}${t.ref}`))
      .map((t) => ({ ...t, firm: f })),
  );
}

/** A tender of a group, with the firm that won it or is recommended for it. */
export function ringTenders(ringId: string) {
  return NODES.filter((n) => n.ring === ringId && n.kind === 'tender').map((t) => {
    const to = LINKS.find((l) => l.t === t.id && (l.kind === 'won' || l.kind === 'rec'));
    const bids = LINKS.filter((l) => l.t === t.id && TENDER_LINK.includes(l.kind)).length;
    return { t, who: nodeById(to?.s), bids };
  });
}
/** The tender of a group that has a file in the sample. */
export const leadTender = (ringId: string) => NODES.find((n) => n.ring === ringId && n.kind === 'tender' && n.tid);

/** The people and shared details of a group, each with the firms it ties. */
export function ringHubs(ringId: string) {
  return NODES.filter((n) => n.ring === ringId && n.kind !== 'company' && n.kind !== 'tender').map((h) => ({ h, ties: tiesOf(h) }));
}

/**
 * Entity resolution for Lamassu: which keys each of the six spellings was matched on. The order follows SPELLINGS in
 * imaging.ts: registry, tax authority, cover letter, bank guarantee, manufacturer's authorisation, customs.
 */
export type MatchKey = 'registry' | 'tax' | 'address' | 'phone';
export const SPELLING_KEYS: MatchKey[][] = [['registry'], ['tax'], ['registry'], ['tax', 'address'], ['address', 'phone'], ['tax']];
export const MATCH_KEY_LABEL: Record<MatchKey, string> = {
  registry: L('Registry number', 'رقم التسجيل'),
  tax: L('Tax number', 'الرقم الضريبي'),
  address: L('Address', 'العنوان'),
  phone: L('Phone', 'الهاتف'),
};
