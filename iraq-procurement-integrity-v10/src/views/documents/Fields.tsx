import { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, CircleCheck, LocateFixed, UserCheck } from 'lucide-react';
import { Tech } from '../../components/tech';
import { Seg } from '../../components/ui';
import { T1162, type DocId } from '../../data/imaging';
import { BID_ROWS, citeText, DOC_READ, fieldsText, PERSON_BELOW, rowsText, type JsonValue, type ModelId, type ReadField } from '../../data/documents';
import { tr } from '../../lib/i18n';
import { follow, toHash, useNav } from '../../lib/route';
import { OFFICER } from '../../lib/session';
import { Code, Iso } from '../data/code';

export type FieldsTab = 'fields' | 'json';

/** The structured output as the model returns it: one entry a field, with the page and lines it was read from. */
function outputOf(doc: DocId, model: ModelId | undefined, page: number, fields: ReadField[]) {
  const lines: string[] = [];
  const owner: (string | null)[] = [];
  const put = (s: string, f: string | null = null) => {
    lines.push(s);
    owner.push(f);
  };
  const lit = (v: JsonValue): string => (v === null || typeof v !== 'object' ? JSON.stringify(v) : '');
  put('{');
  put(`  "document": "${T1162.id}/${doc}${model ? `/model-${model.toLowerCase()}` : ''}",`);
  put(`  "schema": "${DOC_READ[doc].schema}",`);
  put(`  "page": ${page},`);
  put('  "fields": {');
  fields.forEach((f, i) => {
    put(`    "${f.key}": {`, f.id);
    if (f.value !== null && typeof f.value === 'object') {
      put('      "value": {', f.id);
      const ks = Object.keys(f.value);
      ks.forEach((k, j) => put(`        "${k}": ${JSON.stringify((f.value as Record<string, unknown>)[k])}${j < ks.length - 1 ? ',' : ''}`, f.id));
      put('      },', f.id);
    } else put(`      "value": ${lit(f.value)},`, f.id);
    put(`      "lines": [${f.lines[0]}, ${f.lines[1]}],`, f.id);
    put(`      "confidence": ${f.conf.toFixed(2)}${f.person ? ',' : ''}`, f.id);
    if (f.person) put('      "review": "person"', f.id);
    put(`    }${i < fields.length - 1 ? ',' : ''}`, f.id);
  });
  put('  }');
  put('}');
  return { text: lines.join('\n'), owner };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** The fields read from the page, each with its citation, and the structured output behind them. */
export function Fields({
  doc, model, page, fields, docName, lit, sel, confirmed, tab, onTab, onHot, onPick, onConfirm,
}: {
  doc: DocId; model?: ModelId; page: number; fields: ReadField[]; docName: string; lit: string | null; sel: string | null;
  confirmed: Record<string, number>; tab: FieldsTab; onTab: (t: FieldsTab) => void; onHot: (id: string | null) => void; onPick: (id: string) => void;
  onConfirm: (id: string, option: number | null) => void;
}) {
  const { go } = useNav();
  const list = useRef<HTMLDivElement>(null);
  const out = useMemo(() => outputOf(doc, model, page, fields), [doc, model, page, fields]);
  const waiting = fields.filter((f) => f.person && confirmed[f.id] === undefined).length;

  /* a region chosen on the page brings its field into view here */
  useEffect(() => {
    if (!sel) return;
    const box = list.current;
    const el = box?.querySelector<HTMLElement>(`[data-f="${sel}"]`);
    if (box && el) {
      const b = box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) box.scrollTo({ top: box.scrollTop + r.top - b.top - 12, behavior: 'smooth' });
    }
  }, [sel, tab]);

  const delegate = {
    onMouseOver: (e: React.MouseEvent) => onHot((e.target as Element).closest<HTMLElement>('[data-f]')?.dataset.f ?? null),
    onMouseLeave: () => onHot(null),
  };

  return (
    <section className="panel dc9-fields" aria-label={tr('Fields read')}>
      <header className="dc9-fh">
        <h2>
          {tr('Fields read')}
          <span className="sub">
            {fieldsText(fields.length)} · {waiting ? tr('{n} for a person to confirm', { n: waiting }) : tr('none for a person')}
          </span>
        </h2>
        <Tech name="Gemini" state="prepared" />
      </header>
      <div className="dc9-fh-tabs">
        <Seg<FieldsTab>
          value={tab}
          onChange={onTab}
          label={tr('Show')}
          options={[
            { v: 'fields', label: tr('Fields') },
            { v: 'json', label: tr('Structured output') },
          ]}
        />
      </div>

      {tab === 'fields' ? (
        <div className="dc9-flist fit-scroll" ref={list} {...delegate}>
          {fields.map((f) => {
            const done = confirmed[f.id];
            const person = !!f.person && done === undefined;
            return (
              <div key={f.id} className={`dc9-f ${person ? 'is-person' : ''} ${f.person && done !== undefined ? 'is-done' : ''} ${lit === f.id ? 'is-lit' : ''} ${sel === f.id ? 'is-sel' : ''}`} data-f={f.id}>
                <button className="dc9-f-main" aria-pressed={sel === f.id} onClick={() => onPick(f.id)} onFocus={() => onHot(f.id)} onBlur={() => onHot(null)}>
                  <span className="dc9-f-top">
                    <span className="dc9-f-label">{f.label}</span>
                    <span className={`dc9-conf ${f.conf < PERSON_BELOW ? 'is-low' : ''}`} title={tr('Confidence of the reading')}>
                      <span className="dc9-bar" aria-hidden="true">
                        <i style={{ inlineSize: pct(f.conf) }} />
                      </span>
                      <b className="num">{pct(f.conf)}</b>
                    </span>
                  </span>
                  <span className="dc9-f-printed" dir={DOC_READ[doc].dir} lang={DOC_READ[doc].dir === 'rtl' ? 'ar' : 'en'}>
                    {f.printed}
                  </span>
                  <span className="dc9-f-read">
                    <Iso text={f.person && done !== undefined ? f.person.options[done] : f.reading} />
                  </span>
                  <span className="dc9-f-cite">
                    <LocateFixed size={12} aria-hidden="true" />
                    {docName} · {citeText(f.page, f.lines)}
                  </span>
                </button>
                {f.person &&
                  (done === undefined ? (
                    <div className="dc9-person">
                      <p>
                        <UserCheck size={14} aria-hidden="true" />
                        <span>
                          <b>{tr('To a person to confirm')}</b> {f.person.why}
                        </span>
                      </p>
                      <div className="dc9-person-act">
                        {f.person.options.map((o, i) => (
                          <button key={i} className={`btn sm ${i === 0 ? 'gold' : ''}`} onClick={() => onConfirm(f.id, i)}>
                            {i === 0 && <CircleCheck size={13} />}
                            {o}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="dc9-person is-done">
                      <p>
                        <CircleCheck size={14} aria-hidden="true" />
                        <span>{tr('Confirmed by {who} at {t}', { who: OFFICER.name, t: '10:48' })}</span>
                      </p>
                      <button className="dc9-undo" onClick={() => onConfirm(f.id, null)}>
                        {tr('Undo')}
                      </button>
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="dc9-json fit-scroll" ref={list} {...delegate}>
          <div className="dc9-instr">
            <span>{tr('Instruction')}</span>
            <p>{DOC_READ[doc].instruction}</p>
            <small>
              {tr('Response schema')} <code dir="ltr">{DOC_READ[doc].schema}</code>
            </small>
          </div>
          <Code
            text={out.text}
            lang="json"
            label={tr('Structured output')}
            hot={(n) => {
              const o = out.owner[n - 1];
              return !!o && (o === lit || o === sel);
            }}
            lineProps={(n) => (out.owner[n - 1] ? { 'data-f': out.owner[n - 1] } : undefined)}
          />
        </div>
      )}

      {doc === 'bid' && (
        <div className="dc9-bq">
          <div className="dc9-bq-head">
            <Tech name="BigQuery" state="prepared" />
            <span>
              {tr('{rows} written to', { rows: rowsText(BID_ROWS.length) })} <code dir="ltr">procurement.bid_lines</code>
            </span>
          </div>
          <table className="dc9-bq-t" dir="ltr">
            <thead>
              <tr>
                <th>item_code</th>
                <th>quantity</th>
                <th>unit_price_iqd</th>
                <th>source</th>
              </tr>
            </thead>
            <tbody>
              {BID_ROWS.map((r) => (
                <tr key={r.item_code}>
                  <td>{r.item_code}</td>
                  <td className="n">{r.quantity}</td>
                  <td className="n">{r.unit_price_iqd.toLocaleString('en-US')}</td>
                  <td className="n">
                    p{r.source_page} l{r.source_line}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <a className="dc9-link" href={toHash('data', 'tables')} onClick={(e) => follow(e, () => go('data', 'tables'))}>
            {tr('Open the price query in Data')} <ArrowRight size={13} className="flip" />
          </a>
        </div>
      )}

      <footer className="dc9-ff">{tr('Read in advance from the synthetic file; no service is called. Confidence scores are illustrative.')}</footer>
    </section>
  );
}
