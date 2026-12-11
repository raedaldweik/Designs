/** Small seeded PRNG (mulberry32) so synthetic data is identical on every load. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth-ish random walk series, useful for sparklines. */
export function walk(seed: number, n: number, start: number, drift: number, vol: number, min = 0): number[] {
  const r = rng(seed);
  const out: number[] = [];
  let v = start;
  for (let i = 0; i < n; i++) {
    v = Math.max(min, v + drift + (r() - 0.5) * 2 * vol);
    out.push(v);
  }
  return out;
}
