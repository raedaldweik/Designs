import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { statSync, writeFileSync } from 'node:fs';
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

/** Scan the dataset currently selected in the workspace and wait for the agent's proposal. */
async function scan(page: Page, request: APIRequestContext) {
  const before = (await latestRun(request))?.id ?? null;
  await page.getByRole('button', { name: /scan with agent/i }).click();
  await expect.poll(async () => (await latestRun(request))?.id ?? null, { timeout: 60_000 }).not.toBe(before);
  const run = await latestRun(request);
  await waitForState(request, run.id, ['AWAITING_APPROVAL']);
  await expect(page.getByRole('radio', { name: /recommended/i })).toBeVisible();
  return run;
}

const destination = (page: Page) => page.getByRole('region', { name: 'Destination table' });

test.describe.configure({ mode: 'serial' });

test('landing leads into the single workspace', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /data\s*protection/i, level: 1 })).toBeVisible();
  await page.getByRole('link', { name: /open workspace/i }).click();
  await page.waitForURL('**/workspace');
  await expect(page.getByRole('region', { name: 'Source table' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Agent' })).toBeVisible();
  await expect(destination(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Review' })).toBeVisible();
  // the interface reads as a product: no demo or sample labelling anywhere on screen
  await expect(page.getByText(/\b(demo|synthetic|simulated)\b/i)).toHaveCount(0);
});

test('the engine refuses to write without a human approval when called directly', async ({ request }) => {
  const created = await request.post(`${API}/api/runs`, {
    data: { source_id: 'seeded', tables: ['support_tickets'], objective: 'churn_analytics', destination: { type: 'sqlite', dataset: 'e2e_gate' } },
  });
  expect(created.ok()).toBeTruthy();
  const run = await created.json();
  for (const [path, data] of [
    ['transform', { auto_publish: true }],
    ['publish', { confirm: true }],
    ['approve', { policy_version: 1 }],
  ] as const) {
    const res = await request.post(`${API}/api/runs/${run.id}/${path}`, { data });
    expect(res.status(), `${path} must be rejected before its preconditions hold`).toBe(409);
  }
});

test('read one table, choose Hash / Mask / Encrypt, approve, write one table', async ({ page, request }) => {
  await page.goto('/workspace?source=seeded');
  await expect(page.getByText('customer_profiles').first()).toBeVisible();
  const run = await scan(page, request);
  expect(run.source.id).toBe('seeded');

  // the destination is a preview of what would be written — nothing exists yet
  await expect(destination(page).getByText(/preview · not written/i)).toBeVisible();

  // the three choices change the very same rows
  await page.getByRole('radio', { name: /^mask/i }).click();
  await expect(destination(page).locator('.pv.MASK').first()).toContainText('*');
  await page.getByRole('radio', { name: /^hash/i }).click();
  await expect(destination(page).locator('.pv.HASH').first()).toContainText('psn:v1:');
  await page.getByRole('radio', { name: /^encrypt/i }).click();
  await expect(destination(page).locator('.pv.ENCRYPT').first()).toContainText('enc:v1');
  await page.getByRole('radio', { name: /recommended/i }).click();
  await expect(page.getByRole('radio', { name: /recommended/i })).toHaveAttribute('aria-checked', 'true');

  // one column can be changed on its own, with a real example of each method
  await destination(page).getByRole('button', { name: /^full_name:/ }).click();
  const pop = page.getByRole('dialog');
  await expect(pop.getByRole('radio', { name: /hash/i })).toContainText('psn:v1:');
  await pop.getByRole('radio', { name: /hash/i }).click();
  await expect
    .poll(async () => {
      const policy = await (await request.get(`${API}/api/runs/${run.id}/policy`)).json();
      return policy.rules.find((r: { table: string; column: string }) => r.table === 'customer_profiles' && r.column === 'full_name').action;
    })
    .toBe('HASH');
  await page.keyboard.press('Escape');

  // keeping a sensitive value as-is is the one thing the engine never allows
  const policy = await (await request.get(`${API}/api/runs/${run.id}/policy`)).json();
  const nameRule = policy.rules.find((r: { table: string; column: string }) => r.table === 'customer_profiles' && r.column === 'full_name');
  const keep = await request.patch(`${API}/api/runs/${run.id}/policy`, { data: { changes: [{ rule_id: nameRule.id, action: 'RETAIN' }] } });
  expect(keep.status()).toBe(422);

  // review: undecided items block the write until resolved
  const approve = page.getByRole('button', { name: /approve & write/i });
  await expect(approve).toBeDisabled();
  await page.getByRole('button', { name: /accept recommended for all/i }).click();
  await expect(approve).toBeEnabled();
  await approve.click();

  const done = await waitForState(request, run.id, ['PUBLISHED', 'VALIDATION_FAILED', 'FAILED']);
  expect(done.state).toBe('PUBLISHED');
  expect(done.stats.publish.rows).toBe(52500);
  expect(done.stats.validation.failed).toBe(0);
  await expect(destination(page).getByText(/checks passed/i)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Review' })).toContainText(/approved by/i);

  // the metadata passport describes what was done to every column
  await destination(page).getByRole('button', { name: /passport/i }).click();
  await expect(destination(page).getByRole('columnheader', { name: 'Joinable' })).toBeVisible();

  // a reload restores the same run
  await page.reload();
  await expect(destination(page).getByText(/checks passed/i)).toBeVisible();
});

test('a new spreadsheet goes through the same agent and can be downloaded protected', async ({ page, request }) => {
  const sample = await request.get(`${API}/api/sample-spreadsheet`);
  expect(sample.ok()).toBeTruthy();
  const file = join(tmpdir(), 'novel_synthetic_sample.xlsx');
  writeFileSync(file, await sample.body());

  await page.goto('/connectors');
  await page.getByRole('button', { name: /spreadsheet|csv|excel/i }).first().click();
  await page.setInputFiles('input[type=file]', file);
  const upload = page.getByRole('button', { name: /upload & inspect/i });
  await expect(upload).toBeDisabled(); // the uploader has to confirm they may process the file
  await page.getByRole('checkbox', { name: /authorised to process/i }).check();
  await upload.click();
  await page.waitForURL('**/workspace?source=**');

  const run = await scan(page, request);
  expect(run.source.kind).toBe('upload');
  // found by content inside a column that is just called "notes"
  const preview = await (await request.get(`${API}/api/runs/${run.id}/preview?table=${run.tables[0].name}`)).json();
  const notes = preview.columns.find((c: { name: string }) => c.name === 'notes');
  expect(notes.scope).toBe('SPAN');
  expect(notes.info_types).toEqual(expect.arrayContaining(['EMAIL_ADDRESS', 'PHONE_NUMBER']));

  const acceptAll = page.getByRole('button', { name: /accept recommended for all/i });
  if (await acceptAll.count()) await acceptAll.click();
  await expect(page.getByRole('button', { name: /approve & write/i })).toBeEnabled();
  await page.getByRole('button', { name: /approve & write/i }).click();
  const done = await waitForState(request, run.id, ['PUBLISHED', 'VALIDATION_FAILED', 'FAILED']);
  expect(done.state).toBe('PUBLISHED');

  const [download] = await Promise.all([page.waitForEvent('download'), destination(page).getByRole('link', { name: /excel/i }).click()]);
  const out = join(tmpdir(), 'protected_export.xlsx');
  await download.saveAs(out);
  expect(statSync(out).size).toBeGreaterThan(2000);
});

test('an unsafe upload is rejected with a clear error', async ({ page }) => {
  const fake = join(tmpdir(), 'not_really.xlsx');
  writeFileSync(fake, 'this is plain text pretending to be a workbook');
  await page.goto('/connectors');
  await page.getByRole('button', { name: /spreadsheet|csv|excel/i }).first().click();
  await page.setInputFiles('input[type=file]', fake);
  await page.getByRole('checkbox', { name: /authorised to process/i }).check();
  await page.getByRole('button', { name: /upload & inspect/i }).click();
  await expect(page.getByRole('alert').filter({ hasText: /workbook|xlsx|file|zip/i }).first()).toBeVisible();
});

test('policy shows how infoTypes are recognised and lets the default method be changed', async ({ page, request }) => {
  await page.goto('/policy');
  const row = page.locator('.pol-row', { hasText: 'E-mail address' }).first();
  await expect(row).toBeVisible();
  await expect(row.locator('.det-chip').first()).toBeVisible();

  // changing a default is a real, versioned policy change
  const before = await (await request.get(`${API}/api/policy`)).json();
  const email = before.info_types.find((t: { info_type: string }) => t.info_type === 'EMAIL_ADDRESS');
  const next = email.default_method === 'MASK' ? 'Hash' : 'Mask';
  await row.getByRole('radio', { name: next }).click();
  await expect
    .poll(async () => {
      const now = await (await request.get(`${API}/api/policy`)).json();
      return [now.version > before.version, now.info_types.find((t: { info_type: string }) => t.info_type === 'EMAIL_ADDRESS').default_method].join();
    })
    .toBe(`true,${next.toUpperCase()}`);
  // …and it can never be set to keep the raw value
  const keep = await request.patch(`${API}/api/policy`, { data: { defaults: [{ info_type: 'EMAIL_ADDRESS', method: 'RETAIN' }] } });
  expect(keep.status()).toBe(422);
  await request.patch(`${API}/api/policy`, { data: { defaults: [{ info_type: 'EMAIL_ADDRESS', method: email.default_method }] } });

  // metadata is classified too: names, types and keys, before any value is read
  await page.getByRole('tab', { name: /metadata rules/i }).click();
  await expect(page.getByText(/always enforced/i)).toBeVisible();
  await page.getByRole('tab', { name: /classification/i }).click();
  await expect(page.getByText('customer_profiles').first()).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Found in values' }).first()).toBeVisible();
});

test('a PDF is scanned, approved and written with the sensitive text actually removed', async ({ page, request }) => {
  const sample = await request.get(`${API}/api/sample-document`);
  expect(sample.ok()).toBeTruthy();
  const file = join(tmpdir(), 'customer_letter.pdf');
  writeFileSync(file, await sample.body());

  await page.goto('/documents');
  await page.setInputFiles('input[type=file]', file);
  const upload = page.getByRole('button', { name: /^upload$/i });
  await expect(upload).toBeDisabled();
  await page.getByRole('checkbox', { name: /authorised to process/i }).check();
  await upload.click();

  const original = page.getByRole('region', { name: 'Original document' });
  const output = page.getByRole('region', { name: 'Protected document' });
  await expect(original.getByRole('img')).toBeVisible();
  await expect(output.getByRole('img')).toBeVisible();
  const docs = await (await request.get(`${API}/api/documents`)).json();
  const doc = (docs.documents ?? docs)[0];
  expect(doc.findings_total).toBeGreaterThan(5);

  // the method can be switched for the whole document before anything is written
  await page.getByRole('radio', { name: /^mask/i }).click();
  await expect(page.getByRole('radio', { name: /^mask/i })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: /recommended/i }).click();

  await page.getByRole('button', { name: /approve & write/i }).click();
  await expect(page.getByRole('region', { name: 'Review' })).toContainText(/approved by/i, { timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /download pdf/i }).click()]);
  const out = join(tmpdir(), 'customer_letter.protected.pdf');
  await download.saveAs(out);
  expect(statSync(out).size).toBeGreaterThan(2000);

  const written = await (await request.get(`${API}/api/documents/${doc.id}`)).json();
  expect(written.state).toBe('WRITTEN');
  expect(written.output.checks.every((c: { status: string }) => c.status === 'pass')).toBeTruthy();
});
