import { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { AiTag, ImplTag, Panel, Seg, SimTag, type AiKind } from '../components/ui';
import { GUARDRAILS, LEDGER, MODELS, PIPELINE, SOURCES } from '../data/fabric';
import { INDICATORS, METHOD_LABEL, PHASES, TOTAL_FLAGS, type Method } from '../data/indicators';
import { fmtInt } from '../lib/format';

const KIND: Record<Method, AiKind> = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' };
const METHOD_ORDER: Method[] = ['rule', 'stat', 'ml', 'graph', 'genai'];
const MAX_COUNT = Math.max(...INDICATORS.map((i) => i.count));
const KINDS = [...new Set(SOURCES.map((s) => s.kind))];

export function Fabric() {
  const [mode, setMode] = useState<'what' | 'gcp'>('what');
  const [method, setMethod] = useState<Method | 'all'>('all');
  const live = LEDGER.filter((l) => l.live).length;

  return (
    <div className="view fabric">
      <header className="pagehead">
        <div>
          <div className="eyebrow">
            Data and models · <span className="ar">البيانات والنماذج</span>
          </div>
          <h1>From a scanned page to an explained score</h1>
          <p>Six stages turn ministry records into leads an officer can act on. This page also states plainly which parts of the demonstration are running and which are scripted.</p>
        </div>
        <span className="sp" />
        <Seg
          label="Pipeline view"
          value={mode}
          onChange={setMode}
          options={[
            { v: 'what', label: 'What it does' },
            { v: 'gcp', label: 'On Google Cloud' },
          ]}
        />
      </header>

      {/* ── pipeline ── */}
      <ol className={`fb-pipe ${mode}`}>
        {PIPELINE.map((s, i) => (
          <li key={s.n} className={i === PIPELINE.length - 1 ? 'last' : ''}>
            <div className="fb-node">
              <span className="num">{s.n}</span>
              {i < PIPELINE.length - 1 && <ArrowRight size={13} />}
            </div>
            <h4>{s.name}</h4>
            <p>{s.what}</p>
            <div className="fb-metric num">{s.metric}</div>
            {mode === 'gcp' && (
              <div className="fb-gcp">
                {s.gcp.split(' · ').map((g) => (
                  <span key={g}>{g}</span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>

      {/* ── indicator library ── */}
      <Panel
        className="bare"
        serif
        title="Indicator library"
        sub={`${INDICATORS.length} indicators · ${fmtInt(TOTAL_FLAGS)} raised in 2026`}
        right={
          <Seg
            label="Method"
            value={method}
            onChange={setMethod}
            options={[{ v: 'all' as const, label: 'All methods' }, ...METHOD_ORDER.map((m) => ({ v: m, label: METHOD_LABEL[m] }))]}
          />
        }
      >
        <div className="fb-ind">
          {PHASES.map((p, pi) => {
            const list = INDICATORS.filter((i) => i.phase === p);
            return (
              <section key={p}>
                <header>
                  <span className="num">{pi + 1}</span>
                  <h4>{p}</h4>
                  <b className="num">{fmtInt(list.reduce((a, i) => a + i.count, 0))}</b>
                </header>
                <ul>
                  {list.map((i) => (
                    <li key={i.id} className={method !== 'all' && method !== i.method ? 'dim' : ''}>
                      <div className="ind-top">
                        <b>{i.name}</b>
                        <span className="num">{i.count}</span>
                      </div>
                      <p>{i.what}</p>
                      <div className="ind-foot">
                        <AiTag kind={KIND[i.method]} label={METHOD_LABEL[i.method]} />
                        <span className="ind-bar">
                          <i style={{ width: `${(i.count / MAX_COUNT) * 100}%` }} />
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </Panel>

      {/* ── models and sources ── */}
      <div className="fb-two">
        <Panel title="Models" sub="What each one is for, and how it is judged" right={<SimTag label="Illustrative metrics" />}>
          <ul className="fb-models">
            {MODELS.map((m) => (
              <li key={m.name}>
                <div>
                  <b>{m.name}</b>
                  <p>{m.job}</p>
                  <span className="fb-how">
                    {m.method} · <em>{m.gcp}</em>
                  </span>
                </div>
                <div className="fb-val">
                  <b className="num">{m.value}</b>
                  <span>{m.metric}</span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Sources" sub={`${SOURCES.length} feeds, each owned by the body that keeps the record`}>
          <div className="pb">
            <table className="fb-table">
              <thead>
                <tr>
                  <th>Feed</th>
                  <th>Held by</th>
                  <th>Arrives</th>
                  <th className="r">Volume</th>
                </tr>
              </thead>
              {KINDS.map((k) => (
                <tbody key={k}>
                  <tr className="grp">
                    <td colSpan={4}>{k}</td>
                  </tr>
                  {SOURCES.filter((s) => s.kind === k).map((s) => (
                    <tr key={s.name}>
                      <td>{s.name}</td>
                      <td className="t2">{s.owner}</td>
                      <td className="t2">{s.cadence}</td>
                      <td className="r num">{s.n}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </Panel>
      </div>

      {/* ── honesty ledger and guardrails ── */}
      <div className="fb-two ledger">
        <Panel serif title="What is real in this demonstration" sub={`${live} running · ${LEDGER.length - live} scripted`}>
          <div className="pb">
            <table className="fb-table led">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>In this build</th>
                  <th />
                  <th>Production path</th>
                </tr>
              </thead>
              <tbody>
                {LEDGER.map((l) => (
                  <tr key={l.cap}>
                    <td>
                      <b>{l.cap}</b>
                    </td>
                    <td className="t2 wrap">{l.here}</td>
                    <td>{l.live ? <ImplTag label="Running" /> : <SimTag label="Scripted" />}</td>
                    <td className="path">{l.path}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <section className="fb-guard">
          <header>
            <ShieldCheck size={18} strokeWidth={1.7} />
            <h3>How the platform is meant to be used</h3>
          </header>
          <ol>
            {GUARDRAILS.map((g, i) => (
              <li key={g.title}>
                <span className="ask-n">{i + 1}</span>
                <div>
                  <b>{g.title}</b>
                  <p>{g.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="fb-fine">Product names describe the proposed build. Nothing on this page calls a cloud service.</p>
        </section>
      </div>
    </div>
  );
}
