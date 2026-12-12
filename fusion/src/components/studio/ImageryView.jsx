import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { STUDIO_TEXT as TX } from '../../data/studio';
import { Cite } from '../ui';
import { Icon } from '../icons';

/** The photograph under investigation, drawn as a scene; the circulating copy is cropped and recompressed. */
function Scene({ cropped = false }) {
  return (
    <svg
      viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
      style={cropped ? { transform: 'scale(1.32) translate(-5%, 4%)', filter: 'saturate(0.78) contrast(0.92) blur(0.35px)' } : undefined}
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#39465a" /><stop offset="0.55" stopColor="#a8765a" /><stop offset="0.8" stopColor="#e2a868" /><stop offset="1" stopColor="#f3cf8e" />
        </linearGradient>
        <radialGradient id="glow" cx="0.5" cy="1" r="0.7">
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.95" /><stop offset="0.5" stopColor="#e2651d" stopOpacity="0.45" /><stop offset="1" stopColor="#e2651d" stopOpacity="0" />
        </radialGradient>
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2" /></filter>
      </defs>
      <rect width="320" height="200" fill="url(#sky)" />
      <ellipse cx="150" cy="150" rx="70" ry="38" fill="url(#glow)" />
      <g filter="url(#soft)" fill="#1d2129">
        <ellipse cx="152" cy="118" rx="26" ry="30" opacity="0.92" />
        <ellipse cx="172" cy="84" rx="36" ry="30" opacity="0.88" />
        <ellipse cx="206" cy="54" rx="48" ry="30" opacity="0.8" />
        <ellipse cx="258" cy="34" rx="58" ry="26" opacity="0.66" />
        <ellipse cx="310" cy="24" rx="50" ry="20" opacity="0.5" />
      </g>
      <rect y="150" width="320" height="50" fill="#15181d" />
      <g fill="#15181d">
        <rect x="34" y="128" width="20" height="24" /><rect x="58" y="136" width="34" height="16" />
        <rect x="98" y="118" width="5" height="34" /><rect x="108" y="124" width="5" height="28" />
        <rect x="222" y="134" width="40" height="18" /><rect x="268" y="126" width="6" height="26" />
        <rect x="282" y="138" width="26" height="14" />
      </g>
      <rect x="136" y="142" width="34" height="9" fill="#ff9a3c" opacity="0.9" />
    </svg>
  );
}

function ImageCard({ side, cropped, onEvidence, hot }) {
  const { t } = useApp();
  const label = `${t(TX.citesEvidence)} ${side.cite}`;
  return (
    <figure className={`img-card ${hot === side.cite ? 'hot' : ''}`}>
      <button type="button" className="img-scene" onClick={() => onEvidence(side.cite)} title={label} aria-label={`${t(side.title)} · ${label}`}>
        <Scene cropped={cropped} />
      </button>
      <figcaption className="img-meta">
        <div className="flex items-center justify-between gap-2">
          <span className="text-13 font-extrabold text-ink">{t(side.title)}</span>
          <Cite n={side.cite} hot={hot === side.cite} onClick={() => onEvidence(side.cite)} title={label} />
        </div>
        <div className="text-12 text-ink-dim mt-1.5">{t(side.k)}</div>
        <div className="text-18 font-extrabold text-ink num leading-tight">{t(side.v)}</div>
        <div className="text-12 text-ink-dim mt-0.5">{t(side.s)}</div>
      </figcaption>
    </figure>
  );
}

function MatchView({ im, onEvidence, hot }) {
  const { t } = useApp();
  return (
    <div className="view-fill">
      <div className="view-main match-cards grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-stretch">
        <ImageCard side={im.left} cropped onEvidence={onEvidence} hot={hot} />
        <div className="hidden sm:grid place-items-center self-center w-9 h-9 rounded-full bg-white border border-black/10 shadow-sm text-lapis" aria-hidden="true">
          <span className="text-15 font-extrabold">=</span>
        </div>
        <ImageCard side={im.right} onEvidence={onEvidence} hot={hot} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {im.facts.map((f, i) => (
          <div key={i} className="q-tile !py-2.5">
            <div className="text-12 font-bold text-ink-dim">{t(f.k)}</div>
            <div className="text-14 font-extrabold text-ink mt-0.5">{t(f.v)}</div>
          </div>
        ))}
      </div>
      <p className="canvas-note">{t(im.note)}</p>
    </div>
  );
}

function CompareView({ im, onEvidence, hot }) {
  const { t } = useApp();
  const cite = (n) => <Cite n={n} hot={hot === n} onClick={() => onEvidence(n)} title={`${t(TX.citesEvidence)} ${n}`} />;
  const [split, setSplit] = useState(50);
  return (
    <div className="view-fill">
      <div className="cmp view-main" dir="ltr">
        <img src={`${import.meta.env.BASE_URL}${im.after.src.slice(1)}`} alt={t(im.after.alt)} draggable="false" />
        <div className="cmp-top" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          <img src={`${import.meta.env.BASE_URL}${im.before.src.slice(1)}`} alt={t(im.before.alt)} draggable="false" />
        </div>
        <span className="cmp-tag num" style={{ left: 10 }}>{t(im.before.date)}</span>
        <span className="cmp-tag num" style={{ right: 10 }}>{t(im.after.date)}</span>
        <input
          type="range" min="0" max="100" step="1" value={split} className="cmp-range"
          onChange={(e) => setSplit(Number(e.target.value))} aria-label={t(im.drag)}
        />
        <div className="cmp-handle" style={{ left: `${split}%` }} />
      </div>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="legend-row">
          {im.legend.map((l, i) => (
            <span key={i}><i style={{ background: l.c }} />{t(l.label)}</span>
          ))}
        </div>
        <span className="text-12 text-ink-dim inline-flex items-center gap-1.5">
          <Icon name="scope" size={13} /> {t(im.credit)} {cite(im.before.cite)}{cite(im.after.cite)}
        </span>
      </div>
      <p className="canvas-note">{t(im.note)}</p>
    </div>
  );
}

export default function ImageryView({ c, onEvidence, hot }) {
  const View = c.imagery.kind === 'match' ? MatchView : CompareView;
  return <View im={c.imagery} onEvidence={onEvidence} hot={hot} />;
}
