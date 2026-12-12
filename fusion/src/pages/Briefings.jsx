import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { UI } from '../data/common';
import { BRIEFS, BRIEF_ORDER, BRIEF_TEXT as TX, CONFIDENCE, SOURCES } from '../data/briefing';
import { DirArrow, Panel, Segmented, VerdictChip } from '../components/ui';
import { Icon } from '../components/icons';

export default function Briefings() {
  const { t, lang, cases, investigate, showOnMap, briefApproved, setBriefApproved, briefDay, setBriefDay } = useApp();
  // The brief has its own language switch: the same findings, in Arabic or English.
  const [briefLang, setBriefLang] = useState(lang);
  useEffect(() => { setBriefLang(lang); }, [lang]);
  const b = (pair) => pair[briefLang];
  const bdir = briefLang === 'ar' ? 'rtl' : 'ltr';

  const brief = BRIEFS[briefDay] ?? BRIEFS.today;
  const live = !!brief.live;
  const approved = live ? briefApproved : true;

  const [hotSrc, setHotSrc] = useState(null);   // source being pointed at
  const [flash, setFlash] = useState(null);     // brief item being pointed at
  const sheet = useRef(null);
  const scroller = useRef(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setHotSrc(null); setFlash(null); scroller.current?.scrollTo({ top: 0 }); }, [briefDay]);

  const isIn = (item) => !live || !item.caseId || cases[item.caseId].inBrief;
  const judgments = brief.judgments.filter(isIn);
  const awaiting = brief.judgments.filter((j) => !isIn(j));
  const includedCount = brief.included.filter(isIn).length;

  // Number the sources in order of first citation, counting only what is in the brief.
  const order = [];
  [...judgments, ...brief.other].forEach((item) => item.cites.forEach((k) => { if (!order.includes(k)) order.push(k); }));
  const num = (k) => order.indexOf(k) + 1;

  const point = (set, value, selector) => {
    setHotSrc(null); setFlash(null);
    set(value);
    requestAnimationFrame(() => sheet.current?.querySelector(selector)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setHotSrc(null); setFlash(null); }, 2600);
  };
  /** A citation chip leads to its source; a source number leads back to where it is cited. */
  const toSource = (k) => point(setHotSrc, k, `[data-src="${k}"]`);
  const toCites = (k) => point(setHotSrc, k, `[data-cite="${k}"]`);
  const toItem = (id) => point(setFlash, id, `[data-item="${id}"]`);

  const cites = (item) => item.cites.map((k) => (
    <button
      key={k} type="button" data-cite={k} className={`cite num ${hotSrc === k ? 'hot' : ''}`}
      onClick={() => toSource(k)} title={b(SOURCES[k])} aria-label={`${b(TX.goToSource)} ${num(k)}: ${b(SOURCES[k])}`}
    >
      {num(k)}
    </button>
  ));
  const links = (item) => (
    <span className="brief-links no-print">
      {item.caseId && (
        <button type="button" className="link-btn" onClick={() => investigate(item.caseId)}>
          <Icon name="target" size={13} /> {b(TX.openStudio)}
        </button>
      )}
      {item.dev && (
        <button type="button" className="link-btn" onClick={() => showOnMap(item.dev)}>
          <Icon name="pin" size={13} /> {b(TX.showOnMap)}
        </button>
      )}
    </span>
  );
  const stamp = approved ? b(TX.stampOk).replace('{at}', brief.at) : b(TX.stampDraft);

  return (
    <div className="brief-grid animate-fade-up">
      {/* ── Briefs and what went into the open one ── */}
      <div className="col no-print">
        <Panel title={t(TX.dailyBriefs)} className="shrink-0">
          {BRIEF_ORDER.map((id, i) => {
            const d = BRIEFS[id];
            const ok = d.live ? briefApproved : true;
            return (
              <div key={id}>
                {i === 1 && <div className="text-11 font-bold text-ink-faint mt-2.5 mb-0.5 px-2.5">{t(TX.earlier)}</div>}
                <button
                  type="button" data-day={id} className={`day-row ${brief.id === id ? 'on' : ''}`}
                  aria-current={brief.id === id ? 'true' : undefined} onClick={() => setBriefDay(id)}
                >
                  <span>{t(d.day)}</span>
                  <span className={`vchip ${!ok ? 'v-pending' : d.live ? 'v-supported' : 'v-neutral'}`}>
                    <Icon name={ok ? 'check' : 'clock'} stroke={2.6} />
                    {t(ok ? TX.approved : TX.draft)}
                  </span>
                </button>
              </div>
            );
          })}
        </Panel>

        <Panel title={t(TX.included)} right={<span className="status-pill num">{includedCount}</span>} className="flex-1" scroll>
          <p className="text-12 leading-relaxed text-ink-dim mb-2.5">{t(TX.includedNote)}</p>
          {brief.included.length === 0 && <p className="ev-empty">{t(TX.noneIncluded)}</p>}
          <ul className="flex flex-col list-none">
            {brief.included.map((f) => (
              <li key={f.id} className="inc-item">
                <button type="button" className="inc-row" onClick={() => toItem(f.id)} title={t(TX.showInBrief)}>
                  <span className={`text-13 font-bold ${isIn(f) ? 'text-ink' : 'text-ink-dim'}`}>{t(f.label)}</span>
                  <VerdictChip v={isIn(f) ? f.verdict : 'pending'} />
                </button>
                {!isIn(f) && (
                  <button type="button" className="link-btn mb-1.5" onClick={() => investigate(f.caseId)}>
                    {t(TX.awaitingVerdict)} · {t(TX.openStudio)} <DirArrow size={12} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* ── The brief itself ── */}
      <div className="glass-card min-h-0 flex flex-col">
        <div ref={scroller} className="brief-scroll scroll-y flex-1 p-4 sm:p-6">
          <article ref={sheet} key={brief.id} className="brief-sheet animate-fade-in" dir={bdir} lang={briefLang}>
            <span className={`brief-stamp ${approved ? 'ok' : 'draft'} num`}>{stamp}</span>
            <header className="flex items-center gap-4">
              <img src={`${import.meta.env.BASE_URL}iraq-emblem.svg`} alt={b(UI.republic)} style={{ height: 76, width: 'auto' }} />
              <div className="min-w-0">
                <div className="brief-kicker">{b(UI.republic)} · {b(UI.center)}</div>
                <h2 className="brief-h1">{b(TX.title)}</h2>
                <p className="brief-sub num">{b(brief.sub)}</p>
              </div>
            </header>

            <h3 className="brief-h2">{b(TX.keyJudgments)}</h3>
            {brief.empty && <p className="brief-p num">{b(brief.empty)}</p>}
            {judgments.map((j, i) => (
              <div key={j.id} data-item={j.id} className={`judgment ${flash === j.id ? 'flash' : ''}`}>
                <span className="judgment-n num">{i + 1}</span>
                <p className="judgment-t num">{b(j.text)} {cites(j)}</p>
                <div className="judgment-meta">
                  <VerdictChip v={j.verdict} lang={briefLang} />
                  <span className="conf">
                    <i aria-hidden="true">{[0, 1, 2].map((k) => <b key={k} className={k < CONFIDENCE[j.conf].bars ? 'f' : ''} />)}</i>
                    {b(CONFIDENCE[j.conf].label)}
                  </span>
                  {links(j)}
                </div>
              </div>
            ))}
            {awaiting.map((j) => (
              <div key={j.id} data-item={j.id} className={`judgment awaiting no-print ${flash === j.id ? 'flash' : ''}`}>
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

            {!brief.empty && (
              <>
                <h3 className="brief-h2">{b(TX.other)}</h3>
                {brief.other.length === 0 && <p className="brief-p">{b(TX.noneOther)}</p>}
                {brief.other.map((o) => (
                  <p key={o.id} data-item={o.id} className={`brief-p num ${flash === o.id ? 'flash' : ''}`}>
                    <b>{b(o.place)}</b> {b(o.text)} {cites(o)} {links(o)}
                  </p>
                ))}
              </>
            )}

            {brief.gaps.length > 0 && (
              <>
                <h3 className="brief-h2">{b(TX.gaps)}</h3>
                {brief.gaps.map((g, i) => (
                  <div key={i} className="gap-item num"><span>{b(!live || !g.caseId || cases[g.caseId].inBrief ? g.text : g.pending)}</span></div>
                ))}
              </>
            )}

            {order.length > 0 && (
              <>
                <h3 className="brief-h2">{b(TX.sources)}</h3>
                <ol className="src-list">
                  {order.map((k) => (
                    <li key={k} data-src={k} className={hotSrc === k ? 'hot' : ''}>
                      <button type="button" className={`cite num ${hotSrc === k ? 'hot' : ''}`} onClick={() => toCites(k)} title={b(TX.citedIn)} aria-label={`${b(TX.citedIn)}: ${num(k)}`}>
                        {num(k)}
                      </button>
                      <span className="num">{b(SOURCES[k])}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}

            <footer className="brief-footer">
              <span>{b(TX.footerLeft)}</span>
              <span className="num">{b(UI.center)} · {b(brief.date)}</span>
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
              <div className="appr-t num">{includedCount ? t(TX.step1).replace('{n}', includedCount) : t(TX.step1None)}</div>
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
            <span className={`appr-dot ${approved ? 'done' : 'wait'}`}>{approved && <Icon name="check" stroke={3.2} />}</span>
            <div>
              <div className="appr-t">{t(TX.step3)}</div>
              <div className="appr-s num">{approved ? t(TX.step3Done).replace('{at}', brief.at) : t(TX.step3Wait)}</div>
            </div>
          </div>
          {!live ? (
            <>
              <p className="text-12 leading-relaxed text-ink-dim mt-2">{t(TX.closed)}</p>
              <button type="button" className="btn btn-secondary w-full mt-2" onClick={() => setBriefDay('today')}>
                {t(TX.backToday)} <DirArrow />
              </button>
            </>
          ) : briefApproved ? (
            <button type="button" className="btn btn-ghost w-full mt-2" onClick={() => setBriefApproved(false)}>
              <Icon name="undo" size={14} /> {t(TX.withdraw)}
            </button>
          ) : (
            <button type="button" className="btn btn-primary w-full mt-2" onClick={() => setBriefApproved(true)}>
              <Icon name="shield" size={15} /> {t(TX.approve)}
            </button>
          )}
          {live && awaiting.length > 0 && !briefApproved && <p className="text-12 leading-relaxed text-ink-dim mt-2">{t(TX.pendingNote)}</p>}
        </Panel>

        <Panel title={t(TX.briefLang)} className="shrink-0">
          <Segmented
            options={[{ id: 'ar', label: t(TX.arabic) }, { id: 'en', label: t(TX.english) }]}
            value={briefLang} onChange={setBriefLang} label={t(TX.briefLang)}
          />
          <p className="text-12 leading-relaxed text-ink-dim mt-2">{t(TX.briefLangNote)}</p>
        </Panel>

        <Panel title={t(TX.export)} className="shrink-0">
          <button type="button" className="btn btn-secondary w-full" onClick={() => window.print()}>
            <Icon name="download" size={15} /> {t(TX.export)}
          </button>
          <p className="text-12 leading-relaxed text-ink-dim mt-2">{t(approved ? TX.exportNoteOk : TX.exportNoteDraft)}</p>
        </Panel>
      </div>
    </div>
  );
}
