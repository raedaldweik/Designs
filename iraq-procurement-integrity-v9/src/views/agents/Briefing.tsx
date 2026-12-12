import { useEffect, useRef, useState } from 'react';
import { CircleCheck, PenLine, ScrollText, ShieldCheck, Undo2 } from 'lucide-react';
import { Seg, SimTag } from '../../components/ui';
import { AGENTS, BRIEF, MEMO, T_END, type MemoLang, type MemoLine } from '../../data/agentrun';
import { AR, tr } from '../../lib/i18n';
import { stamp } from '../../lib/format';
import { demoNow } from '../../lib/now';
import { OFFICER } from '../../lib/session';
import { AGENT_ICON, Status } from './Canvas';
import { agentSt, useVerdict, verdict } from './run';

/** The briefing the coordinator drafts for the Director General. While the agents work it collects their
    findings; then it is written line by line; a person approves it, edits it or returns it. Nothing is sent
    before a person approves. */
export function Briefing({ t, rev }: { t: number; rev: number }) {
  const v = useVerdict();
  const [lang, setLang] = useState<MemoLang>('ar');
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState(0);
  const ready = t >= T_END;
  const drafting = t >= BRIEF[0];
  const returned = AGENTS.filter((a) => t >= a.span[1]);
  // while the briefing is being written, its newest line stays in view
  const scroller = useRef<HTMLDivElement>(null);
  const writing = drafting && !ready;
  useEffect(() => {
    const el = scroller.current;
    if (writing && el) el.scrollTo({ top: el.scrollHeight });
  }, [writing, t]);
  const state = !ready ? (drafting ? tr('Drafting') : tr('Collecting findings')) : v.state === 'approved' ? tr('Approved') : v.state === 'returned' ? tr('Returned to the analyst') : tr('Awaiting approval');

  const approve = () => {
    setEditing(false);
    verdict.set({ state: 'approved', at: demoNow() });
  };
  const back = () => {
    setEditing(false);
    verdict.set({ state: 'returned', at: demoNow() });
  };
  const reopen = () => verdict.set({ state: 'pending', at: null });
  const save = () => {
    setEditing(false);
    verdict.set({ editedAt: demoNow() });
  };
  const cancel = () => {
    setEditing(false);
    setEdits((n) => n + 1);
  };

  return (
    <>
      <header className="ag-ins-head">
        <span className="ag-ic is-gold">
          <ScrollText size={15} />
        </span>
        <div className="ag-ins-title">
          <h2 id="ag-side-h">{tr('Briefing for approval')}</h2>
          <span>{tr('To the Director General')}</span>
        </div>
        <Status st={!ready ? (drafting ? 'run' : 'wait') : v.state === 'approved' ? 'done' : 'wait'} label={state} />
      </header>

      {drafting ? (
        <>
          <div className="ag-memo-bar">
            <Seg
              value={lang}
              onChange={(x) => !editing && setLang(x)}
              label={tr('Language of the briefing')}
              options={[
                { v: 'ar', label: <span lang="ar">العربية</span> },
                { v: 'en', label: <span lang="en">English</span> },
              ]}
            />
            <SimTag label={tr('Simulated run')} />
          </div>
          <div ref={scroller} className={`ag-memo-scroll fit-scroll ${editing ? 'is-editing' : ''}`} tabIndex={0} aria-label={tr('Briefing text')}>
            <Memo key={`${rev}-${edits}-${lang}`} lang={lang} t={t} editing={editing} />
          </div>
        </>
      ) : (
        <div className="ag-memo-scroll fit-scroll" tabIndex={0} aria-label={tr('Findings received')}>
          <p className="ag-collect">
            {tr('The coordinator drafts the briefing once all 4 agents have returned.')} <span className="ag-nowrap"><b className="num">{returned.length}</b> / 4</span>
          </p>
          <ol className="ag-got">
            {AGENTS.map((a) => {
              const I = AGENT_ICON[a.id];
              const st = agentSt(t, a);
              return (
                <li key={a.id} className={`is-${st}`}>
                  <span className="ag-got-head">
                    <I size={13} aria-hidden="true" />
                    <b>{a.name}</b>
                    <Status st={st} />
                  </span>
                  {st === 'done' && <p>{a.finding}</p>}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <footer className="ag-brief-actions">
        {ready && v.state === 'approved' ? (
          <div className="ag-done" role="status">
            <CircleCheck size={16} aria-hidden="true" />
            <div>
              <b>{tr('Approved by {who}, {when}', { who: OFFICER.name, when: stamp(v.at!) })}</b>
              <span>{tr('Sent to the Director General’s office after this approval. Nothing is sent automatically.')}</span>
              <button type="button" className="ag-link ag-undo" onClick={reopen}>
                <Undo2 size={12} /> {tr('Withdraw approval')}
              </button>
            </div>
          </div>
        ) : ready && v.state === 'returned' ? (
          <div className="ag-done is-returned" role="status">
            <Undo2 size={16} aria-hidden="true" />
            <div>
              <b>{tr('Returned to the analyst by {who}, {when}', { who: OFFICER.name, when: stamp(v.at!) })}</b>
              <span>{tr('Nothing was sent.')}</span>
              <button type="button" className="ag-link ag-undo" onClick={reopen}>
                {tr('Reopen')}
              </button>
            </div>
          </div>
        ) : editing ? (
          <div className="ag-btns">
            <button type="button" className="btn primary" onClick={save}>
              <CircleCheck size={14} /> {tr('Save edits')}
            </button>
            <button type="button" className="btn ghost" onClick={cancel}>
              {tr('Cancel')}
            </button>
          </div>
        ) : (
          <>
            <div className="ag-btns">
              <button type="button" className="btn primary" onClick={approve} disabled={!ready}>
                <ShieldCheck size={14} /> {tr('Approve and send')}
              </button>
              <button type="button" className="btn ghost" onClick={() => setEditing(true)} disabled={!ready}>
                <PenLine size={13} /> {tr('Edit')}
              </button>
              <button type="button" className="btn ghost" onClick={back} disabled={!ready}>
                <Undo2 size={13} /> {tr('Return to analyst')}
              </button>
            </div>
            <p className="ag-note-small">
              {v.editedAt ? `${tr('Edited by {who}', { who: OFFICER.name })} · ` : ''}
              {tr('Nothing is sent automatically. A person approves first.')}
            </p>
          </>
        )}
      </footer>
    </>
  );
}

/** the memo as an Iraqi government note: addressed, the facts, the gap to verify, the recommendation, the steps */
function Memo({ lang, t, editing }: { lang: MemoLang; t: number; editing: boolean }) {
  const show = (l: MemoLine) => t >= l.at;
  const tx = (l: MemoLine) => l.text[lang];
  const M = MEMO;
  const hd = M.head;
  const lb = M.labels;
  const writing = t < T_END;
  return (
    <article
      className={`ag-memo ${writing ? 'is-writing' : ''}`}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      lang={lang}
      contentEditable={editing}
      suppressContentEditableWarning
      aria-label={AR ? 'نص الموجز' : 'Briefing text'}
    >
      {t >= hd.at && (
        <dl className="ag-memo-head">
          <div>
            <dt>{lb.to[lang]}</dt>
            <dd>{hd.to[lang]}</dd>
          </div>
          <div>
            <dt>{lb.from[lang]}</dt>
            <dd>{hd.from[lang]}</dd>
          </div>
          <div>
            <dt>{lb.date[lang]}</dt>
            <dd>{hd.date[lang]}</dd>
          </div>
          <div className="is-subject">
            <dt>{lb.subject[lang]}</dt>
            <dd>
              <b>{hd.subject[lang]}</b>
            </dd>
          </div>
        </dl>
      )}
      {show(M.greeting) && tx(M.greeting) && <p>{tx(M.greeting)}</p>}
      {show(M.intro) && <p>{tx(M.intro)}</p>}
      <ol className="ag-memo-facts">
        {M.facts.filter(show).map((l, i) => (
          <li key={i}>{tx(l)}</li>
        ))}
      </ol>
      {show(M.caveat) && (
        <p className="ag-memo-gap">
          <span className="ag-memo-tag">{lb.gap[lang]}</span>
          {tx(M.caveat)}
        </p>
      )}
      {show(M.rec) && (
        <p className="ag-memo-rec">
          <b>{lb.rec[lang]}: </b>
          {tx(M.rec)}
        </p>
      )}
      <ul className="ag-memo-steps">
        {M.next.filter(show).map((l, i) => (
          <li key={i}>{tx(l)}</li>
        ))}
      </ul>
      {show(M.close) && <p className="ag-memo-close">{tx(M.close)}</p>}
      {!writing && <p className="ag-memo-by">{lb.draft[lang]}</p>}
      {writing && <span className="ag-caret" aria-hidden="true" />}
    </article>
  );
}
