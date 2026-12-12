import { Fragment, type ReactNode } from 'react';

/**
 * Code as the console shows it: SQL and JSON with line numbers and quiet colour. Code reads left to right in both
 * languages, so the block is always ltr.
 */

const SQL_KW = new Set(
  'WITH AS SELECT FROM WHERE AND OR NOT IN IS NULL GROUP BY ORDER DESC ASC JOIN LEFT INNER USING ON LIMIT CREATE ROW ACCESS POLICY GRANT TO FILTER DISTINCT CASE WHEN THEN ELSE END OPTIONS TABLE VIEW PARTITION CLUSTER'.split(' '),
);
const SQL_FN = new Set('APPROX_QUANTILES OFFSET COUNT ROUND SUM AVG MIN MAX SAFE_DIVIDE SESSION_USER DATE'.split(' '));

type Tok = { t: string; c?: 'kw' | 'fn' | 'str' | 'num' | 'id' | 'com' | 'key' | 'pun' | 'lit' };

function sqlLine(line: string): Tok[] {
  const out: Tok[] = [];
  const re = /(--.*$)|('(?:[^']|'')*')|(`[^`]*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[1]) out.push({ t: m[1], c: 'com' });
    else if (m[2]) out.push({ t: m[2], c: 'str' });
    else if (m[3]) out.push({ t: m[3], c: 'id' });
    else if (m[4]) out.push({ t: m[4], c: 'num' });
    else if (m[5]) {
      const u = m[5].toUpperCase();
      out.push({ t: m[5], c: SQL_KW.has(u) && m[5] === u ? 'kw' : SQL_FN.has(u) && m[5] === u ? 'fn' : undefined });
    } else out.push({ t: m[0] });
  }
  return out;
}

function jsonLine(line: string): Tok[] {
  const out: Tok[] = [];
  const re = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\b\d+(?:\.\d+)?\b)|\b(true|false|null)\b|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[1]) {
      out.push({ t: m[1], c: m[2] ? 'key' : 'str' });
      if (m[2]) out.push({ t: m[2], c: 'pun' });
    } else if (m[3]) out.push({ t: m[3], c: 'num' });
    else if (m[4]) out.push({ t: m[4], c: 'lit' });
    else out.push({ t: m[0], c: /[{}[\],]/.test(m[0]) ? 'pun' : undefined });
  }
  return out;
}

/** Highlighted code with a line gutter. `hot` lines are marked; `lineProps` lets a caller make lines interactive. */
export function Code({
  text, lang, className = '', hot, label, lineProps,
}: {
  text: string; lang: 'sql' | 'json'; className?: string; hot?: (n: number) => boolean; label?: string;
  lineProps?: (n: number) => Record<string, unknown> | undefined;
}) {
  const lines = text.split('\n');
  const tok = lang === 'sql' ? sqlLine : jsonLine;
  return (
    <pre className={`dt9-code is-${lang} ${className}`} dir="ltr" aria-label={label} tabIndex={0}>
      <code>
        {lines.map((l, i) => (
          <span key={i} className={`dt9-cl ${hot?.(i + 1) ? 'is-hot' : ''}`} {...(lineProps?.(i + 1) ?? {})}>
            <span className="dt9-cn" aria-hidden="true">
              {i + 1}
            </span>
            <span className="dt9-ct">
              {tok(l).map((t, k) => (t.c ? <span key={k} className={`k-${t.c}`}>{t.t}</span> : <Fragment key={k}>{t.t}</Fragment>))}
              {l === '' ? ' ' : null}
            </span>
            {'\n'}
          </span>
        ))}
      </code>
    </pre>
  );
}

/**
 * Identifiers and masked numbers inside Arabic text keep their own left-to-right order: "2015-B-04417" would
 * otherwise read "B-04417-2015", and "••• 3318" would turn round.
 */
const LTR_BITS = /(\d{4}-[A-Z]-\d{5}|•+ ?\d+|\+964 [\d• ]+\d)/;
export function Iso({ text }: { text: string }) {
  return (
    <>
      {text.split(LTR_BITS).map((p, i) =>
        i % 2 ? (
          <bdi key={i} dir="ltr">
            {p}
          </bdi>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** A small inline identifier: `procurement.bid_lines` */
export function Ident({ children }: { children: ReactNode }) {
  return (
    <code className="dt9-ident" dir="ltr">
      {children}
    </code>
  );
}
