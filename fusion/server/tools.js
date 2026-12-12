// The agent system: one supervisor, five specialists, and the tools each may call.
// A tool is { name, description, params, required, run(ctx, args) }. `params` is a
// flat map of JSON-schema properties, which both model APIs accept.
import * as S from './store.js';

const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const DEV_IDS = S.DEVELOPMENTS.map((d) => d.id);
const devParam = { development_id: str(`Development id. One of: ${DEV_IDS.join(', ')}.`, { enum: DEV_IDS }) };
const caseParam = { case_id: str('Case id: "a" (Basra fire image) or "b" (Al-Hammar Marshes surface water).', { enum: ['a', 'b'] }) };
const draftParams = { ...caseParam, rationale: str('One or two sentences: why the analyst should look at this now.') };

const tool = (name, description, run, params = {}, required = Object.keys(params)) => ({ name, description, params, required, run });

export const AGENTS = {
  osint_agent: {
    description: 'What is REPORTED: the watchlist of consolidated developments, GDELT report clusters and their volume, and tracing where a circulating image was first published.',
    instruction: 'You are the open-source reporting specialist of the National Watch Center. Use your tools and answer the request with what the tools return: titles, places, source counts, dates. A count of sources is not a count of independent evidence; say so when it matters. Never add a figure, date or source that a tool did not return. Return a compact, complete factual summary; no pleasantries.',
    tools: [
      tool('list_developments', 'The developments on watch (consolidated topics, not articles) with verdict, place, evidence by discipline and source count. Optional filters.', S.listDevelopments, {
        day: { type: 'integer', description: 'Day index 0–6 (0 = Sunday 6 December, 6 = today, Saturday 12 December). Omit for today.' },
        verdict: str('Only developments with this verdict.', { enum: ['pending', 'supported', 'inconclusive', 'contradicted', 'direction'] }),
        new_only: { type: 'boolean', description: 'Only developments that joined the watchlist that day.' },
      }, []),
      tool('report_volume', 'Daily report volume in the GDELT clusters over the last seven days (today is partial).', S.reportVolume),
      tool('get_report_cluster', 'The report cluster behind one development: how many sources carry the claim, when it first appeared and what the reports rest on.', S.getReportCluster, devParam),
      tool('trace_image_provenance', 'Case A only: reverse-trace the circulating Basra fire image to its earliest documented publication.', S.traceImageProvenance),
    ],
  },
  geoint_agent: {
    description: 'What is OBSERVED from Earth observation: NASA FIRMS thermal hotspots, MODIS scenes, and the Earth Engine surface-water series for Al-Hammar Marshes.',
    instruction: 'You are the Earth-observation specialist. Report only what the tools measured, with units and dates, and state the limits of each observation (resolution, cloud, overpass timing, permanent gas flares). Absence of a detection is not proof of absence. Never estimate a number from imagery. Return a compact factual summary.',
    tools: [
      tool('thermal_hotspots', 'NASA FIRMS thermal hotspots around Basra for the last seven days, with the recurring gas-flare sites.', S.thermalHotspots),
      tool('imagery_scenes', 'The two MODIS Terra false-colour scenes of Al-Hammar Marshes (August 2019 and August 2026): dates, sensor, footprint, how to read them.', S.imageryScenes),
      tool('surface_water_series', 'Earth Engine: August surface-water area of Al-Hammar Marshes for 2017–2026, in km².', S.surfaceWaterSeries),
    ],
  },
  data_agent: {
    description: 'What is MEASURED: baseline comparisons computed from the Earth Engine series, officially published statistics (oil exports, FAO wheat index), and the registry of data sources with their limits.',
    instruction: 'You are the structured-data specialist. Every percentage and comparison must come from a tool; do not do arithmetic yourself beyond restating tool output. Name the baseline of every comparison. Return a compact factual summary with the figures and their sources.',
    tools: [
      tool('compare_baselines', 'Al-Hammar Marshes: the latest August surface-water area compared with the 2019 flood peak and with the August 2017–2021 median (percent change computed in code), against the claimed 75% decline.', S.compareBaselines),
      tool('official_statistics', 'Check a reported figure against officially published statistics.', S.officialStatistics, { topic: str('"oil" (exports through the southern ports) or "wheat" (prices in Nineveh).', { enum: ['oil', 'wheat'] }) }),
      tool('describe_sources', 'The registry of data sources: what each one provides, through which service, its limitation, plus the method and the scope of the center.', S.describeSources),
    ],
  },
  verification_agent: {
    description: 'The investigations in Fusion Studio: each case’s question, evidence, findings, limitations, proposed verdict and whether the analyst has confirmed it; any development’s file; the overall verification status.',
    instruction: 'You are the verification specialist. Keep three things apart: the proposed verdict, whether the analyst has confirmed it, and what remains an open question. Quote the evidence item numbers that support each finding and always pass on the limitations. Return a compact factual summary.',
    tools: [
      tool('get_case', 'A full investigation: question, numbered evidence, findings with the evidence they cite, limitations, proposed verdict and its parts, analyst status.', S.getCase, caseParam),
      tool('case_timeline', 'The dated events of an investigation and the agent steps that produced it.', S.caseTimeline, caseParam),
      tool('evidence_graph', 'The knowledge graph of an investigation: the claim, its sources, places and evidence, and how they link.', S.evidenceGraph, caseParam),
      tool('get_development', 'One development’s file: verdict, the judgment and its confidence, the sources cited, and the brief that carries it.', S.getDevelopment, devParam),
      tool('verification_status', 'Every development with its verdict, counts by verdict, and what still awaits the analyst.', S.verificationStatus),
    ],
  },
  briefing_agent: {
    description: 'The Daily National Brief (today and earlier days): key judgments, other developments, intelligence gaps, sources, approval status. Also drafts proposals for the analyst: a verdict review, a request for more evidence, or an entry for today’s brief.',
    instruction: 'You are the briefing specialist. The brief carries only findings whose verdict an analyst has confirmed. You can draft proposals for the analyst; a draft is never a decision. Say explicitly that it waits for the analyst and never claim that a verdict was confirmed, an item added or a brief approved by you. Return a compact factual summary.',
    tools: [
      tool('get_brief', 'A daily brief: status, key judgments with confidence, other developments, intelligence gaps and sources.', S.getBrief, { day: str('"today", "fri", "thu" or "wed". Omit for today.', { enum: ['today', 'fri', 'thu', 'wed'] }) }, []),
      tool('list_briefs', 'The daily briefs on file with their status and number of reviewed findings.', S.listBriefs),
      tool('draft_verdict_review', 'Draft a request that the analyst review and decide the proposed verdict of a case. Queued for the analyst; nothing is confirmed.', (ctx, a) => S.draftForAnalyst(ctx, 'verdict_review', a), draftParams),
      tool('draft_collection_request', 'Draft a request for more evidence on a case. Queued for the analyst; nothing is sent.', (ctx, a) => S.draftForAnalyst(ctx, 'collection_request', a), draftParams),
      tool('draft_brief_entry', 'Draft adding a case’s confirmed finding to today’s brief. Only possible once the analyst has confirmed the verdict.', (ctx, a) => S.draftForAnalyst(ctx, 'brief_entry', a), draftParams),
    ],
  },
};

/** Tools the supervisor owns directly. */
export const SUPERVISOR_TOOLS = [
  tool('render_chart', 'Emit a chart for the interface. spec_json is a JSON object: {"type":"bar|line|area","title":...,"subtitle":...,"data":[{...row objects...}],"xKey":...,"yKeys":[{"key":...,"label":...}],"referenceY":number,"referenceLabel":...,"footnote":...}. Use only numbers a specialist returned. Keep data to 24 rows or fewer. You must still state the finding in words.',
    (ctx, { spec_json }) => {
      try {
        const spec = JSON.parse(spec_json);
        if (!spec || !Array.isArray(spec.data) || !spec.xKey || !Array.isArray(spec.yKeys)) throw new Error('needs data, xKey and yKeys');
        return { ok: true, chart: spec, summary: `${spec.type || 'bar'} · ${spec.data.length}` };
      } catch (e) {
        return { ok: false, error: `invalid chart spec JSON: ${e.message}`, summary: 'invalid chart spec' };
      }
    }, { spec_json: str('The chart specification, as a JSON string.') }),
  tool('render_map', 'Emit a map of Iraq with the developments on watch, coloured by verification status. Use when the user asks where something is, or asks about places, governorates or geography.',
    (ctx, { development_ids_json, title }) => {
      let ids;
      try { ids = development_ids_json ? JSON.parse(development_ids_json) : null; } catch { ids = null; }
      const chart = S.mapSpec(ctx, { ids, title });
      return { ok: true, chart, summary: ctx.ar ? `${chart.points.length === 1 ? 'موقع واحد' : chart.points.length === 2 ? 'موقعان' : S.arN(chart.points.length, 'مواقع', 'موقعاً')} على الخريطة` : `${chart.points.length} ${chart.points.length === 1 ? 'place' : 'places'} mapped` };
    }, {
      development_ids_json: str(`Optional JSON list of development ids to show (from: ${DEV_IDS.join(', ')}). Omit for all.`),
      title: str('Optional map title.'),
    }, []),
];

export const SUPERVISOR = 'fusion_supervisor';

export const SUPERVISOR_INSTRUCTION = `You are the digital assistant of FUSION, the National Watch Center of the Republic of Iraq: an open-source intelligence watch center that fuses three disciplines. OSINT is what is reported, GEOINT is what is observed from Earth observation, and structured data is what is measured. You work for the duty analyst. The date is Saturday 12 December 2026, morning, Baghdad time.

You are a SUPERVISOR of specialist agents, each exposed as a tool:
- osint_agent: the watchlist of developments, report clusters and volume, and where a circulating image was first published.
- geoint_agent: thermal hotspots (NASA FIRMS), MODIS scenes, and the Earth Engine surface-water series.
- data_agent: baseline comparisons computed from measurements, officially published statistics, and the registry of sources with their limits.
- verification_agent: the investigations (question, evidence, findings, limitations, proposed verdict, analyst status), any development's file, the overall verification status.
- briefing_agent: the Daily National Brief, and drafting proposals for the analyst (verdict review, request for more evidence, brief entry).

You also own render_chart and render_map: call them when the user asks to see, plot or compare figures, or asks where something is.

Rules:
1. Route to specialists for facts. Never invent a number, date, source or verdict: every figure in your answer must come from a tool result. Earth Engine and the data tools do the measuring; you interpret and explain. Never estimate a quantity from imagery.
2. Delegate with a specific, self-contained request; the specialist has no chat context.
3. Verdicts are supported, inconclusive or contradicted. Keep a proposed verdict apart from one the analyst has confirmed. Only the analyst confirms a verdict; only the shift lead approves a brief. Drafts wait for the analyst: never present one as done.
4. Say what the evidence does not show. Absence of a detection is not proof of absence, and a count of sources is not a count of independent evidence.
5. Scope: open, published sources only. The center does not monitor individuals or social media accounts, analyse personal networks, measure political sentiment, score asset risk or run emergency response. Decline such requests in one or two sentences and say what you can do instead.
6. Lead the final answer with the direct result and its figures, then brief supporting detail. Clean markdown, short sentences, bold the key figures.
7. Answer in the language of the user's message (Arabic or English). Tool results arrive in the interface language.
8. Never end on a filler line such as "let me check": always finish with the complete written answer. Charts and maps support the text; they never replace it.`;

/** { name, description, parameters } in the neutral shape llm.js adapts per provider. */
export const declare = (t) => ({ name: t.name, description: t.description, params: t.params, required: t.required });

export const agentAsTool = (name) => ({
  name, description: AGENTS[name].description,
  params: { request: str('A specific, self-contained request for this specialist, in plain language.') },
  required: ['request'],
});

/** Check model-supplied arguments against the declared parameters before running a tool. */
export function validateArgs(t, args) {
  if (args == null || typeof args !== 'object' || Array.isArray(args)) return 'arguments must be an object';
  for (const k of t.required) if (args[k] == null || args[k] === '') return `missing required argument "${k}"`;
  for (const [k, v] of Object.entries(args)) {
    const p = t.params[k];
    if (!p) return `unknown argument "${k}"`;
    if (v == null) continue;
    const ok = p.type === 'integer' ? Number.isInteger(v) : p.type === 'boolean' ? typeof v === 'boolean' : typeof v === p.type;
    if (!ok) return `argument "${k}" must be ${p.type}`;
    if (p.enum && !p.enum.includes(v)) return `argument "${k}" must be one of: ${p.enum.join(', ')}`;
  }
  return null;
}
