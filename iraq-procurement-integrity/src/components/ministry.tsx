import { Building2, Droplets, Factory, Fuel, GraduationCap, HeartPulse, RadioTower, School, Ship, ShoppingBasket, Sprout, Zap } from 'lucide-react';

const ICON: Record<string, typeof Zap> = {
  moe: Zap, moh: HeartPulse, mot: Ship, moch: Building2, motr: ShoppingBasket, moo: Fuel, mowr: Droplets, moc: RadioTower, moed: School,
  moim: Factory, moa: Sprout, mohe: GraduationCap,
};
/** A sector glyph for each ministry. Stands in for an emblem; replace with approved marks if they are supplied. */
export function MinistryGlyph({ id, size = 30 }: { id: string; size?: number }) {
  const I = ICON[id] ?? Building2;
  return (
    <span className="m-glyph" style={{ width: size, height: size }} aria-hidden>
      <I size={Math.round(size * 0.5)} strokeWidth={1.8} />
    </span>
  );
}
