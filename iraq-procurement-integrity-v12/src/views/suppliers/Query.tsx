import { Fragment, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Tech } from '../../components/tech';
import { GRAPH_QUERIES } from '../../data/network';
import { GCP } from '../../data/imaging';
import { AR, tr } from '../../lib/i18n';

/** GQL, lightly coloured: keywords, node and edge labels, quoted values. */
const TOKEN = /(`[^`]*`)|('[^']*')|(:[A-Z_|]+)|\b(GRAPH|MATCH|WHERE|AND|RETURN|AS|OPTIONAL)\b/g;
function Code({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => {
        const parts: ReactNode[] = [];
        let last = 0;
        line.replace(TOKEN, (m, tick, str, label, kw, at: number) => {
          if (at > last) parts.push(<Fragment key={`t${at}`}>{line.slice(last, at)}</Fragment>);
          parts.push(
            <span key={`m${at}`} className={tick ? 'q-name' : str ? 'q-str' : label ? 'q-label' : kw ? 'q-kw' : ''}>
              {m}
            </span>,
          );
          last = at + m.length;
          return m;
        });
        if (last < line.length) parts.push(<Fragment key="end">{line.slice(last)}</Fragment>);
        return (
          <span className="q-line" key={i}>
            {parts.length ? parts : ' '}
          </span>
        );
      })}
    </>
  );
}

/** The first lines of a group's query, for the inspector. */
/** V11: the query buttons are off; the queries show in Gemini's agent reasoning */
export function QueryLines(_p: { ringId: string; lines?: number }) {
  return null;
}

export function QueryLinesFull({ ringId, lines = 2 }: { ringId: string; lines?: number }) {
  const q = GRAPH_QUERIES[ringId];
  if (!q) return null;
  return (
    <pre className="sp9-code is-mini" dir="ltr" aria-hidden="true">
      <Code text={q.gql.split('\n').slice(1, 1 + lines).join('\n')} />
    </pre>
  );
}

/**
 * The query behind the group, docked under the canvas: the GQL on one side and the rows it returns on the other. The
 * result was prepared in advance from the synthetic data; nothing runs when the panel opens.
 */
export function QueryPanel({ ringId, onClose }: { ringId: string; onClose: () => void }) {
  const q = GRAPH_QUERIES[ringId];
  if (!q) return null;
  const n = q.rows.length;
  return (
    <section className="sp9-query" aria-label={tr('Graph query')}>
      <header>
        <Tech name="BigQuery Graph" state="prepared" />
        <h2>{q.title}</h2>
        <button className="sp9-x" onClick={onClose} aria-label={tr('Close the query')}>
          <X size={16} />
        </button>
      </header>
      <div className="sp9-query-body">
        <pre className="sp9-code" dir="ltr" tabIndex={0} aria-label={tr('GQL query')}>
          <Code text={q.gql} />
        </pre>
        <div className="sp9-result" role="region" tabIndex={0} aria-label={tr('Query results')}>
          <table>
            <caption>
              {AR ? (n === 1 ? 'صف واحد' : n === 2 ? 'صفّان' : `${n} صفوف`) : `${n} ${n === 1 ? 'row' : 'rows'}`}
            </caption>
            <thead>
              <tr>
                {q.cols.map((c) => (
                  <th key={c} dir="ltr">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>
                      <bdi>{v}</bdi>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="sp9-q-note">
            {tr('Computed in advance from the synthetic data. Project {p}, region {r}.', { p: GCP.project, r: `${GCP.region} (${GCP.regionName})` })}
          </p>
        </div>
      </div>
    </section>
  );
}
