/**
 * Fixed cinematic backdrop: drifting colour fields plus crisp vector light
 * ribbons that echo the supplied red fibre artwork at any resolution. Purely
 * decorative — glass surfaces above it need colour behind them to read as glass.
 */
function ribbon(i: number, n: number, baseY: number, spread: number, rise: number): string {
  const t = i / (n - 1);
  const y0 = baseY + spread * t;
  const wob = Math.sin(i * 1.7) * 22;
  const c1y = y0 - rise * 0.25 + wob;
  const c2y = y0 - rise * 0.95 - wob * 0.6;
  const y1 = y0 - rise + Math.cos(i * 0.9) * 26;
  return `M -120 ${y0.toFixed(1)} C 420 ${c1y.toFixed(1)}, 980 ${c2y.toFixed(1)}, 1740 ${y1.toFixed(1)}`;
}

export function Atmosphere({ intense = false }: { intense?: boolean }) {
  const top = Array.from({ length: 11 }, (_, i) => ribbon(i, 11, 150, 150, 260));
  const low = Array.from({ length: 9 }, (_, i) => ribbon(i, 9, 880, 170, 300));
  return (
    <div className="atmo" aria-hidden>
      <div className="atmo-orb a" />
      <div className="atmo-orb b" />
      <div className="atmo-orb c" />
      <div className="atmo-orb d" />
      <svg className="atmo-ribbons" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id="rb-a" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#f01849" stopOpacity="0" />
            <stop offset="0.35" stopColor="#f01849" stopOpacity="0.55" />
            <stop offset="0.7" stopColor="#ff5c85" stopOpacity="0.85" />
            <stop offset="1" stopColor="#ff2e6e" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="rb-b" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8a1035" stopOpacity="0" />
            <stop offset="0.5" stopColor="#d4144a" stopOpacity="0.5" />
            <stop offset="1" stopColor="#a87af9" stopOpacity="0.22" />
          </linearGradient>
          <filter id="rb-blur" x="-10%" y="-40%" width="120%" height="180%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>
        <g className="sway" opacity={intense ? 0.75 : 0.42}>
          <g filter="url(#rb-blur)" opacity="0.7">
            {top.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="url(#rb-a)" strokeWidth={i % 3 === 0 ? 5 : 2.5} />
            ))}
          </g>
          {top.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="url(#rb-a)"
              strokeWidth={i % 4 === 0 ? 1.3 : 0.6}
              opacity={0.35 + ((i * 37) % 50) / 100}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
        <g className="sway two" opacity={intense ? 0.6 : 0.34}>
          <g filter="url(#rb-blur)" opacity="0.6">
            {low.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="url(#rb-b)" strokeWidth={i % 2 === 0 ? 5 : 2} />
            ))}
          </g>
          {low.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="url(#rb-b)"
              strokeWidth={i % 3 === 0 ? 1.2 : 0.6}
              opacity={0.4 + ((i * 29) % 45) / 100}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      </svg>
      <div className="atmo-noise" />
      <div className="atmo-vignette" />
    </div>
  );
}
