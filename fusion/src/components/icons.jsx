// One small stroke-icon set. All icons are 24×24, stroke = currentColor.
const PATHS = {
  // disciplines
  doc: 'M6 4h9l3 3v13H6zM9 10.5h6M9 14h6M9 17.5h3.5',
  scope: 'M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3',
  bars: 'M5 20v-8M12 20V4M19 20v-5',
  // verdicts
  clock: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 8v4.2l2.6 1.8',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  wave: 'M5 9.5c2.4-2.4 4.6 2.4 7 0s4.6-2.4 7 0M5 15c2.4-2.4 4.6 2.4 7 0s4.6-2.4 7 0',
  cross: 'M7 7l10 10M17 7L7 17',
  minus: 'M6 12h12',
  // actions
  arrow: 'M5 12h14M13 6l6 6-6 6',
  close: 'M6 6l12 12M18 6L6 18',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  collapse: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  send: 'M4 12l16-7-6 16-2.5-6.5z',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  plus: 'M12 5v14M5 12h14',
  layers: 'M12 4l8 4.5-8 4.5-8-4.5zM4 13l8 4.5 8-4.5',
  target: 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
  image: 'M4 6h16v12H4zM4 15l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9.5h.01',
  graph: 'M6 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM18 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM12 15a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM7.7 9.3l3.2 6M16.8 8.6l-3.6 6.6M8 7.8l8-.6',
  timeline: 'M4 12h16M7 9v6M12 7v10M17 9v6',
  shield: 'M12 3.5l7 2.5v5.5c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6z',
  globe: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM4 12h16M12 4c2.5 2.6 2.5 13.4 0 16M12 4c-2.5 2.6-2.5 13.4 0 16',
  file: 'M7 3.5h7l4 4V20.5H7zM14 3.5v4h4',
  undo: 'M8 8H4V4M4 8a8 8 0 1 1-1 6',
  chevron: 'M6 9l6 6 6-6',
  pin: 'M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21zM12 8.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
  user: 'M12 4.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5',
};

export function Icon({ name, size = 16, stroke = 2, className, style }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
      className={className} style={style} aria-hidden="true" focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The four-point spark used for Gemini (a generic mark, not a logo asset). */
export function Spark({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z" />
    </svg>
  );
}

export const iconPath = (name) => PATHS[name];
