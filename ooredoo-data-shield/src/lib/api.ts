import type {
  AssistantRequest,
  AssistantResponse,
  AuditEvent,
  ChurnAnalytics,
  Comparison,
  CreateRunRequest,
  DestinationOption,
  DestinationView,
  FindingsPage,
  FindingsSummary,
  Health,
  Objective,
  Overview,
  Policy,
  PolicyPatchRequest,
  PreviewPage,
  Relationship,
  Run,
  RunEvent,
  Settings,
  SourceSummary,
  TableSchema,
  TableSummary,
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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api${path}`, {
      ...init,
      headers: {
        ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'BACKEND_UNREACHABLE', 'The Data Shield engine is not reachable. Start the backend on port 8000.');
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
  overview: () => request<Overview>('/overview'),

  sources: () => request<{ sources: SourceSummary[] }>('/sources').then((r) => r.sources),
  source: (id: string) => request<SourceSummary>(`/sources/${id}`),
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    form.append('synthetic_attestation', 'true');
    return request<UploadResponse>('/sources/upload', { method: 'POST', body: form });
  },
  tables: (id: string) =>
    request<{ tables: TableSummary[]; relationships: Relationship[] }>(`/sources/${id}/tables`),
  schema: (id: string, table: string, runId?: string | null) =>
    request<TableSchema>(`/sources/${id}/tables/${encodeURIComponent(table)}/schema${qs({ run_id: runId })}`),
  preview: (
    id: string,
    table: string,
    p: { page?: number; page_size?: number; reveal?: boolean; search?: string; sort?: string; order?: 'asc' | 'desc' },
  ) => request<PreviewPage>(`/sources/${id}/tables/${encodeURIComponent(table)}/preview${qs(p)}`),
  sampleSpreadsheetUrl: () => `${apiBase()}/api/sample-spreadsheet`,

  objectives: () => request<{ objectives: Objective[] }>('/objectives').then((r) => r.objectives),
  destinations: () => request<{ destinations: DestinationOption[] }>('/destinations').then((r) => r.destinations),

  createRun: (body: CreateRunRequest) => post<Run>('/runs', body),
  runs: (limit = 50) => request<{ runs: Run[] }>(`/runs${qs({ limit })}`).then((r) => r.runs),
  run: (id: string) => request<Run>(`/runs/${id}`),
  scan: (id: string) => post<Run>(`/runs/${id}/scan`),
  cancel: (id: string) => post<Run>(`/runs/${id}/cancel`),
  retry: (id: string) => post<Run>(`/runs/${id}/retry`),
  recommend: (id: string) => post<Run>(`/runs/${id}/recommend`),
  revise: (id: string) => post<Run>(`/runs/${id}/revise`),
  eventsList: (id: string, after = 0, limit = 500) =>
    request<{ events: RunEvent[] }>(`/runs/${id}/events/list${qs({ after, limit })}`).then((r) => r.events),
  eventsUrl: (id: string, after = 0) => `${apiBase()}/api/runs/${id}/events${qs({ after })}`,

  findings: (
    id: string,
    p: {
      table?: string;
      column?: string;
      info_type?: string;
      severity?: string;
      needs_review?: boolean;
      scope?: string;
      page?: number;
      page_size?: number;
    },
  ) => request<FindingsPage>(`/runs/${id}/findings${qs(p)}`),
  findingsSummary: (id: string) => request<FindingsSummary>(`/runs/${id}/findings/summary`),

  policy: (id: string) => request<Policy>(`/runs/${id}/policy`),
  patchPolicy: (id: string, body: PolicyPatchRequest) =>
    request<Policy>(`/runs/${id}/policy`, { method: 'PATCH', body: JSON.stringify(body) }),
  approve: (id: string, policy_version: number, note?: string) =>
    post<Run>(`/runs/${id}/approve`, { policy_version, note }),
  reject: (id: string, reason: string) => post<Run>(`/runs/${id}/reject`, { reason }),

  transform: (id: string, inject_fault = false) => post<Run>(`/runs/${id}/transform`, { inject_fault }),
  comparison: (id: string, p: { table?: string; page?: number; page_size?: number; reveal?: boolean }) =>
    request<Comparison>(`/runs/${id}/comparison${qs(p)}`),
  validation: (id: string) => request<ValidationReport>(`/runs/${id}/validation`),
  publish: (id: string) => post<Run>(`/runs/${id}/publish`, { confirm: true }),
  destination: (id: string, p: { table?: string; page?: number; page_size?: number } = {}) =>
    request<DestinationView>(`/runs/${id}/destination${qs(p)}`),
  exportUrl: (id: string, format: 'xlsx' | 'csv') => `${apiBase()}/api/runs/${id}/export${qs({ format })}`,

  runAudit: (id: string) => request<{ events: AuditEvent[] }>(`/runs/${id}/audit`).then((r) => r.events),
  audit: (p: { run_id?: string; type?: string; limit?: number } = {}) =>
    request<{ events: AuditEvent[] }>(`/audit${qs(p)}`).then((r) => r.events),
  auditExportUrl: (runId?: string | null) => `${apiBase()}/api/audit/export${qs({ run_id: runId })}`,

  assistant: (runId: string | null, body: AssistantRequest) =>
    post<AssistantResponse>(runId ? `/runs/${runId}/assistant` : '/assistant', body),
  churn: (runId?: string | null) => request<ChurnAnalytics>(`/analytics/churn${qs({ run_id: runId })}`),

  settings: () => request<Settings>('/settings'),
  patchSettings: (body: Partial<Pick<Settings, 'ai_mode' | 'scan_mode' | 'sample_size' | 'fault_injection_enabled'>> & {
    detectors?: { id: string; enabled: boolean }[];
  }) => request<Settings>('/settings', { method: 'PATCH', body: JSON.stringify(body) }),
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
          headers: { Accept: 'text/event-stream' },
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
