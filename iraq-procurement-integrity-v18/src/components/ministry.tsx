import emblem from '../assets/logos/emblem.png';
import { tr } from '../lib/i18n';

/* every mark in assets/logos named after a ministry id is picked up; add a file to add a logo */
const files = import.meta.glob('../assets/logos/mo*.png', { eager: true, import: 'default' }) as Record<string, string>;
const LOGO: Record<string, string> = Object.fromEntries(Object.entries(files).map(([p, url]) => [p.split('/').pop()!.replace('.png', ''), url]));
export const hasLogo = (id: string) => id in LOGO;

/** A ministry's own mark on an ivory plate. A ministry with no mark on file shows the state emblem. */
export function MinistryLogo({ id, size = 30 }: { id: string; size?: number }) {
  const src = LOGO[id];
  return (
    <span className={`m-logo ${src ? '' : 'state'}`} style={{ width: size, height: size }} aria-hidden>
      <img src={src ?? emblem} alt="" draggable={false} />
    </span>
  );
}

/** The emblem of the Republic of Iraq. */
export function Emblem({ size = 36 }: { size?: number }) {
  return <img className="emblem" src={emblem} alt={tr('Emblem of the Republic of Iraq')} style={{ height: size, width: 'auto' }} draggable={false} />;
}
