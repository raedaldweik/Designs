import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, Copy, FileText, LoaderCircle, RotateCcw, Sparkles, Workflow } from 'lucide-react';
import { Seg } from '../../components/ui';
import { answerById, type Lang } from '../../data/answers';
import { L, tr } from '../../lib/i18n';
import { Bars, Cash, DataTable, Gap, Graphs, SchoolMap, Trend } from '../ask/charts';
import { GoLink, Tile, UI } from '../ask/parts';
import { RangeChart, RangeKey } from '../ask/RangeChart';
import { usePlayback } from '../ask/usePlayback';
import type { ChatChart, Follow, Reply } from './engine';
import { Lines } from './Lines';
import { settle, type BotTurn, type LiveTurn, type UserTurn } from './store';

/* ───────────────────────── the question ───────────────────────── */

export function UserMessage({ turn, initials }: { turn: UserTurn; initials: string }) {
  const a = turn.id ? answerById(turn.id) : null;
  // what it was read as, where it was asked in the other language
  const reading = a && turn.lang !== UI ? a.q[UI] : null;
  return (
    <article className="gm-msg is-user" aria-label={tr('Your question')}>
      <span className="gm-ava is-user" aria-hidden="true">
        {initials}
      </span>
      <div className="gm-user">
        <p className="gm-bubble is-user" lang={turn.lang} dir={turn.lang === 'ar' ? 'rtl' : 'ltr'}>
          {turn.text}
        </p>
        {reading && (
          <p className="gm-read" lang={UI} dir={UI === 'ar' ? 'rtl' : 'ltr'}>
            {reading}
          </p>
        )}
      </div>
    </article>
  );
}

/* ───────────────────────── the agents ───────────────────────── */

type AgentId = 'coord' | 'data' | 'price' | 'docs' | 'registry' | 'analyst' | 'gov';
const AGENT_NAME: Record<AgentId, string> = {
  coord: L('Coordinator', 'المنسّق'),
  data: L('Data agent', 'وكيل البيانات'),
  price: L('Price agent', 'وكيل الأسعار'),
  docs: L('Documents agent', 'وكيل الوثائق'),
  registry: L('Registry agent', 'وكيل السجل'),
  analyst: L('Analyst agent', 'وكيل التحليل'),
  gov: L('Governance', 'الحوكمة'),
};
/** which agent did a step: the first step is the coordinator's; the rest go by what the step did */
function agentOf(text: string, i: number): AgentId {
  if (i === 0) return 'coord';
  const t = text.toLowerCase();
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  if (has('access', 'صلاحي')) return 'gov';
  if (has('clause', 'specification', 'document', 'datasheet', 'فقرة', 'مواصف', 'وثيق', 'وثائق')) return 'docs';
  if (has('director', 'registry', 'signator', 'phone', 'address', 'مدير', 'سجل', 'هاتف', 'عنوان')) return 'registry';
  if (has('sql', 'bigquery', 'table', 'جدول', 'استعلام')) return 'data';
  if (has('price', 'comparable', 'سعر', 'أسعار', 'مماثل')) return 'price';
  return 'analyst';
}
const isAgent = (s: string | undefined): s is AgentId => !!s && s in AGENT_NAME;
function AgentChip({ id }: { id: AgentId }) {
  return (
    <span className={`gm-agent is-${id}`}>
      <i aria-hidden="true" />
      {AGENT_NAME[id]}
    </span>
  );
}

/* ───────────────────────── the answer ───────────────────────── */

const plain = (s: string) => s.replace(/\*\*|\[\d\]/g, '');

/** the answer written out: **bold** spans and [n] citations, revealed up to `upto` characters as it is written */
function Written({ text, upto }: { text: string; upto: number }) {
  // a source number never starts a line on its own: the space before it does not break
  const parts = text.replace(/ (?=\[\d\])/g, '\u00A0').split(/(\*\*[^*]+\*\*|\[\d\])/g).filter(Boolean);
  let left = upto;
  const out: ReactNode[] = [];
  for (let i = 0; i < parts.length && left > 0; i++) {
    const s = parts[i];
    const c = /^\[(\d)\]$/.exec(s);
    if (c) {
      out.push(
        <sup key={i} className="gm-cite">
          <span className="vh">{tr('source')} </span>
          {c[1]}
        </sup>,
      );
      continue;
    }
    const bold = s.startsWith('**');
    const body = bold ? s.slice(2, -2) : s;
    const shown = body.slice(0, left);
    left -= body.length;
    out.push(bold ? <b key={i}>{shown}</b> : <span key={i}>{shown}</span>);
  }
  return <>{out}</>;
}

/** the answer's text in paragraphs, where a live answer has more than one */
function Paragraphs({ text, lang }: { text: string; lang: Lang }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="gm-text is-prose" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
          <Written text={para} upto={para.length} />
        </p>
      ))}
    </>
  );
}

/** An answer on its way from the model: each step as the backend reports it, then the text as it is written. */
export function LiveMessage({ turn }: { turn: LiveTurn }) {
  const writing = turn.text.length > 0;
  return (
    <article className="gm-msg is-bot is-working" aria-label={tr('Answer')} aria-busy="true">
      <span className="gm-ava is-bot" aria-hidden="true">
        <Sparkles size={15} />
      </span>
      <div className="gm-body">
        <div className="gm-bubble is-live" role="status">
          <ol className="gm-live">
            {turn.steps.map((s, i) => (
              <li key={i} className={s.done ? 'is-done' : 'is-now'}>
                <AgentChip id={isAgent(s.agent) ? s.agent : 'analyst'} />
                <span dir="auto">{s.text}</span>
                {s.done ? <Check size={12} className="gm-ok" aria-hidden="true" /> : <LoaderCircle size={12} className="ch-spin" aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <p className="gm-dots">
            <i />
            <i />
            <i />
            <span>{writing ? tr('writing…') : turn.steps.length > 1 ? L(`${turn.steps.length} steps so far`, `${turn.steps.length} خطوات حتى الآن`) : L('working on it…', 'جارٍ العمل…')}</span>
          </p>
          {writing && (
            <p className="gm-text is-draft is-prose" lang={turn.lang} dir={turn.lang === 'ar' ? 'rtl' : 'ltr'}>
              <Written text={turn.text} upto={turn.text.length} />
              <i className="ch-caret" aria-hidden="true" />
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export function BotMessage({ turn, last, onAsk }: { turn: BotTurn; last: boolean; onAsk: (f: Follow) => void }) {
  const r = turn.reply;
  const who = (t: string, i: number): AgentId => (isAgent(r.agents?.[i]) ? (r.agents![i] as AgentId) : agentOf(t, i));
  const lead = r.id === 'imaging';
  const S = r.steps.length;
  const durs = useMemo(() => [...r.steps.map(() => (r.kind === 'note' ? 260 : lead ? 700 : 480)), lead ? 2000 : 1400, 400], [r, lead]);
  const pb = usePlayback(durs, turn.fresh);
  const [lang, setLang] = useState<Lang>(r.say ? turn.lang : UI);
  const text = r.say?.[lang] ?? r.text;
  const writing = pb.step === S;
  const written = pb.step > S;
  const upto = written ? text.length : writing ? Math.round(text.length * pb.local) : 0;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (pb.done) settle(turn.k);
  }, [pb.done, turn.k]);

  const copy = () => {
    navigator.clipboard?.writeText(plain(text)).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      },
      () => {},
    );
  };
  const mb = Math.round(r.sql.reduce((a, x) => a + x.mb, 0) * 10) / 10;
  const secs = Math.round(r.sql.reduce((a, x) => a + x.s, 0) * 10) / 10;
  const agents = new Set(r.steps.map((t, i) => who(t, i))).size;

  return (
    <article className={`gm-msg is-bot ${pb.done ? 'is-done' : 'is-working'}`} aria-label={tr('Answer')} aria-busy={!pb.done}>
      <span className="gm-ava is-bot" aria-hidden="true">
        <Sparkles size={15} />
      </span>
      <div className="gm-body">
        {/* the agents at work, step by step, until the answer is written */}
        {!written && r.kind === 'answer' && (
          <div className="gm-bubble is-live" role="status">
            <ol className="gm-live">
              {r.steps.map((t, i) =>
                i <= pb.step && i < S ? (
                  <li key={i} className={i < pb.step ? 'is-done' : 'is-now'}>
                    <AgentChip id={who(t, i)} />
                    <span>{t}</span>
                    {i < pb.step ? <Check size={12} className="gm-ok" aria-hidden="true" /> : <LoaderCircle size={12} className="ch-spin" aria-hidden="true" />}
                  </li>
                ) : null,
              )}
            </ol>
            <p className="gm-dots">
              <i />
              <i />
              <i />
              <span>{writing ? tr('writing…') : pb.step > 0 ? tr('{n} agent steps so far', { n: Math.min(pb.step, S) }) : tr('agents working…')}</span>
            </p>
            {writing && (
              <p className="gm-text is-draft" lang={r.say ? lang : UI} dir={(r.say ? lang : UI) === 'ar' ? 'rtl' : 'ltr'}>
                <Written text={text} upto={upto} />
                <i className="ch-caret" aria-hidden="true" />
              </p>
            )}
          </div>
        )}

        {(written || r.kind === 'note') && (writing || written) && (
          <div className="gm-bubble is-bot">
            {r.say && (
              <div className="gm-lang">
                <Seg
                  value={lang}
                  onChange={setLang}
                  label={tr('Language of the answer')}
                  options={[
                    { v: 'ar', label: 'العربية' },
                    { v: 'en', label: 'English' },
                  ]}
                />
              </div>
            )}
            {r.live ? (
              <Paragraphs text={text} lang={turn.lang} />
            ) : (
              <p className="gm-text" lang={r.say ? lang : UI} dir={(r.say ? lang : UI) === 'ar' ? 'rtl' : 'ltr'}>
                <Written text={text} upto={upto} />
                {writing && <i className="ch-caret" aria-hidden="true" />}
              </p>
            )}
          </div>
        )}

        {written && r.figures && r.figures.length > 0 && (
          <div className="gm-figs">
            {r.figures.slice(0, 4).map((f, i) => (
              <Tile key={f.label} f={f} i={i} lead={i === 0} />
            ))}
          </div>
        )}

        {written && (r.chart || r.table) && <ChartCard r={r} />}

        {pb.done && (r.cites.length > 0 || r.actions.length > 0) && (
          <div className="gm-links">
            {r.cites.map((c) => (
              <span key={c.n} className="gm-src" title={c.note}>
                <FileText size={12} aria-hidden="true" />
                <b>{c.n}</b> {c.name}
              </span>
            ))}
            {r.actions.slice(0, 3).map((x) => (
              <GoLink key={x.label} to={x.to} className="gm-go">
                {x.label}
                <ArrowRight size={12} className="flip" aria-hidden="true" />
              </GoLink>
            ))}
          </div>
        )}

        {pb.done && r.kind === 'answer' && <Trace r={r} who={who} />}

        {pb.done && (
          <div className="gm-foot">
            <button type="button" className="gm-tool" onClick={copy} aria-label={tr('Copy the answer')} title={tr('Copy the answer')}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
            {r.kind === 'answer' && !r.live && (
              <button type="button" className="gm-tool" onClick={pb.replay} aria-label={tr('Replay how it was answered')} title={tr('Replay how it was answered')}>
                <RotateCcw size={13} />
              </button>
            )}
            {r.kind === 'answer' && !r.live && (
              <span>
                {tr('{a} agents · {n} steps', { a: agents, n: S })}
                {r.sql.length > 0 && ` · ${mb} MB · ${secs} s`}
              </span>
            )}
            {r.live && (
              <span className="gm-livefoot">
                <i aria-hidden="true" />
                {L('Live', 'مباشر')}
                {r.live.label ? ` · ${r.live.label}` : ''} · {L(`${S} steps`, `${S} خطوات`)}
                {r.live.rows > 0 && ` · ${L(`${r.live.rows.toLocaleString('en-US')} rows read`, `${r.live.rows.toLocaleString('en-US')} صفاً قُرئ`)}`} · {r.live.seconds} {L('s', 'ث')}
              </span>
            )}
          </div>
        )}

        {pb.done && last && r.follow.length > 0 && (
          <div className="gm-follow" role="group" aria-label={tr('Ask next')}>
            {r.follow.slice(0, 3).map((f) =>
              f.to ? (
                <GoLink key={f.text} to={f.to} className="gm-chip">
                  <span lang={f.lang} dir={f.lang === 'ar' ? 'rtl' : 'ltr'}>
                    {f.text}
                  </span>
                </GoLink>
              ) : (
                <button key={f.text} type="button" className="gm-chip" onClick={() => onAsk(f)}>
                  <span lang={f.lang} dir={f.lang === 'ar' ? 'rtl' : 'ltr'}>
                    {f.text}
                  </span>
                </button>
              ),
            )}
          </div>
        )}
      </div>
      {pb.done && (
        <p className="vh" aria-live="polite">
          {tr('Answer')}: {plain(text)}
        </p>
      )}
    </article>
  );
}

/* ───────────────────────── the agents' reasoning, folded ───────────────────────── */

function Trace({ r, who }: { r: Reply; who: (t: string, i: number) => AgentId }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(0);
  return (
    <section className={`gm-trace ${open ? 'is-open' : ''}`} data-tour={r.id === 'imaging' ? 'ask-trace' : undefined}>
      <button type="button" className="gm-trace-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Workflow size={13} aria-hidden="true" />
        <b>{tr('Agent reasoning')}</b>
        <span>· {tr('{n} steps', { n: r.steps.length })}</span>
        <ChevronDown size={14} className="gm-trace-chev" aria-hidden="true" />
      </button>
      {open && (
        <div className="gm-trace-body">
          <ol className="gm-live is-trace">
            {r.steps.map((t, i) => (
              <li key={i} className="is-done">
                <AgentChip id={who(t, i)} />
                <span>{t}</span>
                <Check size={12} className="gm-ok" aria-hidden="true" />
              </li>
            ))}
          </ol>
          {r.sql.length > 0 && (
            <div className="gm-sql">
              {r.sql.length > 1 && (
                <div className="gm-sql-tabs" role="tablist" aria-label={tr('Queries')}>
                  {r.sql.map((x, i) => (
                    <button key={x.title} type="button" role="tab" aria-selected={q === i} onClick={() => setQ(i)}>
                      {x.title}
                    </button>
                  ))}
                </div>
              )}
              <pre dir="ltr" tabIndex={0} aria-label={tr('SQL')}>
                <code>{r.sql[q].sql}</code>
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ───────────────────────── the chart and the table ───────────────────────── */

function ChartView({ chart }: { chart: ChatChart }) {
  const s = chart.spec;
  if (s.kind === 'lines') return <Lines spec={s} label={chart.title} />;
  if (s.kind === 'bars') return <Bars spec={s} />;
  if (s.kind === 'trend') return <Trend spec={s} label={chart.title} />;
  if (s.kind === 'cash') return <Cash spec={s} label={chart.title} />;
  if (s.kind === 'gap') return <Gap spec={s} />;
  if (s.kind === 'map') return <SchoolMap spec={s} />;
  if (s.kind === 'range') return <RangeChart spec={s} />;
  return <Graphs spec={s} />;
}

function ChartCard({ r }: { r: Reply }) {
  const both = !!r.chart && !!r.table;
  const [view, setView] = useState<'chart' | 'table'>(r.tableFirst || !r.chart ? 'table' : 'chart');
  const title = view === 'table' && r.tableTitle ? r.tableTitle : (r.chart?.title ?? '');
  const kind = r.chart?.spec.kind ?? 'table';
  return (
    <section className={`ch-card gm-card is-${view} is-${kind}`} aria-label={title || tr('Table')}>
      <header className="ch-card-head">
        <h3>{title}</h3>
        {both && (
          <Seg
            value={view}
            onChange={setView}
            label={tr('Show as')}
            options={[
              { v: 'chart', label: tr('Chart') },
              { v: 'table', label: tr('Table') },
            ]}
          />
        )}
      </header>
      {view === 'chart' && r.chart ? (
        <>
          {r.chart.spec.kind === 'range' ? <RangeKey /> : r.chart.legend && r.chart.spec.kind !== 'lines' && <Key legend={r.chart.legend} />}
          {r.chart.spec.kind === 'lines' && r.chart.legend && r.chart.legend.length > 1 && <Key legend={r.chart.legend} />}
          <div className="ch-chart">
            <ChartView chart={r.chart} />
          </div>
          {r.chart.note && <p className="ch-card-note">{r.chart.note}</p>}
        </>
      ) : (
        r.table && <DataTable table={r.table} label={title || tr('Table')} />
      )}
    </section>
  );
}

function Key({ legend }: { legend: NonNullable<ChatChart['legend']> }) {
  return (
    <div className="ak-key ch-key">
      {legend.map((l) => (
        <span key={l.label}>
          <i className={l.dashed ? 'line dashed' : l.dot ? 'dot' : l.box ? 'box' : 'line'} style={{ color: l.color }} />
          {l.label}
        </span>
      ))}
    </div>
  );
}
