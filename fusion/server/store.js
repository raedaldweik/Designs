// The watch center's data, as the assistant's tools see it.
// Everything here reads the same modules the pages render (src/data), so a
// figure in an answer is the figure on the map, in the Studio and in the brief.
// Numbers are computed here, in code. The language model never produces one.
import { DISCIPLINES, VERDICTS } from '../src/data/common.js';
import { DAYS, DEVELOPMENTS, HAMMAR_AOI, HOTSPOTS, TODAY } from '../src/data/watch.js';
import { CASES } from '../src/data/studio.js';
import { BRIEFS, BRIEF_ORDER, CONFIDENCE, SOURCES } from '../src/data/briefing.js';

const L = (ar, en) => ({ ar, en });

export const DEFAULT_STATE = {
  cases: { a: { status: 'open', inBrief: false }, b: { status: 'open', inBrief: false } },
  briefApproved: false,
};

/** Accept only the shape the app sends; anything else falls back to the 08:00 state. */
export function cleanState(raw) {
  const out = structuredClone(DEFAULT_STATE);
  for (const id of ['a', 'b']) {
    const c = raw?.cases?.[id];
    if (c && ['open', 'confirmed', 'returned'].includes(c.status)) {
      out.cases[id] = { status: c.status, inBrief: c.status === 'confirmed' && c.inBrief === true };
    }
  }
  out.briefApproved = raw?.briefApproved === true;
  return out;
}

export const makeCtx = (lang, state) => {
  const l = lang === 'en' ? 'en' : 'ar';
  return { lang: l, ar: l === 'ar', state: cleanState(state), t: (p) => (p == null ? '' : typeof p === 'string' ? p : p[l] ?? p.en ?? '') };
};

const round1 = (n) => Math.round(n * 10) / 10;
const pct = (now, base) => Math.round(((now - base) / base) * 100);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/** Arabic counted noun: 3–10 take the plural, 11 and above the accusative singular. */
export const arN = (n, few, many) => `${n} ${n >= 3 && n <= 10 ? few : many}`;
const srcCount = (ctx, n) => (ctx.ar ? arN(n, 'مصادر', 'مصدراً') : `${n} sources`);

const devById = (id) => DEVELOPMENTS.find((d) => d.id === id);
const disciplineOf = (id) => DISCIPLINES.find((d) => d.id === id);
const KIND = { osint: 'OSINT', geoint: 'GEOINT', data: 'DATA' };
/** Which discipline each cited brief source belongs to. */
const SRC_KIND = {
  fireCluster: 'osint', fireOld: 'osint', marshCluster: 'osint', marshEE: 'data', oil: 'data',
  dust: 'geoint', wheat: 'osint', wheatEarly: 'osint', tharCluster: 'osint', tharImg: 'geoint',
};

const CASE_STATUS = {
  open: L('الحكم المقترح بانتظار اعتماد المحلِّل', 'proposed verdict awaiting the analyst'),
  confirmed: L('اعتمد المحلِّل الحكم', 'verdict confirmed by the analyst'),
  returned: L('أُعيد لطلب أدلة إضافية', 'returned for more evidence'),
};
const BRIEF_NAME = {
  today: L('إحاطة اليوم (السبت 12 كانون الأول)', 'today’s brief (Saturday 12 December)'),
  fri: L('إحاطة الجمعة 11 كانون الأول', 'the Friday 11 December brief'),
  thu: L('إحاطة الخميس 10 كانون الأول', 'the Thursday 10 December brief'),
  wed: L('إحاطة الأربعاء 9 كانون الأول', 'the Wednesday 9 December brief'),
};

/** Where a development stands, given what the analyst has done so far. */
function standing(ctx, dev, day = TODAY) {
  if (dev.caseId) {
    const cs = ctx.state.cases[dev.caseId];
    const proposed = CASES[dev.caseId].verdict;
    if (day === TODAY && cs.status === 'confirmed') return { verdict: proposed, status: 'confirmed', inBrief: cs.inBrief };
    return { verdict: 'pending', status: day === TODAY ? cs.status : 'open', proposed, inBrief: false };
  }
  if (dev.settled != null && day < dev.settled) return { verdict: 'pending', status: 'open', inBrief: false };
  return { verdict: dev.verdict, status: 'confirmed', inBrief: true };
}

function devRow(ctx, dev, day = TODAY) {
  const { t } = ctx;
  const s = standing(ctx, dev, day);
  return {
    id: dev.id,
    title: t(dev.title),
    place: t(dev.place),
    verdict: s.verdict,
    verdict_label: t(VERDICTS[s.verdict].label),
    ...(s.proposed ? { proposed_verdict: t(VERDICTS[s.proposed].label), analyst_status: t(CASE_STATUS[s.status]) } : {}),
    evidence: DISCIPLINES.filter((_, i) => dev.e[i]).map((d) => t(d.label)),
    sources: dev.sources,
    new_today: dev.seen === day,
    summary: t(dev.summary),
    ...(dev.caseId ? { case_id: dev.caseId } : {}),
    brief: s.inBrief ? t(BRIEF_NAME[dev.brief]) : null,
    lngLat: dev.lngLat,
  };
}

// ─────────────────────────── OSINT: what is reported ───────────────────────────

export function listDevelopments(ctx, { day, verdict, new_only } = {}) {
  const d = Number.isInteger(day) && day >= 0 && day <= TODAY ? day : TODAY;
  let rows = DEVELOPMENTS.filter((x) => x.seen <= d).map((x) => devRow(ctx, x, d));
  const total = rows.length;
  const fresh = rows.filter((r) => r.new_today).length;
  const pending = rows.filter((r) => r.verdict === 'pending').length;
  if (verdict) rows = rows.filter((r) => r.verdict === verdict);
  if (new_only) rows = rows.filter((r) => r.new_today);
  return {
    as_of: ctx.t(DAYS[d].short) + (d === TODAY ? ctx.t(L(' · حتى 08:00', ' · to 08:00')) : ''),
    on_watch: total, new_since_previous_day: fresh, awaiting_verification: pending,
    developments: rows,
    summary: ctx.ar
      ? `${total} تطورات قيد المتابعة، ${fresh} جديدة، ${pending} بانتظار التحقق`
      : `${total} developments on watch, ${fresh} new, ${pending} awaiting verification`,
  };
}

export function reportVolume(ctx) {
  const days = DAYS.map((d) => ({ day: ctx.t(d.short), reports: d.vol, partial: !!d.partial }));
  const full = DAYS.filter((d) => !d.partial);
  const peak = full.reduce((a, b) => (b.vol > a.vol ? b : a));
  const mean = Math.round(full.reduce((a, b) => a + b.vol, 0) / full.length);
  return {
    source: ctx.t(L('تجميعات GDELT عبر BigQuery', 'GDELT clusters via BigQuery')),
    days, today_so_far: DAYS[TODAY].vol, peak_day: ctx.t(peak.short), peak_reports: peak.vol, mean_full_day: mean,
    note: ctx.t(L('رقم اليوم جزئي: حتى 08:00 فقط.', 'Today’s figure is partial: up to 08:00 only.')),
    summary: ctx.ar ? `7 أيام · الذروة ${peak.vol} (${peak.short.ar})` : `7 days · peak ${peak.vol} (${peak.short.en})`,
  };
}

/** The report cluster behind a development: how many sources carry the claim, and what they rest on. */
export function getReportCluster(ctx, { development_id } = {}) {
  const dev = devById(development_id);
  if (!dev) return unknownDev(ctx, development_id);
  const { t } = ctx;
  const cs = dev.caseId ? CASES[dev.caseId] : null;
  const ev = cs?.evidence.find((e) => e.d === 'osint' && e.n === 1);
  const first = cs?.events.find((e) => e.ev === 1);
  return {
    development: t(dev.title), place: t(dev.place), sources: dev.sources,
    cluster: ev ? t(ev.title) : `${t(L('تجميع GDELT', 'GDELT cluster'))}: ${t(dev.title)}`,
    last_update: t(dev.time),
    what_is_claimed: t(dev.summary),
    ...(ev ? { note: t(ev.detail) } : {}),
    ...(first ? { first_seen: `${t(first.d)}: ${t(first.t)}` } : {}),
    caution: t(L('عدد المصادر لا يساوي عدد الأدلة المستقلة.', 'The number of sources is not the number of independent pieces of evidence.')),
    citations: ev ? [evidenceCite(ctx, dev.caseId, ev)] : [],
    summary: `${srcCount(ctx, dev.sources)} · ${t(dev.place)}`,
  };
}

/** Case A: reverse trace of the circulating image to its earliest documented publication. */
export function traceImageProvenance(ctx) {
  const { t } = ctx;
  const c = CASES.a;
  const im = c.imagery;
  return {
    circulating: { presented_as_taken_on: t(im.left.v), carried_by: t(im.left.s) },
    earliest_documented_publication: { first_published: t(im.right.v), where: t(im.right.s) },
    match: Object.fromEntries(im.facts.map((f) => [t(f.k), t(f.v)])),
    basis: t(im.note),
    limits: [t(c.limits[1]), t(c.limits[2])],
    citations: [evidenceCite(ctx, 'a', c.evidence[1]), evidenceCite(ctx, 'a', c.evidence[0])],
    summary: ctx.ar ? `أقدم نشر موثَّق: ${im.right.v.ar}` : `earliest publication: ${im.right.v.en}`,
  };
}

// ─────────────────────────── GEOINT: what is observed ───────────────────────────

export function thermalHotspots(ctx) {
  const { t } = ctx;
  const c = CASES.a;
  const rows = c.chart.rows.map((r) => ({ day: t(r.x), hotspots: r.v }));
  const vals = rows.map((r) => r.hotspots);
  return {
    source: 'NASA FIRMS', area: t(L('محيط البصرة', 'Basra area')), window: t(c.chart.sub),
    daily: rows, min: Math.min(...vals), max: Math.max(...vals), mean: round1(vals.reduce((a, b) => a + b, 0) / vals.length),
    recurring_sites: HOTSPOTS.map((h) => t(h.name)),
    reading: t(c.chart.note),
    limits: [t(c.limits[0])],
    citations: [evidenceCite(ctx, 'a', c.evidence[2])],
    summary: ctx.ar ? `${Math.min(...vals)}–${Math.max(...vals)} بؤرة يومياً، ثابتة` : `${Math.min(...vals)}–${Math.max(...vals)} hotspots a day, flat`,
  };
}

export function imageryScenes(ctx) {
  const { t } = ctx;
  const c = CASES.b;
  const [w, s, e, n] = HAMMAR_AOI;
  return {
    site: t(L('هور الحمّار، ذي قار', 'Al-Hammar Marshes, Dhi Qar')),
    scenes: [{ date: t(c.imagery.before.date), note: t(c.evidence[1].detail) }, { date: t(c.imagery.after.date), note: t(c.evidence[2].detail) }],
    sensor: t(c.imagery.credit), footprint_bbox: { west: w, south: s, east: e, north: n },
    legend: c.imagery.legend.map((x) => t(x.label)),
    reading: t(c.imagery.note),
    limits: [t(c.limits[0])],
    citations: [evidenceCite(ctx, 'b', c.evidence[1]), evidenceCite(ctx, 'b', c.evidence[2])],
    summary: ctx.ar ? 'مشهدان · آب 2019 وآب 2026' : '2 scenes · Aug 2019 and Aug 2026',
  };
}

const waterRows = () => CASES.b.chart.rows.map((r) => ({ year: Number(r.x), km2: r.v }));

export function surfaceWaterSeries(ctx) {
  const { t } = ctx;
  const rows = waterRows();
  const low = rows.reduce((a, b) => (b.km2 < a.km2 ? b : a));
  const high = rows.reduce((a, b) => (b.km2 > a.km2 ? b : a));
  return {
    site: t(L('هور الحمّار', 'Al-Hammar Marshes')), measure: t(L('مساحة المياه السطحية لشهر آب، كم²', 'August surface-water area, km²')),
    method: t(CASES.b.evidence[3].detail), unit: 'km²', series: rows,
    lowest: low, highest: high,
    limits: CASES.b.limits.map(t),
    citations: [evidenceCite(ctx, 'b', CASES.b.evidence[3])],
    summary: ctx.ar ? `10 سنوات · الأدنى ${low.km2} كم² (${low.year})` : `10 years · lowest ${low.km2} km² (${low.year})`,
  };
}

// ─────────────────────────── DATA: what is measured ───────────────────────────

/** The arithmetic behind Case B, done here so no percentage is ever estimated by the model. */
export function compareBaselines(ctx) {
  const { t } = ctx;
  const rows = waterRows();
  const latest = rows[rows.length - 1];
  const peak = rows.reduce((a, b) => (b.km2 > a.km2 ? b : a));
  const base = rows.filter((r) => r.year >= 2017 && r.year <= 2021);
  const med = median(base.map((r) => r.km2));
  const vsPeak = pct(latest.km2, peak.km2);
  const vsMedian = pct(latest.km2, med);
  return {
    claimed_decline_pct: -75,
    latest: { year: latest.year, km2: latest.km2, lowest_in_series: rows.every((r) => r.km2 >= latest.km2) },
    against_flood_peak: { year: peak.year, km2: peak.km2, change_pct: vsPeak },
    against_median: { years: '2017–2021', km2: med, change_pct: vsMedian },
    reading: t(L(
      `نسبة 75% تصحّ فقط قياساً بذروة فيضان ${peak.year}. قياساً بوسيط آب 2017–2021 يبلغ التراجع ${Math.abs(vsMedian)}%.`,
      `The 75% figure holds only against the ${peak.year} flood peak. Against the August 2017–2021 median the decline is ${Math.abs(vsMedian)}%.`,
    )),
    cause: t(L('غير مقيس: القياس يحدّد المساحة لا السبب.', 'Not measured: the measurement gives the area, not the cause.')),
    citations: [evidenceCite(ctx, 'b', CASES.b.evidence[3])],
    summary: ctx.ar ? `${vsPeak}% عن ذروة ${peak.year} · ${vsMedian}% عن الوسيط` : `${vsPeak}% vs ${peak.year} peak · ${vsMedian}% vs median`,
  };
}

const STATS = {
  oil: {
    dev: 'oil',
    finding: L('الرقم الشهري المتداول لصادرات النفط عبر الموانئ الجنوبية يطابق البيانات المنشورة رسمياً ضمن هامش 1%.', 'The reported monthly figure for oil exports through the southern ports matches the officially published data to within 1%.'),
    source: SOURCES.oil,
  },
  wheat: {
    dev: 'wheat',
    finding: L('التقارير تشير إلى ارتفاع أسعار القمح في أسواق نينوى، لكن مؤشر الفاو الشهري لم يصدر بعد، فلا بيانات مقيسة تسند الاتجاه أو تنفيه.', 'Reports point to rising wheat prices in Nineveh markets, but the monthly FAO index has not been published yet, so no measured data supports or refutes the direction.'),
    source: L('مؤشر الفاو لأسعار الحبوب: لم يصدر لهذا الشهر بعد', 'FAO cereal price index: not yet published for this month'),
  },
};

export function officialStatistics(ctx, { topic } = {}) {
  const s = STATS[topic];
  if (!s) {
    return { error: ctx.t(L('المتاح: oil (صادرات النفط)، wheat (أسعار القمح).', 'Available topics: oil (oil exports), wheat (wheat prices).')), summary: 'unknown topic' };
  }
  const dev = devById(s.dev);
  const st = standing(ctx, dev);
  return {
    topic, development: ctx.t(dev.title), finding: ctx.t(s.finding), source: ctx.t(s.source),
    verdict: ctx.t(VERDICTS[st.verdict].label),
    citations: [cite(ctx, 'data', ctx.t(s.source), ctx.t(dev.place), ctx.t(s.finding), { page: 'watch', dev: dev.id })],
    summary: ctx.t(VERDICTS[st.verdict].label),
  };
}

const REGISTRY = [
  { d: 'osint', name: 'GDELT', via: 'BigQuery',
    gives: L('تجميع التقارير المنشورة في مواضيع موحَّدة، مع عدد المصادر وأول ظهور.', 'Clusters published reporting into consolidated topics, with source counts and first appearance.'),
    limit: L('يقيس ما يُنشر، لا ما حدث. كثرة المصادر لا تعني تعدّد الأدلة.', 'Measures what is published, not what happened. Many sources do not mean many pieces of evidence.') },
  { d: 'osint', name: L('تتبّع عكسي للصور', 'Reverse image tracing'), via: 'Cloud Vision',
    gives: L('أقدم نشر موثَّق لصورة متداولة.', 'The earliest documented publication of a circulating image.'),
    limit: L('يعتمد على ما هو مفهرس على الويب.', 'Depends on what the web has indexed.') },
  { d: 'geoint', name: 'NASA FIRMS', via: 'Earth Engine',
    gives: L('البؤر الحرارية اليومية.', 'Daily thermal hotspots.'),
    limit: L('مشاعل الغاز الدائمة والغيوم وتوقيت مرور القمر تحدّ من الرصد.', 'Permanent gas flares, cloud and overpass timing limit detection.') },
  { d: 'geoint', name: 'MODIS Terra', via: 'NASA Worldview',
    gives: L('مشاهد بألوان زائفة للمقارنة بين السنوات في الشهر نفسه.', 'False-colour scenes for same-month comparison across years.'),
    limit: L('دقة 250 متراً.', '250 m resolution.') },
  { d: 'data', name: 'Earth Engine', via: 'Google Cloud',
    gives: L('قياس المساحات (مثل مساحة المياه السطحية) على النطاق نفسه عبر السنوات.', 'Measures areas (such as surface-water extent) over the same footprint across years.'),
    limit: L('يحدّد المقدار لا السبب.', 'Gives the magnitude, not the cause.') },
  { d: 'data', name: L('الإحصاءات المنشورة رسمياً', 'Officially published statistics'), via: 'BigQuery',
    gives: L('أرقام مرجعية لمقارنة ما يُتداول (مثل صادرات النفط ومؤشر الفاو).', 'Reference figures to check what is reported (such as oil exports and the FAO index).'),
    limit: L('تصدر بتأخّر زمني.', 'Published with a time lag.') },
];
export const SCOPE = L(
  'المركز يعمل على مصادر مفتوحة منشورة فقط. لا يرصد الأفراد ولا حسابات التواصل الاجتماعي، ولا يحلّل الشبكات الشخصية، ولا يقيس التوجهات السياسية، ولا يقيّم مخاطر الأصول، ولا يدير الاستجابة للطوارئ.',
  'The center works from open, published sources only. It does not monitor individuals or social media accounts, analyse personal networks, measure political sentiment, score asset risk or run emergency response.',
);
export const METHOD = L(
  'ثلاثة تخصصات تُدمج: ما يُنشر (OSINT)، وما يُرصد (GEOINT)، وما يُقاس (البيانات). Earth Engine يقيس، وGemini يفسّر ويشرح، والمحلِّل يعتمد الحكم.',
  'Three disciplines are fused: what is reported (OSINT), what is observed (GEOINT) and what is measured (data). Earth Engine measures, Gemini interprets and explains, and the analyst confirms the verdict.',
);

export function describeSources(ctx) {
  const { t } = ctx;
  return {
    method: t(METHOD), scope: t(SCOPE),
    verdicts: ['supported', 'inconclusive', 'contradicted'].map((v) => t(VERDICTS[v].label)),
    sources: REGISTRY.map((r) => ({
      discipline: `${t(disciplineOf(r.d).label)} (${KIND[r.d]})`, name: t(r.name), via: r.via, provides: t(r.gives), limitation: t(r.limit),
    })),
    summary: ctx.ar ? `${REGISTRY.length} مصادر في ثلاثة تخصصات` : `${REGISTRY.length} sources across three disciplines`,
  };
}

// ─────────────────────────── Verification: the investigations ───────────────────────────

const unknownDev = (ctx, id) => ({
  error: `${ctx.t(L('تطور غير معروف', 'Unknown development'))}: ${id}. ${ctx.t(L('المتاح', 'Available'))}: ${DEVELOPMENTS.map((d) => d.id).join(', ')}`,
  summary: 'unknown development',
});

function cite(ctx, kind, doc, ref, snippet, link) {
  return { kind: KIND[kind] || kind, doc, page: ref, snippet, link };
}
function evidenceCite(ctx, caseId, ev) {
  return cite(ctx, ev.d, ctx.t(ev.title), ctx.t(ev.src), ctx.t(ev.detail), { page: 'studio', caseId, ev: ev.n });
}

export function getCase(ctx, { case_id } = {}) {
  const c = CASES[case_id];
  if (!c) return { error: ctx.t(L('الحالات المتاحة: a (صورة البصرة)، b (هور الحمّار).', 'Available cases: a (Basra image), b (Al-Hammar Marshes).')), summary: 'unknown case' };
  const { t } = ctx;
  const cs = ctx.state.cases[c.id];
  return {
    case: t(c.name), question: t(c.question),
    evidence: c.evidence.map((e) => ({
      n: e.n, discipline: `${t(disciplineOf(e.d).label)} (${KIND[e.d]})`, role: t(e.tag.label), title: t(e.title), source: t(e.src), detail: t(e.detail),
    })),
    findings: c.findings.map((f) => ({ text: t(f.text), evidence_items: f.cites })),
    limitations: c.limits.map(t),
    proposed_verdict: t(VERDICTS[c.verdict].label),
    verdict_parts: c.parts.map((p) => ({ claim: t(p.text), verdict: t(VERDICTS[p.v].label) })),
    analyst_status: t(CASE_STATUS[cs.status]),
    in_todays_brief: cs.inBrief,
    citations: c.evidence.map((e) => evidenceCite(ctx, c.id, e)),
    summary: `${t(VERDICTS[c.verdict].label)} · ${t(CASE_STATUS[cs.status])}`,
  };
}

export function caseTimeline(ctx, { case_id } = {}) {
  const c = CASES[case_id];
  if (!c) return getCase(ctx, { case_id });
  const { t } = ctx;
  return {
    case: t(c.name),
    events: c.events.map((e) => ({ when: t(e.d), what: t(e.t), ...(e.ev ? { evidence_item: e.ev } : {}), ...(e.gap ? { gap_to_next: t(e.gap) } : {}) })),
    agent_steps: c.steps.map((s) => ({ at: s.at, agent: t(s.who), tool: s.tool, did: t(s.text) })),
    summary: ctx.ar ? arN(c.events.length, 'أحداث', 'حدثاً') : `${c.events.length} events`,
  };
}

export function evidenceGraph(ctx, { case_id } = {}) {
  const c = CASES[case_id];
  if (!c) return getCase(ctx, { case_id });
  const { t } = ctx;
  const label = Object.fromEntries(c.graph.nodes.map((n) => [n.id, t(n.t)]));
  return {
    case: t(c.name),
    nodes: c.graph.nodes.map((n) => ({ id: n.id, kind: t(n.k), label: t(n.t) })),
    links: c.graph.edges.map((e) => ({ from: label[e.a], relation: t(e.label), to: label[e.b], context_only: !!e.dashed })),
    note: t(L('الشبكة تربط الادعاء بمصادره وأماكنه وأدلته. لا أفراد ولا حسابات شخصية فيها.', 'The graph links the claim to its sources, places and evidence. No individuals or personal accounts appear in it.')),
    summary: ctx.ar ? `${c.graph.nodes.length} عناصر، ${c.graph.edges.length} روابط` : `${c.graph.nodes.length} nodes, ${c.graph.edges.length} links`,
  };
}

/** One development's file: verdict, basis, sources, and where it was briefed. */
export function getDevelopment(ctx, { development_id } = {}) {
  const dev = devById(development_id);
  if (!dev) return unknownDev(ctx, development_id);
  const { t } = ctx;
  const row = devRow(ctx, dev);
  const brief = BRIEFS[dev.brief];
  const item = [...brief.judgments, ...brief.other].find((x) => x.dev === dev.id);
  const st = standing(ctx, dev);
  const basis = item && (!item.caseId || st.status === 'confirmed') ? t(item.text) : null;
  const cites = (item?.cites || []).map((k) => cite(ctx, SRC_KIND[k], t(SOURCES[k]).split(/[،,]/)[0], t(dev.place), t(SOURCES[k]), { page: 'watch', dev: dev.id }));
  const { lngLat, ...rest } = row;
  return {
    ...rest,
    ...(basis ? { judgment: basis } : {}),
    ...(item?.conf ? { confidence: t(CONFIDENCE[item.conf].label) } : {}),
    sources_cited: (item?.cites || []).map((k) => t(SOURCES[k])),
    briefed_in: st.inBrief ? t(BRIEF_NAME[dev.brief]) : t(L('لم يدخل الإحاطة بعد', 'not in a brief yet')),
    citations: cites,
    summary: `${row.verdict_label} · ${row.place}`,
  };
}

export function verificationStatus(ctx) {
  const { t } = ctx;
  const rows = DEVELOPMENTS.map((d) => devRow(ctx, d));
  const counts = {};
  rows.forEach((r) => { counts[r.verdict_label] = (counts[r.verdict_label] || 0) + 1; });
  const pending = rows.filter((r) => r.verdict === 'pending');
  return {
    by_verdict: counts,
    developments: rows.map(({ lngLat, summary, ...r }) => r),
    awaiting_analyst: pending.map((r) => ({ id: r.id, title: r.title, case_id: r.case_id, proposed_verdict: r.proposed_verdict, status: r.analyst_status })),
    rule: t(L('لا يدخل الإحاطةَ إلا حكمٌ اعتمده المحلِّل.', 'Only a verdict the analyst has confirmed enters the brief.')),
    summary: ctx.ar ? `${rows.length - pending.length} محسومة، ${pending.length} بانتظار المحلِّل` : `${rows.length - pending.length} settled, ${pending.length} awaiting the analyst`,
  };
}

// ─────────────────────────── Briefing ───────────────────────────

export function getBrief(ctx, { day } = {}) {
  const id = BRIEFS[day] ? day : 'today';
  const b = BRIEFS[id];
  const { t } = ctx;
  const live = !!b.live;
  const isIn = (item) => !live || !item.caseId || ctx.state.cases[item.caseId].inBrief;
  const judgments = b.judgments.filter(isIn);
  const awaiting = b.judgments.filter((j) => !isIn(j));
  const keys = [];
  [...judgments, ...b.other].forEach((it) => it.cites.forEach((k) => { if (!keys.includes(k)) keys.push(k); }));
  const approved = live ? ctx.state.briefApproved : true;
  return {
    brief: t(b.day), date: t(b.date), covers: t(b.sub),
    status: approved ? `${t(L('معتمدة', 'approved'))} · ${b.at}` : t(L('مسودة بانتظار اعتماد رئيس المناوبة', 'draft awaiting the shift lead’s approval')),
    reviewed_findings_included: b.included.filter(isIn).length,
    key_judgments: judgments.map((j) => ({ verdict: t(VERDICTS[j.verdict].label), confidence: t(CONFIDENCE[j.conf].label), text: t(j.text) })),
    awaiting_analyst_verdict: awaiting.map((j) => ({ topic: t(j.awaiting), case_id: j.caseId, analyst_status: t(CASE_STATUS[ctx.state.cases[j.caseId].status]) })),
    other_developments: b.other.map((o) => ({ place: t(o.place), verdict: t(VERDICTS[o.verdict].label), text: t(o.text) })),
    intelligence_gaps: b.gaps.map((g) => t(g.caseId && !ctx.state.cases[g.caseId].inBrief && g.pending ? g.pending : g.text)),
    ...(b.empty ? { note: t(b.empty) } : {}),
    sources: keys.map((k) => t(SOURCES[k])),
    citations: keys.map((k) => cite(ctx, SRC_KIND[k], t(SOURCES[k]).split(/[،,]/)[0], t(b.date), t(SOURCES[k]), { page: 'briefs', day: id })),
    summary: ctx.ar
      ? `${t(b.day)} · ${b.included.filter(isIn).length} نتائج مراجَعة · ${approved ? 'معتمدة' : 'مسودة'}`
      : `${t(b.day)} · ${b.included.filter(isIn).length} reviewed findings · ${approved ? 'approved' : 'draft'}`,
  };
}

export function listBriefs(ctx) {
  const { t } = ctx;
  return {
    briefs: BRIEF_ORDER.map((id) => {
      const b = BRIEFS[id];
      const live = !!b.live;
      const n = b.included.filter((it) => !live || !it.caseId || ctx.state.cases[it.caseId].inBrief).length;
      return { day: id, title: t(b.day), reviewed_findings: n, status: (live ? ctx.state.briefApproved : true) ? `${t(L('معتمدة', 'approved'))} · ${b.at}` : t(L('مسودة', 'draft')) };
    }),
    summary: ctx.ar ? `${BRIEF_ORDER.length} إحاطات` : `${BRIEF_ORDER.length} briefs`,
  };
}

// ─────────────────────────── Drafts for the analyst ───────────────────────────
// The assistant never confirms a verdict or approves a brief. It can only put a
// proposal in front of the analyst, who decides in Fusion Studio or the brief.

let draftSeq = 0;
const nextDraft = () => `D-${String(++draftSeq).padStart(4, '0')}`;

const DRAFT_KINDS = {
  verdict_review: {
    label: (c) => L(`مراجعة الحكم المقترح · ${c.short.ar}`, `Verdict review · ${c.short.en}`),
    ok: (cs) => cs.status !== 'confirmed',
    no: L('الحكم معتمد أصلاً.', 'The verdict is already confirmed.'),
    target: (c) => ({ page: 'studio', caseId: c.id }),
  },
  collection_request: {
    label: (c) => L(`طلب أدلة إضافية · ${c.short.ar}`, `Request for more evidence · ${c.short.en}`),
    ok: () => true,
    target: (c) => ({ page: 'studio', caseId: c.id }),
  },
  brief_entry: {
    label: (c) => L(`إدراج في إحاطة اليوم · ${c.briefLine.ar}`, `Entry for today’s brief · ${c.briefLine.en}`),
    ok: (cs) => cs.status === 'confirmed' && !cs.inBrief,
    no: L('لا تدخل الإحاطةَ إلا نتيجةٌ اعتمد المحلِّل حكمها ولم تُدرج بعد.', 'Only a finding whose verdict the analyst has confirmed, and that is not already in, can enter the brief.'),
    target: (c) => ({ page: 'studio', caseId: c.id }),
  },
};

export function draftForAnalyst(ctx, kind, { case_id, rationale } = {}) {
  const c = CASES[case_id];
  const k = DRAFT_KINDS[kind];
  if (!c || !k) return { ok: false, error: ctx.t(L('الحالات المتاحة: a، b.', 'Available cases: a, b.')), summary: 'unknown case' };
  const cs = ctx.state.cases[c.id];
  if (!k.ok(cs)) return { ok: false, error: ctx.t(k.no), summary: ctx.t(k.no) };
  const draft_id = nextDraft();
  return {
    ok: true, draft_id, kind, status: 'pending_analyst_decision',
    label: ctx.t(k.label(c)), rationale: String(rationale || '').slice(0, 400),
    target: k.target(c),
    note: ctx.t(L('مسودة فقط: القرار للمحلِّل في استوديو الدمج. لم يُعتمد شيء ولم يُنشر شيء.', 'A draft only: the analyst decides in Fusion Studio. Nothing has been confirmed or published.')),
    summary: `${draft_id} · ${ctx.t(k.label(c))}`,
  };
}

// ─────────────────────────── Charts and maps for the chat ───────────────────────────

export function mapSpec(ctx, { ids, title, focus } = {}) {
  const { t } = ctx;
  const pick = Array.isArray(ids) && ids.length ? DEVELOPMENTS.filter((d) => ids.includes(d.id)) : DEVELOPMENTS;
  return {
    type: 'map',
    title: title || t(L('التطورات قيد المتابعة', 'Developments on watch')),
    subtitle: t(L('اللون والرمز يدلّان على حالة التحقق · اختر علامة لفتحها على الخريطة', 'Colour and icon show the verification status · select a marker to open it on the map')),
    focus: focus || null,
    points: pick.map((d) => {
      const s = standing(ctx, d);
      return { id: d.id, title: t(d.title), place: t(d.place), verdict: s.verdict, label: t(VERDICTS[s.verdict].label), lngLat: d.lngLat };
    }),
  };
}

export function volumeChart(ctx) {
  const { t } = ctx;
  return {
    type: 'bar', title: t(L('حجم التقارير اليومي · آخر 7 أيام', 'Daily report volume · last 7 days')),
    subtitle: t(L('تجميعات GDELT · رقم اليوم حتى 08:00 فقط', 'GDELT clusters · today’s figure is to 08:00 only')),
    data: DAYS.map((d) => ({ day: t(d.short), reports: d.vol })), xKey: 'day',
    yKeys: [{ key: 'reports', label: t(L('تقارير', 'Reports')) }], highlight: [t(DAYS[TODAY].short)],
  };
}

export function firmsChart(ctx) {
  const { t } = ctx;
  const c = CASES.a.chart;
  const vals = c.rows.map((r) => r.v);
  const mean = round1(vals.reduce((a, b) => a + b, 0) / vals.length);
  return {
    type: 'bar', title: t(c.title), subtitle: t(c.sub),
    data: c.rows.map((r) => ({ day: t(r.x), hotspots: r.v })), xKey: 'day',
    yKeys: [{ key: 'hotspots', label: t(c.yLabel) }],
    referenceY: mean, referenceLabel: t(L(`المتوسط ${mean}`, `Mean ${mean}`)),
    footnote: t(c.note),
  };
}

export function waterChart(ctx) {
  const { t } = ctx;
  const c = CASES.b.chart;
  return {
    type: 'bar', title: t(c.title), subtitle: t(c.sub),
    data: c.rows.map((r) => ({ year: r.x, km2: r.v })), xKey: 'year',
    yKeys: [{ key: 'km2', label: t(c.yLabel) }], highlight: ['2019', '2026'],
    referenceY: c.ref.v, referenceLabel: t(c.ref.label),
    footnote: t(c.note),
  };
}

export { CASES, DEVELOPMENTS, VERDICTS, BRIEFS };
