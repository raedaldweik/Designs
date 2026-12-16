import type {
  AuditEvent,
  AuditVerify,
  DocCapabilities,
  GrowResult,
  RiskReport,
  Classification,
  Connector,
  ConnectorImportRequest,
  ConnectorTestResult,
  CreateRunRequest,
  DataPassport,
  DatasetClassification,
  DocPage,
  DocPolicyPatch,
  DocumentSummary,
  GraphAnswer,
  GraphAskRequest,
  GraphOverview,
  AskAnswer,
  AskStatus,
  Cohort,
  CohortSpec,
  DecryptResult,
  IdentityInfo,
  Insights,
  KeyRing,
  ReidRequest,
  ReidResult,
  UserId,
  DestinationView,
  Health,
  Method,
  Policy,
  PolicyCatalog,
  PolicyCatalogPatch,
  PolicyPatchRequest,
  PreviewPage,
  Run,
  RunEvent,
  RunPreview,
  Settings,
  SourceSummary,
  TransformRequest,
  UploadResponse,
  ValidationReport,
} from './types';

/** Backend origin. Override with NEXT_PUBLIC_API_URL for non-local deployments. */
export function apiBase(): string {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  if (typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:8000`;
  return 'http://localhost:8000';
}

export class ApiError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let code = 'HTTP_ERROR';
  let message = `Request failed (${res.status})`;
  let extra: Record<string, unknown> | undefined;
  try {
    const body = await res.json();
    const d = body?.detail;
    if (d && typeof d === 'object' && !Array.isArray(d)) {
      code = d.code ?? code;
      message = d.message ?? message;
      extra = d.extra;
    } else if (typeof d === 'string') {
      message = d;
    } else if (Array.isArray(d) && d[0]?.msg) {
      code = 'VALIDATION_ERROR';
      message = d.map((x: { msg: string }) => x.msg).join('; ');
    }
  } catch {
    /* non-JSON error body */
  }
  return new ApiError(res.status, code, message, extra);
}

/**
 * Who the client is acting as. Sent with every request as X-DS-User; the engine applies that role's
 * limits. Separation of roles, not authentication: a deployment puts single sign-on in front.
 */
let actingUser: UserId = 'privacy';
export const setActingUser = (id: UserId) => {
  actingUser = id;
};
export const getActingUser = (): UserId => actingUser;
/** Query-string form of the acting identity, for plain links and downloads that cannot carry a header. */
export const actingHeader = (): Record<string, string> => ({ 'X-DS-User': actingUser });

/** A download that carries the acting identity, which a plain link cannot. */
export async function download(path: string, filename: string): Promise<void> {
  const res = await fetch(`${apiBase()}/api${path}`, { headers: actingHeader(), cache: 'no-store' });
  if (!res.ok) throw await parseError(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api${path}`, {
      ...init,
      headers: {
        ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...actingHeader(),
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'BACKEND_UNREACHABLE', 'The engine is not reachable. Start the backend on port 8000.');
  }
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

const post = <T,>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    s.set(k, String(v));
  }
  const out = s.toString();
  return out ? `?${out}` : '';
}

export const api = {
  health: () => request<Health>('/health'),

  sources: () => request<{ sources: SourceSummary[] }>('/sources').then((r) => r.sources),
  patchSource: (id: string, body: { classification?: Classification | null; name?: string }) =>
    request<SourceSummary>(`/sources/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteSource: (id: string) => request<{ ok: boolean }>(`/sources/${id}`, { method: 'DELETE' }),
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    form.append('attestation', 'true');
    form.append('synthetic_attestation', 'true');
    return request<UploadResponse>('/sources/upload', { method: 'POST', body: form });
  },
  sourcePreview: (id: string, table: string, p: { page?: number; page_size?: number; reveal?: boolean }) =>
    request<PreviewPage>(`/sources/${id}/tables/${encodeURIComponent(table)}/preview${qs(p)}`),
  sampleSpreadsheetUrl: () => `${apiBase()}/api/sample-spreadsheet`,

  connectors: () => request<{ connectors: Connector[] }>('/connectors').then((r) => r.connectors),
  testConnector: (id: string, params: Record<string, string | number>) =>
    post<ConnectorTestResult>(`/connectors/${id}/test`, { params }),
  importConnector: (id: string, body: ConnectorImportRequest) => post<UploadResponse>(`/connectors/${id}/import`, body),

  createRun: (body: CreateRunRequest) => post<Run>('/runs', body),
  runs: (limit = 50) => request<{ runs: Run[] }>(`/runs${qs({ limit })}`).then((r) => r.runs),
  run: (id: string) => request<Run>(`/runs/${id}`),
  scan: (id: string) => post<Run>(`/runs/${id}/scan`),
  cancel: (id: string) => post<Run>(`/runs/${id}/cancel`),
  retry: (id: string) => post<Run>(`/runs/${id}/retry`),
  eventsList: (id: string, after = 0, limit = 500) =>
    request<{ events: RunEvent[] }>(`/runs/${id}/events/list${qs({ after, limit })}`).then((r) => r.events),
  eventsUrl: (id: string, after = 0) => `${apiBase()}/api/runs/${id}/events${qs({ after })}`,

  policy: (id: string) => request<Policy>(`/runs/${id}/policy`),
  patchPolicy: (id: string, body: PolicyPatchRequest) =>
    request<Policy>(`/runs/${id}/policy`, { method: 'PATCH', body: JSON.stringify(body) }),
  applyAll: (id: string, action: Method | 'RECOMMENDED') => post<Policy>(`/runs/${id}/policy/apply-all`, { action }),
  approve: (id: string, policy_version: number) => post<Run>(`/runs/${id}/approve`, { policy_version }),

  preview: (id: string, p: { table?: string; page?: number; page_size?: number; reveal?: boolean }) =>
    request<RunPreview>(`/runs/${id}/preview${qs(p)}`),
  transform: (id: string, body: TransformRequest) => post<Run>(`/runs/${id}/transform`, body),
  validation: (id: string) => request<ValidationReport>(`/runs/${id}/validation`),
  destination: (id: string) => request<DestinationView>(`/runs/${id}/destination`),
  exportUrl: (id: string, format: 'xlsx' | 'csv') => `${apiBase()}/api/runs/${id}/export${qs({ format })}`,
  passport: (id: string) => request<DataPassport>(`/runs/${id}/metadata`),
  passportUrl: (id: string) => `${apiBase()}/api/runs/${id}/metadata?download=1`,

  audit: (p: { run_id?: string; limit?: number } = {}) =>
    request<{ events: AuditEvent[] }>(`/audit${qs(p)}`).then((r) => r.events),
  auditExportUrl: (runId?: string | null) => `${apiBase()}/api/audit/export${qs({ run_id: runId })}`,

  catalog: () => request<PolicyCatalog>('/policy'),
  patchCatalog: (body: PolicyCatalogPatch) => request<PolicyCatalog>('/policy', { method: 'PATCH', body: JSON.stringify(body) }),
  classification: (sourceId: string) => request<DatasetClassification>(`/sources/${sourceId}/classification`),

  documents: () => request<{ documents: DocumentSummary[] }>('/documents').then((r) => r.documents),
  document: (id: string) => request<DocumentSummary>(`/documents/${id}`),
  uploadDocument: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    form.append('attestation', 'true');
    return request<DocumentSummary>('/documents', { method: 'POST', body: form });
  },
  deleteDocument: (id: string) => request<{ ok: boolean }>(`/documents/${id}`, { method: 'DELETE' }),
  documentPage: (id: string, page: number) => request<DocPage>(`/documents/${id}/pages/${page}`),
  documentImageUrl: (id: string, page: number, side: 'original' | 'protected', v: string | number, reveal = false) =>
    `${apiBase()}/api/documents/${id}/pages/${page}/${side}.png${qs({ v, reveal: side === 'original' && reveal ? true : undefined })}`,
  patchDocumentPolicy: (id: string, body: DocPolicyPatch) =>
    request<DocumentSummary>(`/documents/${id}/policy`, { method: 'PATCH', body: JSON.stringify(body) }),
  approveDocument: (id: string) => post<DocumentSummary>(`/documents/${id}/approve`),
  documentDownloadUrl: (id: string) => `${apiBase()}/api/documents/${id}/download`,
  documentManifestUrl: (id: string) => `${apiBase()}/api/documents/${id}/manifest`,
  sampleDocumentUrl: (kind?: 'text' | 'scanned' | 'picture') => `${apiBase()}/api/sample-document${kind && kind !== 'text' ? `?kind=${kind}` : ''}`,

  graph: (runId?: string | null) => request<GraphOverview>(`/graph${qs({ run_id: runId })}`),
  askGraph: (body: GraphAskRequest) => post<GraphAnswer>('/graph/ask', body),

  reopen: (id: string) => post<Run>(`/runs/${id}/revise`),
  refreshRun: (id: string) => post<Run>(`/runs/${id}/refresh`),
  standingApproval: (id: string, enabled: boolean) => post<Run>(`/runs/${id}/standing-approval`, { enabled }),
  schedule: (id: string, every: 'off' | 'hourly' | 'daily') => post<Run>(`/runs/${id}/schedule`, { every }),
  growSource: (customers = 250) => post<GrowResult>('/sources/seeded/grow', { customers }),
  risk: (id: string) => request<RiskReport>(`/runs/${id}/risk`),
  auditVerify: () => request<AuditVerify>('/audit/verify'),
  docCapabilities: () => request<DocCapabilities>('/documents/capabilities'),

  identity: () => request<IdentityInfo>('/identity'),

  insights: (runId?: string | null) => request<Insights>(`/insights/churn${qs({ run_id: runId })}`),
  cohort: (spec: CohortSpec) => request<Cohort>(`/insights/cohort${qs({ ...spec })}`),
  askStatus: () => request<AskStatus>('/ask'),
  ask: (body: { question: string; context?: Record<string, unknown> | null; history?: { question: string; answer: string }[]; provider?: 'rules' }) =>
    post<AskAnswer>('/ask', body),

  reidRequests: () => request<{ requests: ReidRequest[] }>('/reid/requests').then((r) => r.requests),
  createReid: (body: { tokens: string[]; purpose: string; label?: string; run_id?: string | null }) => post<ReidRequest>('/reid/requests', body),
  approveReid: (id: string, note?: string) => post<ReidRequest>(`/reid/requests/${id}/approve`, { note: note || null }),
  rejectReid: (id: string, reason: string) => post<ReidRequest>(`/reid/requests/${id}/reject`, { reason }),
  reidResult: (id: string) => request<ReidResult>(`/reid/requests/${id}/result`),

  keys: () => request<KeyRing>('/keys'),
  rotateKeys: () => post<KeyRing>('/keys/rotate', { confirm: 'ROTATE' }),
  decrypt: (token: string) => post<DecryptResult>('/keys/decrypt', { token }),

  settings: () => request<Settings>('/settings'),
  patchSettings: (body: { fault_injection_enabled?: boolean; four_eyes?: boolean; detectors?: { id: string; enabled: boolean }[] }) =>
    request<Settings>('/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  reset: () => post<{ ok: boolean; seeded: { tables: number; rows: number } }>('/demo/reset', { confirm: 'RESET' }),
};

/**
 * Minimal Server-Sent-Events client over fetch so every named event type is
 * delivered (EventSource.onmessage only receives unnamed events). Reconnects
 * with the last seen sequence and falls back to list polling.
 */
export function subscribeRunEvents(
  runId: string,
  startAfter: number,
  onEvent: (e: RunEvent) => void,
  onStatus?: (s: 'live' | 'reconnecting' | 'polling') => void,
): () => void {
  let stopped = false;
  let last = startAfter;
  let controller: AbortController | null = null;
  let failures = 0;

  const deliver = (e: RunEvent) => {
    if (e.seq <= last) return;
    last = e.seq;
    onEvent(e);
  };

  const pollOnce = async () => {
    try {
      const events = await api.eventsList(runId, last, 500);
      events.forEach(deliver);
    } catch {
      /* next tick */
    }
  };

  const loop = async () => {
    while (!stopped) {
      controller = new AbortController();
      try {
        const res = await fetch(api.eventsUrl(runId, last), {
          signal: controller.signal,
          headers: { Accept: 'text/event-stream', ...actingHeader() },
          cache: 'no-store',
        });
        if (!res.ok || !res.body) throw new Error('stream unavailable');
        failures = 0;
        onStatus?.('live');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx: number;
          while ((idx = buffer.search(/\r?\n\r?\n/)) >= 0) {
            const block = buffer.slice(0, idx);
            buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '');
            const data = block
              .split(/\r?\n/)
              .filter((l) => l.startsWith('data:'))
              .map((l) => l.slice(5).trimStart())
              .join('\n');
            if (!data) continue;
            try {
              deliver(JSON.parse(data) as RunEvent);
            } catch {
              /* ignore malformed frame */
            }
          }
        }
      } catch {
        if (stopped) return;
      }
      if (stopped) return;
      failures += 1;
      onStatus?.(failures > 2 ? 'polling' : 'reconnecting');
      await pollOnce();
      await new Promise((r) => setTimeout(r, Math.min(4000, 400 * failures)));
    }
  };

  void loop();
  return () => {
    stopped = true;
    controller?.abort();
  };
}
