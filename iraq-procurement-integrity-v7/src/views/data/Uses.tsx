import { useState } from 'react';
import { MessagesSquare, Satellite, ScanText, TrendingUp, Combine, Plus } from 'lucide-react';
import { CAP_IDS, CAP_LABEL, CAP_TODAY, USES, type CapId, type UseId } from '../../data/foundation';
import { tr } from '../../lib/i18n';

const CAP_ICON: Record<CapId, typeof Satellite> = { imagery: Satellite, reading: ScanText, matching: Combine, forecast: TrendingUp, questions: MessagesSquare };

/** A small drawing of each use. Decorative: the card's text says what it does. */
function Vignette({ id }: { id: UseId }) {
  if (id === 'customs')
    return (
      <svg viewBox="0 0 240 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path className="ln" d="M28 78 V14 H118 M28 14 L46 2 M96 14 V30" />
        {[0, 1, 2].map((r) =>
          [0, 1, 2, 3, 4, 5].map((c) => (
            <rect key={`${r}-${c}`} className={(r * 6 + c) % 7 === 2 ? 'hi' : 'box'} x={64 + c * 28} y={78 - (r + 1) * 14} width={25} height={12} rx={1.5} />
          )),
        )}
        <rect className="hi" x={88} y={30} width={25} height={12} rx={1.5} />
      </svg>
    );
  if (id === 'medicine') {
    const hist = [44, 40, 46, 42, 38, 41, 36, 39, 35];
    const pts = hist.map((v, i) => `${14 + i * 17},${v}`).join(' ');
    return (
      <svg viewBox="0 0 240 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path className="band" d="M150 35 L226 22 L226 52 L150 37 Z" />
        <line className="grid" x1="8" x2="232" y1="62" y2="62" />
        <polyline className="ln2" points={pts} />
        <polyline className="dash" points="150,35 168,32 186,30 204,27 226,25" />
      </svg>
    );
  }
  if (id === 'agriculture')
    return (
      <svg viewBox="0 0 240 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect className="soil" x="0" y="0" width="240" height="84" />
        {[0, 1, 2, 3].map((c) => (
          <line key={c} className="grid" x1={c * 62 + 30} x2={c * 62 + 30} y1="0" y2="84" />
        ))}
        {[
          [22, 26, 17, 'crop'],
          [62, 58, 19, 'crop2'],
          [108, 24, 16, 'crop'],
          [150, 56, 20, 'bare'],
          [196, 26, 17, 'crop2'],
          [226, 66, 14, 'crop'],
        ].map(([x, y, r, k], i) => (
          <g key={i}>
            <circle className={k as string} cx={x as number} cy={y as number} r={r as number} />
            <line className="arm" x1={x as number} y1={y as number} x2={(x as number) + (r as number) * 0.7} y2={(y as number) - (r as number) * 0.7} />
          </g>
        ))}
      </svg>
    );
  return (
    <svg viewBox="0 0 240 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path className="ln" d="M20 70 C 60 50, 90 76, 130 52 S 200 34, 230 44" />
      {[
        [46, 22],
        [104, 30],
        [120, 14],
        [176, 18],
        [192, 30],
      ].map(([x, y], i) => (
        <g key={i} className={i >= 3 ? 'hi' : ''}>
          <rect className="bub" x={x - 15} y={y - 10} width={30} height={18} rx={5} />
          <path className="bub" d={`M${x - 4} ${y + 8} l -4 6 l 9 -6`} />
          <line className="txt" x1={x - 9} x2={x + 9} y1={y - 3} y2={y - 3} />
          <line className="txt" x1={x - 9} x2={x + 3} y1={y + 2} y2={y + 2} />
        </g>
      ))}
    </svg>
  );
}

export function Uses() {
  const [cap, setCap] = useState<CapId | null>(null);
  const [pinned, setPinned] = useState<CapId | null>(null);
  const [use, setUse] = useState<UseId | null>(null);
  const on = cap ?? pinned;
  const useCaps = use ? USES.find((u) => u.id === use)!.caps : null;
  return (
    <div className={`dt-usesview fit-grow ${on || use ? 'is-lit' : ''}`}>
      <ul className="dt-ucards" aria-label={tr('Other government uses')}>
        {USES.map((u) => {
          const lit = on ? u.caps.includes(on) : use === u.id;
          return (
            <li
              key={u.id}
              className={`panel dt-ucard ${lit ? 'on' : ''}`}
              tabIndex={0}
              onMouseEnter={() => setUse(u.id)}
              onMouseLeave={() => setUse(null)}
              onFocus={() => setUse(u.id)}
              onBlur={() => setUse(null)}
            >
              <div className={`dt-vig v-${u.id}`}>
                <Vignette id={u.id} />
                <span className="dt-vig-cap">{u.id === 'agriculture' ? tr('Illustrative imagery') : tr('Illustrative')}</span>
              </div>
              <h2 className="dt-ucard-h">{u.title}</h2>
              <p>{u.text}</p>
              <div className="dt-uadds">
                <Plus size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {tr('Would add')}: {u.adds}
                </span>
              </div>
              <figure className="dt-uask">
                <figcaption>{tr('A question it could answer')}</figcaption>
                <blockquote>
                  <MessagesSquare size={13} strokeWidth={1.9} aria-hidden="true" />
                  <span>{u.ask}</span>
                </blockquote>
              </figure>
              <div className="dt-ureuse">
                <span className="dt-ureuse-h">{tr('Reuses')}</span>
                <ul>
                  {u.caps.map((c) => {
                    const I = CAP_ICON[c];
                    return (
                      <li key={c} className={on === c ? 'on' : ''}>
                        <I size={11} strokeWidth={2.2} aria-hidden="true" />
                        {CAP_LABEL[c]}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>

      <section className="panel dt-found" aria-labelledby="dt-found-h">
        <header className="ph">
          <h2 id="dt-found-h">
            {tr('The shared foundation')}
            <span className="sub">{tr('All five work today for public spending. Select one to see which examples reuse it.')}</span>
          </h2>
        </header>
        <ul className="dt-caps">
          {CAP_IDS.map((c) => {
            const I = CAP_ICON[c];
            const n = USES.filter((u) => u.caps.includes(c)).length;
            const lit = on === c || (useCaps?.includes(c) ?? false);
            return (
              <li key={c}>
                <button
                  className={`dt-cap-tile ${lit ? 'on' : ''}`}
                  aria-pressed={pinned === c}
                  onClick={() => setPinned((p) => (p === c ? null : c))}
                  onMouseEnter={() => setCap(c)}
                  onMouseLeave={() => setCap(null)}
                  onFocus={() => setCap(c)}
                  onBlur={() => setCap(null)}
                >
                  <span className="dt-cap-ic" aria-hidden="true">
                    <I size={16} strokeWidth={1.9} />
                  </span>
                  <span className="dt-cap-main">
                    <span className="dt-cap-top">
                      <b>{CAP_LABEL[c]}</b>
                      <span className="dt-cap-n" title={tr('Reused by {a} of {b}', { a: n, b: USES.length })}>
                        {USES.map((u, i) => (
                          <i key={u.id} className={i < n ? 'on' : ''} />
                        ))}
                        <span className="vh">{tr('Reused by {a} of {b}', { a: n, b: USES.length })}</span>
                      </span>
                    </span>
                    <small>{CAP_TODAY[c]}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
