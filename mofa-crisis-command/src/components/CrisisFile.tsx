import { useState } from 'react';
import { ArrowRight, Building2, Check, HandCoins, Home, Plane, Users, X } from 'lucide-react';
import { FACTORS, HERO_ID, SEV_META, STAGES, TYPE_META, type Crisis } from '../data/crises';
import { sourceById } from '../data/sources';
import { AiTag, Flag, Seg, SevChip, SimTag, TrendTag, TypeIcon } from './ui';
import { ForecastChart, ScoreRing, SegBar } from './charts/Charts';
import { ago, dohaClock, fmtCompact, fmtInt, fmtUsdM } from '../lib/format';

const STATUS = [
  { key: 'safe', label: 'Confirmed safe', color: 'var(--c-aqua)' },
  { key: 'contacted', label: 'Contacted', color: 'var(--c-blue)' },
  { key: 'assist', label: 'Needs help', color: 'var(--c-gold)' },
  { key: 'unreachable', label: 'Not reached', color: 'var(--c-rose)' },
] as const;

export function CrisisFile({ c, onClose, onRespond }: { c: Crisis; onClose: () => void; onRespond: () => void }) {
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const sev = SEV_META[c.severity];
  const cit = c.citizens;
  const parts = STATUS.map((s) => ({ key: s.label, value: cit[s.key], color: s.color }));
  const isHero = c.id === HERO_ID;

  return (
    <aside className="panel file" key={c.id}>
      <header className="file-head">
        <Flag iso2={c.iso2} size={44} />
        <div className="file-title">
          <div className="file-chips">
            <span className="chip"><TypeIcon type={c.type} size={12} />{TYPE_META[c.type].label}</span>
            <SevChip sev={c.severity} />
            <TrendTag trend={c.trend} />
          </div>
          <h2>{c.title}</h2>
          <p>{c.place} · {c.since} · first seen {ago(c.detectedMinsAgo)} via {sourceById(c.firstSource)?.name}</p>
        </div>
        <div className="file-score">
          <ScoreRing value={c.score} color={sev.color} label="Priority score" />
          <span>Priority</span>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close crisis file"><X size={16} /></button>
      </header>

      <div className="file-body">
        {/* AI situation summary */}
        <section className="card span2 sitrep">
          <div className="card-h">
            <h4>Situation summary</h4>
            <AiTag kind="genai" />
            <SimTag />
            <span className="sp" />
            <Seg value={lang} onChange={setLang} options={[{ v: 'en', label: 'EN' }, { v: 'ar', label: 'عربي' }]} />
          </div>
          {lang === 'en' ? <p className="sitrep-text">{c.summary}</p> : <p className="sitrep-text ar" lang="ar">{c.summaryAr}</p>}
          {lang === 'en' && (
            <ul className="keypoints">
              {c.bullets.map((b) => <li key={b}>{b}</li>)}
            </ul>
          )}
          <div className="cites">
            <span className="label">Grounded on</span>
            {c.sources.map((s) => <span className="cite" key={s.src}>{sourceById(s.src)?.name}</span>)}
          </div>
        </section>

        {/* key figures */}
        <section className="span2 figures">
          <div className="fig">
            <span><Users size={13} />People affected</span>
            <b>{fmtCompact(c.affected)}</b>
            <small>{c.affectedLabel}</small>
          </div>
          <div className="fig">
            <span><Home size={13} />Displaced</span>
            <b>{c.displaced ? fmtCompact(c.displaced) : '—'}</b>
            <small>{c.displaced ? 'estimate' : 'none reported'}</small>
          </div>
          <div className="fig hi">
            <span><Users size={13} />Citizens in area</span>
            <b>{fmtInt(cit.inArea)}</b>
            <small>of {fmtInt(cit.inCountry)} in {c.country}</small>
          </div>
          <div className="fig">
            <span><HandCoins size={13} />Qatar aid (YTD)</span>
            <b>{c.aid.committed > 0.05 ? fmtUsdM(c.aid.committed) : '—'}</b>
            <small>{c.aid.committed > 0.05 ? `${Math.round((c.aid.disbursed / c.aid.committed) * 100)}% disbursed` : 'no commitment'}</small>
          </div>
        </section>

        {/* citizens */}
        <section className="card">
          <div className="card-h">
            <h4>Citizen status</h4>
            <AiTag kind="sql" label="Live registry" />
          </div>
          {cit.inArea > 0 ? (
            <>
              <SegBar parts={parts} tall fmt={fmtInt} labelFor={(p) => fmtInt(p.value)} />
              <div className="statlist">
                {STATUS.map((s) => (
                  <div key={s.key}>
                    <i style={{ background: s.color }} />
                    <span>{s.label}</span>
                    <b className="num">{fmtInt(cit[s.key])}</b>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="muted">No registered citizens inside the affected area.</p>
          )}
          <div className="mission">
            <Building2 size={15} />
            <div>
              <b>{c.mission.name}</b>
              <small>{c.mission.note}</small>
            </div>
            <span className={`chip ${c.mission.status === 'Operational' ? 'ok' : 'warn'}`}>{c.mission.status}</span>
          </div>
        </section>

        {/* explainable priority */}
        <section className="card">
          <div className="card-h">
            <h4>Why it ranks {c.score}</h4>
            <AiTag kind="sql" label="Explainable score" />
          </div>
          <div className="factors">
            {FACTORS.map((f, i) => (
              <div key={f.key}>
                <span>{f.label}</span>
                <div className="meter"><i style={{ width: `${(c.factors[i] / f.max) * 100}%` }} /></div>
                <b className="num">{c.factors[i]}<small>/{f.max}</small></b>
              </div>
            ))}
          </div>
          <p className="muted small">A transparent weighted sum — the operations room can tune the weights.</p>
        </section>

        {/* forecast */}
        <section className="card">
          <div className="card-h">
            <h4>{c.forecast.label}</h4>
            <AiTag kind="ml" label="Forecast" />
          </div>
          <ForecastChart {...c.forecast} height={176} />
          <div className="legend">
            <span><i className="line" style={{ background: 'var(--s1)' }} />Observed</span>
            <span><i className="line" style={{ background: 'repeating-linear-gradient(90deg,var(--s1) 0 3px,transparent 3px 6px)' }} />Forecast</span>
            <span><i style={{ background: 'var(--s1)', opacity: 0.3 }} />80% interval</span>
          </div>
          <p className="muted small">{c.forecast.model} · {c.forecast.metric}</p>
        </section>

        {/* source lineage */}
        <section className="card">
          <div className="card-h">
            <h4>How we know</h4>
            <span className="chip">{c.sources.length} independent sources</span>
          </div>
          <ol className="lineage">
            {[...c.sources].sort((a, b) => a.after - b.after).map((s) => (
              <li key={s.src}>
                <time className="num">{dohaClock(c.detectedMinsAgo - s.after)}</time>
                <div>
                  <b>{sourceById(s.src)?.name}</b>
                  <span>{s.note}</span>
                </div>
                <em className="num" title="Source confidence">{Math.round(s.confidence * 100)}%</em>
              </li>
            ))}
          </ol>
        </section>

        {/* response */}
        <section className="card span2 respond">
          <div className="card-h">
            <h4>Qatar response</h4>
            <span className="sp" />
            <span className="muted small"><Plane size={12} /> {c.aid.flights} relief flights · {fmtInt(c.aid.tons)} t delivered</span>
          </div>
          <ol className="stepper">
            {STAGES.map((s, i) => (
              <li key={s} className={i < c.stage ? 'done' : i === c.stage ? 'now' : ''}>
                <i>{i < c.stage && <Check size={11} strokeWidth={3} />}</i>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <div className="respond-cols">
            <div>
              <span className="label">Under way</span>
              <ul className="keypoints">{c.response.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
            <div>
              <span className="label">Recommended next <AiTag kind="agent" /></span>
              <ul className="keypoints agent">{c.actions.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          </div>
          {isHero && (
            <button className="btn primary" onClick={onRespond}>
              Open in Response Desk <ArrowRight size={14} />
            </button>
          )}
        </section>
      </div>
    </aside>
  );
}
