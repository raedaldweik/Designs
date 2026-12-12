import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { UI } from '../data/common';
import { BRIEF_TEXT as TX, CONFIDENCE, GAPS, INCLUDED, JUDGMENTS, OTHER, PAST_BRIEFS, SOURCES } from '../data/briefing';
import { Cite, DirArrow, Panel, Segmented, SimBadge, VerdictChip } from '../components/ui';
import { Icon } from '../components/icons';

export default function Briefings() {
  const { t, lang, cases, investigate, briefApproved, setBriefApproved } = useApp();
  // The brief has its own language switch: the same findings, in Arabic or English.
  const [briefLang, setBriefLang] = useState(lang);
  useEffect(() => { setBriefLang(lang); }, [lang]);
  const b = (pair) => pair[briefLang];
  const bdir = briefLang === 'ar' ? 'rtl' : 'ltr';

  const isIn = (item) => !item.caseId || cases[item.caseId].inBrief;
  const judgments = JUDGMENTS.filter(isIn);
  const awaiting = JUDGMENTS.filter((j) => !isIn(j));
  const includedCount = INCLUDED.filter(isIn).length;

  // Number the sources in order of first citation, counting only what is in the brief.
  const order = [];
  [...judgments, ...OTHER].forEach((item) => item.cites.forEach((k) => { if (!order.includes(k)) order.push(k); }));
  const num = (k) => order.indexOf(k) + 1;
  const cites = (item) => item.cites.map((k) => <Cite key={k} n={num(k)} title={b(SOURCES[k])} />);

  return (
    <div className="brief-grid animate-fade-up">
      {/* ── Briefs and what went into today's ── */}
      <div className="col no-print">
        <Panel title={t(TX.dailyBriefs)} className="shrink-0">
          <div className="day-row on">
            <span>{t(TX.today)}</span>
            <span className={`vchip ${briefApproved ? 'v-supported' : 'v-pending'}`}>
              <Icon name={briefApproved ? 'check' : 'clock'} stroke={2.6} />
              {t(briefApproved ? TX.approved : TX.draft)}
            </span>
          </div>
          <div className="text-11 font-bold text-ink-faint mt-2.5 mb-0.5 px-2.5">{t(TX.earlier)}</div>
          {PAST_BRIEFS.map((d, i) => (
            <div key={i} className="day-row">
              <span>{t(d)}</span>
              <span className="vchip v-neutral"><Icon name="check" stroke={2.6} />{t(TX.approved)}</span>
            </div>
          ))}
        </Panel>

        <Panel title={t(TX.included)} right={<span className="status-pill num">{includedCount}</span>} className="flex-1" scroll>
          <p className="text-12 leading-relaxed text-ink-dim mb-2.5">{t(TX.includedNote)}</p>
          <ul className="flex flex-col gap-1.5 list-none">
            {INCLUDED.map((f) =>
              isIn(f) ? (
                <li key={f.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-black/[0.06] last:border-0">
                  <span className="text-13 font-bold text-ink">{t(f.label)}</span>
                  <VerdictChip v={f.verdict} />
                </li>
              ) : (
                <li key={f.id} className="py-1.5 border-b border-black/[0.06] last:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-13 font-bold text-ink-dim">{t(f.label)}</span>
                    <VerdictChip v="pending" />
                  </div>
                  <button
                    type="button" className="text-12 font-bold text-lapis inline-flex items-center gap-1 mt-1 bg-transparent border-0 hover:underline"
                    onClick={() => investigate(f.caseId)}
                  >
                    {t(TX.awaitingVerdict)} · {t(TX.openStudio)} <DirArrow size={12} />
                  </button>
                </li>
              ),
            )}
          </ul>
        </Panel>
      </div>

      {/* ── The brief itself ── */}
      <div className="glass-card min-h-0 flex flex-col">
        <div className="brief-scroll scroll-y flex-1 p-4 sm:p-6">
          <article className="brief-sheet" dir={bdir} lang={briefLang}>
            <span className={`brief-stamp ${briefApproved ? 'ok' : 'draft'} num`}>{b(briefApproved ? TX.stampOk : TX.stampDraft)}</span>
            <header className="flex items-center gap-4">
              <img src={`${import.meta.env.BASE_URL}iraq-emblem.svg`} alt={b(UI.republic)} style={{ height: 76, width: 'auto' }} />
              <div className="min-w-0">
                <div className="brief-kicker">{b(UI.republic)} · {b(TX.kicker)}</div>
                <h2 className="brief-h1">{b(TX.title)}</h2>
                <p className="brief-sub num">{b(TX.sub)}</p>
              </div>
            </header>

            <h3 className="brief-h2">{b(TX.keyJudgments)}</h3>
            {judgments.map((j, i) => (
              <div key={j.id} className="judgment">
                <span className="judgment-n num">{i + 1}</span>
                <p className="judgment-t num">{b(j.text)} {cites(j)}</p>
                <div className="judgment-meta">
                  <VerdictChip v={j.verdict} lang={briefLang} />
                  <span className="conf">
                    <i aria-hidden="true">{[0, 1, 2].map((k) => <b key={k} className={k < CONFIDENCE[j.conf].bars ? 'f' : ''} />)}</i>
                    {b(CONFIDENCE[j.conf].label)}
                  </span>
                </div>
              </div>
            ))}
            {awaiting.map((j) => (
              <div key={j.id} className="judgment awaiting no-print">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-14 font-extrabold text-ink">{b(j.awaiting)}</div>
                    <div className="text-12 text-ink-dim mt-0.5">{b(TX.awaitingLine)}</div>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={() => investigate(j.caseId)}>
                    {b(TX.openStudio)} <span className={bdir === 'rtl' ? '-scale-x-100 inline-flex' : 'inline-flex'}><Icon name="arrow" size={14} /></span>
                  </button>
                </div>
              </div>
            ))}

            <h3 className="brief-h2">{b(TX.other)}</h3>
            {OTHER.map((o) => (
              <p key={o.id} className="brief-p">
                <b>{b(o.place)}</b> {b(o.text)} {cites(o)}
              </p>
            ))}

            <h3 className="brief-h2">{b(TX.gaps)}</h3>
            {GAPS.map((g, i) => (
              <div key={i} className="gap-item num"><span>{b(!g.caseId || cases[g.caseId].inBrief ? g.text : g.pending)}</span></div>
            ))}

            <h3 className="brief-h2">{b(TX.sources)}</h3>
            <ol className="src-list">
              {order.map((k) => (
                <li key={k}><Cite n={num(k)} /><span className="num">{b(SOURCES[k])}</span></li>
              ))}
            </ol>

            <footer className="brief-footer">
              <span>{b(TX.footerLeft)}</span>
              <span>{b(TX.footerRight)}</span>
            </footer>
          </article>
        </div>
      </div>

      {/* ── Approval, language, export ── */}
      <div className="col no-print">
        <Panel title={t(TX.approval)} className="shrink-0">
          <div className="appr-step">
            <span className="appr-dot done"><Icon name="check" stroke={3.2} /></span>
            <div>
              <div className="appr-t num">{t(TX.step1).replace('{n}', includedCount)}</div>
              <div className="appr-s num">{t(TX.step1Sub)}</div>
            </div>
          </div>
          <div className="appr-step">
            <span className="appr-dot done"><Icon name="check" stroke={3.2} /></span>
            <div>
              <div className="appr-t">{t(TX.step2)}</div>
              <div className="appr-s num">{t(TX.step2Sub)}</div>
            </div>
          </div>
          <div className="appr-step">
            <span className={`appr-dot ${briefApproved ? 'done' : 'wait'}`}>{briefApproved && <Icon name="check" stroke={3.2} />}</span>
            <div>
              <div className="appr-t">{t(TX.step3)}</div>
              <div className="appr-s num">{t(briefApproved ? TX.step3Done : TX.step3Wait)}</div>
            </div>
          </div>
          {briefApproved ? (
            <button type="button" className="btn btn-ghost w-full mt-2" onClick={() => setBriefApproved(false)}>
              <Icon name="undo" size={14} /> {t(TX.withdraw)}
            </button>
          ) : (
            <button type="button" className="btn btn-primary w-full mt-2" onClick={() => setBriefApproved(true)}>
              <Icon name="shield" size={15} /> {t(TX.approve)}
            </button>
          )}
          {awaiting.length > 0 && !briefApproved && <p className="text-12 leading-relaxed text-ink-dim mt-2">{t(TX.pendingNote)}</p>}
        </Panel>

        <Panel title={t(TX.briefLang)} className="shrink-0">
          <Segmented
            options={[{ id: 'ar', label: t(TX.arabic) }, { id: 'en', label: t(TX.english) }]}
            value={briefLang} onChange={setBriefLang} label={t(TX.briefLang)}
          />
          <p className="text-12 leading-relaxed text-ink-dim mt-2">{t(TX.briefLangNote)}</p>
        </Panel>

        <Panel title={t(TX.export)} right={<SimBadge small />} className="shrink-0">
          <button type="button" className="btn btn-secondary w-full" onClick={() => window.print()}>
            <Icon name="download" size={15} /> {t(TX.export)}
          </button>
          <p className="text-12 leading-relaxed text-ink-dim mt-2">{t(briefApproved ? TX.exportNoteOk : TX.exportNoteDraft)}</p>
        </Panel>
      </div>
    </div>
  );
}
