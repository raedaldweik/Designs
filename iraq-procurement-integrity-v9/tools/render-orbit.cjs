// Renders src/assets/photos/orbit.webp from the entrance artwork: the NASA night-lights image under the
// real boundary of Iraq, tilted, with no beams and no interface. Nothing in it is drawn by hand.
// Needs the dev server (npm run dev -- --port 4351) and Playwright, which is not a project dependency.
//   node tools/render-orbit.cjs orbit.png 1.32 50 64
// then resize the 2x PNG to 1672 x 941 and save it as WebP.
const { chromium } = require('playwright');
(async () => {
  const [out = 'orbit.png', scale = '1.0', top = '44', left = '70'] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1672, height: 941 }, deviceScaleFactor: 2 });
  await p.goto('http://localhost:4351/?lang=en#');
  await p.waitForTimeout(2500);
  await p.addStyleTag({ content: `
    *,*::before,*::after{animation:none!important;transition:none!important}
    .l-top,.l-hero,.l-index,.l-foot,.beam{display:none!important}
    .landing{padding:0!important;height:941px;min-height:0!important}
    .l-plane{left:${left}%!important;top:${top}%!important;--map-scale:${scale}}
    .l-plane .iraq .night{filter:brightness(1.45) contrast(1.1) saturate(1.08)!important}
    .l-shade{background:
      linear-gradient(90deg, rgb(var(--deep) / 0.9) 0%, rgb(var(--deep) / 0.62) 22%, rgb(var(--deep) / 0.12) 48%, transparent 62%),
      linear-gradient(180deg, rgb(var(--deep)) 0%, rgb(var(--deep) / 0.5) 12%, transparent 30%),
      linear-gradient(0deg, rgb(var(--deep) / 0.85) 0%, rgb(var(--deep) / 0.3) 16%, transparent 32%)!important}
  ` });
  await p.waitForTimeout(600);
  await p.screenshot({ path: out });
  await b.close();
})();
