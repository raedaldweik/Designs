/**
 * The platform seal: a balance inside a ring, drawn as a single gold line.
 * Original artwork for the demonstration; replace with the approved emblem before any official use.
 */
export function Seal({ size = 48, rings = false }: { size?: number; rings?: boolean }) {
  const ticks = Array.from({ length: 60 }, (_, i) => i * 6);
  return (
    <svg className="seal" width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Mizan seal">
      {rings && <circle cx="60" cy="60" r="59.5" fill="none" stroke="#c9a45c" strokeOpacity="0.3" strokeWidth="0.5" />}
      <circle cx="60" cy="60" r="53" fill="#0d0d0e" stroke="#c9a45c" strokeWidth="1.4" />
      <g stroke="#ead7a4">
        {ticks.map((a) => (
          <path key={a} d="M60 11.500V14" strokeWidth={a % 30 === 0 ? 1.4 : 0.7} strokeOpacity={a % 30 === 0 ? 0.9 : 0.45} transform={`rotate(${a} 60 60)`} />
        ))}
      </g>
      <circle cx="60" cy="60" r="41" fill="none" stroke="#c9a45c" strokeOpacity="0.4" strokeWidth="0.7" />
      <g fill="none" stroke="#ead7a4" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M60 39V79M49 81h22M36 46h48" />
        <path d="M36 46 29 62M36 46 43 62M84 46 77 62M84 46 91 62" strokeWidth="1.6" />
        <path d="M26.500 62.500a9.500 6.500 0 0 0 19 0ZM74.500 62.500a9.500 6.500 0 0 0 19 0Z" strokeWidth="1.9" />
      </g>
      <circle cx="60" cy="38" r="3.200" fill="#ead7a4" />
    </svg>
  );
}

/** The one ornament: a hairline rule that opens in gold and fades out. */
export function RosetteBand({ className = '' }: { className?: string }) {
  return <span className={`rule-mark ${className}`} aria-hidden />;
}
