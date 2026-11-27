import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Drives the real UI against the real engine (no mocks).
 * Requires both servers:  npm run dev:all
 */
const API = process.env.E2E_API_URL ?? 'http://localhost:8000';

async function latestRun(request: APIRequestContext) {
  const res = await request.get(`${API}/api/runs?limit=1`);
  expect(res.ok()).toBeTruthy();
  return (await res.json()).runs[0];
}

async function waitForState(request: APIRequestContext, id: string, states: string[], timeout = 150_000) {
  await expect
    .poll(async () => (await (await request.get(`${API}/api/runs/${id}`)).json()).state, { timeout, intervals: [400] })
    .toMatch(new RegExp(`^(${states.join('|')})$`));
  return (await request.get(`${API}/api/runs/${id}`)).json();
}

/** Scan → plan → review → approve → transform → publish for the run currently shown in the UI. */
async function completePipeline(page: Page, request: APIRequestContext, runId: string) {
  // scan
  await waitForState(request, runId, ['SCANNED']);
  await page.goto('/pipeline?tab=discovery');
  await expect(page.getByText('Scan complete').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hidden in free text' })).toBeVisible();

  // recommendations wait for a human
  await page.getByRole('button', { name: /generate recommendations/i }).first().click();
  await page.waitForURL('**/review');
  await expect(page.getByRole('heading', { name: 'Policy Summary' })).toBeVisible();
  const approve = page.getByRole('button', { name: /approve policy/i });

  // flagged decisions must be resolved before approval is possible
  const acceptAll = page.getByRole('button', { name: /accept all/i });
  if (await acceptAll.count()) {
    await expect(approve).toBeDisabled();
    await acceptAll.click();
  }
  await expect(approve).toBeEnabled();
  await approve.click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: /approve version/i }).click();
  await waitForState(request, runId, ['APPROVED']);

  // transform + validation gate
  await page.goto('/transform');
  await page.getByRole('button', { name: /start transformation/i }).click();
  const ready = await waitForState(request, runId, ['READY_TO_PUBLISH', 'VALIDATION_FAILED', 'FAILED']);
  expect(ready.state).toBe('READY_TO_PUBLISH');
  expect(ready.stats.validation.failed).toBe(0);
  await expect(page.getByText('[REDACTED]').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /review & publish/i })).toBeVisible();

  // publish is a separate explicit action
  await page.goto('/deployment');
  await page.getByRole('button', { name: /publish protected data/i }).click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: /publish now/i }).click();
  const done = await waitForState(request, runId, ['PUBLISHED', 'FAILED']);
  expect(done.state).toBe('PUBLISHED');
  await expect(page.getByRole('heading', { name: 'Protected dataset ready' })).toBeVisible();
  return done;
}

test.describe.configure({ mode: 'serial' });

test('landing and home render the cinematic shell with the persistent demo notice', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /your data,\s*protected\./i })).toBeVisible();
  await expect(page.getByText('DEMO · SYNTHETIC DATA · SIMULATED ON-PREM').first()).toBeVisible();
  await page.getByRole('link', { name: /get started/i }).click();
  await page.waitForURL('**/sources');
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: /protecting what\s*matters/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Data Protection Pipeline' })).toBeVisible();
  await expect(page.getByText(/local rules mode|Rules mode/).first()).toBeVisible();
});

test('the engine refuses to skip the human gate when called directly', async ({ request }) => {
  const created = await request.post(`${API}/api/runs`, {
    data: { source_id: 'seeded', tables: ['support_tickets'], objective: 'churn_analytics', destination: { type: 'sqlite', dataset: 'e2e_gate' } },
  });
  expect(created.ok()).toBeTruthy();
  const run = await created.json();
  for (const [path, data] of [
    ['transform', {}],
    ['publish', { confirm: true }],
    ['approve', { policy_version: 1 }],
  ] as const) {
    const res = await request.post(`${API}/api/runs/${run.id}/${path}`, { data });
    expect(res.status(), `${path} must be rejected before its preconditions hold`).toBe(409);
  }
  const bq = await request.post(`${API}/api/runs`, {
    data: { source_id: 'seeded', objective: 'churn_analytics', destination: { type: 'bigquery' } },
  });
  expect(bq.status()).toBe(422);
});

test('seeded database: discover → review (policy gate) → transform → publish → analytics', async ({ page, request }) => {
  await page.goto('/sources');
  await expect(page.getByText('52,500 records').first()).toBeVisible();
  await page.getByRole('button', { name: /^start scan/i }).click();
  await page.waitForURL('**/pipeline**');
  const run = await latestRun(request);
  expect(run.source.id).toBe('seeded');

  // run the first half manually so the policy gate can be exercised
  const scanned = await waitForState(request, run.id, ['SCANNED']);
  expect(scanned.stats.records_scanned).toBe(52500);
  expect(scanned.stats.findings_total).toBeGreaterThan(100000);

  await page.goto('/pipeline?tab=recommendations');
  await page.getByRole('button', { name: /generate recommendations/i }).first().click();
  await page.waitForURL('**/review');

  // an invalid choice is rejected by the engine, not just disabled in the UI
  await page.getByRole('button', { name: /^full_name/ }).first().click();
  await page.getByRole('button', { name: /attempt anyway/i }).first().click();
  await expect(page.getByText('Blocked by policy gate')).toBeVisible();
  await page.keyboard.press('Escape');
  const policy = await (await request.get(`${API}/api/runs/${run.id}/policy`)).json();
  expect(policy.rules.find((r: { column: string; table: string }) => r.table === 'customer_profiles' && r.column === 'full_name').action).toBe('REDACT');

  // a valid override needs a rationale and creates a new version
  const v1 = policy.version;
  await page.getByLabel('Decision for customer_profiles.mobile_number').selectOption('HASH');
  await page.getByLabel(/rationale/i).fill('Approved matching use for the retention campaign study.');
  await page.getByRole('button', { name: /record override/i }).click();
  await expect.poll(async () => (await (await request.get(`${API}/api/runs/${run.id}/policy`)).json()).version).toBeGreaterThan(v1);

  // finish: accept flagged, approve, transform, publish
  await page.getByRole('button', { name: /accept all/i }).click();
  const approve = page.getByRole('button', { name: /approve policy/i });
  await expect(approve).toBeEnabled();
  await approve.click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: /approve version/i }).click();
  await waitForState(request, run.id, ['APPROVED']);

  // editing after approval invalidates it (stale approval cannot be used)
  const edited = await request.patch(`${API}/api/runs/${run.id}/policy`, {
    data: { changes: [{ rule_id: policy.rules.find((r: { info_type: string }) => r.info_type === 'NON_SENSITIVE').id, action: 'REDACT', rationale: 'Dropping an unneeded field for this study.' }] },
  });
  expect(edited.ok()).toBeTruthy();
  expect((await (await request.get(`${API}/api/runs/${run.id}`)).json()).state).toBe('AWAITING_APPROVAL');
  expect((await request.post(`${API}/api/runs/${run.id}/transform`, { data: {} })).status()).toBe(409);

  await page.goto('/review');
  await page.getByRole('button', { name: /approve policy/i }).click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: /approve version/i }).click();
  await waitForState(request, run.id, ['APPROVED']);

  await page.goto('/transform');
  await page.getByRole('button', { name: /start transformation/i }).click();
  const ready = await waitForState(request, run.id, ['READY_TO_PUBLISH', 'VALIDATION_FAILED', 'FAILED']);
  expect(ready.state).toBe('READY_TO_PUBLISH');
  expect(ready.stats.transform.rows_processed).toBe(52500);
  await expect(page.getByText(/psn:v1:sub:/).first()).toBeVisible();
  await expect(page.getByText(/enc:v1:k1:/).first()).toBeVisible();

  await page.goto('/deployment');
  await page.getByRole('button', { name: /publish protected data/i }).click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: /publish now/i }).click();
  const done = await waitForState(request, run.id, ['PUBLISHED', 'FAILED']);
  expect(done.state).toBe('PUBLISHED');
  expect(done.stats.publish.rows).toBe(52500);
  await expect(page.getByRole('heading', { name: 'Protected dataset ready' })).toBeVisible();

  // publishing again is an idempotent replay, never a second write
  const again = await request.post(`${API}/api/runs/${run.id}/publish`, { data: { confirm: true } });
  expect(again.ok()).toBeTruthy();

  // business payoff reads only the protected tables
  await page.goto('/analytics');
  await expect(page.getByText('Churn rate').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /more possibilities/i })).toBeVisible();

  // a reload restores the same run state
  await page.goto('/home');
  await expect(page.getByText('Completed').first()).toBeVisible();
});

test('novel spreadsheet: generic headers, real findings, protected download', async ({ page, request }) => {
  const sample = await request.get(`${API}/api/sample-spreadsheet`);
  expect(sample.ok()).toBeTruthy();
  const file = join(tmpdir(), 'novel_synthetic_sample.xlsx');
  writeFileSync(file, await sample.body());

  await page.goto('/sources?mode=upload');
  await page.setInputFiles('input[type=file]', file);
  const upload = page.getByRole('button', { name: /upload & inspect/i });
  await expect(upload).toBeDisabled(); // synthetic-only attestation is required
  await page.getByRole('checkbox', { name: /synthetic data only/i }).check();
  await upload.click();
  await expect(page.getByText('File inspected')).toBeVisible();
  await page.getByRole('button', { name: /^start scan/i }).click();
  await page.waitForURL('**/pipeline**');

  const run = await latestRun(request);
  expect(run.source.kind).toBe('upload');
  await waitForState(request, run.id, ['SCANNED']);
  const summary = await (await request.get(`${API}/api/runs/${run.id}/findings/summary`)).json();
  const types = summary.by_info_type.map((t: { info_type: string }) => t.info_type);
  expect(types).toEqual(expect.arrayContaining(['EMAIL_ADDRESS', 'PHONE_NUMBER', 'CUSTOM_SUBSCRIBER_ID']));
  // found by content inside an innocuously named column
  expect(summary.by_field.some((f: { column: string; scope: string }) => f.column === 'notes' && f.scope === 'SPAN')).toBeTruthy();

  await completePipeline(page, request, run.id);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /\.xlsx/i }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  const out = join(tmpdir(), 'protected_export.xlsx');
  await download.saveAs(out);
  const { statSync } = await import('node:fs');
  expect(statSync(out).size).toBeGreaterThan(2000);
});

test('unsafe upload is rejected with a clear error', async ({ page }) => {
  const fake = join(tmpdir(), 'not_really.xlsx');
  writeFileSync(fake, 'this is plain text pretending to be a workbook');
  await page.goto('/sources?mode=upload');
  await page.setInputFiles('input[type=file]', fake);
  await page.getByRole('checkbox', { name: /synthetic data only/i }).check();
  await page.getByRole('button', { name: /upload & inspect/i }).click();
  await expect(page.getByRole('alert').filter({ hasText: /workbook|xlsx|file|zip/i }).first()).toBeVisible();
});
