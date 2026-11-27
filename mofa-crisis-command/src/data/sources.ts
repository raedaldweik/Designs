/**
 * Data-source catalogue. The external feeds listed here are real, publicly documented services;
 * the operational numbers shown against them (volumes, latency, status) are SYNTHETIC for the demo.
 * "Internal" sources are ministry-owned systems and are entirely simulated.
 */
export type SourceCat = 'hazard' | 'conflict' | 'humanitarian' | 'news' | 'mobility' | 'baseline' | 'internal';
export type Access = 'Open' | 'Free key' | 'Licensed' | 'Internal';

export const CAT_META: Record<SourceCat, { label: string; color: string }> = {
  hazard: { label: 'Natural hazards', color: 'var(--c-orange)' },
  conflict: { label: 'Conflict & security', color: 'var(--c-rose)' },
  humanitarian: { label: 'Humanitarian', color: 'var(--c-aqua)' },
  news: { label: 'News & advisories', color: '#b9c2cf' },
  mobility: { label: 'Aviation & mobility', color: 'var(--c-blue)' },
  baseline: { label: 'Population & baseline', color: 'var(--c-gold)' },
  internal: { label: 'Ministry systems', color: '#e3cfa0' },
};

export interface Source {
  id: string;
  name: string;
  publisher: string;
  cat: SourceCat;
  gives: string;
  access: Access;
  method: string;
  cadence: string;
  /** typical delay between the real-world event and the record landing, minutes */
  latencyMin: number;
  /** records ingested in the last 24 h */
  records24h: number;
  status: 'live' | 'degraded' | 'scheduled';
  /** minutes since last successful sync */
  lastSyncMin: number;
  reliability: number;
  table: string;
  sample?: Record<string, unknown>;
}

export const SOURCES: Source[] = [
  // ── natural hazards
  {
    id: 'usgs', name: 'USGS Earthquake Hazards', publisher: 'U.S. Geological Survey', cat: 'hazard',
    gives: 'Global earthquakes with magnitude, depth, ShakeMap intensity and PAGER impact estimates',
    access: 'Open', method: 'GeoJSON feed · FDSN event API', cadence: 'Every minute', latencyMin: 12, records24h: 412,
    status: 'live', lastSyncMin: 0.4, reliability: 0.99, table: 'raw.usgs_events',
    sample: { id: 'us7000r4kq', mag: 6.9, place: '14 km SW of Seferihisar, Turkey', depth_km: 12.4, alert: 'orange', mmi: 8.1, tsunami: 0 },
  },
  {
    id: 'emsc', name: 'EMSC SeismicPortal', publisher: 'Euro-Mediterranean Seismological Centre', cat: 'hazard',
    gives: 'Fast preliminary earthquake solutions for the Euro-Mediterranean region and worldwide',
    access: 'Open', method: 'WebSocket stream · FDSN', cadence: 'Streaming', latencyMin: 2, records24h: 688,
    status: 'live', lastSyncMin: 0.1, reliability: 0.97, table: 'raw.emsc_events',
    sample: { unid: '20261127_0000214', mag: 6.8, magtype: 'mw', flynn_region: 'WESTERN TURKEY', depth: 14, action: 'create' },
  },
  {
    id: 'gdacs', name: 'GDACS', publisher: 'UN OCHA & European Commission JRC', cat: 'hazard',
    gives: 'Multi-hazard alerts (earthquake, cyclone, flood, volcano, drought, wildfire) with automatic impact scoring',
    access: 'Open', method: 'RSS · GeoJSON API', cadence: 'Every 6 min', latencyMin: 20, records24h: 96,
    status: 'live', lastSyncMin: 2.1, reliability: 0.98, table: 'raw.gdacs_alerts',
    sample: { eventtype: 'EQ', alertlevel: 'Red', alertscore: 2.6, country: 'Türkiye', population_mmi6: 3240000 },
  },
  {
    id: 'jtwc', name: 'Tropical cyclone advisories', publisher: 'JTWC · NOAA NHC · IBTrACS', cat: 'hazard',
    gives: 'Track, intensity and wind-radii forecasts for every active tropical cyclone',
    access: 'Open', method: 'Advisory bulletins · ATCF files', cadence: 'Every 6 h', latencyMin: 30, records24h: 38,
    status: 'live', lastSyncMin: 48, reliability: 0.97, table: 'raw.tc_advisories',
  },
  {
    id: 'glofas', name: 'GloFAS flood forecasts', publisher: 'Copernicus Emergency Management Service', cat: 'hazard',
    gives: 'River discharge forecasts and return-period exceedance for major basins worldwide',
    access: 'Free key', method: 'Climate Data Store API', cadence: 'Daily', latencyMin: 360, records24h: 21_400,
    status: 'live', lastSyncMin: 190, reliability: 0.95, table: 'raw.glofas_discharge',
  },
  {
    id: 'firms', name: 'NASA FIRMS', publisher: 'NASA', cat: 'hazard',
    gives: 'Active-fire and thermal anomaly detections from VIIRS and MODIS',
    access: 'Free key', method: 'REST API (CSV)', cadence: 'Every 3 h', latencyMin: 180, records24h: 58_300,
    status: 'live', lastSyncMin: 74, reliability: 0.96, table: 'raw.firms_hotspots',
  },
  {
    id: 'vaac', name: 'Volcanic ash advisories', publisher: 'VAAC network · Smithsonian GVP', cat: 'hazard',
    gives: 'Ash-cloud extent, height and aviation colour code for erupting volcanoes',
    access: 'Open', method: 'Advisory bulletins', cadence: 'Event-driven', latencyMin: 25, records24h: 14,
    status: 'live', lastSyncMin: 31, reliability: 0.96, table: 'raw.vaac_advisories',
  },
  {
    id: 'meteo', name: 'Open-Meteo', publisher: 'Open-Meteo (national weather models)', cat: 'hazard',
    gives: 'Hourly weather forecasts and severe-weather parameters for any coordinate',
    access: 'Open', method: 'REST API', cadence: 'Hourly', latencyMin: 60, records24h: 9_600,
    status: 'live', lastSyncMin: 22, reliability: 0.94, table: 'raw.weather_forecast',
  },
  // ── conflict & security
  {
    id: 'acled', name: 'ACLED', publisher: 'Armed Conflict Location & Event Data', cat: 'conflict',
    gives: 'Geocoded political violence and protest events with actors and event types',
    access: 'Licensed', method: 'REST API', cadence: 'Weekly · some regions daily', latencyMin: 1440, records24h: 5_840,
    status: 'live', lastSyncMin: 380, reliability: 0.95, table: 'raw.acled_events',
    sample: { event_date: '2026-11-26', event_type: 'Battles', admin1: 'North Darfur', location: 'El Fasher', geo_precision: 1 },
  },
  {
    id: 'gdelt', name: 'GDELT 2.0', publisher: 'The GDELT Project', cat: 'conflict',
    gives: 'Worldwide news events, themes, locations and tone in 100+ languages',
    access: 'Open', method: 'Public BigQuery dataset · 15-min files', cadence: 'Every 15 min', latencyMin: 15, records24h: 512_000,
    status: 'live', lastSyncMin: 6, reliability: 0.82, table: 'raw.gdelt_gkg',
    sample: { DATE: '20261127114500', V2Themes: 'NATURAL_DISASTER_EARTHQUAKE', V2Locations: '4#Izmir, Turkey', V2Tone: -7.4, SourceLanguage: 'tur' },
  },
  // ── humanitarian
  {
    id: 'reliefweb', name: 'ReliefWeb', publisher: 'UN OCHA', cat: 'humanitarian',
    gives: 'Situation reports, flash updates, maps and disaster records from 4,000+ organisations',
    access: 'Open', method: 'REST API', cadence: 'Continuous', latencyMin: 70, records24h: 1_180,
    status: 'live', lastSyncMin: 4, reliability: 0.97, table: 'raw.reliefweb_reports',
  },
  {
    id: 'hdx', name: 'HDX Humanitarian API', publisher: 'UN OCHA Centre for Humanitarian Data', cat: 'humanitarian',
    gives: 'People in need, population, food security and operational presence by admin area',
    access: 'Free key', method: 'REST API (HAPI)', cadence: 'Daily', latencyMin: 1440, records24h: 14_200,
    status: 'live', lastSyncMin: 310, reliability: 0.96, table: 'raw.hapi_indicators',
  },
  {
    id: 'fts', name: 'Financial Tracking Service', publisher: 'UN OCHA', cat: 'humanitarian',
    gives: 'Humanitarian funding flows by donor, recipient, plan and sector',
    access: 'Open', method: 'REST API', cadence: 'Daily', latencyMin: 1440, records24h: 2_260,
    status: 'live', lastSyncMin: 520, reliability: 0.98, table: 'raw.fts_flows',
  },
  {
    id: 'dtm', name: 'Displacement Tracking Matrix', publisher: 'IOM', cat: 'humanitarian',
    gives: 'Internal displacement figures and flow monitoring by location',
    access: 'Free key', method: 'REST API', cadence: 'Per assessment round', latencyMin: 2880, records24h: 3_400,
    status: 'live', lastSyncMin: 610, reliability: 0.93, table: 'raw.dtm_idp',
  },
  {
    id: 'unhcr', name: 'Refugee Data Finder', publisher: 'UNHCR', cat: 'humanitarian',
    gives: 'Refugee, asylum-seeker and returnee statistics by origin and country of asylum',
    access: 'Open', method: 'REST API', cadence: 'Monthly · operational portals weekly', latencyMin: 10080, records24h: 860,
    status: 'scheduled', lastSyncMin: 1310, reliability: 0.97, table: 'raw.unhcr_population',
  },
  {
    id: 'who', name: 'Disease Outbreak News', publisher: 'World Health Organization', cat: 'humanitarian',
    gives: 'Verified outbreak notifications with case counts and risk assessments',
    access: 'Open', method: 'OData API', cadence: 'Event-driven', latencyMin: 2880, records24h: 9,
    status: 'live', lastSyncMin: 58, reliability: 0.98, table: 'raw.who_don',
  },
  {
    id: 'ipc', name: 'IPC food security', publisher: 'IPC Global Platform · FEWS NET', cat: 'humanitarian',
    gives: 'Acute food insecurity phase classification and projections by area',
    access: 'Free key', method: 'REST API', cadence: 'Per analysis cycle', latencyMin: 20160, records24h: 240,
    status: 'scheduled', lastSyncMin: 1440, reliability: 0.96, table: 'raw.ipc_phases',
  },
  // ── news & advisories
  {
    id: 'newswire', name: 'Regional newswires', publisher: 'QNA · Al Jazeera · agency feeds', cat: 'news',
    gives: 'Arabic and English breaking news from regional and international desks',
    access: 'Licensed', method: 'RSS · licensed wire API', cadence: 'Streaming', latencyMin: 5, records24h: 18_700,
    status: 'live', lastSyncMin: 0.6, reliability: 0.9, table: 'raw.news_articles',
  },
  {
    id: 'advisories', name: 'Partner travel advisories', publisher: 'Foreign ministries (UK, US and others)', cat: 'news',
    gives: 'Country advisory levels and change history published by partner governments',
    access: 'Open', method: 'REST API · RSS', cadence: 'Hourly', latencyMin: 60, records24h: 310,
    status: 'live', lastSyncMin: 17, reliability: 0.97, table: 'raw.partner_advisories',
  },
  {
    id: 'social', name: 'Public social channels', publisher: 'Public posts & official accounts', cat: 'news',
    gives: 'Early eyewitness signals and official statements from verified public accounts',
    access: 'Licensed', method: 'Platform APIs', cadence: 'Streaming', latencyMin: 1, records24h: 604_000,
    status: 'degraded', lastSyncMin: 9, reliability: 0.61, table: 'raw.social_posts',
  },
  // ── aviation & mobility
  {
    id: 'opensky', name: 'OpenSky Network', publisher: 'OpenSky Network', cat: 'mobility',
    gives: 'Live aircraft positions used to detect cancellations, diversions and airspace closures',
    access: 'Free key', method: 'REST API · state vectors', cadence: 'Every 10 s', latencyMin: 1, records24h: 46_800,
    status: 'live', lastSyncMin: 0.2, reliability: 0.88, table: 'raw.flight_states',
  },
  {
    id: 'notam', name: 'NOTAM & airport status', publisher: 'ICAO · national AIS providers', cat: 'mobility',
    gives: 'Airspace restrictions, runway closures and airport operating status',
    access: 'Licensed', method: 'REST API', cadence: 'Every 5 min', latencyMin: 10, records24h: 7_300,
    status: 'live', lastSyncMin: 3, reliability: 0.93, table: 'raw.notams',
  },
  // ── population & baseline
  {
    id: 'worldpop', name: 'WorldPop', publisher: 'University of Southampton', cat: 'baseline',
    gives: 'Gridded population by age and sex at 100 m — the basis for every exposure estimate',
    access: 'Open', method: 'Raster tiles (annual)', cadence: 'Annual', latencyMin: 0, records24h: 0,
    status: 'scheduled', lastSyncMin: 20160, reliability: 0.95, table: 'ref.worldpop_grid',
  },
  {
    id: 'inform', name: 'INFORM Risk & Severity', publisher: 'European Commission JRC', cat: 'baseline',
    gives: 'Country vulnerability, coping capacity and crisis-severity indices',
    access: 'Open', method: 'REST API', cadence: 'Monthly', latencyMin: 0, records24h: 0,
    status: 'scheduled', lastSyncMin: 12960, reliability: 0.97, table: 'ref.inform_index',
  },
  {
    id: 'osm', name: 'OpenStreetMap', publisher: 'OpenStreetMap contributors', cat: 'baseline',
    gives: 'Hospitals, airports, roads and shelters for route planning and needs analysis',
    access: 'Open', method: 'Planet extracts', cadence: 'Weekly', latencyMin: 0, records24h: 0,
    status: 'scheduled', lastSyncMin: 5760, reliability: 0.9, table: 'ref.osm_infrastructure',
  },
  // ── ministry systems (simulated)
  {
    id: 'registry', name: 'Consular registry', publisher: 'Consular Affairs', cat: 'internal',
    gives: 'Citizens registered abroad: location, travel dates, contact channel and check-in status',
    access: 'Internal', method: 'Change-data-capture stream', cadence: 'Streaming', latencyMin: 1, records24h: 3_920,
    status: 'live', lastSyncMin: 0.3, reliability: 1, table: 'consular.registrations',
  },
  {
    id: 'cables', name: 'Mission situation reports', publisher: 'Embassies & consulates', cat: 'internal',
    gives: 'Free-text reports from missions on local conditions, staff safety and operating status',
    access: 'Internal', method: 'Document ingestion', cadence: 'Event-driven', latencyMin: 30, records24h: 64,
    status: 'live', lastSyncMin: 11, reliability: 1, table: 'missions.sitreps',
  },
  {
    id: 'hotline', name: 'Consular hotline', publisher: 'Consular call centre', cat: 'internal',
    gives: 'Calls and messages from citizens, transcribed and categorised by need',
    access: 'Internal', method: 'Contact-centre export', cadence: 'Every 5 min', latencyMin: 5, records24h: 1_460,
    status: 'live', lastSyncMin: 2, reliability: 1, table: 'consular.hotline_cases',
  },
  {
    id: 'ledger', name: 'Aid commitments ledger', publisher: 'International Cooperation', cat: 'internal',
    gives: 'Commitments and disbursements by recipient, sector and implementing channel',
    access: 'Internal', method: 'Nightly batch', cadence: 'Daily', latencyMin: 720, records24h: 180,
    status: 'live', lastSyncMin: 420, reliability: 1, table: 'aid.fact_commitments',
  },
  {
    id: 'flightops', name: 'Relief & charter flight ops', publisher: 'Air bridge coordination cell', cat: 'internal',
    gives: 'Relief rotations, manifests, cargo tonnage and charter availability',
    access: 'Internal', method: 'Operations system API', cadence: 'Every 5 min', latencyMin: 5, records24h: 92,
    status: 'live', lastSyncMin: 4, reliability: 1, table: 'ops.flight_rotations',
  },
];

export const sourceById = (id: string) => SOURCES.find((s) => s.id === id);

const raw = SOURCES.reduce((s, x) => s + x.records24h, 0);

/** The 24-hour signal funnel — each step is a model or rule in the pipeline. */
export const FUNNEL = [
  { key: 'Raw signals', value: raw, how: `${SOURCES.length} sources` },
  { key: 'Crisis-relevant', value: 48_600, how: 'Relevance classifier' },
  { key: 'Geolocated events', value: 3_912, how: 'Geoparser + classifier' },
  { key: 'Fused incidents', value: 312, how: 'Entity resolution' },
  { key: 'Crises on watch', value: 13, how: 'Priority score ≥ 40' },
];

export const PIPELINE = [
  { key: 'Ingest', desc: 'Stream and batch connectors pull every source on its own cadence', stat: `${(raw / 1e6).toFixed(2)}M records / 24 h`, gcp: 'Pub/Sub · Cloud Run jobs · Datastream' },
  { key: 'Normalise', desc: 'Common event schema; translate 100+ languages; extract locations', stat: '104 languages', gcp: 'Dataflow · Gemini · BigQuery' },
  { key: 'Fuse', desc: 'Embed, cluster and deduplicate signals into single incidents', stat: '92 : 1 reduction', gcp: 'BigQuery vector search' },
  { key: 'Enrich', desc: 'Join population, vulnerability, citizens and mission locations', stat: '6 ms median geo-join', gcp: 'BigQuery GIS · Earth Engine' },
  { key: 'Score & forecast', desc: 'Severity, priority and forward-looking models', stat: '7 models in production', gcp: 'BigQuery ML · Vertex AI' },
  { key: 'Reason & act', desc: 'Agents draft briefs, plans and advisories for human approval', stat: '7 agents · 14 tools', gcp: 'Gemini · Agent Development Kit' },
];

/** Synthetic rolling signal tape for the "live stream" panel. */
export interface Signal {
  src: string;
  type: string;
  where: string;
  text: string;
  conf: number;
  kept: boolean;
}
export const SIGNALS: Signal[] = [
  { src: 'emsc', type: 'Earthquake', where: 'Western Türkiye', text: 'M5.1 aftershock, depth 9 km', conf: 0.98, kept: true },
  { src: 'gdelt', type: 'Earthquake', where: 'İzmir, Türkiye', text: 'Search teams reach collapsed building in Bayraklı', conf: 0.91, kept: true },
  { src: 'social', type: 'Not relevant', where: '—', text: 'Football transfer rumour thread', conf: 0.97, kept: false },
  { src: 'opensky', type: 'Aviation', where: 'Bali, Indonesia', text: 'DPS: 3 further departures cancelled', conf: 0.9, kept: true },
  { src: 'registry', type: 'Citizen check-in', where: 'Çeşme, Türkiye', text: 'Family of four confirmed safe', conf: 1, kept: true },
  { src: 'newswire', type: 'Conflict', where: 'South Lebanon', text: 'Schools closed for second day in Nabatieh', conf: 0.88, kept: true },
  { src: 'gdacs', type: 'Tropical cyclone', where: 'Bay of Bengal', text: 'TC 05B alert score raised to 2.5', conf: 0.95, kept: true },
  { src: 'social', type: 'Duplicate', where: 'İzmir, Türkiye', text: 'Repost of verified collapse footage', conf: 0.93, kept: false },
  { src: 'acled', type: 'Conflict', where: 'North Darfur, Sudan', text: 'Battle event geocoded near El Fasher', conf: 0.94, kept: true },
  { src: 'hotline', type: 'Assistance request', where: 'Bali, Indonesia', text: 'Rebooking help requested, 2 travellers', conf: 1, kept: true },
  { src: 'reliefweb', type: 'Flood', where: 'Sindh, Pakistan', text: 'Situation report #9 published', conf: 0.96, kept: true },
  { src: 'gdelt', type: 'Not relevant', where: '—', text: 'Market commentary mentions "earthquake" figuratively', conf: 0.89, kept: false },
  { src: 'notam', type: 'Aviation', where: 'İzmir, Türkiye', text: 'ADB restricted to relief and state flights', conf: 0.99, kept: true },
  { src: 'who', type: 'Disease outbreak', where: 'North Kivu, DR Congo', text: 'Cholera update: vaccination round begins', conf: 0.97, kept: true },
  { src: 'meteo', type: 'Severe storm', where: 'London, UK', text: 'Gust forecast revised down to 105 km/h', conf: 0.86, kept: true },
  { src: 'cables', type: 'Mission report', where: 'Beirut, Lebanon', text: 'Embassy reports hotline volume easing', conf: 1, kept: true },
  { src: 'dtm', type: 'Displacement', where: 'Herat, Afghanistan', text: '5,900 arrivals recorded at border points', conf: 0.92, kept: true },
  { src: 'newswire', type: 'Earthquake', where: 'İzmir, Türkiye', text: 'Authorities open 14 temporary shelters', conf: 0.9, kept: true },
];
