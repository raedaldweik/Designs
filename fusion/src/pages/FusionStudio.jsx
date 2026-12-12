import { Fragment, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { DISCIPLINES } from '../data/common';
import { CASES, STUDIO_TEXT as TX, VIEWS } from '../data/studio';
import { Cite, DirArrow, Panel, Segmented, VerdictChip } from '../components/ui';
import { Icon } from '../components/icons';
import ImageryView from '../components/studio/ImageryView';
import GraphView from '../components/studio/GraphView';
import TimelineView from '../components/studio/TimelineView';
import QuantView from '../components/studio/QuantView';

export default function FusionStudio() {
  const { t, caseId, setCaseId, cases, setCaseStatus, addToBrief, openBrief } = useApp();
  const c = CASES[caseId];
  const st = cases[caseId];
  const [view, setView] = useState('imagery');
  const [hot, setHot] = useState(null);       // evidence item being pointed at
  const [open, setOpen] = useState(null);     // evidence item whose detail is open
  const [flash, setFlash] = useState(null);   // 'findings' | 'verdict'
  const evRefs = useRef({});
  const hotTimer = useRef(null);
  const flashTimer = useRef(null);

  useEffect(() => { setHot(null); setOpen(null); setFlash(null); }, [caseId]);
  useEffect(() => () => { clearTimeout(hotTimer.current); clearTimeout(flashTimer.current); }, []);

  /** Anything that cites an evidence item points at it in the library and opens its detail. */
  const pointAt = (n) => {
    setHot(n);
    setOpen(n);
    requestAnimationFrame(() => evRefs.current[n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    clearTimeout(hotTimer.current);
    hotTimer.current = setTimeout(() => setHot(null), 2600);
  };

  /** Draw the eye to the findings or the verdict panel. */
  const flashPanel = (which) => {
    setFlash(which);
    document.getElementById(`studio-${which}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1800);
  };

  const runStep = (s) => {
    if (s.view) setView(s.view);
    if (s.ev) pointAt(s.ev);
    if (s.findings) flashPanel('findings');
  };

  const analystStep = {
    open: { text: TX.awaiting, done: false },
    confirmed: { text: TX.analystDone, done: true, at: '08:21' },
    returned: { text: TX.analystReturned, done: true, at: '08:21' },
  }[st.status];

  const analystEvent = st.status === 'confirmed' ? t(TX.confirmed) : st.status === 'returned' ? t(TX.analystReturned) : null;
  const viewProps = { c, onEvidence: pointAt, onView: setView, onVerdict: () => flashPanel('verdict'), hot };

  return (
    <div className="studio-grid animate-fade-up">
      {/* ── Question, evidence ── */}
      <div className="col">
        <Panel
          title={t(TX.question)} className="shrink-0"
          right={
            <Segmented
              options={Object.values(CASES).map((k) => ({ id: k.id, label: t(k.short) }))}
              value={caseId} onChange={setCaseId} label={t(TX.caseLabel)} className="compact"
            />
          }
        >
          <div className="text-12 font-extrabold" style={{ color: 'var(--gold-ink)' }}>{t(c.name)}</div>
          <p className="text-16 font-extrabold text-ink leading-snug mt-1">{t(c.question)}</p>
        </Panel>

        <Panel title={t(TX.library)} right={<span className="status-pill num">{c.evidence.length}</span>} className="flex-1" scroll>
          <div className="flex flex-col gap-3">
            {DISCIPLINES.map((d) => {
              const items = c.evidence.filter((e) => e.d === d.id);
              return (
                <div key={d.id}>
                  <div className="ev-group-title">
                    <span className={`dslot ${items.length ? 'on' : 'off'}`}><Icon name={d.icon} /></span>
                    {t(d.label)} · {d.code}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {items.length === 0 && <p className="ev-empty">{t(TX.noMeasured)}</p>}
                    {items.map((e) => {
                      const isOpen = open === e.n;
                      return (
                        <div
                          key={e.n} ref={(el) => { evRefs.current[e.n] = el; }} data-ev={e.n}
                          className={`ev-item ${hot === e.n ? 'hot' : ''} ${isOpen ? 'open' : ''}`}
                        >
                          <button type="button" className="ev-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.n)}>
                            <span className="ev-num num">{e.n}</span>
                            <span className="min-w-0 flex-1">
                              <span className="ev-title block num">{t(e.title)}</span>
                              <span className="ev-src block num">{t(e.src)}</span>
                              <span className={`tag ${e.tag.cls} mt-1`}>{t(e.tag.label)}</span>
                            </span>
                            <Icon name="chevron" size={14} className={`ev-caret ${isOpen ? 'up' : ''}`} />
                          </button>
                          {isOpen && (
                            <div className="ev-detail animate-fade-in">
                              <p className="num">{t(e.detail)}</p>
                              <button type="button" className="link-btn mt-1.5" onClick={() => setView(e.view)}>
                                <Icon name={VIEWS.find((v) => v.id === e.view).icon} size={13} />
                                {t(TX.showInCanvas)}: {t(VIEWS.find((v) => v.id === e.view).label)}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* ── The canvas: four views of the same evidence ── */}
      <div className="col">
        <Panel
          className="canvas-panel flex-1" pad={false} wrapHead
          title={t(TX.canvas)} sub={t(TX.canvasSub)}
          right={
            <Segmented
              options={VIEWS.map((v) => ({ id: v.id, label: t(v.label), icon: v.icon }))}
              value={view} onChange={setView} label={t(TX.viewLabel)} className="flex-wrap !rounded-2xl max-w-full"
            />
          }
          bodyClass="canvas-body px-4 pb-4 flex-1"
        >
          <div key={`${caseId}-${view}`} className="animate-fade-in h-full">
            {view === 'imagery' && <ImageryView {...viewProps} />}
            {view === 'graph' && <GraphView {...viewProps} />}
            {view === 'timeline' && <TimelineView {...viewProps} analystEvent={analystEvent} />}
            {view === 'quant' && <QuantView {...viewProps} />}
          </div>
        </Panel>

        {/* Agent activity: the pipeline that produced the evidence, ending with the analyst */}
        <Panel title={t(TX.agents)} right={<span className="trace-tool">ADK</span>} className="shrink-0">
          <ol className="agent-strip">
            {c.steps.map((s, i) => (
              <li key={i}>
                <button
                  type="button" className="agent-step"
                  onClick={() => runStep(s)}
                  title={s.findings ? t(TX.goFindings) : `${t(TX.citesEvidence)} ${s.ev}`}
                >
                  <span className="flex items-start gap-1.5">
                    <span className="trace-dot done mt-[2px]"><Icon name="check" stroke={3.4} /></span>
                    <span className="min-w-0"><span className="trace-who">{t(s.who)}</span> <span className="trace-at num">{s.at}</span></span>
                  </span>
                  <span className="text-ink-md num">{t(s.text)}</span>
                  <span className="trace-tool self-start">{s.tool.split('.').map((part, k) => <Fragment key={k}>{k > 0 && <>.<wbr /></>}{part}</Fragment>)}</span>
                </button>
              </li>
            ))}
            <li>
              <button type="button" className={`agent-step ${analystStep.done ? '' : 'wait'}`} onClick={() => flashPanel('verdict')} title={t(TX.goVerdict)}>
                <span className="flex items-start gap-1.5">
                  <span className={`trace-dot mt-[2px] ${analystStep.done ? 'done' : 'wait'}`}>{analystStep.done && <Icon name="check" stroke={3.4} />}</span>
                  <span className="min-w-0">
                    <span className="trace-who" style={analystStep.done ? undefined : { color: 'var(--brand)' }}>{t(TX.analyst)}</span>
                    {analystStep.at && <> <span className="trace-at num">{analystStep.at}</span></>}
                  </span>
                </span>
                <span className="text-ink-md">{t(analystStep.text)}</span>
              </button>
            </li>
          </ol>
        </Panel>
      </div>

      {/* ── Findings, limitations, verdict ── */}
      <div className="col">
        <Panel id="studio-findings" title={t(TX.findings)} className={`flex-1 ${flash === 'findings' ? 'flash' : ''}`} scroll>
          <ol className="flex flex-col gap-2.5 list-none">
            {c.findings.map((f, i) => (
              <li key={i} className="finding">
                <span className="finding-n num">{i + 1}</span>
                <span>
                  {t(f.text)}{' '}
                  {f.cites.map((n) => (
                    <Cite key={n} n={n} hot={hot === n} onClick={() => pointAt(n)} title={`${t(TX.citesEvidence)} ${n}`} />
                  ))}
                </span>
              </li>
            ))}
          </ol>
          <h3 className="panel-title mt-4 mb-2" style={{ borderColor: 'var(--v-inconclusive)' }}>{t(TX.limits)}</h3>
          <ul className="flex flex-col gap-1.5 list-none">
            {c.limits.map((l, i) => <li key={i} className="limit">{t(l)}</li>)}
          </ul>
        </Panel>

        <Panel id="studio-verdict" title={t(TX.verdict)} sub={t(TX.proposes)} className={`shrink-0 ${flash === 'verdict' ? 'flash' : ''}`}>
          <div className="verdict-box">
            <div className="flex flex-col gap-1.5">
              {c.parts.map((p, i) => (
                <div key={i} className="verdict-part">
                  <span className="t">{t(p.text)}</span>
                  <VerdictChip v={p.v} />
                </div>
              ))}
            </div>

            {st.status === 'open' && (
              <div className="flex gap-2 mt-3 flex-wrap">
                <button type="button" className="btn btn-primary flex-1" onClick={() => setCaseStatus(caseId, 'confirmed')}>
                  <Icon name="check" size={15} stroke={2.6} /> {t(TX.confirm)}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setCaseStatus(caseId, 'returned')}>
                  {t(TX.moreEvidence)}
                </button>
              </div>
            )}

            {st.status === 'returned' && (
              <div className="mt-3">
                <p className="text-12 leading-relaxed text-ink-md">{t(TX.returned)}</p>
                <button type="button" className="btn btn-secondary mt-2" onClick={() => setCaseStatus(caseId, 'open')}>
                  <Icon name="undo" size={14} /> {t(TX.reopen)}
                </button>
              </div>
            )}

            {st.status === 'confirmed' && (
              <div className="mt-3">
                <p className="text-12 font-bold flex items-center gap-1.5 num" style={{ color: 'var(--v-supported)' }}>
                  <Icon name="shield" size={14} /> {t(TX.confirmed)}
                </p>
                {st.inBrief ? (
                  <div className="flex gap-2 mt-2 flex-wrap items-center">
                    <span className="vchip v-supported lg"><Icon name="check" stroke={2.6} />{t(TX.added)}</span>
                    <button type="button" className="btn btn-secondary flex-1" onClick={() => openBrief('today')}>
                      {t(TX.openBrief)} <DirArrow />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2 mt-2 flex-wrap">
                    <button type="button" className="btn btn-primary flex-1" onClick={() => addToBrief(caseId)}>
                      <Icon name="plus" size={15} stroke={2.6} /> {t(TX.addToBrief)}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setCaseStatus(caseId, 'open')}>
                      {t(TX.reopen)}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
