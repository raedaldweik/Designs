/** The headline figures count up from zero when a page opens. The text React wrote is put back at the end,
 *  and a figure React changes meanwhile is left alone. */
export function countUp(root: ParentNode = document, ms = 900) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const jobs: { node: Text; final: string; to: number; dp: number; pre: string; post: string; last: string }[] = [];
  root.querySelectorAll('.ks14-v, .ovx-dial-mid b, .ovx-ring-mid b').forEach((el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      if (n.parentElement?.closest('.ks14-chip')) continue;
      const m = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(\D*)$/.exec(n.data);
      if (!m) continue;
      const dp = m[2].includes('.') ? m[2].split('.')[1].length : 0;
      jobs.push({ node: n, final: n.data, to: Number(m[2].replace(/,/g, '')), dp, pre: m[1], post: m[3], last: n.data });
    }
  });
  if (!jobs.length) return () => {};
  const fmt = (v: number, dp: number) => v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const t0 = performance.now();
  let raf = 0;
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    for (const j of jobs) {
      if (j.node.data !== j.last) continue;
      j.last = k === 1 ? j.final : j.pre + fmt(j.to * e, j.dp) + j.post;
      j.node.data = j.last;
    }
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(raf);
    for (const j of jobs) if (j.node.data === j.last) j.node.data = j.final;
  };
}
