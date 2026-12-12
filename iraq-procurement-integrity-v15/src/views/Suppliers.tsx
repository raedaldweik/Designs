import { ArrowUpRight, Banknote, Building2, Network, PenLine, Users } from 'lucide-react';
import { Head14, type Kpi } from '../components/Head14';
import { Money } from '../components/ui';
import { DEFAULT_RING, GROUPS_UNDER_REVIEW, LINKS, RING_ORDER, RINGS, type GNode } from '../data/network';
import { rowById } from '../data/tenderList';
import { arCount, fmtInt, iqd } from '../lib/format';
import { L } from '../lib/i18n';
import { useNav } from '../lib/route';
import { Graph } from './suppliers/Graph';
import { nameOf, ringNodes } from './suppliers/layout';
import { KIND_ICON, ringHubs, ringTenders } from './suppliers/model';

const ORDER = RING_ORDER as readonly string[];
const WON = RINGS.reduce((s, r) => s + r.awarded, 0);
const OPEN = RINGS.filter((r) => r.pending);
const OPEN_VALUE = OPEN.reduce((s, r) => s + r.pending!.value, 0);
const FIRMS = RINGS.reduce((s, r) => s + r.firms, 0);
const AWARDS = RINGS.reduce((s, r) => s + r.awards, 0);

const companies = (n: number) => L(`${n} ${n === 1 ? 'company' : 'companies'}`, arCount(n, 'شركة واحدة', 'شركتان', 'شركات', 'شركة'));
const tendersN = (n: number) => L(`${n} ${n === 1 ? 'tender' : 'tenders'}`, arCount(n, 'مناقصة واحدة', 'مناقصتان', 'مناقصات', 'مناقصة'));
const valueOf = (t: GNode) => parseFloat((t.sub ?? '').split(' · ')[1] ?? '');
const PART = { won: L('Won', 'فازت'), rec: L('Recommended', 'موصى بها'), bid: L('Bid', 'تقدّمت') };
const STAGE = {
  recommended: ['award', L('Awaiting signature', 'بانتظار التوقيع')],
  evaluation: ['open', L('Being evaluated', 'قيد التحليل')],
  signed: ['signed', L('Signed', 'موقَّع')],
} as const;

/**
 * Suppliers: which companies that bid against each other are in fact connected. Pick a group; the picture names every
 * connection, and the tables beside it list what the companies share and the tenders they bid on.
 */
export function Suppliers({ onOpenTender }: { onOpenTender: (tid: string) => void }) {
  const { route, stay } = useNav();
  const q = route.q;
  const ringId = ORDER.includes(q.ring) ? q.ring : DEFAULT_RING;
  const ring = RINGS.find((r) => r.id === ringId)!;
  const node = q.n && ringNodes(ringId).some((n) => n.id === q.n) ? q.n : null;
  const tenders = ringTenders(ringId);
  const hubs = ringHubs(ringId).filter((x) => x.ties.length);
  const members = ringNodes(ringId);
  const firms = members.filter((n) => n.kind === 'company' && n.ring === ringId);
  const inRing = new Set(firms.map((f) => f.id));
  const part = (firm: string, tender: string) => LINKS.find((l) => l.s === firm && l.t === tender && (l.kind === 'won' || l.kind === 'rec' || l.kind === 'bid'))?.kind as 'won' | 'rec' | 'bid' | undefined;
  const outside = (tender: string) => LINKS.filter((l) => l.t === tender && l.kind === 'bid' && !inRing.has(l.s)).length;
  const others = tenders.some(({ t }) => outside(t.id) > 0);
  const pick = (id: string | null) => stay('networks', null, null, id && id !== node ? { ring: ringId, n: id } : { ring: ringId });

  const KPI: Kpi[] = [
    { icon: <Building2 size={19} />, color: 'var(--k-blue)', value: fmtInt(63000), chip: L('88,400 registrations', '88,400 تسجيل'), label: L('Companies checked', 'شركة دُقّقت') },
    { icon: <Network size={19} />, color: 'var(--k-amber)', value: String(GROUPS_UNDER_REVIEW), chip: L(`${RINGS.length} shown here`, `${RINGS.length} معروضة هنا`), label: L('Connected groups found', 'مجموعات مترابطة') },
    { icon: <Users size={19} />, color: 'var(--k-violet)', value: String(FIRMS), chip: L('in these four groups', 'في المجموعات الأربع'), label: L('Companies bidding as rivals', 'شركة تتقدّم كمتنافسة') },
    { icon: <Banknote size={19} />, color: 'var(--k-teal)', value: <Money bn={WON} />, chip: L(`${AWARDS} awards`, `${AWARDS} إحالة`), label: L('Awarded or recommended', 'أُحيل إليها أو أُوصي به') },
    { icon: <PenLine size={19} />, color: 'var(--k-red)', value: <Money bn={OPEN_VALUE} />, chip: tendersN(OPEN.length), label: L('Can still be stopped', 'يمكن إيقافه قبل التوقيع') },
  ];

  return (
    <div className="view v13 v14">
      <Head14
        title={L('Who is behind the companies that win?', 'من يقف وراء الشركات الفائزة؟')}
        sub={L('Company, tax and bid records · matched every night · Wed 9 Dec 2026', 'سجلات الشركات والضرائب والعطاءات · مطابقة كل ليلة · الأربعاء 9 كانون الأول 2026')}
        label={L('Supplier figures', 'أرقام المجهّزين')}
        kpis={KPI}
      />

      <div className="su14-tabs" role="group" aria-label={L('Connected groups, by risk', 'المجموعات المترابطة بحسب الخطورة')}>
        {[...ORDER]
          .map((id) => RINGS.find((x) => x.id === id)!)
          .sort((a, b) => b.score - a.score)
          .map((r) => (
            <button key={r.id} aria-pressed={r.id === ringId} onClick={() => stay('networks', null, null, { ring: r.id })}>
              <span className={`su14-score num ${r.score >= 80 ? 'is-hi' : ''}`} title={L('Risk score out of 100', 'درجة الخطورة من 100')}>
                {r.score}
              </span>
              <span className="t">
                <b>{r.name}</b>
                <small>
                  {companies(r.firms)} · {tendersN(r.tenders)} · <span className="num">{iqd(r.awarded || r.pending?.value || 0)}</span>
                </small>
              </span>
            </button>
          ))}
      </div>

      <div className="row13 su14 fit-grow">
        <section className="c13">
          <header>
            <h2>{ring.name}</h2>
            <span>{ring.where}</span>
            <span className="sp" />
            <em className="su14-pattern">{ring.pattern}</em>
          </header>
          <div className="su13-graph">
            <Graph ringId={ringId} node={node} link={null} lights={null} names onNode={pick} onLink={() => {}} onClear={() => pick(null)} />
            <ul className="su13-legend" aria-label={L('Key', 'المفتاح')}>
              <li>
                <i className="k-co" />
                {L('Company', 'شركة')}
              </li>
              <li>
                <i className="k-pe" />
                {L('Person', 'شخص')}
              </li>
              <li>
                <i className="k-de" />
                {L('Shared address, phone or bank account', 'عنوان أو هاتف أو حساب مصرفي مشترك')}
              </li>
              <li className="sp" />
              <li className="su14-caveat">{L('A connection is a reason to look, not proof of wrongdoing.', 'الصلة سبب للنظر وليست إثباتاً لمخالفة.')}</li>
            </ul>
          </div>
        </section>

          <section className="c13 su14-grow">
            <header>
              <h2>{L('Who bid, who won', 'من تقدّم ومن فاز')}</h2>
              <span>{L(`${ring.awards} signed of ${ring.tenders}`, `${ring.awards} موقَّعة من ${ring.tenders}`)}</span>
            </header>
            <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
              <table className="su14-t">
                <thead>
                  <tr>
                    <th>{L('Tender', 'المناقصة')}</th>
                    {firms.map((f) => (
                      <th key={f.id} className="c">
                        {nameOf(f)}
                      </th>
                    ))}
                    {others && <th className="c">{L('Others', 'آخرون')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {tenders.map(({ t }) => {
                    const [cls, label] = STAGE[t.state ?? 'signed'];
                    const open = t.tid && rowById(t.tid) ? t.tid : null;
                    const out = outside(t.id);
                    return (
                      <tr
                        key={t.id}
                        className={open ? 'is-link' : ''}
                        tabIndex={open ? 0 : undefined}
                        role={open ? 'link' : undefined}
                        onClick={open ? () => onOpenTender(open) : undefined}
                        onKeyDown={open ? (e) => e.key === 'Enter' && onOpenTender(open) : undefined}
                      >
                        <td>
                          <b>
                            {cls !== 'signed' && <i className={`dot is-${cls}`} role="img" aria-label={label} title={label} />}
                            <bdi>{t.label}</bdi>
                            {open && <ArrowUpRight size={13} aria-hidden="true" className="flip13" />}
                            <span className="v num">{iqd(valueOf(t))}</span>
                          </b>
                          <small>{(t.sub ?? '').split(' · ')[0]}</small>
                        </td>
                        {firms.map((f) => {
                          const k = part(f.id, t.id);
                          return (
                            <td key={f.id} className="c">
                              <i className={`mk is-${k ?? 'none'}`} role="img" aria-label={k ? PART[k] : L('Did not bid', 'لم تتقدّم')} title={k ? PART[k] : L('Did not bid', 'لم تتقدّم')} />
                            </td>
                          );
                        })}
                        {others && <td className="c num o">{out || '–'}</td>}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{L('Signed awards, IQD bn', 'إحالات موقَّعة، مليار د.ع')}</th>
                    {firms.map((f) => {
                      const won = tenders.filter(({ t }) => part(f.id, t.id) === 'won').reduce((sum, { t }) => sum + valueOf(t), 0);
                      return (
                        <td key={f.id} className="c num">
                          {won ? won.toFixed(1) : '–'}
                        </td>
                      );
                    })}
                    {others && <td className="c" />}
                  </tr>
                </tfoot>
              </table>
              <ul className="su14-key" aria-label={L('Key', 'المفتاح')}>
                <li>
                  <i className="mk is-won" />
                  {PART.won}
                </li>
                <li>
                  <i className="mk is-rec" />
                  {PART.rec}
                </li>
                <li>
                  <i className="mk is-bid" />
                  {PART.bid}
                </li>
                <li>
                  <i className="mk is-none" />
                  {L('Did not bid', 'لم تتقدّم')}
                </li>
                {ring.pending && (
                  <li>
                    <i className={`dot is-${STAGE[ring.pending.kind][0]}`} />
                    {STAGE[ring.pending.kind][1]}
                  </li>
                )}
              </ul>
              <p className="su13-h su14-h">{L('What the records show they share', 'ما تُظهر السجلات أنه مشترك بينها')}</p>
              <ul className="su14-hubs">
                {hubs.map(({ h, ties }) => {
                  const Icon = KIND_ICON[h.kind];
                  return (
                    <li key={h.id}>
                      <button aria-pressed={node === h.id} onClick={() => pick(h.id)}>
                        <span className="ic" aria-hidden="true">
                          <Icon size={15} />
                        </span>
                        <span className="t">
                          <small>
                            {ties[0].name} · {ties[0].src.source}
                          </small>
                          <b>
                            <bdi>{h.label}</bdi>
                          </b>
                        </span>
                        <span className="who">
                          {ties.map((t) => (
                            <i key={t.other.id}>{nameOf(t.other)}</i>
                          ))}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
      </div>
    </div>
  );
}
