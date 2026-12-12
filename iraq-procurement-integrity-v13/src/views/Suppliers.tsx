import { ArrowRight } from 'lucide-react';
import { RING } from '../data/imaging';
import { DEFAULT_RING, GROUPS_UNDER_REVIEW, RING_ORDER, RINGS } from '../data/network';
import { arCount, fmtInt, iqd } from '../lib/format';
import { L } from '../lib/i18n';
import { useNav } from '../lib/route';
import { Graph } from './suppliers/Graph';
import { ringNodes } from './suppliers/layout';
import { leadTender, ringTenders } from './suppliers/model';

const ORDER = RING_ORDER as readonly string[];

/** What connects the companies of each group, in plain words. Every line is a record that can be opened in the real system. */
const FACTS: Record<string, string[]> = {
  imaging: RING.facts,
  south: [
    L('One director is registered for two of the companies', 'مدير مفوّض واحد مسجّل لشركتين منها'),
    L('Three of them file from one address in Basra', 'ثلاث منها مسجّلة على عنوان واحد في البصرة'),
    L('Two of them are paid into the same bank account', 'اثنتان منها تستلمان المدفوعات في حساب مصرفي واحد'),
    L('Five awards in a row went to one of them, in turn', 'خمس إحالات متتالية ذهبت إلى إحداها بالتناوب'),
  ],
  pump: [
    L('Four companies have taken turns winning four awards', 'أربع شركات تناوبت على الفوز بأربع إحالات'),
    L('One person owns two of the four', 'شخص واحد يملك اثنتين من الأربع'),
    L('The other two share one office address in Nasiriyah', 'والأخريان تشتركان في عنوان مكتب واحد في الناصرية'),
    L('A fifth tender is being evaluated now', 'مناقصة خامسة قيد التحليل الآن'),
  ],
  milling: [
    L('A member of the evaluation committee shares an address with a shareholder of the lowest bidder', 'عضو في لجنة التحليل يشترك في العنوان مع مساهم في الشركة صاحبة أوطأ عطاء'),
    L('The two have the same family name', 'ويحمل الاثنان اللقب نفسه'),
    L('The tender is still being evaluated', 'والمناقصة ما زالت قيد التحليل'),
  ],
};
const WON = RINGS.reduce((s, r) => s + r.awarded, 0);

/**
 * Suppliers: which companies that bid against each other are in fact connected. Pick a group, see the picture, read
 * what connects them.
 */
export function Suppliers({ onOpenTender }: { onOpenTender: (tid: string) => void }) {
  const { route, stay } = useNav();
  const q = route.q;
  const ringId = ORDER.includes(q.ring) ? q.ring : DEFAULT_RING;
  const ring = RINGS.find((r) => r.id === ringId)!;
  const node = q.n && ringNodes(ringId).some((n) => n.id === q.n) ? q.n : null;
  const lead = leadTender(ringId);
  const tenders = ringTenders(ringId);
  const pick = (id: string | null) => stay('networks', null, null, id && id !== node ? { ring: ringId, n: id } : { ring: ringId });

  return (
    <div className="view v13">
      <header className="h13">
        <div className="h13-t">
          <h1>{L('Who is behind the companies that win?', 'من يقف وراء الشركات الفائزة؟')}</h1>
          <p>
            {L(
              'Company, tax and bid records are matched to find bidders that share an owner, a signatory, a phone or an address.',
              'تُطابَق سجلات الشركات والضرائب والعطاءات للكشف عن مقدّمي عطاءات يشتركون في مالك أو مخوَّل بالتوقيع أو هاتف أو عنوان.',
            )}
          </p>
        </div>
        <dl className="k13">
          <div>
            <dt>{L('Companies checked', 'شركات دُقّقت')}</dt>
            <dd className="v num">{fmtInt(63000)}</dd>
            <dd className="n">{L('every registered bidder', 'كل مقدّم عطاء مسجّل')}</dd>
          </div>
          <div>
            <dt>{L('Connected groups found', 'مجموعات مترابطة')}</dt>
            <dd className="v num is-warn">{GROUPS_UNDER_REVIEW}</dd>
            <dd className="n">{L(`${RINGS.length} shown here`, `${RINGS.length} معروضة هنا`)}</dd>
          </div>
          <div>
            <dt>{L('Won by these four groups', 'فازت به المجموعات الأربع')}</dt>
            <dd className="v num">{iqd(WON)}</dd>
            <dd className="n">{L('awarded or recommended', 'أُحيل أو أُوصي بإحالته')}</dd>
          </div>
        </dl>
      </header>

      <div className="row13 su13 fit-grow">
        <section className="c13">
          <header>
            <h2>{L('Connected groups', 'المجموعات المترابطة')}</h2>
          </header>
          <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
            <ul className="su13-groups">
              {ORDER.map((id) => {
                const r = RINGS.find((x) => x.id === id)!;
                return (
                  <li key={id}>
                    <button aria-pressed={id === ringId} onClick={() => stay('networks', null, null, { ring: id })}>
                      <b>{r.name}</b>
                      <span>
                        {L(`${r.firms} ${r.firms === 1 ? 'company' : 'companies'} · ${r.tenders} ${r.tenders === 1 ? 'tender' : 'tenders'}`, `${arCount(r.firms, 'شركة واحدة', 'شركتان', 'شركات', 'شركة')} · ${arCount(r.tenders, 'مناقصة واحدة', 'مناقصتان', 'مناقصات', 'مناقصة')}`)}
                        {r.awarded ? ` · ${iqd(r.awarded)}` : ''}
                      </span>
                      <em>{r.pattern}</em>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="c13">
          <header>
            <h2>{ring.name}</h2>
            <span>{ring.where}</span>
          </header>
          <div className="su13-graph">
            <Graph ringId={ringId} node={node} link={null} lights={null} onNode={pick} onLink={() => {}} onClear={() => pick(null)} />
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
              <li>
                <i className="k-li" />
                {L('Connection found in the records', 'صلة موجودة في السجلات')}
              </li>
            </ul>
          </div>
        </section>

        <section className="c13">
          <header>
            <h2>{L('What connects them', 'ما الذي يربطها')}</h2>
          </header>
          <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
            <ul className="su13-facts">
              {FACTS[ringId].map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p className="su13-h">{L('Their tenders', 'مناقصاتها')}</p>
            <ul className="su13-tenders">
              {tenders.map(({ t, who }) => (
                <li key={t.id}>
                  <span>
                    <b>{t.label}</b> {(t.sub ?? '').split(' · ')[0]}
                  </span>
                  <span>{who ? (who.short ?? who.label) : L('In evaluation', 'قيد التحليل')}</span>
                </li>
              ))}
            </ul>
            <p className="tp13-note">{L('A connection is a reason to look, not proof of wrongdoing.', 'الصلة سبب للنظر وليست إثباتاً لمخالفة.')}</p>
            {lead?.tid && (
              <button className="link13" style={{ marginTop: 12 }} onClick={() => onOpenTender(lead.tid!)}>
                {L(`Open tender ${lead.label}`, `فتح المناقصة ${lead.label}`)}
                <ArrowRight size={14} className="flip13" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
