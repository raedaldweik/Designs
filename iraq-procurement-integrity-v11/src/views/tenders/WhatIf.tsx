import { useId, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Money, Seg } from '../../components/ui';
import { T1162 } from '../../data/imaging';
import { TENDERS } from '../../data/tenders';
import { fmtInt, iqd } from '../../lib/format';
import { tr } from '../../lib/i18n';

type Scope = 'one' | 'sign' | 'all';

/**
 * What if prices were held to comparable contracts? Pick the tenders and how far above the comparable median a price
 * may go; the page shows what would be paid and the difference. Every figure follows from the worklist's own price
 * index (100 is the median of comparable purchases), so T-1162 at 0% gives the IQD 19.0 bn shown elsewhere.
 */
export function WhatIf() {
  const [scope, setScope] = useState<Scope>('one');
  const [allow, setAllow] = useState(10);
  const sid = useId();

  const m = useMemo(() => {
    const pick =
      scope === 'one'
        ? TENDERS.filter((t) => t.id === T1162.id)
        : TENDERS.filter((t) => t.price > 100 && (scope === 'all' || t.preSignature));
    const now = scope === 'one' ? T1162.bid : pick.reduce((s, t) => s + t.value, 0);
    const comp = scope === 'one' ? T1162.comparable : pick.reduce((s, t) => s + (t.value * 100) / t.price, 0);
    const capped =
      scope === 'one'
        ? Math.min(T1162.bid, T1162.comparable * (1 + allow / 100))
        : pick.reduce((s, t) => s + Math.min(t.value, ((t.value * 100) / t.price) * (1 + allow / 100)), 0);
    const hit = scope === 'one' ? (capped < now ? 1 : 0) : pick.filter((t) => t.price > 100 + allow).length;
    return { n: pick.length, now, comp, capped, saved: now - capped, hit };
  }, [scope, allow]);

  const max = m.now * 1.04;
  const w = (v: number) => `${(v / max) * 100}%`;
  const share = m.now ? m.saved / m.now : 0;

  return (
    <div className="panel wi" aria-labelledby={`${sid}-t`}>
      <header className="wi-head">
        <span className="wi-ico" aria-hidden="true">
          <SlidersHorizontal size={15} />
        </span>
        <h2 id={`${sid}-t`}>{tr('What if prices were held to comparable contracts?')}</h2>
        <Seg
          value={scope}
          onChange={setScope}
          label={tr('Tenders in the simulation')}
          options={[
            { v: 'one', label: 'T-1162' },
            { v: 'sign', label: tr('Before signature') },
            { v: 'all', label: tr('Whole worklist') },
          ]}
        />
      </header>

      <div className="wi-body">
        <div className="wi-left">
          <p className="wi-k">{tr('Would not be paid')}</p>
          <p className="wi-big num" aria-live="polite">
            <Money bn={m.saved} />
          </p>
          <p className="wi-sub">
            {m.saved > 0 ? `−${Math.round(share * 100)}%` : '0%'} ·{' '}
            {scope === 'one' ? tr('MRI and CT, six hospitals') : tr('{h} of {n} tenders repriced', { h: fmtInt(m.hit), n: fmtInt(m.n) })}
          </p>

          <label className="wi-slider" htmlFor={`${sid}-r`}>
            <span>{tr('Allowed above the comparable price')}</span>
            <b className="num">+{allow}%</b>
          </label>
          <input
            id={`${sid}-r`}
            className="wi-range"
            type="range"
            min={0}
            max={40}
            step={5}
            value={allow}
            onChange={(e) => setAllow(+e.target.value)}
            style={{ ['--v' as string]: `${(allow / 40) * 100}%` }}
            aria-valuetext={`+${allow}%`}
          />
          <p className="wi-scale" aria-hidden="true">
            <span>0%</span>
            <span>+20%</span>
            <span>+40%</span>
          </p>
        </div>

        <div className="wi-chart" role="img" aria-label={tr('{a} now, {b} with the limit; comparable contracts {c}', { a: iqd(m.now), b: iqd(m.capped), c: iqd(m.comp) })}>
          <span className="wi-l" style={{ gridRow: 1 }}>{scope === 'one' ? tr('Recommended bid') : tr('Value now')}</span>
          <div className="wi-track" style={{ gridRow: 1 }} title={iqd(m.now)}>
            <i className="wi-bar is-now" style={{ width: w(m.now) }} />
          </div>
          <b className="wi-v num" style={{ gridRow: 1 }}>{iqd(m.now)}</b>
          <span className="wi-l" style={{ gridRow: 2 }}>{tr('With the limit')}</span>
          <div className="wi-track" style={{ gridRow: 2 }} title={iqd(m.capped)}>
            <i className="wi-bar is-cap" style={{ width: w(m.capped) }} />
            <i className="wi-bar is-gap" style={{ insetInlineStart: w(m.capped), width: w(m.saved) }} />
          </div>
          <b className="wi-v num" style={{ gridRow: 2 }}>{iqd(m.capped)}</b>
          <div className="wi-over" aria-hidden="true">
            <span className="wi-mark is-comp" style={{ insetInlineStart: w(m.comp) }}>
              <em>{tr('Comparable')}</em>
              <b className="num">{iqd(m.comp)}</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
