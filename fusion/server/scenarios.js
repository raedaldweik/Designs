// Direct tool runs behind the suggested questions. Each one calls the same tools
// the live agents use, streams the same step events, and writes its answer from
// what the tools returned at that moment. They need no language model, so the
// suggested questions always work, and they are the fallback if the model fails.
import * as S from './store.js';
import { SUPERVISOR } from './tools.js';

const L = (ar, en) => ({ ar, en });
const STEP_MS = Number(process.env.SCENARIO_STEP_MS ?? 220);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LTR = (s) => `⁦${s}⁩`; // keep a signed figure intact inside Arabic text
const num = (n) => Number(n).toLocaleString('en-US');
const DIRECT = L('تشغيل مباشر للأدوات', 'direct tool run');

/** Run a tool now, remember it for the trace. */
function recorder() {
  const ev = [];
  const run = (agent, tool, args, fn) => {
    const out = fn();
    ev.push({ agent, tool, args_summary: args, result_summary: out.summary || '', duration_ms: null });
    return out;
  };
  return { ev, run };
}

async function* play(ev) {
  for (const s of ev) {
    yield { type: 'step', status: 'call', agent: s.agent, tool: s.tool, detail: s.args_summary };
    await sleep(STEP_MS);
    yield { type: 'step', status: 'done', agent: s.agent, tool: s.tool, detail: s.result_summary, duration_ms: null };
  }
}

const final = (ctx, answer, ev, { charts = [], citations = [], actions = [] } = {}) => ({
  type: 'final', answer: answer.trim(), trace: ev, charts, citations: uniq(citations), actions,
  usage: null, model: ctx.t(DIRECT),
});
const uniq = (cs) => {
  const seen = new Set();
  return cs.filter((c) => { const k = `${c.doc}|${c.page}`; if (seen.has(k)) return false; seen.add(k); return true; });
};
const actionOf = (d, tool) => ({ draft_id: d.draft_id, tool, status: d.status, label: d.label, target: d.target });
const bullets = (xs) => xs.map((x) => `- ${x}`).join('\n');
const lowerFirst = (x) => x.charAt(0).toLowerCase() + x.slice(1);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The hand-off at the end of a case review: what the analyst still has to decide. */
function handOff(ctx, run, caseId, why) {
  const cs = ctx.state.cases[caseId];
  const ar = ctx.ar;
  if (cs.status === 'confirmed' && cs.inBrief) {
    return { line: ar ? 'اعتمد المحلِّل هذا الحكم، وهو مُدرج في إحاطة اليوم.' : 'The analyst has confirmed this verdict and it is in today’s brief.', actions: [] };
  }
  const kind = cs.status === 'confirmed' ? 'brief_entry' : 'verdict_review';
  const tool = `draft_${kind}`;
  const d = run('briefing_agent', tool, `case_id=${caseId}`, () => S.draftForAnalyst(ctx, kind, { case_id: caseId, rationale: ctx.t(why) }));
  if (!d.ok) return { line: d.error, actions: [] };
  const line = kind === 'brief_entry'
    ? (ar ? `اعتمد المحلِّل هذا الحكم. المسودة **${d.draft_id}** تقترح إدراجه في إحاطة اليوم، والقرار للمحلِّل.`
      : `The analyst has confirmed this verdict. Draft **${d.draft_id}** proposes adding it to today’s brief; the analyst decides.`)
    : cs.status === 'returned'
      ? (ar ? `أعاد المحلِّل هذه الحالة لطلب أدلة إضافية. المسودة **${d.draft_id}** تعيد عرض الحكم المقترح عليه؛ لا شيء معتمد.`
        : `The analyst returned this case for more evidence. Draft **${d.draft_id}** puts the proposed verdict back in front of them; nothing is confirmed.`)
      : (ar ? `الحكم مقترح فقط. وُضع في قائمة المحلِّل بالمسودة **${d.draft_id}**، ولا يُعتمد شيء قبل قراره في استوديو الدمج.`
        : `The verdict is only proposed. It is queued for the analyst as draft **${d.draft_id}**; nothing is confirmed until they decide in Fusion Studio.`);
  return { line, actions: [actionOf(d, tool)] };
}

// ─────────────────────────── Q1 · the morning picture ───────────────────────────

async function* scWatchPicture(ctx) {
  const { ev, run } = recorder();
  const ar = ctx.ar;
  const list = run('osint_agent', 'list_developments', ar ? 'اليوم، حتى 08:00' : 'today, to 08:00', () => S.listDevelopments(ctx));
  const vol = run('osint_agent', 'report_volume', ar ? 'آخر 7 أيام' : 'last 7 days', () => S.reportVolume(ctx));
  run('verification_agent', 'verification_status', ar ? 'كل التطورات' : 'all developments', () => S.verificationStatus(ctx));
  const map = S.mapSpec(ctx, {});
  ev.push({ agent: SUPERVISOR, tool: 'render_map', args_summary: ar ? 'التطورات الستة حسب حالة التحقق' : 'six developments by verification status', result_summary: ar ? `${map.points.length} مواقع على الخريطة` : `${map.points.length} places mapped`, duration_ms: null });
  yield* play(ev);

  const status = (r) => (r.proposed_verdict ? `${r.verdict_label} · ${ar ? 'المقترح' : 'proposed'}: ${r.proposed_verdict}` : r.verdict_label);
  const rows = list.developments.map((r) => `| ${r.title}${r.new_today ? (ar ? ' · جديد' : ' · new') : ''} | ${r.place} | ${status(r)} | ${r.evidence.join(' · ')} | ${r.sources} |`).join('\n');
  const fresh = list.developments.filter((r) => r.new_today);
  const pend = list.awaiting_verification;
  const answer = ar ? `
**${S.arN(list.on_watch, 'تطورات', 'تطوراً')} قيد المتابعة هذا الصباح. الجديد منذ أمس: ${fresh.length}، وبانتظار التحقق: ${pend}.**

| التطور | المكان | الحالة | الأدلة | المصادر |
|---|---|---|---|---|
${rows}

**الجديد منذ أمس:** ${fresh.map((r) => r.title).join('، ')}. ${pend ? 'لا يدخل الإحاطةَ ما لم يُتحقَّق منه قبل أن يعتمد المحلِّل حكمه في استوديو الدمج.' : 'جميع التطورات تحمل الآن حكماً معتمداً.'}

**حجم التقارير:** ${vol.today_so_far} تقريراً اليوم حتى 08:00. بلغت الذروة ${vol.peak_reports} يوم ${vol.peak_day}، ومتوسط اليوم الكامل ${vol.mean_full_day}.
` : `
**${list.on_watch} developments are on watch this morning: ${fresh.length} new since yesterday, ${pend} awaiting verification.**

| Development | Place | Status | Evidence | Sources |
|---|---|---|---|---|
${rows}

**New since yesterday:** ${fresh.map((r) => r.title).join('; ')}. ${pend ? 'Nothing unverified enters the brief until the analyst confirms a verdict in Fusion Studio.' : 'Every development now carries a confirmed verdict.'}

**Report volume:** ${vol.today_so_far} reports so far today, to 08:00. The week peaked at ${vol.peak_reports} on ${vol.peak_day}; a full day averages ${vol.mean_full_day}.
`;
  yield final(ctx, answer, ev, { charts: [map, S.volumeChart(ctx)] });
}

// ─────────────────────────── Q2 · Case A, the Basra image ───────────────────────────

async function* scCaseA(ctx) {
  const { ev, run } = recorder();
  const ar = ctx.ar;
  const cluster = run('osint_agent', 'get_report_cluster', 'development_id=fire', () => S.getReportCluster(ctx, { development_id: 'fire' }));
  const trace = run('osint_agent', 'trace_image_provenance', ar ? 'الصورة المتداولة' : 'the circulating image', () => S.traceImageProvenance(ctx));
  const firms = run('geoint_agent', 'thermal_hotspots', ar ? 'محيط البصرة، 7 أيام' : 'Basra area, 7 days', () => S.thermalHotspots(ctx));
  const c = run('verification_agent', 'get_case', 'case_id=a', () => S.getCase(ctx, { case_id: 'a' }));
  const chart = S.firmsChart(ctx);
  ev.push({ agent: SUPERVISOR, tool: 'render_chart', args_summary: chart.title, result_summary: ar ? 'رسم الرصدات اليومية' : 'daily detections charted', duration_ms: null });
  const hand = handOff(ctx, run, 'a', L('الحكم يقوم على نشر موثَّق أسبق للصورة.', 'The verdict rests on a documented earlier publication of the image.'));
  yield* play(ev);

  const pub = trace.earliest_documented_publication.first_published;
  const gap = Object.values(trace.match)[1];
  const open = c.verdict_parts[1];
  const answer = ar ? `
**الصورة المتداولة لا تُظهر حريقاً جديداً.** هي مطابقة لصورة نُشرت أول مرة في **${pub}**، أي قبل **${gap}** من موجة التداول الحالية.

- **ما يُنشر:** ${S.arN(cluster.sources, 'مصادر', 'مصدراً')} ضمن تجميع واحد في GDELT تنقل الادعاء. جميعها تستند إلى الصورة نفسها، فهي دليل واحد لا ${cluster.sources}.
- **مصدر الصورة:** التتبّع العكسي يصل إلى ${trace.earliest_documented_publication.where} بتاريخ ${pub}: ${Object.values(trace.match)[0]}.
- **ما يُرصد، للسياق فقط:** NASA FIRMS يسجّل بين ${firms.min} و${firms.max} بؤرة حرارية يومياً في محيط البصرة طوال الأسبوع (المتوسط ${firms.mean})، مصدرها مشاعل الغاز الدائمة. وجود بؤرة أو غيابها لا يحسم شيئاً هنا.

**الحكم المقترح: ${c.proposed_verdict}.** يقوم على دليل إيجابي، هو النشر الموثَّق الأسبق، لا على غياب بؤرة حرارية.

**سؤال يبقى مفتوحاً:** هل ${open.claim}؟

**حدود الأدلة**
${bullets(c.limitations)}

**الحالة:** ${hand.line}
` : `
**The circulating image does not show a new fire.** It matches an image first published on **${pub}**, **${gap}** before the current wave.

- **Reported:** ${cluster.sources} sources in one GDELT cluster carry the claim. They all rest on the same image, so they are one piece of evidence, not ${cluster.sources}.
- **Provenance:** a reverse image trace leads to an ${trace.earliest_documented_publication.where.toLowerCase()} dated ${pub}: ${Object.values(trace.match)[0].toLowerCase()}.
- **Observed, context only:** NASA FIRMS shows ${firms.min}–${firms.max} thermal hotspots a day around Basra all week (mean ${firms.mean}), from permanent gas flares. A hotspot’s presence or absence settles nothing here.

**Proposed verdict: ${c.proposed_verdict}.** It rests on positive evidence, the documented earlier publication, not on a missing hotspot.

**Still open:** whether ${lowerFirst(open.claim)}.

**Limits of the evidence**
${bullets(c.limitations)}

**Status:** ${hand.line}
`;
  yield final(ctx, answer, ev, { charts: [chart], citations: [...trace.citations, ...firms.citations], actions: hand.actions });
}

// ─────────────────────────── Q3 · Case B, Al-Hammar Marshes ───────────────────────────

async function* scCaseB(ctx) {
  const { ev, run } = recorder();
  const ar = ctx.ar;
  const cluster = run('osint_agent', 'get_report_cluster', 'development_id=marsh', () => S.getReportCluster(ctx, { development_id: 'marsh' }));
  const series = run('geoint_agent', 'surface_water_series', ar ? 'هور الحمّار، آب 2017–2026' : 'Al-Hammar Marshes, August 2017–2026', () => S.surfaceWaterSeries(ctx));
  const scenes = run('geoint_agent', 'imagery_scenes', ar ? 'MODIS، آب 2019 وآب 2026' : 'MODIS, Aug 2019 and Aug 2026', () => S.imageryScenes(ctx));
  const cmp = run('data_agent', 'compare_baselines', ar ? 'الذروة والوسيط مقابل 75%' : 'peak and median against the claimed 75%', () => S.compareBaselines(ctx));
  const c = run('verification_agent', 'get_case', 'case_id=b', () => S.getCase(ctx, { case_id: 'b' }));
  const chart = S.waterChart(ctx);
  ev.push({ agent: SUPERVISOR, tool: 'render_chart', args_summary: chart.title, result_summary: ar ? 'السلسلة مع خط الوسيط' : 'series with the median line', duration_ms: null });
  const hand = handOff(ctx, run, 'b', L('القياس يسند الاتجاه ويناقض المقدار.', 'The measurement supports the direction and contradicts the magnitude.'));
  yield* play(ev);

  const pk = cmp.against_flood_peak;
  const md = cmp.against_median;
  const now = cmp.latest;
  const answer = ar ? `
**الاتجاه مدعوم، والمقدار مبالَغ فيه.** المياه السطحية في هور الحمّار تراجعت فعلاً، لكن بنسبة **${Math.abs(md.change_pct)}%** قياساً بوسيط آب ${md.years}، لا 75% كما يُتداول.

| أساس المقارنة | المساحة | التغيّر حتى آب ${now.year} (${num(now.km2)} كم²) |
|---|---|---|
| ذروة فيضان ${pk.year} | ${num(pk.km2)} كم² | **${LTR(`−${Math.abs(pk.change_pct)}%`)}** |
| وسيط آب ${md.years} | ${num(md.km2)} كم² | **${LTR(`−${Math.abs(md.change_pct)}%`)}** |

- **ما يُقاس:** Earth Engine يضع مساحة آب ${now.year} عند **${num(now.km2)} كم²**${now.lowest_in_series ? '، وهي الأدنى في السلسلة 2017–2026' : ''}.
- **ما يُنشر:** ${S.arN(cluster.sources, 'مصادر', 'مصدراً')} تذكر نسبة 75% دون ذكر سنة المقارنة. النسبة تصحّ فقط قياساً بذروة فيضان ${pk.year}، وهي سنة استثنائية.
- **ما يُرصد:** مشهدا MODIS بتاريخ ${scenes.scenes[0].date} و${scenes.scenes[1].date} يُظهران الاتجاه نفسه. الرقم يأتي من قياس Earth Engine، لا من تقدير بصري للصورتين.
- **السبب:** ${cmp.cause}

**حدود الأدلة**
${bullets(series.limits)}

**الحالة:** ${hand.line}
` : `
**Direction supported, magnitude overstated.** Surface water in Al-Hammar Marshes has fallen, but by **${Math.abs(md.change_pct)}%** against the August ${md.years} median, not the reported 75%.

| Baseline | Area | Change to August ${now.year} (${num(now.km2)} km²) |
|---|---|---|
| ${pk.year} flood peak | ${num(pk.km2)} km² | **−${Math.abs(pk.change_pct)}%** |
| August median ${md.years} | ${num(md.km2)} km² | **−${Math.abs(md.change_pct)}%** |

- **Measured:** Earth Engine puts August ${now.year} at **${num(now.km2)} km²**${now.lowest_in_series ? ', the lowest in the 2017–2026 series' : ''}.
- **Reported:** ${cluster.sources} sources cite 75% without naming the comparison year. The figure holds only against the ${pk.year} flood peak, an exceptional year.
- **Observed:** the MODIS scenes of ${scenes.scenes[0].date} and ${scenes.scenes[1].date} show the same direction. The number comes from the Earth Engine measurement, not from a visual estimate of the two pictures.
- **Cause:** ${lowerFirst(cmp.cause)}

**Limits of the evidence**
${bullets(series.limits)}

**Status:** ${hand.line}
`;
  yield final(ctx, answer, ev, { charts: [chart], citations: [...cmp.citations, ...cluster.citations, ...scenes.citations], actions: hand.actions });
}

// ─────────────────────────── Q4 · verification status and gaps ───────────────────────────

async function* scVerification(ctx) {
  const { ev, run } = recorder();
  const ar = ctx.ar;
  const vs = run('verification_agent', 'verification_status', ar ? 'كل التطورات' : 'all developments', () => S.verificationStatus(ctx));
  const brief = run('briefing_agent', 'get_brief', 'day=today', () => S.getBrief(ctx, { day: 'today' }));
  const map = S.mapSpec(ctx, { title: ctx.t(L('حالة التحقق حسب الموقع', 'Verification status by place')) });
  ev.push({ agent: SUPERVISOR, tool: 'render_map', args_summary: map.title, result_summary: ar ? `${map.points.length} مواقع على الخريطة` : `${map.points.length} places mapped`, duration_ms: null });
  yield* play(ev);

  const n = vs.developments.length;
  const pend = vs.awaiting_analyst;
  const stage = (id) => ctx.state.cases[id]?.status;
  const where = (r) => (r.proposed_verdict
    ? (stage(r.case_id) === 'returned' ? r.analyst_status : ar ? 'بانتظار المحلِّل في استوديو الدمج' : 'awaiting the analyst in Fusion Studio')
    : r.brief || (r.case_id ? (ar ? 'حكم معتمد، لم يُدرج في الإحاطة بعد' : 'confirmed, not in the brief yet') : ar ? 'محسوم' : 'settled'));
  const note = (p) => (stage(p.case_id) === 'returned' ? (ar ? `، ${p.status}` : `, ${p.status}`) : '');
  const rows = vs.developments.map((r) => `| ${r.title} | ${r.verdict_label}${r.proposed_verdict ? ` · ${ar ? 'المقترح' : 'proposed'}: ${r.proposed_verdict}` : ''} | ${where(r)} |`).join('\n');
  const answer = ar ? `
**${n - pend.length} من ${n} تطورات تحمل حكماً معتمداً${pend.length ? `؛ ${pend.length} بانتظار المحلِّل` : ''}.**

| التطور | الحكم | أين يقف |
|---|---|---|
${rows}

${pend.length ? `**بانتظار المحلِّل**\n${bullets(pend.map((p) => `${p.title}: الحكم المقترح «${p.proposed_verdict}»${note(p)}.`))}\n` : ''}
**الفجوات الاستخبارية في إحاطة اليوم**
${bullets(brief.intelligence_gaps)}

${vs.rule}
` : `
**${n - pend.length} of ${n} developments carry a confirmed verdict${pend.length ? `; ${pend.length} ${pend.length === 1 ? 'awaits' : 'await'} the analyst` : ''}.**

| Development | Verdict | Where it stands |
|---|---|---|
${rows}

${pend.length ? `**Awaiting the analyst**\n${bullets(pend.map((p) => `${p.title}: proposed verdict “${p.proposed_verdict}”${note(p)}.`))}\n` : ''}
**Intelligence gaps in today’s brief**
${bullets(brief.intelligence_gaps)}

${vs.rule}
`;
  yield final(ctx, answer, ev, { charts: [map] });
}

// ─────────────────────────── Q5 · today's brief ───────────────────────────

async function* scBrief(ctx) {
  const { ev, run } = recorder();
  const ar = ctx.ar;
  const b = run('briefing_agent', 'get_brief', 'day=today', () => S.getBrief(ctx, { day: 'today' }));
  run('verification_agent', 'verification_status', ar ? 'ما ينتظر المحلِّل' : 'what awaits the analyst', () => S.verificationStatus(ctx));
  const actions = [];
  const drafted = [];
  for (const id of ['a', 'b']) {
    const cs = ctx.state.cases[id];
    if (cs.status === 'confirmed' && !cs.inBrief) {
      const d = run('briefing_agent', 'draft_brief_entry', `case_id=${id}`, () => S.draftForAnalyst(ctx, 'brief_entry', { case_id: id, rationale: ctx.t(L('حكم معتمد لم يُدرج بعد.', 'A confirmed verdict that is not in the brief yet.')) }));
      if (d.ok) { actions.push(actionOf(d, 'draft_brief_entry')); drafted.push(d); }
    }
  }
  yield* play(ev);

  const kj = b.key_judgments.map((j, i) => `${i + 1}. **${j.verdict} · ${j.confidence}.** ${j.text}`).join('\n');
  const other = bullets(b.other_developments.map((o) => `**${o.place}** ${o.text} (${o.verdict})`));
  const wait = b.awaiting_analyst_verdict;
  const answer = ar ? `
**إحاطة اليوم تحمل ${S.arN(b.reviewed_findings_included, 'نتائج مراجَعة', 'نتيجة مراجَعة')}. الحالة: ${b.status}.**

**الأحكام الرئيسية**
${kj}

**تطورات أخرى**
${other}

${wait.length ? `**لم تدخل الإحاطة بعد**\n${bullets(wait.map((w) => `${w.topic}: ${w.analyst_status}.`))}\n` : ''}${drafted.length ? `\n**مسودات للمحلِّل:** ${drafted.map((d) => `**${d.draft_id}** (${d.label})`).join('، ')}. القرار له؛ لم يُدرج شيء.\n` : ''}
**الفجوات الاستخبارية**
${bullets(b.intelligence_gaps)}

لا تدخل الإحاطةَ إلا نتيجةٌ اعتمد المحلِّل حكمها، واعتماد الإحاطة لرئيس المناوبة.
` : `
**Today’s brief carries ${plural(b.reviewed_findings_included, 'reviewed finding', 'reviewed findings')}. Status: ${b.status}.**

**Key judgments**
${kj}

**Other developments**
${other}

${wait.length ? `**Not in the brief yet**\n${bullets(wait.map((w) => `${w.topic}: ${w.analyst_status}.`))}\n` : ''}${drafted.length ? `\n**Drafts for the analyst:** ${drafted.map((d) => `**${d.draft_id}** (${d.label})`).join(', ')}. The decision is theirs; nothing has been added.\n` : ''}
**Intelligence gaps**
${bullets(b.intelligence_gaps)}

Only a finding whose verdict the analyst has confirmed enters the brief, and the shift lead approves it.
`;
  yield final(ctx, answer, ev, { citations: b.citations, actions });
}

// ─────────────────────────── Q6 · sources and method ───────────────────────────

async function* scSources(ctx) {
  const { ev, run } = recorder();
  const ar = ctx.ar;
  const reg = run('data_agent', 'describe_sources', ar ? 'سجلّ المصادر والمنهج والنطاق' : 'source registry, method and scope', () => S.describeSources(ctx));
  yield* play(ev);
  const rows = reg.sources.map((s) => `| ${s.discipline} | ${s.name} | ${s.via} | ${s.provides} | ${s.limitation} |`).join('\n');
  const answer = ar ? `
**ثلاثة تخصصات، ${S.arN(reg.sources.length, 'مصادر', 'مصدراً')}، وقاعدة واحدة: Earth Engine يقيس، وGemini يفسّر، والمحلِّل يقرّر.**

| التخصص | المصدر | عبر | ما يقدّمه | حدوده |
|---|---|---|---|---|
${rows}

**الأحكام:** ${reg.verdicts.join('، ')}. الحكم المقترح لا يصبح حكماً إلا باعتماد المحلِّل.

**النطاق:** ${reg.scope}
` : `
**Three disciplines, ${reg.sources.length} sources, one rule: Earth Engine measures, Gemini explains, the analyst decides.**

| Discipline | Source | Through | What it provides | Limitation |
|---|---|---|---|---|
${rows}

**Verdicts:** ${reg.verdicts.join(', ')}. A proposed verdict becomes a verdict only when the analyst confirms it.

**Scope:** ${reg.scope}
`;
  yield final(ctx, answer, ev);
}

// ─────────────────────────── one development (from the map) ───────────────────────────

const scDevelopment = (id) => async function* run(ctx) {
  const dev = S.DEVELOPMENTS.find((d) => d.id === id);
  if (dev?.caseId === 'a') { yield* scCaseA(ctx); return; }
  if (dev?.caseId === 'b') { yield* scCaseB(ctx); return; }
  const { ev, run: call } = recorder();
  const ar = ctx.ar;
  const d = call('verification_agent', 'get_development', `development_id=${id}`, () => S.getDevelopment(ctx, { development_id: id }));
  const cluster = call('osint_agent', 'get_report_cluster', `development_id=${id}`, () => S.getReportCluster(ctx, { development_id: id }));
  const map = S.mapSpec(ctx, { ids: [id], title: d.title, focus: id });
  ev.push({ agent: SUPERVISOR, tool: 'render_map', args_summary: d.place, result_summary: ar ? 'موقع واحد على الخريطة' : '1 place mapped', duration_ms: null });
  yield* play(ev);
  const answer = ar ? `
**${d.title}: ${d.verdict_label}${d.confidence ? `، ${d.confidence}` : ''}.**

${d.judgment || d.summary}

- **المكان:** ${d.place}
- **الأدلة:** ${d.evidence.join(' · ')}، ${S.arN(cluster.sources, 'مصادر', 'مصدراً')} في تجميع GDELT
- **المصادر المستشهد بها:** ${d.sources_cited.join('؛ ')}
- **ورد في:** ${d.briefed_in}
` : `
**${d.title}: ${d.verdict_label}${d.confidence ? `, ${d.confidence.toLowerCase()}` : ''}.**

${d.judgment || d.summary}

- **Place:** ${d.place}
- **Evidence:** ${d.evidence.join(' · ')}, ${cluster.sources} sources in the GDELT cluster
- **Sources cited:** ${d.sources_cited.join('; ')}
- **Briefed in:** ${d.briefed_in}
`;
  yield final(ctx, answer, ev, { charts: [map], citations: d.citations });
};

// ─────────────────────────── registry ───────────────────────────

const SCENARIOS = [
  { id: 'watch_picture', tag: 'Q1', runner: scWatchPicture,
    label: L('صورة الرصد الصباحية', 'Morning watch picture'),
    question: L('أعطني صورة الرصد هذا الصباح: ما التطورات قيد المتابعة، وما الجديد، وما الذي ينتظر التحقق؟', 'Give me this morning’s watch picture: what is on watch, what is new, and what still awaits verification?') },
  { id: 'case_a', tag: 'Q2', runner: scCaseA,
    label: L('صورة البصرة: هل الحريق جديد؟', 'Basra image: is the fire new?'),
    question: L('هل الصورة المتداولة لحريق قرب البصرة جديدة؟ تحقّق من أول نشر لها ومما ترصده الأقمار، ثم ضع الحكم في قائمة المحلِّل.', 'Is the fire image circulating near Basra new? Check where it was first published and what the satellites show, then queue the verdict for the analyst.') },
  { id: 'case_b', tag: 'Q3', runner: scCaseB,
    label: L('هور الحمّار: هل نسبة 75% صحيحة؟', 'Al-Hammar Marshes: is 75% right?'),
    question: L('هل تراجعت المياه السطحية في هور الحمّار بنسبة 75% فعلاً؟ قِس ذلك وقارن بالذروة وبالوسيط، ثم ضع الحكم في قائمة المحلِّل.', 'Did surface water in Al-Hammar Marshes really fall by 75%? Measure it, compare against the peak and the median, then queue the verdict for the analyst.') },
  { id: 'verification', tag: 'Q4', runner: scVerification,
    label: L('حالة التحقق والفجوات', 'Verification status and gaps'),
    question: L('أين يقف كل تطور من التحقق، وما الفجوات الاستخبارية المفتوحة؟', 'Where does each development stand on verification, and which intelligence gaps are open?') },
  { id: 'brief_today', tag: 'Q5', runner: scBrief,
    label: L('إحاطة اليوم: ما الجاهز؟', 'Today’s brief: what is ready?'),
    question: L('ما الذي تحمله إحاطة اليوم، وما الذي لم يدخلها بعد، وهل هي جاهزة للاعتماد؟', 'What does today’s brief carry, what is not in it yet, and is it ready for approval?') },
  { id: 'sources', tag: 'Q6', runner: scSources,
    label: L('المصادر والمنهج', 'Sources and method'),
    question: L('ما المصادر التي يعتمد عليها المركز، وما حدود كل منها، وما نطاق عمله؟', 'Which sources does the center rely on, what are the limits of each, and what is its scope?') },
];

export function listScenarios(lang) {
  const l = lang === 'en' ? 'en' : 'ar';
  return SCENARIOS.map((s) => ({ id: s.id, tag: s.tag, label: s.label[l], question: s.question[l] }));
}

/** A chip id, or "dev:<development id>" for a question asked from the map. */
export function getRunner(id) {
  if (typeof id !== 'string') return null;
  if (id.startsWith('dev:')) {
    const dev = id.slice(4);
    return S.DEVELOPMENTS.some((d) => d.id === dev) ? scDevelopment(dev) : null;
  }
  return SCENARIOS.find((s) => s.id === id)?.runner || null;
}
