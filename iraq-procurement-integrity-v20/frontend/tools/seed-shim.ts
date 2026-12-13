// Stand-ins for the browser, so the data modules can be read by a build script.
const lang = process.env.SEED_LANG === 'ar' ? 'ar' : 'en';
const g = globalThis as unknown as Record<string, unknown>;
g.document = { documentElement: {} };
g.window = { location: { search: `?lang=${lang}`, href: `http://localhost/?lang=${lang}`, hash: '' }, localStorage: { getItem: () => null, setItem: () => undefined }, addEventListener: () => undefined };
export {};
