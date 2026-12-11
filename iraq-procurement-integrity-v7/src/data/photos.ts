import campus from '../assets/photos/campus.webp';
import civic from '../assets/photos/civic.webp';
import highway from '../assets/photos/highway.webp';
import orbit from '../assets/photos/orbit.webp';
import port from '../assets/photos/port.webp';
import substation from '../assets/photos/substation.webp';

/**
 * The pictures behind page heads and records. Five are illustrations made for this demo and show no
 * real site. `orbit` is rendered from real data: the NASA night-lights image under the real boundary
 * (tools/render-orbit.cjs). Where a picture is shown plainly beside a record it carries an
 * "Illustrative image" caption, and the entrance says the same for all of them.
 */
export type PhotoId = 'campus' | 'civic' | 'highway' | 'orbit' | 'port' | 'substation';

/** `at` is how far down the picture its subject sits (%), for when only a band of it shows */
export const PHOTO: Record<PhotoId, { src: string; at: number; /** a map is never mirrored for right-to-left */ fixed?: boolean }> = {
  campus: { src: campus, at: 76 },
  civic: { src: civic, at: 62 },
  highway: { src: highway, at: 30 },
  orbit: { src: orbit, at: 50, fixed: true },
  port: { src: port, at: 45 },
  substation: { src: substation, at: 60 },
};

/** the picture behind each section's page head, and on its card at the entrance. The overview has no
    page head (the map is the page); its card shows the kind of works its first tender is for. */
export const SECTION_PHOTO = {
  overview: 'orbit',
  spending: 'orbit',
  projects: 'highway',
  tender: 'civic',
  networks: 'port',
  ask: 'campus',
  agents: 'orbit',
  data: 'orbit',
} as const satisfies Record<string, PhotoId>;

/** the kind of works a ministry tenders for; ministries with no picture of their own show the country from orbit */
const BY_MINISTRY: Record<string, PhotoId> = {
  moe: 'substation',
  moh: 'campus',
  moch: 'highway',
  mot: 'port',
  motr: 'port',
  moed: 'civic',
  mohe: 'civic',
  moc: 'highway',
};
export const photoForMinistry = (id: string): PhotoId => BY_MINISTRY[id] ?? 'orbit';

/** a supplier group takes the picture of the ministry it sells to */
const RING_MINISTRY: Record<string, string> = { south: 'moe', pump: 'mowr', imaging: 'moh', milling: 'motr' };
export const photoForRing = (id: string): PhotoId => photoForMinistry(RING_MINISTRY[id] ?? '');
