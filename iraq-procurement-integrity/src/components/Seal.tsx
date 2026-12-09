import { useId } from 'react';

/**
 * The platform seal: a balance inside a ring of petals.
 * Original artwork for the demonstration; replace with the approved emblem before any official use.
 */
export function Seal({ size = 48, rings = false }: { size?: number; rings?: boolean }) {
  const id = useId();
  const petals = Array.from({ length: 24 }, (_, i) => i * 15);
  return (
    <svg className="seal" width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Mizan seal">
      <defs>
        <radialGradient id={`${id}d`} cx="50%" cy="38%" r="70%">
          <stop offset="0" stopColor="#3463e2" />
          <stop offset="0.55" stopColor="#17337f" />
          <stop offset="1" stopColor="#081230" />
        </radialGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6e0a8" />
          <stop offset="1" stopColor="#c99a45" />
        </linearGradient>
      </defs>
      {rings && (
        <g fill="none" stroke="#d6ad5b">
          <circle cx="60" cy="60" r="59.5" strokeOpacity="0.28" strokeWidth="0.6" />
        </g>
      )}
      <g fill={`url(#${id}g)`}>
        {petals.map((a) => (
          <ellipse key={a} cx="60" cy="9.6" rx="2.5" ry="5.2" transform={`rotate(${a} 60 60)`} opacity={a % 30 === 0 ? 1 : 0.62} />
        ))}
      </g>
      <circle cx="60" cy="60" r="43" fill={`url(#${id}d)`} stroke={`url(#${id}g)`} strokeWidth="1.2" />
      <circle cx="60" cy="60" r="38.5" fill="none" stroke="#f0d595" strokeOpacity="0.3" strokeWidth="0.6" />
      <g fill="none" stroke={`url(#${id}g)`} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M60 41V80M48.5 82h23M35 46.5h50" />
        <path d="M35 46.5 27.5 63M35 46.5 42.5 63M85 46.5 77.500 63M85 46.5 92.500 63" strokeWidth="1.7" />
        <path d="M24.500 63.500a10.500 7 0 0 0 21 0ZM74.500 63.500a10.500 7 0 0 0 21 0Z" fill="#f0d595" fillOpacity="0.2" strokeWidth="2" />
      </g>
      <circle cx="60" cy="38.5" r="3.6" fill={`url(#${id}g)`} />
    </svg>
  );
}

/** A band of rosettes between two rules, after the borders of the Ishtar Gate. */
export function RosetteBand({ className = '' }: { className?: string }) {
  const id = useId();
  const petals = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg className={`rosette-band ${className}`} aria-hidden>
      <defs>
        <pattern id={`${id}p`} width="26" height="16" patternUnits="userSpaceOnUse">
          <path d="M0 .5h26M0 15.5h26" stroke="currentColor" strokeOpacity="0.55" />
          <g transform="translate(13 8)" fill="currentColor">
            {petals.map((a) => (
              <ellipse key={a} cx="0" cy="-2.9" rx="1" ry="1.9" transform={`rotate(${a})`} opacity="0.8" />
            ))}
            <circle r="1" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="16" fill={`url(#${id}p)`} />
    </svg>
  );
}
