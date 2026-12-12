import { useRef, useState } from 'react';
import { ArrowRight, Building2, Hash, MapPin, Phone, Receipt, Waypoints } from 'lucide-react';
import { Tech } from '../../components/tech';
import { MATCH_CONFIDENCE, RING, SPELLINGS } from '../../data/imaging';
import { COMPANY_ID, MATCH_KEYS, MATCH_WEEK, MERGE_AT, PERSON_FROM, SPELL_MATCH, type MatchKey } from '../../data/foundation';
import { fmtInt } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { follow, toHash, useNav } from '../../lib/route';
import { useCurves } from './links';
import { Iso } from './code';

const KEY_ICON: Record<MatchKey, typeof Hash> = { reg: Hash, tax: Receipt, addr: MapPin, phone: Phone };
const PAIRS: [string, string][] = SPELLINGS.map((_, i) => [`rec-${i}`, 'hub']);
/** how names are normalised before they are compared: what is written, and what it becomes */
const RULES: [string, string][] = [['شركة، المحدودة', ''], ['LLC, Co.', ''], ['أ إ آ', 'ا'], ['ة', 'ه'], ['Sys.', 'Systems']];

/** One company as six sources spell it, resolved into one record, with what joined them. */
export function Matching() {
  const { go } = useNav();
  const box = useRef<HTMLDivElement>(null);
  const [rec, setRec] = useState<number | null>(null);
  const [key, setKey] = useState<MatchKey | null>(null);
  const { curves } = useCurves(box, PAIRS);
  const recOn = (i: number) => (rec !== null ? rec === i : key !== null ? SPELL_MATCH[i].keys.includes(key) : false);
  const keyOn = (k: MatchKey) => (key !== null ? key === k : rec !== null ? SPELL_MATCH[rec].keys.includes(k) : false);
  const n = (k: MatchKey) => SPELL_MATCH.filter((s) => s.keys.includes(k)).length;
  const quiet = rec !== null || key !== null;

  return (
    <div className="dt9-match fit-grow">
      <section className="panel dt9-mt" aria-label={tr('Record matching')}>
        <header className="dt9-ph">
          <h2>
            {tr('Six records, one company')}
            <span className="sub">{tr('Point at a record or an identifier to see what joins them')}</span>
          </h2>
          <span className="sp" />
          <Tech name="BigQuery" state="prepared" />
        </header>
        <div className={`dt9-mt-in fit-scroll ${quiet ? 'is-quiet' : ''}`} ref={box} onMouseLeave={() => (setRec(null), setKey(null))}>
          <svg className="dt9-mt-svg" aria-hidden="true">
            {curves.map((c, i) => (
              <path key={c.a} d={c.d} className={recOn(i) ? 'is-on' : ''} />
            ))}
          </svg>
          <ul className="dt9-recs">
            {SPELLINGS.map((s, i) => (
              <li key={i}>
                <button
                  className={`dt9-rec ${recOn(i) ? 'is-on' : ''}`}
                  data-node={`rec-${i}`}
                  onMouseEnter={() => (setKey(null), setRec(i))}
                  onFocus={() => (setKey(null), setRec(i))}
                  onBlur={() => setRec(null)}
                >
                  <span className="dt9-rec-top">
                    <span className="dt9-rec-src">{s.source}</span>
                    <small>
                      <Iso text={s.on} />
                    </small>
                  </span>
                  <span className="dt9-rec-name">
                    <b dir={s.dir} lang={s.dir === 'rtl' ? 'ar' : 'en'}>
                      {s.text}
                    </b>
                    <span className="dt9-rec-keys" aria-label={SPELL_MATCH[i].keys.map((k) => MATCH_KEYS.find((m) => m.id === k)!.label).join(', ')}>
                      {MATCH_KEYS.map((m) => {
                        const I = KEY_ICON[m.id];
                        return <I key={m.id} size={13} className={SPELL_MATCH[i].keys.includes(m.id) ? 'has' : ''} aria-hidden="true" />;
                      })}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="dt9-hub" data-node="hub" aria-hidden="true">
            <Building2 size={20} />
            <b className="num">1</b>
          </div>

          <article className="dt9-entity">
            <span className="dt9-ent-chip">
              {tr('One company')} · <span className="num">{MATCH_CONFIDENCE.toFixed(2)}</span> · {tr('merged automatically')}
            </span>
            <h3 dir="rtl" lang="ar">
              {SPELLINGS[0].text}
            </h3>
            <p className="dt9-ent-en" dir="ltr" lang="en">
              Lamassu Medical Systems
            </p>
            <code className="dt9-ident" dir="ltr">
              registry.companies · {COMPANY_ID}
            </code>
            <h4>{tr('Identifiers that join the records')}</h4>
            <ul className="dt9-keys">
              {MATCH_KEYS.map((m) => {
                const I = KEY_ICON[m.id];
                return (
                  <li key={m.id}>
                    <button className={`dt9-key-b ${keyOn(m.id) ? 'is-on' : ''}`} onMouseEnter={() => (setRec(null), setKey(m.id))} onFocus={() => (setRec(null), setKey(m.id))} onBlur={() => setKey(null)}>
                      <I size={15} aria-hidden="true" />
                      <span>
                        <small>{m.label}</small>
                        <b>
                          <Iso text={m.value} />
                        </b>
                        <em className="num">{tr('In {a} of {b} records', { a: n(m.id), b: SPELLINGS.length })}</em>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </article>
        </div>
      </section>

      <aside className="panel dt9-how" aria-label={tr('How the records were matched')}>
        <header className="dt9-ph">
          <h2>{tr('How the records were matched')}</h2>
        </header>
        <div className="dt9-how-in fit-scroll">
          <ol className="dt9-steps">
            <li>
              <b>{tr('Normalise the names')}</b>
              <p>{tr('Company forms are dropped, letter forms unified and abbreviations expanded.')}</p>
              <div className="dt9-rules">
                {RULES.map(([a, b]) => (
                  <span key={a}>
                    <bdi>{a}</bdi>
                    <ArrowRight size={12} className="flip" aria-label={tr('becomes')} />
                    <bdi>{b || '—'}</bdi>
                  </span>
                ))}
              </div>
              <div className="dt9-norm">
                {[...new Set(SPELL_MATCH.map((s) => s.norm))].map((x) => (
                  <code key={x} dir="auto">
                    {x}
                  </code>
                ))}
              </div>
            </li>
            <li>
              <b>{tr('Read across scripts')}</b>
              <p>{tr('Gemini reads لاماسو and Lamassu as one name, and Lamasu and Lammasu as spellings of it.')}</p>
              <Tech name="Gemini" state="prepared" compact />
            </li>
            <li>
              <b>{tr('Compare identifiers')}</b>
              <p>{tr('Each record must share a registry number, tax number, address or phone with the registry record.')}</p>
            </li>
            <li>
              <b>{tr('Score and decide')}</b>
              <p>
                {AR
                  ? `تُدمج السجلات تلقائياً عند ${MERGE_AT.toFixed(2)} فأكثر. وبين ${PERSON_FROM.toFixed(2)} و${MERGE_AT.toFixed(2)} يؤكّد المطابقةَ موظف، ودون ذلك تبقى السجلات منفصلة.`
                  : `Records merge on their own at ${MERGE_AT.toFixed(2)} or above. Between ${PERSON_FROM.toFixed(2)} and ${MERGE_AT.toFixed(2)} a person confirms; below that they stay apart.`}
              </p>
              <div className="dt9-week">
                <span>
                  <b className="num">{fmtInt(MATCH_WEEK.matched)}</b> {tr('registrations matched this week')}
                </span>
                <span>
                  <b className="num">{MATCH_WEEK.toPerson}</b> {tr('for a person to confirm')}
                </span>
              </div>
            </li>
          </ol>
          <div className="dt9-out">
            <span>{tr('Written to')}</span>
            <code dir="ltr" className="dt9-ident">
              registry.company_aliases · 6 rows
            </code>
            <code dir="ltr" className="dt9-ident">
              supplier_graph.nodes · 1 company
            </code>
          </div>
          <div className="dt9-ring">
            <Waypoints size={16} aria-hidden="true" />
            <div>
              <p>
                {AR
                  ? `بعد المطابقة يظهر في الرسم البياني للمجهّزين أن ${RING.signatory} مخوَّل بالتوقيع عن لاماسو ونمرود وآشور.`
                  : `Once matched, the supplier graph shows ${RING.signatory} signing for Lamassu, Nimrud and Ashur.`}{' '}
                {RING.note}
              </p>
              <a href={toHash('networks')} onClick={(e) => follow(e, () => go('networks'))}>
                {tr('Open the supplier graph')} <ArrowRight size={12} className="flip" />
              </a>
            </div>
          </div>
          <p className="dt9-dimnote">
            {tr('Registrations {a} · companies {b}', { a: fmtInt(MATCH_WEEK.registrations), b: fmtInt(MATCH_WEEK.companies) })}. {tr('Name scores are illustrative.')}
          </p>
        </div>
      </aside>
    </div>
  );
}
