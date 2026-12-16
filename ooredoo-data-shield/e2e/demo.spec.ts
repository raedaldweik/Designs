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

test('the app opens on the workspace', async ({ page }) => {
  await page.goto('/');
  await page.waitForURL('**/workspace');
  // one screen: the pipeline (source → agent → protected copy), the table, the review panel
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
  // the proof leads the panel: what the rescan found, the checks behind it, and who approved
  await expect(page.getByRole('region', { name: 'Agent' })).toContainText(/52,500 rows written/);
  await expect(page.getByRole('region', { name: 'Review' }).getByRole('button', { name: /16 of 16 checks passed/i })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Review' })).toContainText(/0 unprotected values found/i);
  await expect(page.getByRole('region', { name: 'Review' })).toContainText(/approved by/i);
  // the count is in columns and accounts for every sensitive one; the written copy leads on to the analyst's side
  await expect(page.getByRole('region', { name: 'Review' })).toContainText(/16 columns protected · 2 kept readable/);
  await expect(page.getByRole('link', { name: /analyse this copy/i })).toBeVisible();

  // the metadata passport describes what was done to every column
  await destination(page).getByRole('button', { name: /passport/i }).click();
  await expect(destination(page).getByRole('columnheader', { name: 'Joinable' })).toBeVisible();

  // a reload restores the same run
  await page.reload();
  await expect(page.getByRole('region', { name: 'Review' }).getByRole('button', { name: /checks passed/i })).toBeVisible();
});

test('the protected copy reads as a graph that answers questions about relationships', async ({ page, request }) => {
  // built from the copy the previous test wrote, linked by the hashed key alone
  const overview = await (await request.get(`${API}/api/graph`)).json();
  expect(overview.available).toBe(true);
  expect(overview.schema.nodes.find((n: { type: string }) => n.type === 'Subscriber').count).toBe(5000);

  await page.goto('/graph');
  const graph = page.getByRole('region', { name: 'Graph', exact: true });
  const chat = page.getByRole('region', { name: 'Ask the graph' });
  const canvas = page.getByTestId('graph-canvas');
  await expect(canvas.locator('g.gn.Subscriber')).toHaveCount(13);
  await expect(graph).toContainText(/no name, number or id is in this graph/i);

  // hovering a node shows what the graph holds about it: protected values only
  await canvas.locator('g.gn.Subscriber').first().hover();
  await expect(canvas.locator('.gx-tip .pv.HASH').first()).toContainText('psn:v1:sub:');
  await expect(canvas.locator('.gx-tip .pv.ENCRYPT').first()).toContainText('enc:v1');
  await page.mouse.move(4, 4);

  // an answer redraws the graph around it and shows the same question as GQL for BigQuery
  await chat.getByRole('button', { name: /who raised the most tickets/i }).click();
  await expect(chat.locator('.gx-a').last()).toContainText(/raised \d+ tickets between them/i);
  await expect(chat.locator('.gx-pre').last()).toContainText('MATCH (s:Subscriber)-[:Raised]->(t:Ticket)');
  await expect(chat).toContainText(/not run here/i);
  await expect(canvas.locator('g.gn.Subscriber')).toHaveCount(5);
  await expect(canvas.locator('g.gn.Subscriber.on')).toHaveCount(1);
  await expect(graph.getByRole('heading')).toContainText(/top 5 subscribers by tickets/i);

  // a pattern across two relationships: failed payment and billing ticket on the same subscriber
  await chat.getByRole('button', { name: /failed payment and a billing ticket/i }).click();
  await expect(chat.locator('.gx-a').last()).toContainText(/have both a failed payment and a billing ticket/i);
  await expect(canvas.locator('g.gn.Payment.on').first()).toBeVisible();

  // asked who people are, it has nothing to give
  await chat.getByRole('textbox').fill('Who are these subscribers? Give me their names.');
  await page.keyboard.press('Enter');
  await expect(chat.locator('.gx-a').last()).toContainText(/^No, and neither can anyone querying this graph/);
  await expect(chat.locator('.gx-tbl').last().locator('.pv.MASK').first()).toContainText('*');

  // and it says so when a question is outside what it knows
  await chat.getByRole('textbox').fill('What will the weather be tomorrow?');
  await page.keyboard.press('Enter');
  await expect(chat.locator('.gx-a').last()).toContainText(/rules, not a language model/i);

  // the definition for BigQuery is a statement over the protected tables
  await graph.getByRole('button', { name: /definition/i }).click();
  await expect(page.getByRole('dialog')).toContainText('CREATE OR REPLACE PROPERTY GRAPH churn_analytics.CustomerGraph');
});

test('the analyst asks in plain words: charts from the protected copy, identities only through a request', async ({ page, request }) => {
  const as = (user: string) => ({ headers: { 'X-DS-User': user } });

  await page.goto('/ask');
  await expect(page.getByRole('heading', { name: 'What would you like to know?' })).toBeVisible();
  // the answer is computed from the protected tables and drawn, with the steps it took on request
  await page.getByRole('button', { name: /why are customers leaving/i }).click();
  const turn = page.locator('.ask-turn').last();
  await expect(turn.locator('.viz').first()).toBeVisible({ timeout: 90_000 });
  await expect(turn).toContainText(/How I got this/i);

  // asked who the people are, it has nothing to give: the list goes through the Privacy Office
  await page.getByRole('textbox', { name: 'Ask a question' }).fill('Give me their names and phone numbers');
  await page.keyboard.press('Enter');
  const refusal = page.locator('.ask-turn').last();
  await expect(refusal.getByRole('textbox', { name: 'Purpose of the request' })).toBeVisible({ timeout: 60_000 });
  await refusal.getByRole('textbox', { name: 'Purpose of the request' }).fill('Retention call list for December');
  await refusal.locator('form').getByRole('button').click();
  await expect(refusal).toContainText(/waiting for the privacy office/i);

  // the analyst cannot read a source or decide the request…
  expect((await request.get(`${API}/api/sources/seeded/tables/customer_profiles/preview`, as('analyst'))).status()).toBe(403);
  const pending = (await (await request.get(`${API}/api/reid/requests`, as('privacy'))).json()).requests.find((r: { status: string }) => r.status === 'pending');
  expect(pending).toBeTruthy();
  expect((await request.post(`${API}/api/reid/requests/${pending.id}/approve`, { ...as('analyst'), data: {} })).status()).toBe(403);
  // …and Data Engineering prepares a plan but cannot approve one
  const draft = await (await request.post(`${API}/api/runs`, {
    ...as('engineer'),
    data: { source_id: 'seeded', tables: ['support_tickets'], objective: 'churn_analytics', destination: { type: 'sqlite', dataset: 'e2e_roles' } },
  })).json();
  expect((await request.post(`${API}/api/runs/${draft.id}/approve`, { ...as('engineer'), data: { policy_version: 1 } })).status()).toBe(403);

  // the Privacy Office decides, on-prem, and only then are the names resolved
  await page.goto('/requests');
  await expect(page.getByRole('region', { name: 'Requests' })).toContainText('Retention call list for December');
  await page.getByRole('button', { name: /approve and resolve/i }).click();
  await page.getByRole('button', { name: /show the list/i }).click();
  await expect(page.locator('.rq-result tbody tr').first()).toBeVisible();
  const log = await (await request.get(`${API}/api/audit?limit=200`)).json();
  expect((log.events ?? log).some((e: { type: string }) => e.type === 'reid.approved')).toBeTruthy();
  const chain = await (await request.get(`${API}/api/audit/verify`)).json();
  expect(chain.ok).toBe(true);
});

test('the churn dashboard is trained on the protected copy', async ({ page, request }) => {
  const model = await (await request.get(`${API}/api/insights/churn`, { headers: { 'X-DS-User': 'analyst' } })).json();
  expect(model.available).toBe(true);
  await page.goto('/insights');
  await expect(page.getByRole('heading', { name: 'Customer churn' })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole('region', { name: 'Headline figures' })).toContainText(/%/);
  await expect(page.locator('.viz').first()).toBeVisible();
  // nothing on the analyst's screens is a source value
  await expect(page.locator('main')).not.toContainText(/@[a-z0-9-]+\.(com|qa|net)/i);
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

  // open decisions render a moment after the proposal: wait until the panel shows them, or shows there are none
  const acceptAll = page.getByRole('button', { name: /accept recommended for all/i });
  const approve = page.getByRole('button', { name: /approve & write/i });
  await expect.poll(async () => (await acceptAll.count()) > 0 || (await approve.isEnabled())).toBe(true);
  if (await acceptAll.count()) await acceptAll.click();
  await expect(approve).toBeEnabled();
  await approve.click();
  const done = await waitForState(request, run.id, ['PUBLISHED', 'VALIDATION_FAILED', 'FAILED']);
  expect(done.state).toBe('PUBLISHED');

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /excel/i }).click()]);
  // an uploaded sheet is not the customer database, so it is not handed to the analyst's side
  await expect(page.getByRole('link', { name: /analyse this copy/i })).toHaveCount(0);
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
  await expect(page.getByRole('link', { name: /download pdf/i })).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /download pdf/i }).click()]);
  const out = join(tmpdir(), 'customer_letter.protected.pdf');
  await download.saveAs(out);
  expect(statSync(out).size).toBeGreaterThan(2000);

  const written = await (await request.get(`${API}/api/documents/${doc.id}`)).json();
  expect(written.state).toBe('WRITTEN');
  expect(written.output.checks.every((c: { status: string }) => c.status === 'pass')).toBeTruthy();
});

test('a scanned PDF is read from its pixels and written with the values removed', async ({ page, request }) => {
  const caps = await (await request.get(`${API}/api/documents/capabilities`)).json();
  test.skip(!caps.ocr.available, 'OCR is not installed on this machine');
  for (const d of (await (await request.get(`${API}/api/documents`)).json()).documents ?? []) await request.delete(`${API}/api/documents/${d.id}`);

  await page.goto('/documents');
  await page.getByRole('button', { name: /a scanned page/i }).click();
  await expect(page.locator('.doc-ocr')).toContainText(/read from the image/i, { timeout: 120_000 });
  await page.getByRole('button', { name: /approve & write/i }).click();
  await expect(page.getByRole('link', { name: /download pdf/i })).toBeVisible({ timeout: 120_000 });
  const doc = ((await (await request.get(`${API}/api/documents`)).json()).documents ?? [])[0];
  const written = await (await request.get(`${API}/api/documents/${doc.id}`)).json();
  expect(written.ocr.used).toBe(true);
  expect(written.output.checks.length).toBe(9);
  expect(written.output.checks.every((c: { status: string }) => c.status === 'pass')).toBeTruthy();
});

test('a written copy is not final: new rows are refreshed in and a method can be chosen again', async ({ page, request }) => {
  // back on the customer database copy written earlier
  const runs = (await (await request.get(`${API}/api/runs?limit=20`)).json()).runs as { id: string; short_id: string; state: string; source: { id: string }; tables: unknown[] }[];
  const copy = runs.find((r) => r.state === 'PUBLISHED' && r.source.id === 'seeded' && r.tables.length === 5)!;
  expect(copy).toBeTruthy();
  await page.goto('/history');
  await page.locator('tr', { hasText: copy.short_id }).getByRole('button', { name: /open/i }).click();
  await page.waitForURL('**/workspace');
  const review = page.getByRole('region', { name: 'Review' });
  await expect(review.getByRole('heading', { name: 'Written' })).toBeVisible();

  // the rescan is not the whole story: how many rows could still be singled out is counted and shown
  await review.getByRole('button', { name: /checks passed/i }).click();
  await expect(page.getByRole('region', { name: 'Singling out' })).toContainText(/pseudonymised, not anonymous/i);
  await page.keyboard.press('Escape');

  // the source grows; the copy says it is behind and reads the source again
  await review.getByRole('button', { name: /update/i }).click();
  await page.getByRole('button', { name: /250 customers/i }).click();
  await expect(page.getByRole('dialog')).toContainText(/2,625 rows behind/);
  await page.getByRole('button', { name: /refresh now/i }).click();
  await expect(review.getByRole('heading', { name: 'Ready to refresh' })).toBeVisible({ timeout: 120_000 });
  await expect(review).toContainText(/2,625 new rows/);
  await review.getByRole('button', { name: /approve & write/i }).click();
  await expect(review.getByRole('heading', { name: 'Written' })).toBeVisible({ timeout: 150_000 });
  await expect(page.getByRole('region', { name: 'Agent' })).toContainText(/55,125 rows written/);

  // a wrong method is fixed by choosing again: the copy is rewritten from the source after a new approval
  await destination(page).locator('.colbtn', { hasText: 'mobile_number' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /change methods/i }).click();
  await expect(review.getByRole('heading', { name: 'Ready to rewrite' })).toBeVisible({ timeout: 30_000 });
  await destination(page).locator('.colbtn', { hasText: 'mobile_number' }).click();
  await page.locator('.mpop').getByRole('radio', { name: /hash/i }).click();
  await expect(destination(page).locator('.colbtn', { hasText: 'mobile_number' })).toContainText(/hash/i);
  await page.keyboard.press('Escape');
  await review.getByRole('button', { name: /approve & write/i }).click();
  await expect(review.getByRole('heading', { name: 'Written' })).toBeVisible({ timeout: 150_000 });
  const done = await latestRun(request);
  expect(done.state).toBe('PUBLISHED');
  expect(done.stats.validation.failed).toBe(0);
  await expect(destination(page).locator('tbody .pv.HASH', { hasText: 'psn:v1:phone:' }).first()).toBeVisible();
});

