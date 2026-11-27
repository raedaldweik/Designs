import { useEffect, useMemo, useState } from 'react';
import { Check, Cloud, FileSearch, Fingerprint, Lock } from 'lucide-react';
import { CAT_META, FUNNEL, PIPELINE, SIGNALS, SOURCES, sourceById, type Source, type SourceCat } from '../data/sources';
import { KIND_LABEL, MODELS } from '../data/models';
import { CRISES } from '../data/crises';
import { AiTag, ImplTag, SimTag } from '../components/ui';
import { Sparkline } from '../components/charts/Charts';
import { dohaClock, fmtCompact, fmtInt } from '../lib/format';

const latency = (m: number) => (m === 0 ? 'Reference' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`);
const sync = (m: number) => (m < 1 ? `${Math.round(m * 60)} s ago` : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`);
const ACCESS_CLS: Record<Source['access'], string> = { Open: 'ok', 'Free key': '', Licensed: 'warn', Internal: '' };

/** What is genuinely running in this build, and what is staged. Kept honest on purpose. */
const BUILD_STATUS: { name: string; here: string; live: boolean; note: string }[] = [
  { name: 'Interface and workflows', here: 'Navigation, filters, approvals, run replay, Arabic and English text', live: true, note: 'Runs entirely in the browser' },
  { name: 'Globe · Google Maps Platform 3D', here: 'Photorealistic Earth, crisis pins, routes, fly-in to a crisis', live: true, note: 'Needs a Maps API key' },
  { name: 'Globe · offline Earth renderer', here: 'Bundled imagery, terrain relief, city lights, all data layers', live: true, note: 'Works with no network' },
  { name: 'Data feeds · 30 sources', here: 'The catalogue describes real services; records and volumes are generated', live: false, note: 'Pub/Sub · Cloud Run jobs · BigQuery' },
  { name: 'Ministry systems', here: 'Consular registry, missions, aid ledger and hotline are sample data', live: false, note: 'Datastream into BigQuery' },
  { name: 'Predictive models', here: 'Scores, forecasts and metrics are generated, not trained', live: false, note: 'BigQuery ML · Vertex AI' },
  { name: 'Gemini assistant and briefs', here: 'Answers are scripted from the sample dataset', live: false, note: 'Gemini on Vertex AI, grounded' },
  { name: 'Agent team and approvals', here: 'The run is scripted; approvals change local state only', live: false, note: 'Agent Development Kit' },
];

export function Fabric() {
  const [cat, setCat] = useState<SourceCat | 'all'>('all');
  const [sel, setSel] = useState<string>('gdelt');
  const [gcp, setGcp] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1700);
    return () => window.clearInterval(id);
  }, []);

  const list = useMemo(() => SOURCES.filter((s) => cat === 'all' || s.cat === cat), [cat]);
  const source = sourceById(sel)!;
  const usedBy = CRISES.filter((c) => c.sources.some((s) => s.src === sel));
  const stream = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ ...SIGNALS[(tick + 9 - i) % SIGNALS.length], n: tick - i, age: i })), [tick]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    SOURCES.forEach((s) => m.set(s.cat, (m.get(s.cat) ?? 0) + 1));
    return m;
  }, []);

  return (
    <div className="view fabric">
      <header className="pagehead">
        <div>
          <p className="eyebrow">Data &amp; models · systems view</p>
          <h1>From raw signal to decision</h1>
          <p>One pipeline, six stages. Every figure in the command center can be traced back along it.</p>
        </div>
        <span className="sp" />
        <button className={`toggle ${gcp ? 'on' : ''}`} onClick={() => setGcp((g) => !g)} aria-pressed={gcp}>
          <Cloud size={13} /> Google Cloud mapping <i />
        </button>
      </header>

      {/* the schematic: stages on one line, numbers underneath */}
      <section className="schematic">
        <ol className="pipe">
          {PIPELINE.map((s, i) => (
            <li key={s.key} style={{ ['--i' as string]: i }}>
              <span className="pipe-node num">{String(i + 1).padStart(2, '0')}</span>
              <b>{s.key}</b>
              <p>{s.desc}</p>
              <span className="pipe-stat">{s.stat}</span>
              {gcp && <span className="pipe-gcp">{s.gcp}</span>}
            </li>
          ))}
        </ol>
        <ol className="funnel-strip">
          {FUNNEL.map((f) => (
            <li key={f.key}>
              <b className="num">{f.value >= 10000 ? fmtCompact(f.value, 2) : fmtInt(f.value)}</b>
              <span>{f.key}</span>
              <small>{f.how}</small>
            </li>
          ))}
        </ol>
      </section>

      {/* honesty panel: implemented integrations versus simulated capabilities */}
      <section className="panel raised status">
        <header className="ph">
          <h3>What is live in this build<span className="sub">implemented integrations and simulated capabilities, side by side</span></h3>
          <span className="sp" />
          <ImplTag label={`${BUILD_STATUS.filter((b) => b.live).length} implemented`} />
          <SimTag label={`${BUILD_STATUS.filter((b) => !b.live).length} simulated`} />
        </header>
        <table className="ledger">
          <thead>
            <tr><th>Capability</th><th>In this build</th><th>Status</th><th>{gcp ? 'Production path on Google Cloud' : 'Note'}</th></tr>
          </thead>
          <tbody>
            {BUILD_STATUS.map((b) => (
              <tr key={b.name}>
                <td><b>{b.name}</b></td>
                <td>{b.here}</td>
                <td>{b.live ? <ImplTag /> : <SimTag />}</td>
                <td className="muted">{b.live || gcp ? b.note : 'Replaced by a live integration in production'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="fab-grid">
        {/* source catalogue: a ledger, not a wall of cards */}
        <section className="panel bare cat">
          <header className="ph">
            <h3>Data sources<span className="sub">{SOURCES.length} catalogued · {SOURCES.filter((s) => s.access === 'Open' || s.access === 'Free key').length} open or free · activity shown is simulated</span></h3>
            <span className="sp" />
            <SimTag label="Simulated feeds" />
          </header>
          <div className="cat-filter" role="group" aria-label="Source category">
            <button aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All <b>{SOURCES.length}</b></button>
            {(Object.keys(CAT_META) as SourceCat[]).map((k) => (
              <button key={k} aria-pressed={cat === k} onClick={() => setCat(k)}>
                <i style={{ background: CAT_META[k].color }} />{CAT_META[k].label} <b>{counts.get(k)}</b>
              </button>
            ))}
          </div>
          <div className="src-scroll">
            <table className="ledger src-table">
              <thead>
                <tr><th>Source</th><th>Provides</th><th>Access</th><th>Cadence</th><th className="r">24 h</th></tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <tr key={s.id} className={`src ${sel === s.id ? 'sel' : ''}`} onClick={() => setSel(s.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSel(s.id)}>
                    <td>
                      <span className="src-name"><i style={{ background: CAT_META[s.cat].color }} /><b>{s.name}</b></span>
                      <small>{s.publisher}</small>
                    </td>
                    <td className="src-gives">{s.gives}</td>
                    <td><span className={`chip ${ACCESS_CLS[s.access]}`}>{s.access === 'Internal' && <Lock size={10} />}{s.access}</span></td>
                    <td className="muted">{s.cadence}</td>
                    <td className="r num">{s.records24h ? fmtCompact(s.records24h) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="fab-side">
          {/* inspector */}
          <section className="panel inspect">
            <header className="ph">
              <h3 className="plain">{source.name}</h3>
              <span className="sp" />
              <span className={`chip ${ACCESS_CLS[source.access]}`}>{source.access}</span>
            </header>
            <div className="pb">
              <p className="insp-pub">{source.publisher}</p>
              <p className="insp-gives">{source.gives}</p>
              <dl className="insp">
                <div><dt>Method</dt><dd>{source.method}</dd></div>
                <div><dt>Cadence</dt><dd>{source.cadence}</dd></div>
                <div><dt>Typical delay</dt><dd>{latency(source.latencyMin)}</dd></div>
                <div><dt>Last sync</dt><dd>{sync(source.lastSyncMin)}</dd></div>
                <div><dt>Lands in</dt><dd><code>{source.table}</code></dd></div>
                <div>
                  <dt>Reliability weight</dt>
                  <dd className="rel"><span className="meter"><i style={{ width: `${source.reliability * 100}%` }} /></span>{source.reliability.toFixed(2)}</dd>
                </div>
              </dl>
              {source.sample && (
                <>
                  <span className="label">Sample record</span>
                  <pre className="codeblock json">{JSON.stringify(source.sample, null, 2)}</pre>
                </>
              )}
              <div className="usedby">
                <span className="label">Evidence for</span>
                {usedBy.length ? usedBy.map((c) => <span className="cite" key={c.id}>{c.country}</span>) : <span className="muted small">No active crisis — baseline or reference data</span>}
              </div>
            </div>
          </section>

          {/* signal stream: reads like a log */}
          <section className="panel stream">
            <header className="ph">
              <h3>Signal stream</h3>
              <span className="sp" />
              <SimTag label="Simulated" />
            </header>
            <ul className="stream-log">
              {stream.map((s) => (
                <li key={s.n} className={s.kept ? '' : 'drop'}>
                  <time>{dohaClock(s.age * 0.03)}</time>
                  <span className="s-src">{s.src}</span>
                  <span className={`s-out ${s.kept ? 'k' : 'd'}`}>{s.kept ? 'KEEP' : 'DROP'}</span>
                  <span className="s-text">{s.text} <em>· {s.where} · {s.type} · {Math.round(s.conf * 100)}%</em></span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* model registry */}
      <section className="panel bare">
        <header className="ph">
          <h3>Models in production<span className="sub">predictive, generative and agentic — each with a published metric</span></h3>
          <span className="sp" />
          <SimTag label="Simulated metrics" />
        </header>
        <div className="models">
          {MODELS.map((m) => (
            <article className={`model ${m.kind}`} key={m.id}>
              <header>
                <AiTag kind={m.kind} label={KIND_LABEL[m.kind]} />
                <span className={`chip ${m.status === 'Healthy' ? 'ok' : 'warn'}`}>{m.status}</span>
              </header>
              <h4>{m.name}</h4>
              <p className="m-task">{m.task}</p>
              <div className="m-metric">
                <div>
                  <b className="num">{m.metricValue}</b>
                  <span>{m.metricLabel}</span>
                </div>
                <div className="m-spark"><Sparkline data={m.trend} color={m.kind === 'ml' ? 'var(--c-aqua)' : m.kind === 'genai' ? 'var(--c-blue)' : m.kind === 'agent' ? 'var(--c-gold)' : '#b9c2cf'} height={34} /></div>
              </div>
              <dl>
                <div><dt>Approach</dt><dd>{m.approach}</dd></div>
                <div><dt>Built from</dt><dd>{m.training}</dd></div>
                <div><dt>Note</dt><dd>{m.note}</dd></div>
              </dl>
              <footer>
                <span>{m.retrained}</span>
                {gcp && <span className="pipe-gcp">{m.gcp}</span>}
              </footer>
            </article>
          ))}
        </div>
      </section>

      {/* governance: four commitments, stated plainly */}
      <section className="gov">
        <div><Lock size={17} /><b>Sovereign by design</b><span>All data stored and processed in-country, with ministry-held encryption keys.</span></div>
        <div><Fingerprint size={17} /><b>Citizen data protected</b><span>Personal fields are masked by default; access is role-based and time-limited.</span></div>
        <div><FileSearch size={17} /><b>Every figure traceable</b><span>Each number on screen links back to its source records and the model version behind it.</span></div>
        <div><Check size={17} /><b>Full audit trail</b><span>Every agent step, tool call and human approval is logged and reviewable.</span></div>
      </section>
    </div>
  );
}
