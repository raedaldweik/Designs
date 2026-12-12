import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, LocateFixed, MessagesSquare, Scale, X } from 'lucide-react';
import { Tech } from '../../components/tech';
import { CLARIFICATION, CLAUSE, MODELS, REQUIREMENTS, SPEC_FINDING, T1162, type ReqId } from '../../data/imaging';
import { cite, citeText, DOC_SHORT, SHEET_LINE, SHEET_PAGE, type Cite, type ModelId } from '../../data/documents';
import { AR, L, tr } from '../../lib/i18n';
import { follow, toHash, useNav } from '../../lib/route';

/** the field strength is written "1.5 T" in both languages in the shared data; Arabic reads it in tesla */
const unit = (v: string) => (AR ? v.replace(/^([\d.]+) T$/, '$1 تسلا') : v);

/** A citation that opens the page with the field chosen. */
function CiteLink({ c, children }: { c: Cite; children?: ReactNode }) {
  const { go } = useNav();
  const q = { f: c.field };
  const view = c.model ?? null;
  return (
    <a className="dc9-cite" href={toHash('documents', c.doc, view, q)} onClick={(e) => follow(e, () => go('documents', c.doc, view, q))}>
      <LocateFixed size={12} aria-hidden="true" />
      {children ?? (
        <>
          {DOC_SHORT[c.doc]} · {citeText(c.page, c.lines)}
        </>
      )}
    </a>
  );
}

/** clause 2.4 with its requirements marked, so a row of the matrix lights its words */
function ClauseQuote({ hot }: { hot: ReqId | null }) {
  const s = CLAUSE.ar;
  const parts: { r?: ReqId; t: string }[] = [];
  const marks: [ReqId, string][] = [
    ['field', 'شدة المجال المغناطيسي 1.5 تسلا'],
    ['bore', 'قطر فتحة المغناطيس لا يقل عن 71 سم'],
    ['coil', 'طقم ملفات للرأس والرقبة لا يقل عن 48 قناة'],
    ['connector', 'يتصل بموصل مدمج في طاولة المريض'],
    ['cooling', 'نظام تبريد لا يفقد الهيليوم'],
  ];
  let at = 0;
  for (const [r, m] of marks) {
    const i = s.indexOf(m, at);
    if (i < 0) continue;
    parts.push({ t: s.slice(at, i) }, { r, t: m });
    at = i + m.length;
  }
  parts.push({ t: s.slice(at) });
  return (
    <blockquote className="dc9-quote">
      <p dir="rtl" lang="ar">
        {parts.map((p, i) =>
          p.r ? (
            <mark key={i} className={hot === p.r ? 'is-lit' : ''}>
              {p.t}
            </mark>
          ) : (
            <span key={i}>{p.t}</span>
          ),
        )}
      </p>
      {!AR && <p className="dc9-quote-en">{CLAUSE.en}</p>}
    </blockquote>
  );
}

const SPEC_FIELD: Record<ReqId, string> = { field: 'spec.field', bore: 'spec.bore', coil: 'spec.coil', connector: 'spec.connector', cooling: 'spec.cooling' };

/** Clause 2.4 against the four models on the market, as their datasheets state them. */
export function Compare() {
  const { go } = useNav();
  const [hot, setHot] = useState<ReqId | null>(null);
  const meets = (m: (typeof MODELS)[number]) => REQUIREMENTS.filter((r) => m.meets[r.id]).length;
  return (
    <section className="panel dc9-cmp fit-grow" aria-label={tr('Clause 2.4 compared with Models A to D')}>
      <header className="dc9-cmp-h">
        <span className="dc9-cmp-ic" aria-hidden="true">
          <Scale size={16} />
        </span>
        <h2>
          {tr('Clause 2.4 compared with Models A to D')}
          <span className="sub">{tr('From the specification and the four public datasheets')}</span>
        </h2>
        <span className="sp" />
        <Tech name="Gemini" state="prepared" note={tr('The comparison was prepared in advance from the readings; no service is called now')} />
      </header>

      <div className="dc9-cmp-body">
        <div className="dc9-cmp-main fit-scroll">
          <div className="dc9-cmp-clause">
            <ClauseQuote hot={hot} />
            <CiteLink c={cite('spec.clause')} />
          </div>

          <table className="dc9-mx" data-tour="docs-compare" onMouseLeave={() => setHot(null)}>
            <caption className="vh">{tr('Clause 2.4 compared with Models A to D')}</caption>
            <thead>
              <tr>
                <th scope="col">{tr('Requirement')}</th>
                <th scope="col">{tr('Clause 2.4 asks')}</th>
                {MODELS.map((m) => (
                  <th key={m.id} scope="col" className={m.id === 'A' ? 'is-a' : ''}>
                    <b>{m.name}</b>
                    <small>
                      {AR ? `${m.distributors === 1 ? 'موزّع واحد' : m.distributors === 2 ? 'موزّعان' : `${m.distributors} موزّعين`} في العراق` : `${m.distributors} ${m.distributors === 1 ? 'distributor' : 'distributors'} in Iraq`}
                    </small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {REQUIREMENTS.map((r) => (
                <tr key={r.id} className={hot === r.id ? 'is-hot' : ''} onMouseEnter={() => setHot(r.id)}>
                  <th scope="row">{r.label}</th>
                  <td className="dc9-mx-need">
                    <a
                      href={toHash('documents', 'spec', null, { f: SPEC_FIELD[r.id] })}
                      onClick={(e) => follow(e, () => go('documents', 'spec', null, { f: SPEC_FIELD[r.id] }))}
                      onFocus={() => setHot(r.id)}
                    >
                      {r.need}
                    </a>
                  </td>
                  {MODELS.map((m) => {
                    const ok = m.meets[r.id];
                    const f = `sheets.${m.id}.${r.id}`;
                    return (
                      <td key={m.id} className={`${ok ? 'is-ok' : 'is-no'} ${m.id === 'A' ? 'is-a' : ''}`}>
                        <a
                          href={toHash('documents', 'sheets', m.id, { f })}
                          onClick={(e) => follow(e, () => go('documents', 'sheets', m.id, { f }))}
                          onFocus={() => setHot(r.id)}
                          title={`${DOC_SHORT.sheets} · ${citeText(SHEET_PAGE[m.id as ModelId], [SHEET_LINE[r.id], SHEET_LINE[r.id]])}`}
                        >
                          {ok ? <Check size={14} strokeWidth={2.6} aria-hidden="true" /> : <X size={14} strokeWidth={2.6} aria-hidden="true" />}
                          <bdi>{unit(m.values[r.id])}</bdi>
                          <span className="vh">{ok ? tr('meets') : tr('does not meet')}</span>
                        </a>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>
                  {tr('Meets clause 2.4')}
                </th>
                {MODELS.map((m) => (
                  <td key={m.id} className={m.id === 'A' ? 'is-a' : ''}>
                    <b className="num">{tr('{a} of {b}', { a: meets(m), b: REQUIREMENTS.length })}</b>
                  </td>
                ))}
              </tr>
              <tr className="dc9-mx-src">
                <th scope="row" colSpan={2}>
                  {tr('Read from')}
                </th>
                {MODELS.map((m) => (
                  <td key={m.id}>
                    <CiteLink c={{ doc: 'sheets', page: SHEET_PAGE[m.id as ModelId], lines: [4, 12], field: `sheets.${m.id}.bore`, model: m.id as ModelId }}>
                      {AR ? `ص ${SHEET_PAGE[m.id as ModelId]}` : `p. ${SHEET_PAGE[m.id as ModelId]}`}
                    </CiteLink>
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>

        <aside className="dc9-cmp-side fit-scroll" aria-label={tr('What the comparison shows')}>
          <article className="dc9-find">
            <h3>{tr('The bore and the connector')}</h3>
            <p>{SPEC_FINDING}</p>
            <div className="dc9-cites">
              <CiteLink c={cite('spec.bore')} />
              <CiteLink c={cite('spec.reason')} />
              <CiteLink c={cite('sheets.B.bore')}>
                {DOC_SHORT.sheets} · {AR ? 'الطراز B، ص 7' : 'Model B, p. 7'}
              </CiteLink>
              <CiteLink c={cite('sheets.C.bore')}>
                {DOC_SHORT.sheets} · {AR ? 'الطراز C، ص 11' : 'Model C, p. 11'}
              </CiteLink>
            </div>
          </article>
          <article className="dc9-find">
            <h3>{tr('A 70 cm bore was asked about and declined')}</h3>
            <p>{CLARIFICATION}</p>
            <div className="dc9-cites">
              <CiteLink c={cite('clar.q')} />
              <CiteLink c={cite('clar.a')} />
            </div>
          </article>
          <article className="dc9-find">
            <h3>{tr('The one bidder is Model A’s sole distributor')}</h3>
            <p>
              {L(
                `${T1162.bidderName} submitted the only bid. The manufacturer’s authorisation names it as Model A’s sole and exclusive distributor in Iraq.`,
                `قدّمت ${T1162.bidderName} العطاء الوحيد، ويسمّيها تخويل الشركة المصنّعة الموزّعَ الحصري الوحيد للطراز A في العراق.`,
              )}
            </p>
            <div className="dc9-cites">
              <CiteLink c={cite('auth.sole')} />
              <CiteLink c={cite('eval.bids')} />
            </div>
          </article>
          <p className="dc9-note">{tr('A difference is a question for the committee, not a finding. A person decides.')}</p>
          <div className="dc9-cmp-act">
            <a className="btn sm" href={toHash('tender', T1162.id, 'doc')} onClick={(e) => follow(e, () => go('tender', T1162.id, 'doc'))}>
              {tr('Open the tender file')} <ArrowRight size={13} className="flip" />
            </a>
            <a className="btn sm ghost" href={toHash('ask', null, null, { q: 'imaging' })} onClick={(e) => follow(e, () => go('ask', null, null, { q: 'imaging' }))}>
              <MessagesSquare size={13} /> {tr('Ask about this tender')}
            </a>
          </div>
        </aside>
      </div>
    </section>
  );
}
