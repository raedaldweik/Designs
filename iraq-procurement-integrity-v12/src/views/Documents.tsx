import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CircleCheck, FileText, Layers, Scale, ScanText, TriangleAlert } from 'lucide-react';
import { Metric, PageHead } from '../components/ui';
import { Tech } from '../components/tech';
import { DOCS, T1162, type DocId, type FileDoc } from '../data/imaging';
import { DOC_READ, FIELDS, fieldsOf, fieldsText, MODEL_IDS, SHEET_PAGE, type ModelId } from '../data/documents';
import { AR, tr } from '../lib/i18n';
import { follow, toHash, useNav, type Query } from '../lib/route';
import { AuthPage, BidPage, ClarPage, EvalPage, RegionContext, SheetPage, SpecPage } from './documents/Facsimile';
import { Fields, type FieldsTab } from './documents/Fields';
import { Compare } from './documents/Compare';

const LANG_LABEL: Record<FileDoc['lang'], string> = { ar: tr('Arabic'), en: tr('English'), 'ar+en': tr('Arabic and English') };
const pagesText = (n: number) => (AR ? (n === 1 ? 'صفحة واحدة' : n === 2 ? 'صفحتان' : n <= 10 ? `${n} صفحات` : `${n} صفحة`) : `${n} ${n === 1 ? 'page' : 'pages'}`);

/** The documents of the tender file, with what was read from each, and the comparison. */
function DocList({ cur, waiting, onPick }: { cur: DocId | 'compare'; waiting: (d: DocId) => number; onPick: (d: DocId | 'compare') => void }) {
  const { go } = useNav();
  return (
    <nav className="panel dc9-docs" aria-label={tr('Documents in the tender file')}>
      <header className="dc9-docs-h">
        <h2>
          {tr('Tender file')}
          <span className="sub" dir="ltr">
            {T1162.id}
          </span>
        </h2>
        <a className="dc9-icon-link" href={toHash('tender', T1162.id, 'doc')} onClick={(e) => follow(e, () => go('tender', T1162.id, 'doc'))} title={tr('Open the tender file')} aria-label={tr('Open the tender file')}>
          <ArrowUpRight size={15} className="flip" />
        </a>
      </header>
      <ul className="dc9-docs-l fit-scroll">
        <li className="dc9-docs-cmp">
          <button className="dc9-doc" aria-current={cur === 'compare' ? 'page' : undefined} onClick={() => onPick('compare')}>
            <Scale size={16} aria-hidden="true" />
            <span className="dc9-doc-t">
              <b>{tr('What Gemini found')}</b>
              <span>{tr('Clause 2.4 against the four MRI models')}</span>
            </span>
          </button>
        </li>
        <li className="dc9-docs-sep" aria-hidden="true">{tr('The documents read')}</li>
        {DOCS.map((d) => {
          const n = waiting(d.id);
          const fields = FIELDS.filter((f) => f.doc === d.id).length;
          return (
            <li key={d.id}>
              <button className="dc9-doc" aria-current={cur === d.id ? 'page' : undefined} onClick={() => onPick(d.id)}>
                <FileText size={16} aria-hidden="true" />
                <span className="dc9-doc-t">
                  <b>{d.title}</b>
                  <span>
                    {LANG_LABEL[d.lang]} · {pagesText(d.pages)}
                  </span>
                  {n ? (
                    <em className="is-person">
                      <TriangleAlert size={12} aria-hidden="true" />
                      {tr('{n} for a person to confirm', { n })}
                    </em>
                  ) : (
                    <em>
                      <CircleCheck size={12} aria-hidden="true" />
                      {DOC_READ[d.id].read} · {fieldsText(fields)}
                    </em>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const PAGES: Record<Exclude<DocId, 'sheets'>, typeof SpecPage> = { spec: SpecPage, clar: ClarPage, bid: BidPage, auth: AuthPage, eval: EvalPage };

/** The page, the fields read from it and the links between them. */
function Workbench({ doc, model, initial, confirmed, onConfirm }: { doc: FileDoc; model: ModelId; initial: string | null; confirmed: Record<string, number>; onConfirm: (id: string, o: number | null) => void }) {
  const { stay } = useNav();
  const fields = useMemo(() => fieldsOf(doc.id, model), [doc.id, model]);
  const [hot, setHot] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(initial && fields.some((f) => f.id === initial) ? initial : null);
  const [tab, setTab] = useState<FieldsTab>('fields');
  const [layout, setLayout] = useState(true);
  const viewer = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const page = doc.id === 'sheets' ? SHEET_PAGE[model] : DOC_READ[doc.id].page;
  const person = useMemo(() => new Set(fields.filter((f) => f.person && confirmed[f.id] === undefined).map((f) => f.id)), [fields, confirmed]);
  const lit = hot ?? sel;

  /* the page is drawn at one width, so its lines break where the citations say; it is scaled to the space */
  useLayoutEffect(() => {
    const el = viewer.current;
    if (!el) return;
    const fit = () => setZoom(Math.max(0.74, Math.min(1.08, (el.clientWidth - 56) / 680)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* a chosen field brings its region into view on the page */
  const reveal = useCallback((id: string) => {
    const box = viewer.current;
    const el = box?.querySelector<HTMLElement>(`[data-rg="${id}"]`);
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.top < b.top + 24 || r.bottom > b.bottom - 24) box.scrollTo({ top: box.scrollTop + r.top - b.top - b.height / 3, behavior: 'smooth' });
  }, []);
  /* on arrival: the field asked for, or else the first region, is brought into view without a scroll animation */
  useEffect(() => {
    const id = initial && sel === initial ? initial : fields[0]?.id;
    if (!id) return;
    requestAnimationFrame(() => {
      const box = viewer.current;
      const el = box?.querySelector<HTMLElement>(`[data-rg="${id}"]`);
      if (!box || !el) return;
      const b = box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.bottom > b.bottom - 24 || r.top < b.top) box.scrollTop += r.top - b.top - Math.min(b.height / 4, 120);
    });
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (id: string) => {
    setSel((s) => (s === id ? null : id));
    reveal(id);
  };

  const label = `${doc.title}, ${AR ? `الصفحة ${page}` : `page ${page}`}`;
  const P = doc.id === 'sheets' ? null : PAGES[doc.id];

  return (
    <>
      <section className="panel dc9-view" aria-label={doc.title}>
        <header className="dc9-vh">
          <h2>
            {doc.title}
            <span className="sub">
              {AR ? `الصفحة ${page} من ${doc.pages}` : `Page ${page} of ${doc.pages}`}
            </span>
          </h2>
          <span className="sp" />
          {doc.id === 'sheets' && (
            <div className="seg dc9-models" role="group" aria-label={tr('Model')}>
              {MODEL_IDS.map((m) => (
                <button key={m} aria-pressed={m === model} onClick={() => stay('documents', 'sheets', m)}>
                  {AR ? `الطراز ${m}` : `Model ${m}`}
                </button>
              ))}
            </div>
          )}
          <button className={`dc9-toggle ${layout ? 'is-on' : ''}`} aria-pressed={layout} onClick={() => setLayout((v) => !v)} title={tr('Show the regions and lines the layout reader found')}>
            <Layers size={14} />
            {tr('Layout')}
          </button>
          <Tech name="Document AI" state="prepared" />
        </header>
        <div
          className={`dc9-viewer fit-scroll ${layout ? 'has-layout' : ''}`}
          ref={viewer}
          tabIndex={0}
          role="region"
          aria-label={label}
          onMouseOver={(e) => setHot((e.target as Element).closest<HTMLElement>('[data-rg]')?.dataset.rg ?? null)}
          onMouseLeave={() => setHot(null)}
          onClick={(e) => {
            const id = (e.target as Element).closest<HTMLElement>('[data-rg]')?.dataset.rg;
            if (id) pick(id);
          }}
        >
          <div className="dc9-sheet" style={{ zoom }}>
            <RegionContext.Provider value={{ lit, sel, person }}>{P ? <P label={label} /> : <SheetPage model={model} label={label} />}</RegionContext.Provider>
          </div>
        </div>
        <footer className="dc9-vf">
          <span>
            {doc.kind} · {LANG_LABEL[doc.lang]} · {doc.date}
          </span>
          <span className="dc9-legend">
            <span>
              <i className="is-ok" />
              {tr('Read')}
            </span>
            <span>
              <i className="is-person" />
              {tr('To a person to confirm')}
            </span>
          </span>
        </footer>
      </section>
      <Fields
        doc={doc.id}
        model={doc.id === 'sheets' ? model : undefined}
        page={page}
        fields={fields}
        docName={doc.title}
        lit={lit}
        sel={sel}
        confirmed={confirmed}
        tab={tab}
        onTab={setTab}
        onHot={setHot}
        onPick={pick}
        onConfirm={onConfirm}
      />
    </>
  );
}

/** Document intelligence: the Arabic tender documents of T-1162, read, cited and compared. */
export function Documents({ doc, view, q }: { doc: string | null; view: string | null; q: Query }) {
  const { stay } = useNav();
  const compare = doc === 'compare' || !doc;
  const cur = DOCS.find((d) => d.id === doc) ?? DOCS[0];
  const model: ModelId = cur.id === 'sheets' && MODEL_IDS.includes(view as ModelId) ? (view as ModelId) : 'A';
  const initial = q.f ?? null;
  const [confirmed, setConfirmed] = useState<Record<string, number>>({});
  const onConfirm = (id: string, o: number | null) =>
    setConfirmed((c) => {
      const next = { ...c };
      if (o === null) delete next[id];
      else next[id] = o;
      return next;
    });
  const waiting = (d: DocId) => FIELDS.filter((f) => f.doc === d && f.person && confirmed[f.id] === undefined).length;
  const toPerson = FIELDS.filter((f) => f.person && confirmed[f.id] === undefined).length;
  const pages = DOCS.reduce((a, d) => a + d.pages, 0);

  return (
    <div className="view dc9">
      <PageHead
        icon={ScanText}
        crumb={[tr('Documents'), T1162.short, compare ? tr('Clause 2.4 compared') : cur.title]}
        title={tr('What do the tender documents actually say?')}
        lede={tr('Gemini reads the scanned Arabic documents of a tender, pulls out each requirement with its page and line, and checks it against the market. Example: the MRI and CT tender {id}, {pages} pages.', { id: T1162.short, pages })}
      >
        <p className="dc12-finding">
          <b>{tr('Finding')}</b>
          {tr('Clause 2.4 can only be met by one MRI model, Model A, and the only bidder is Model A’s sole distributor in Iraq. The committee is asked to justify the clause before signing.')}
        </p>
      </PageHead>

      <div className={`dc9-bench fit-grow ${compare ? 'is-compare' : ''}`}>
        <DocList cur={compare ? 'compare' : cur.id} waiting={waiting} onPick={(d) => stay('documents', d)} />
        {compare ? (
          <Compare />
        ) : (
          <Workbench key={`${cur.id}-${model}-${initial ?? ''}`} doc={cur} model={model} initial={initial} confirmed={confirmed} onConfirm={onConfirm} />
        )}
      </div>
    </div>
  );
}
