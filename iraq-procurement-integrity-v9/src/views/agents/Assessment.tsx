import { Fragment, useState } from 'react';
import { CircleCheck, Info, RotateCcw, Undo2, Workflow } from 'lucide-react';
import { CAVEAT, CITES, DRAFT_AT, FINDINGS, OPTIONS, PRICE_BASIS, T_END, citeByN, citeCheckedAt } from '../../data/agentrun';
import { ASSESSMENT } from '../../data/imaging';
import { baghdadTime } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { demoNow } from '../../lib/now';
import { OFFICER } from '../../lib/session';
import { useVerdict, verdict } from './run';

/** A finding's text with its citations drawn as numbered chips; a chip opens the span that supplied it. */
function Cited({ text, t, cite, onCite }: { text: string; t: number; cite: number | null; onCite: (n: number) => void }) {
  const parts = text.split(/\s*\[(\d+)\]/);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
        const n = Number(p);
        const ok = t >= citeCheckedAt(n);
        return (
          <button
            key={i}
            type="button"
            className={`ag9-cite num ${ok ? 'is-ok' : 'is-draft'} ${cite === n ? 'is-on' : ''}`}
            onClick={() => onCite(n)}
            title={citeByN(n).at}
            aria-label={tr('Citation {n}: {at}', { n, at: citeByN(n).at })}
          >
            {n}
          </button>
        );
      })}
    </>
  );
}

/**
 * The assessment the agents prepared, as it stands at the moment the run has reached: the findings with their
 * citations, and the options for the reviewer. In Arabic when the interface is in Arabic and in English
 * otherwise. Nothing goes on until a person approves it or returns it.
 */
export function Assessment({ t, cite, onCite, onShowRun }: { t: number; cite: number | null; onCite: (n: number) => void; onShowRun: () => void }) {
  const v = useVerdict();
  const recommended = OPTIONS.find((o) => 'recommended' in o && o.recommended)!.id;
  const [pick, setPick] = useState<string>(v.option ?? recommended);
  const ready = t >= T_END;
  const drafted = FINDINGS.filter((f) => t >= f.at);
  const checked = CITES.filter((c) => t >= citeCheckedAt(c.n)).length;
  const state = !ready ? 'draft' : v.state;
  const status = !ready ? (t < DRAFT_AT.head ? tr('Not started') : tr('Drafting')) : v.state === 'approved' ? tr('Approved') : v.state === 'returned' ? tr('Returned') : tr('For decision');
  const when = v.at ? baghdadTime(new Date(v.at)).time : '';
  const chosen = OPTIONS.find((o) => o.id === v.option);

  return (
    <section className="panel raised ag9-asmt" data-tour="agents-briefing" aria-labelledby="ag9-asmt-h">
      <header className="ag9-as-head">
        <div className="ag9-as-title">
          <h2 id="ag9-asmt-h">{ASSESSMENT.title}</h2>
          <span className={`ag9-as-st st-${state}`}>{status}</span>
          <button type="button" className="btn sm ghost ag9-as-run" onClick={onShowRun}>
            <Workflow size={14} aria-hidden="true" />
            {tr('Show the run')}
          </button>
        </div>
        <p className="ag9-as-meta">
          <span>
            <bdi className="ag9-as-id" dir="ltr">
              {ASSESSMENT.id}
            </bdi>
          </span>
          <span>{tr('For {who}', { who: `${OFFICER.name}, ${OFFICER.role}` })}</span>
          <span className="num">{tr('{n} of {m} citations checked, from {s} sources', { n: checked, m: ASSESSMENT.citations, s: ASSESSMENT.sources })}</span>
        </p>
      </header>

      <div className="ag9-as-body">
        <ol className="ag9-findings fit-scroll" aria-label={tr('Findings')}>
          {FINDINGS.map((f) =>
            t >= f.at ? (
              <li key={f.id} className="ag9-finding">
                <p>
                  <b>{f.title}</b> <Cited text={f.text} t={t} cite={cite} onCite={onCite} />
                </p>
              </li>
            ) : (
              <li key={f.id} className="ag9-finding is-later" aria-hidden="true">
                <b>{f.title}</b>
                <span className="ag9-skel" />
                <span className="ag9-skel is-short" />
              </li>
            ),
          )}
          {drafted.length < FINDINGS.length ? (
            <li className="ag9-drafting" role="status">
              {t < DRAFT_AT.head ? tr('The briefing writer starts once the 4 agents have returned.') : tr('The briefing writer is drafting: {n} of 5 findings.', { n: drafted.length })}
            </li>
          ) : (
            <li className="ag9-basis">
              <Info size={14} aria-hidden="true" />
              <span>{PRICE_BASIS}</span>
            </li>
          )}
        </ol>

        <aside className="ag9-decide" aria-label={tr('Decision')}>
          <fieldset className="ag9-opts" disabled={!ready || v.state !== 'pending'}>
            <legend>{tr('Options for the reviewer')}</legend>
            {OPTIONS.map((o) => {
              const rec = 'recommended' in o && o.recommended;
              const on = (v.state === 'pending' ? pick : v.option) === o.id;
              return (
                <label key={o.id} className={`ag9-opt ${on ? 'is-on' : ''} ${rec ? 'is-rec' : ''} ${t >= DRAFT_AT.options ? '' : 'is-later'}`}>
                  <input type="radio" name="ag9-option" value={o.id} checked={on} onChange={() => setPick(o.id)} />
                  <span>
                    {rec && <em>{tr('Recommended')}</em>}
                    {o.title}
                  </span>
                </label>
              );
            })}
          </fieldset>

          {v.state === 'pending' ? (
            <div className="ag9-acts">
              <button type="button" className="btn primary" disabled={!ready} onClick={() => verdict.set({ state: 'approved', at: demoNow(), option: pick })}>
                <CircleCheck size={16} aria-hidden="true" />
                {tr('Approve')}
              </button>
              <button type="button" className="btn ghost" disabled={!ready} onClick={() => verdict.set({ state: 'returned', at: demoNow(), option: null })}>
                <Undo2 size={15} className="flip" aria-hidden="true" />
                {tr('Return to analyst')}
              </button>
            </div>
          ) : (
            <div className={`ag9-done is-${v.state}`} role="status">
              <p>
                {v.state === 'approved' ? <CircleCheck size={16} aria-hidden="true" /> : <Undo2 size={16} className="flip" aria-hidden="true" />}
                <span>
                  <b>{v.state === 'approved' ? tr('Approved by {who}, {when}', { who: OFFICER.name, when }) : tr('Returned to the analyst by {who}, {when}', { who: OFFICER.name, when })}</b>
                  {v.state === 'approved' ? chosen && <span>{chosen.title}</span> : <span>{tr('Nothing was sent.')}</span>}
                </span>
              </p>
              <button type="button" className="btn sm ghost" onClick={() => verdict.reset()}>
                <RotateCcw size={13} aria-hidden="true" />
                {v.state === 'approved' ? tr('Withdraw approval') : tr('Reopen')}
              </button>
            </div>
          )}
          <p className={`ag9-caveat ${t >= DRAFT_AT.caveat ? '' : 'is-later'}`}>
            <Info size={15} aria-hidden="true" />
            <span>{ready && v.state === 'pending' ? `${CAVEAT} ${tr('Nothing is sent before a person approves.')}` : CAVEAT}</span>
          </p>
        </aside>
      </div>
    </section>
  );
}
