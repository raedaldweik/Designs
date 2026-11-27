import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, HandCoins, Layers as LayersIcon, Radar, Route, TriangleAlert, Users, UsersRound } from 'lucide-react';
import { CRISES, FEED, HERO_ID, SEV_COUNTS, SEV_META, TOTALS, TYPE_META, crisisById, type TypeGroup } from '../data/crises';
import { TOTAL_ABROAD } from '../data/citizens';
import { FUNNEL, sourceById } from '../data/sources';
import { READINESS } from '../data/agents';
import type { Layers } from '../components/GlobeView';
import { CrisisGlobe } from '../components/CrisisGlobe';
import { CrisisFile } from '../components/CrisisFile';
import { Assistant } from '../components/Assistant';
import { AiTag, CountUp, Flag, Panel, Seg, SevChip, TypeIcon } from '../components/ui';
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
      {!focus && (
        <div className="kpis k5">
          <div className="panel kpi">
            <span className="kpi-ic rose"><TriangleAlert size={20} /></span>
            <div className="kpi-body">
              <div className="kpi-label">Active crises</div>
              <div className="kpi-row">
                <span className="kpi-val"><CountUp value={TOTALS.crises} format={fmtInt} /></span>
                <span className="delta bad">▲ 2 today</span>
              </div>
              <div className="kpi-note">{SEV_COUNTS[0].n} critical · {SEV_COUNTS[1].n} high · {SEV_COUNTS[2].n} medium</div>
            </div>
          </div>
          <div className="panel kpi">
            <span className="kpi-ic"><UsersRound size={20} /></span>
            <div className="kpi-body">
              <div className="kpi-label">Citizens in high-risk areas</div>
              <div className="kpi-row">
                <span className="kpi-val"><CountUp value={TOTALS.citizensHighRisk} format={fmtInt} /></span>
                <span className="delta bad">{fmtInt(TOTALS.unreachable)} not reached</span>
              </div>
              <div className="kpi-note">of {fmtInt(TOTAL_ABROAD)} registered abroad</div>
            </div>
          </div>
          <div className="panel kpi">
            <span className="kpi-ic amber"><Users size={20} /></span>
            <div className="kpi-body">
              <div className="kpi-label">People affected</div>
              <div className="kpi-row">
                <span className="kpi-val"><CountUp value={TOTALS.affected} format={(n) => fmtCompact(n)} /></span>
              </div>
              <div className="kpi-note">{fmtCompact(TOTALS.displaced)} displaced across {TOTALS.crises} crises</div>
            </div>
          </div>
          <div className="panel kpi">
            <span className="kpi-ic mint"><HandCoins size={20} /></span>
            <div className="kpi-body">
              <div className="kpi-label">Aid committed to these crises</div>
              <div className="kpi-row">
                <span className="kpi-val"><CountUp value={TOTALS.aidCommitted} format={(n) => fmtUsdM(n, 0)} /></span>
                <span className="chip">{TOTALS.flights} relief flights</span>
              </div>
              <div className="kpi-note">year to date · 12 recipient countries</div>
            </div>
          </div>
          <div className="panel kpi">
            <span className="kpi-ic violet"><Radar size={20} /></span>
            <div className="kpi-body">
              <div className="kpi-label">Signals processed · 24 h</div>
              <div className="kpi-row">
                <span className="kpi-val"><CountUp value={FUNNEL[0].value} format={(n) => fmtCompact(n, 2)} /></span>
                <span className="delta good">4 min to detect</span>
              </div>
              <div className="kpi-note">fused into {FUNNEL[3].value} incidents · {FUNNEL[4].value} on watch</div>
            </div>
          </div>
        </div>
      )}

      <div className="watch-mid">
        {/* priority queue */}
        <Panel
          className="queue"
          title="Priority queue"
          right={<span className="chip live"><span className="live-dot rose" />Live</span>}
        >
          <div className="queue-filter">
            <Seg value={filter} onChange={setFilter} options={[{ v: 'all', label: `All ${CRISES.length}` }, { v: 'natural', label: 'Natural' }, { v: 'conflict', label: 'Conflict' }, { v: 'health', label: 'Health' }]} />
            <AiTag kind="ml" label="Ranked" />
          </div>
          <ul className="queue-list">
            {list.map((c) => (
              <li key={c.id}>
                <button className={c.id === selectedId ? 'sel' : ''} onClick={() => onSelect(c.id === selectedId ? null : c.id)}>
                  <Flag iso2={c.iso2} size={32} />
                  <div className="q-main">
                    <b>{c.title.split(' — ')[0]} — {c.country}</b>
                    <span>{c.place.replace(`, ${c.country}`, '')}</span>
                    <div className="q-meta">
                      <span><TypeIcon type={c.type} size={11} />{TYPE_META[c.type].label}</span>
                      {c.citizens.inArea > 0 && <span><Users size={11} />{fmtInt(c.citizens.inArea)}</span>}
                    </div>
                  </div>
                  <div className="q-side">
                    <SevChip sev={c.severity} />
                    <small>{ago(c.detectedMinsAgo)}</small>
                    <div className="q-score" title="Priority score">
                      <i style={{ width: `${c.score}%`, background: SEV_META[c.severity].color }} />
                      <em className="num">{c.score}</em>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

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
              <span key={s.sev}><i style={{ background: SEV_META[s.sev].color, boxShadow: `0 0 10px ${SEV_META[s.sev].color}` }} />{SEV_META[s.sev].label}<b>{s.n}</b></span>
            ))}
            {layers.citizens && <span><i style={{ background: '#84d6ff' }} />Citizens</span>}
            {layers.routes && <span><i className="route" />Aid & evacuation routes</span>}
          </div>
          {!focus && <div className="stage-hint">Drag to rotate · scroll to zoom · click a hotspot to open its file</div>}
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

      {!focus && (
        <div className="watch-bottom">
          <button className="panel ready" onClick={onOpenResponse} style={{ backgroundImage: `url(${aircraft})` }}>
            <span className="ready-scrim" />
            <span className="ready-top">
              <span className="chip">{pending} decisions pending</span>
              <ArrowRight size={16} />
            </span>
            <span className="ready-body">
              <span className="ready-label">Evacuation readiness</span>
              <span className="ready-row">
                <b>{Math.round(READINESS.pct * 100)}%</b>
                <span className="meter mint"><i style={{ width: `${READINESS.pct * 100}%` }} /></span>
              </span>
              <small>Charter on 2-hour call · 2 of 3 relief aircraft available</small>
            </span>
          </button>

          <Panel title="Citizen exposure" sub="registered, inside crisis areas" className="expo">
            <div className="expo-body">
              <Donut parts={exposure} size={128} thickness={15}>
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
          </Panel>

          <Panel title="From signal to crisis" sub="last 24 h" right={<AiTag kind="ml" label="Pipeline" />} className="funnel">
            <div className="funnel-body">
              {FUNNEL.map((f, i) => (
                <div key={f.key} className="fn-row">
                  <span className="fn-label">{f.key}</span>
                  <div className="fn-track"><i style={{ width: `${Math.max(3, (Math.log10(f.value) / Math.log10(FUNNEL[0].value)) * 100)}%`, opacity: 0.42 + i * 0.145 }} /></div>
                  <b className="num">{fmtCompact(f.value, 2)}</b>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Key updates" right={<span className="muted small">all sources</span>} className="feed">
            <ul className="feed-list">
              {FEED.slice(0, 4).map((u, i) => (
                <li key={i}>
                  <button onClick={() => onSelect(u.crisisId)}>
                    <i style={{ background: SEV_META[u.severity].color }} />
                    <span>
                      {u.text}
                      <small>{sourceById(u.src)?.name}</small>
                    </span>
                    <time>{ago(u.minsAgo)}</time>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}
