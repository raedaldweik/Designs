import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Cloud, FileSearch, Fingerprint, Lock, MapPin, X } from 'lucide-react';
import { CAT_META, FUNNEL, PIPELINE, SIGNALS, SOURCES, sourceById, type Source, type SourceCat } from '../data/sources';
import { KIND_LABEL, MODELS } from '../data/models';
import { CRISES } from '../data/crises';
import { AiTag, Panel } from '../components/ui';
import { Sparkline } from '../components/charts/Charts';
import { fmtCompact, fmtInt } from '../lib/format';

const latency = (m: number) => (m === 0 ? 'Reference' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`);
const sync = (m: number) => (m < 1 ? `${Math.round(m * 60)} s ago` : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`);
const ACCESS_CLS: Record<Source['access'], string> = { Open: 'ok', 'Free key': '', Licensed: 'warn', Internal: 'live' };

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
  const stream = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ ...SIGNALS[(tick + 7 - i) % SIGNALS.length], n: tick - i, age: i })), [tick]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    SOURCES.forEach((s) => m.set(s.cat, (m.get(s.cat) ?? 0) + 1));
    return m;
  }, []);

  return (
    <div className="view fabric">
      {/* pipeline */}
      <Panel
        title="From raw signal to decision"
        sub="one pipeline, six stages"
        right={
          <button className={`toggle ${gcp ? 'on' : ''}`} onClick={() => setGcp((g) => !g)} aria-pressed={gcp}>
            <Cloud size={13} /> Google Cloud mapping <i />
          </button>
        }
      >
        <div className="pipe">
          {PIPELINE.map((s, i) => (
            <div className="pipe-stage" key={s.key} style={{ ['--i' as string]: i }}>
              <span className="pipe-n">{i + 1}</span>
              <b>{s.key}</b>
              <p>{s.desc}</p>
              <span className="pipe-stat">{s.stat}</span>
              {gcp && <span className="pipe-gcp">{s.gcp}</span>}
              {i < PIPELINE.length - 1 && <span className="pipe-link" aria-hidden><ArrowRight size={13} /></span>}
            </div>
          ))}
        </div>
        <div className="funnel-strip">
          {FUNNEL.map((f, i) => (
            <div key={f.key}>
              <b className="num">{f.value >= 10000 ? fmtCompact(f.value, 2) : fmtInt(f.value)}</b>
              <span>{f.key}</span>
              <small>{f.how}</small>
              {i < FUNNEL.length - 1 && <em aria-hidden>→</em>}
            </div>
          ))}
        </div>
      </Panel>

      <div className="fab-grid">
        {/* source catalogue */}
        <Panel title="Data sources" sub={`${SOURCES.length} connected · ${SOURCES.filter((s) => s.access === 'Open' || s.access === 'Free key').length} open or free`} className="cat">
          <div className="cat-filter" role="group" aria-label="Source category">
            <button aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All <b>{SOURCES.length}</b></button>
            {(Object.keys(CAT_META) as SourceCat[]).map((k) => (
              <button key={k} aria-pressed={cat === k} onClick={() => setCat(k)}>
                <i style={{ background: CAT_META[k].color }} />{CAT_META[k].label} <b>{counts.get(k)}</b>
              </button>
            ))}
          </div>
          <div className="cat-grid">
            {list.map((s) => (
              <button key={s.id} className={`src ${sel === s.id ? 'sel' : ''}`} onClick={() => setSel(s.id)}>
                <span className="src-top">
                  <i className={`st ${s.status}`} title={s.status} />
                  <b>{s.name}</b>
                  <span className={`chip ${ACCESS_CLS[s.access]}`}>{s.access === 'Internal' && <Lock size={10} />}{s.access}</span>
                </span>
                <span className="src-pub"><i style={{ background: CAT_META[s.cat].color }} />{s.publisher}</span>
                <span className="src-gives">{s.gives}</span>
                <span className="src-foot">
                  <span>{s.cadence}</span>
                  <span className="num">{s.records24h ? `${fmtCompact(s.records24h)} / 24 h` : 'Reference data'}</span>
                </span>
              </button>
            ))}
          </div>
        </Panel>

        <div className="fab-side">
          {/* inspector */}
          <Panel title={source.name} sub={source.publisher} plain className="inspect" right={<span className={`chip ${ACCESS_CLS[source.access]}`}>{source.access}</span>}>
            <div className="pb">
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
          </Panel>

          {/* live stream */}
          <Panel title="Signal stream" right={<span className="chip live"><span className="live-dot rose" />Live</span>} className="stream">
            <ul className="stream-list">
              {stream.map((s) => (
                <li key={s.n} className={s.kept ? '' : 'drop'}>
                  <span className="s-src">{sourceById(s.src)?.name.split(' ')[0]}</span>
                  <span className="s-main">
                    <b>{s.text}</b>
                    <small><MapPin size={10} />{s.where} · {s.type} · {Math.round(s.conf * 100)}%</small>
                  </span>
                  <span className={`s-out ${s.kept ? 'k' : 'd'}`} title={s.kept ? 'Kept and fused into an incident' : 'Filtered out'}>
                    {s.kept ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      {/* model registry */}
      <Panel title="Models in production" sub="predictive, generative and agentic — each with a published metric">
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
                  <b>{m.metricValue}</b>
                  <span>{m.metricLabel}</span>
                </div>
                <div className="m-spark"><Sparkline data={m.trend} color={m.kind === 'ml' ? 'var(--s5)' : m.kind === 'genai' ? 'var(--s3)' : m.kind === 'agent' ? 'var(--s1)' : 'var(--s4)'} height={34} /></div>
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
      </Panel>

      {/* governance */}
      <div className="gov">
        <div className="panel flat"><Lock size={18} /><div><b>Sovereign by design</b><span>All data stored and processed in-country, with ministry-held encryption keys.</span></div></div>
        <div className="panel flat"><Fingerprint size={18} /><div><b>Citizen data protected</b><span>Personal fields are masked by default; access is role-based and time-limited.</span></div></div>
        <div className="panel flat"><FileSearch size={18} /><div><b>Every figure traceable</b><span>Each number on screen links back to its source records and the model version that produced it.</span></div></div>
        <div className="panel flat"><Check size={18} /><div><b>Full audit trail</b><span>Every agent step, tool call and human approval is logged and reviewable.</span></div></div>
      </div>
    </div>
  );
}
