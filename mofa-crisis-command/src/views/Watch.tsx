import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Layers as LayersIcon, Route, TriangleAlert, Users } from 'lucide-react';
import { CRISES, FEED, HERO_ID, SEV_COUNTS, SEV_META, TOTALS, TYPE_META, crisisById, type TypeGroup } from '../data/crises';
import { TOTAL_ABROAD } from '../data/citizens';
import { FUNNEL, sourceById } from '../data/sources';
import { READINESS } from '../data/agents';
import type { Layers } from '../components/GlobeView';
import { CrisisGlobe } from '../components/CrisisGlobe';
import { CrisisFile } from '../components/CrisisFile';
import { Assistant } from '../components/Assistant';
import { AiTag, CountUp, Flag, Seg, SevChip, SimTag, Stat, TypeIcon } from '../components/ui';
import { Donut } from '../components/charts/Charts';
import { ago, fmtCompact, fmtInt, fmtUsdM } from '../lib/format';
import aircraft from '../assets/mofa/evacuation-aircraft@2x.jpg';

type Filter = 'all' | TypeGroup;

export function Watch({
  selectedId, onSelect, onOpenResponse, onGoExecutive, pending,
}: {
  selectedId: string | null; onSelect: (id: string | null) => void; onOpenResponse: () => void; onGoExecutive: () => void; pending: number;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [layers, setLayers] = useState<Layers>({ crises: true, citizens: true, missions: false, routes: true });
  const selected = crisisById(selectedId) ?? null;
  const focus = !!selected;
  const list = useMemo(() => CRISES.filter((c) => filter === 'all' || c.group === filter), [filter]);

  const exposure = useMemo(() => {
    const top = [...CRISES].sort((a, b) => b.citizens.inArea - a.citizens.inArea);
    const colors = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
    const parts = top.slice(0, 4).map((c, i) => ({ key: c.country, value: c.citizens.inArea, color: colors[i] }));
    const rest = top.slice(4).reduce((s, c) => s + c.citizens.inArea, 0);
    return [...parts, { key: 'Other areas', value: rest, color: 'var(--s-muted)' }];
  }, []);

  const toggle = (k: keyof Layers) => setLayers((l) => ({ ...l, [k]: !l[k] }));

  return (
    <div className={`view watch ${focus ? 'focus' : ''}`}>
      {/* telemetry: one quiet strip instead of five cards */}
      {!focus && (
        <section className="panel telemetry" aria-label="Headline figures">
          <Stat
            label="Active crises"
            value={<CountUp value={TOTALS.crises} format={fmtInt} />}
            aside={<span className="delta bad">▲ 2 today</span>}
            note={`${SEV_COUNTS[0].n} critical · ${SEV_COUNTS[1].n} high · ${SEV_COUNTS[2].n} medium`}
          />
          <Stat
            label="Citizens in high-risk areas"
            value={<CountUp value={TOTALS.citizensHighRisk} format={fmtInt} />}
            aside={<span className="delta bad">{fmtInt(TOTALS.unreachable)} not reached</span>}
            note={`of ${fmtInt(TOTAL_ABROAD)} registered abroad`}
          />
          <Stat
            label="People affected"
            value={<CountUp value={TOTALS.affected} format={(n) => fmtCompact(n)} />}
            note={`${fmtCompact(TOTALS.displaced)} displaced across ${TOTALS.crises} crises`}
          />
          <Stat
            label="Aid committed to these crises"
            value={<CountUp value={TOTALS.aidCommitted} format={(n) => fmtUsdM(n, 0)} />}
            aside={<span className="delta flat">{TOTALS.flights} relief flights</span>}
            note="year to date · 12 recipient countries"
          />
          <Stat
            label="Signals processed · 24 h"
            value={<CountUp value={FUNNEL[0].value} format={(n) => fmtCompact(n, 2)} />}
            aside={<span className="delta good">4 min to detect</span>}
            note={`fused into ${FUNNEL[3].value} incidents · ${FUNNEL[4].value} on watch`}
          />
        </section>
      )}

      <div className="watch-mid">
        {/* priority queue */}
        <section className="panel queue">
          <header className="ph">
            <h3>Priority queue</h3>
            <span className="sp" />
            <AiTag kind="ml" label="Ranked" />
            <SimTag label="Sim feed" />
          </header>
          <div className="queue-filter">
            <Seg value={filter} onChange={setFilter} options={[{ v: 'all', label: `All ${CRISES.length}` }, { v: 'natural', label: 'Natural' }, { v: 'conflict', label: 'Conflict' }, { v: 'health', label: 'Health' }]} />
          </div>
          <ul className="queue-list">
            {list.map((c, i) => (
              <li key={c.id}>
                <button className={c.id === selectedId ? 'sel' : ''} onClick={() => onSelect(c.id === selectedId ? null : c.id)} style={{ ['--sev' as string]: SEV_META[c.severity].color }}>
                  <span className="q-rank num">{String(i + 1).padStart(2, '0')}</span>
                  <Flag iso2={c.iso2} size={28} />
                  <div className="q-main">
                    <b>{c.title.split(' — ')[0]} — {c.country}</b>
                    <span>{c.place.replace(`, ${c.country}`, '')}</span>
                    <div className="q-meta">
                      <span><TypeIcon type={c.type} size={11} />{TYPE_META[c.type].label}</span>
                      {c.citizens.inArea > 0 && <span><Users size={11} />{fmtInt(c.citizens.inArea)}</span>}
                      <span>{ago(c.detectedMinsAgo)}</span>
                    </div>
                  </div>
                  <div className="q-side">
                    <em className="num" title="Priority score">{c.score}</em>
                    <SevChip sev={c.severity} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* globe stage */}
        <div className="stage">
          <CrisisGlobe selectedId={selectedId} onSelect={onSelect} layers={layers} focus={focus} />
          <div className="stage-top">
            {focus ? (
              <button className="btn" onClick={() => onSelect(null)}><ArrowLeft size={14} /> Global view</button>
            ) : (
              <div className="layerbar" role="group" aria-label="Map layers">
                <LayersIcon size={14} />
                <button aria-pressed={layers.crises} onClick={() => toggle('crises')}><TriangleAlert size={12} />Crises</button>
                <button aria-pressed={layers.citizens} onClick={() => toggle('citizens')}><Users size={12} />Citizens</button>
                <button aria-pressed={layers.missions} onClick={() => toggle('missions')}><Building2 size={12} />Missions</button>
                <button aria-pressed={layers.routes} onClick={() => toggle('routes')}><Route size={12} />Routes</button>
              </div>
            )}
          </div>
          <div className="stage-legend">
            {SEV_COUNTS.map((s) => (
              <span key={s.sev}><i style={{ background: SEV_META[s.sev].color }} />{SEV_META[s.sev].label}<b>{s.n}</b></span>
            ))}
            {layers.citizens && <span><i style={{ background: '#ecd6a0' }} />Citizens</span>}
            {layers.missions && <span><i style={{ background: '#aacdff' }} />Missions</span>}
            {layers.routes && <span><i className="route" />Routes from Doha</span>}
          </div>
          {!focus && <div className="stage-hint">Drag to rotate · scroll to zoom · select a hotspot to open its file</div>}
        </div>

        {/* right rail: assistant, or the crisis file in focus mode */}
        {selected ? (
          <CrisisFile c={selected} onClose={() => onSelect(null)} onRespond={onOpenResponse} />
        ) : (
          <Assistant
            onGo={(cta) => {
              if (cta.go === 'response') onOpenResponse();
              else if (cta.go === 'executive') onGoExecutive();
              else if (cta.go === 'file') onSelect(cta.id ?? HERO_ID);
            }}
          />
        )}
      </div>

      {/* one continuous band: four different instruments rather than four matching cards */}
      {!focus && (
        <section className="panel band">
          <button className="ready" onClick={onOpenResponse}>
            <span className="ready-img" style={{ backgroundImage: `url(${aircraft})` }} />
            <span className="ready-body">
              <span className="label">Evacuation readiness</span>
              <span className="ready-row">
                <b className="num">{Math.round(READINESS.pct * 100)}%</b>
                <span className="meter mint"><i style={{ width: `${READINESS.pct * 100}%` }} /></span>
              </span>
              <small>Charter on 2-hour call · 2 of 3 relief aircraft</small>
              <span className="ready-cta">{pending} decisions pending <ArrowRight size={13} /></span>
            </span>
          </button>

          <div className="band-cell expo">
            <span className="label">Citizen exposure · inside crisis areas</span>
            <div className="expo-body">
              <Donut parts={exposure} size={104} thickness={10}>
                <b>{fmtInt(TOTALS.citizensAllAreas)}</b>
                <small>citizens</small>
              </Donut>
              <ul className="expo-legend">
                {exposure.map((p) => (
                  <li key={p.key}>
                    <i style={{ background: p.color }} />
                    <span>{p.key}</span>
                    <b className="num">{fmtInt(p.value)}</b>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="band-cell funnel">
            <span className="label">From signal to crisis · last 24 h <AiTag kind="ml" label="Pipeline" /></span>
            <ol className="funnel-steps">
              {FUNNEL.map((f, i) => (
                <li key={f.key} style={{ ['--k' as string]: i }}>
                  <b className="num">{f.value >= 10000 ? fmtCompact(f.value, 2) : fmtInt(f.value)}</b>
                  <span>{f.key}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="band-cell feed">
            <span className="label">Key updates</span>
            <ul className="feed-list">
              {FEED.slice(0, 4).map((u, i) => (
                <li key={i}>
                  <button onClick={() => onSelect(u.crisisId)} title={sourceById(u.src)?.name}>
                    <i style={{ background: SEV_META[u.severity].color }} />
                    <span>{u.text}</span>
                    <time>{ago(u.minsAgo)}</time>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
