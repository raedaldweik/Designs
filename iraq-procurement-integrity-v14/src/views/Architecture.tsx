import { Fragment, useState } from 'react';
import { ArrowRight, Boxes, ChevronRight, CircleCheck, KeyRound, ShieldCheck } from 'lucide-react';
import { PageHead } from '../components/ui';
import { Tech } from '../components/tech';
import { ACCESS_STEPS, DEMO_STATE, DEPLOY, FLOWS, GUARDS, LANES, MOMENTS, PRODUCTION, ROLES, type FlowId } from '../data/platform';
import { GCP } from '../data/imaging';
import { tr } from '../lib/i18n';
import { useNav } from '../lib/route';

/**
 * How the platform would run on Google Cloud: the services in five lanes from source to use, the five moments
 * in the demo where a service is shown at work, who may see what, where it runs and what changes before a
 * government service. Every service is proposed; the demo calls none of them.
 */
export function Architecture({ part }: { part: string | null }) {
  void part;
  const { go } = useNav();
  const [flow, setFlow] = useState<FlowId | null>(null);
  const [hover, setHover] = useState<FlowId | null>(null);
  const on = hover ?? flow;

  return (
    <div className="view ar9">
      <PageHead
        icon={Boxes}
        crumb={[tr('Architecture')]}
        title={tr('Architecture')}
        lede={tr('How the platform would run on Google Cloud. Every service on this page is proposed; this demo calls none of them.')}
      >
        <div className="metric">
          <span>{tr('Region')}</span>
          <b className="num">{GCP.region}</b>
        </div>
        <div className="metric">
          <span>{tr('Project')}</span>
          <b className="num ar9-mono">{GCP.project}</b>
        </div>
      </PageHead>

      {/* ── the platform, source to use ── */}
      <section className="ar9-map canvas" aria-labelledby="ar9-map-h">
        <header className="ar9-sh">
          <h2 id="ar9-map-h">{tr('From source to use')}</h2>
          <div className="ar9-flows" role="group" aria-label={tr('Show one path')}>
            {FLOWS.map((f) => (
              <button
                key={f.id}
                className={flow === f.id ? 'on' : ''}
                aria-pressed={flow === f.id}
                onClick={() => setFlow(flow === f.id ? null : f.id)}
                onMouseEnter={() => setHover(f.id)}
                onMouseLeave={() => setHover(null)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <Tech name={tr('All services')} state="proposed" />
        </header>

        <div className="ar9-lanes" data-tour="arch-flow">
          {LANES.map((lane, li) => (
            <Fragment key={lane.id}>
              {li > 0 && <ChevronRight className="ar9-step flip" size={20} aria-hidden="true" />}
              <div className="ar9-lane">
                <h3>{lane.title}</h3>
                <ul>
                  {lane.nodes.map((n) => {
                    const lit = !on || n.flows.includes(on);
                    const body = (
                      <>
                        <b dir={n.product && !/[\u0600-\u06FF]/.test(n.name) ? 'ltr' : undefined}>{n.name}</b>
                        <span>{n.job}</span>
                        {n.page && (
                          <em>
                            {tr('Shown in {p}', { p: n.page.label })} <ArrowRight size={12} className="flip" />
                          </em>
                        )}
                      </>
                    );
                    return (
                      <li key={n.id} className={`ar9-node ${n.product ? 'is-product' : 'is-source'} ${lit ? '' : 'is-dim'} ${on && lit ? 'is-lit' : ''}`}>
                        {n.page ? (
                          <button onClick={() => go(n.page!.tab, n.page!.id ?? null)}>{body}</button>
                        ) : (
                          <div>{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Fragment>
          ))}
        </div>

        <div className="ar9-guards">
          <span className="ar9-guards-k">
            <ShieldCheck size={16} /> {tr('Across every lane')}
          </span>
          {GUARDS.map((g) => (
            <span key={g.name} className="ar9-guard">
              <b dir="ltr">{g.name}</b>
              <span>{g.job}</span>
            </span>
          ))}
        </div>
      </section>

      {/* ── where each service is shown at work ── */}
      <section className="ar9-sec" aria-labelledby="ar9-mom-h">
        <header className="ar9-sh">
          <h2 id="ar9-mom-h">{tr('Shown at work in this demo')}</h2>
          <p>{tr('Results are prepared in advance from synthetic data, or played back from a script.')}</p>
        </header>
        <ul className="ar9-moments">
          {MOMENTS.map((m) => (
            <li key={m.product}>
              <button className="glass ar9-moment" onClick={() => go(m.tab, m.id ?? null)}>
                <b dir="ltr">{m.product}</b>
                <span>{m.what}</span>
                <em>
                  {m.page} <ArrowRight size={13} className="flip" />
                </em>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* ── access ── */}
      <div className="ar9-two">
        <section className="panel ar9-card" aria-labelledby="ar9-roles-h">
          <header className="ar9-ch">
            <KeyRound size={17} />
            <h2 id="ar9-roles-h">{tr('Who may see what')}</h2>
            <Tech name="IAM" state="proposed" compact />
          </header>
          <div className="ar9-table-wrap">
            <table className="ar9-table">
              <thead>
                <tr>
                  <th scope="col">{tr('Role')}</th>
                  <th scope="col">{tr('Sees')}</th>
                  <th scope="col">{tr('May')}</th>
                  <th scope="col">{tr('May not')}</th>
                </tr>
              </thead>
              <tbody>
                {ROLES.map((r) => (
                  <tr key={r.group}>
                    <th scope="row">
                      <b>{r.role}</b>
                      <code dir="ltr">{r.group}</code>
                    </th>
                    <td>{r.sees}</td>
                    <td>{r.may}</td>
                    <td>{r.mayNot}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel ar9-card" aria-labelledby="ar9-acc-h">
          <header className="ar9-ch">
            <ShieldCheck size={17} />
            <h2 id="ar9-acc-h">{tr('How an answer stays within access')}</h2>
          </header>
          <ol className="ar9-steps">
            {ACCESS_STEPS.map((s, i) => (
              <li key={i}>
                <span className="num">{i + 1}</span>
                <p>{s}</p>
              </li>
            ))}
          </ol>
          <button className="btn sm ghost ar9-more" onClick={() => go('data', 'governance')}>
            {tr('See one query under each role')} <ArrowRight size={13} className="flip" />
          </button>
        </section>
      </div>

      {/* ── where it runs, and what the demo is ── */}
      <div className="ar9-two">
        <section className="panel ar9-card" aria-labelledby="ar9-dep-h">
          <header className="ar9-ch">
            <Boxes size={17} />
            <h2 id="ar9-dep-h">{tr('Where it runs')}</h2>
          </header>
          <dl className="ar9-dl">
            {DEPLOY.map((d) => (
              <div key={d.title}>
                <dt>{d.title}</dt>
                <dd>{d.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="panel ar9-card" aria-labelledby="ar9-demo-h">
          <header className="ar9-ch">
            <CircleCheck size={17} />
            <h2 id="ar9-demo-h">{tr('What this demo is')}</h2>
          </header>
          <ul className="ar9-demo">
            {DEMO_STATE.map((d) => (
              <li key={d.state}>
                <span className={`ar9-state is-${d.state}`}>{d.state === 'built' ? tr('Built') : d.state === 'prepared' ? tr('Prepared in advance') : tr('Simulated')}</span>
                <p>{d.text}</p>
              </li>
            ))}
          </ul>
          <p className="ar9-next">{tr('A next step: connect three services on a test project, BigQuery, Gemini and one agent, and run this storyline on them.')}</p>
        </section>
      </div>

      {/* ── before production ── */}
      <section className="panel ar9-card ar9-prod" aria-labelledby="ar9-prod-h">
        <header className="ar9-ch">
          <h2 id="ar9-prod-h">{tr('Before a government service')}</h2>
        </header>
        <ol className="ar9-prod-list">
          {PRODUCTION.map((p, i) => (
            <li key={p.title}>
              <span className="num">{String(i + 1).padStart(2, '0')}</span>
              <b>{p.title}</b>
              <p>{p.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
