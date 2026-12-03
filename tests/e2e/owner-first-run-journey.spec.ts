/**
 * Real browser proof of the owner's first run, on a phone viewport: a yard that
 * has never been configured is told so on /today, the wizard configures it, and
 * from then on the yard reads as ready with parties and the first purchase
 * offered as optional next steps rather than as unfinished setup.
 *
 * Owner authentication is provider-verified, so this journey signs in against a
 * local fake Supabase Auth (tests/e2e/support/fakeSupabaseAuth.ts) instead of
 * the real project. Test harness only.
 */
import { createServer, type Server } from 'node:net';
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { hashPin } from '../../src/auth/hash.js';
import { ar } from '../../src/ui/copy/ar.js';
import { freshRealDatabase, seedYard, stopServer, type Seed, type TestDb } from '../db/pg-harness.js';
import {
  mintOwnerSessionCookies, startFakeSupabaseAuth, type FakeAuthUser, type FakeSupabaseAuth,
} from './support/fakeSupabaseAuth.js';

// The provider subject the app maps to the seeded local owner row.
const OWNER_SUBJECT = '7c1f0d2a-3b4e-4f5a-8b6c-9d0e1f2a3b4c';
const OWNER: FakeAuthUser = { email: 'owner@kayyal.test', password: 'owner-test-password', subject: OWNER_SUBJECT };

let t: TestDb;
let seed: Seed;
let fakeAuth: FakeSupabaseAuth;
let operatorLoginCode: string;
let baseUrl: string;
let nextServer: ChildProcessWithoutNullStreams | undefined;
const evidenceDir = process.env.BROWSER_EVIDENCE_DIR ?? '/tmp/owner-evidence';

async function freePort(): Promise<number> {
  const probe: Server = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const address = probe.address();
  if (!address || typeof address === 'string') throw new Error('could not allocate test port');
  const { port } = address;
  probe.close();
  await once(probe, 'close');
  return port;
}

async function waitForApplication(url: string): Promise<void> {
  const deadline = Date.now() + 120_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/login`, { redirect: 'manual' });
      if (response.status === 200) return;
    } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Next test server did not become ready: ${lastError instanceof Error ? lastError.message : 'unknown'}`);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  test.setTimeout(360_000);
  // The harness process talks to the fake provider's throwaway certificate; the
  // app server trusts it through NODE_EXTRA_CA_CERTS below.
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  t = await freshRealDatabase();
  seed = await seedYard(t.admin, 'جوال', await hashPin('4271'));
  await t.admin.query('UPDATE app.users SET auth_user_id = $1 WHERE id = $2', [OWNER_SUBJECT, seed.ownerId]);
  // A yard that has never been configured: no starter materials, no transactions.
  await t.admin.query('DELETE FROM app.materials WHERE yard_id = $1', [seed.yardId]);
  operatorLoginCode = (await t.admin.query<{ operator_login_code: string }>(
    'SELECT operator_login_code FROM app.yards WHERE id = $1', [seed.yardId],
  )).rows[0]!.operator_login_code;
  fakeAuth = await startFakeSupabaseAuth([OWNER]);

  const port = await freePort();
  baseUrl = `http://localhost:${port}`;
  const environment = {
    ...process.env,
    DATABASE_URL: `postgres://${t.runtimeUser}:rtpw@localhost:${process.env.TEST_PG_PORT ?? '55433'}/${t.dbName}`,
    SUPABASE_URL: fakeAuth.url,
    SUPABASE_PUBLISHABLE_KEY: fakeAuth.publishableKey,
    SUPABASE_ANON_KEY: fakeAuth.publishableKey,
    NEXT_PUBLIC_SUPABASE_URL: fakeAuth.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: fakeAuth.publishableKey,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeAuth.publishableKey,
    NODE_EXTRA_CA_CERTS: fakeAuth.certificatePath,
    NEXT_TELEMETRY_DISABLED: '1',
  };
  const build = existsSync('.next/BUILD_ID') ? { status: 0, stderr: '', stdout: '' } : spawnSync(process.execPath, ['./node_modules/next/dist/bin/next', 'build'],
    { cwd: process.cwd(), env: environment, stdio: 'pipe', timeout: 240_000 });
  if ((build.status ?? 1) !== 0) {
    throw new Error(`next build failed inside the owner journey:\n${String(build.stderr)}\n${String(build.stdout)}`);
  }
  nextServer = spawn(process.execPath,
    ['./node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)],
    { cwd: process.cwd(), env: environment, stdio: 'pipe' });
  nextServer.stderr.on('data', () => undefined);
  nextServer.stdout.on('data', () => undefined);
  await waitForApplication(baseUrl);
});

test.afterAll(async () => {
  if (nextServer && nextServer.exitCode === null) {
    nextServer.kill('SIGTERM');
    await Promise.race([once(nextServer, 'exit'), new Promise((r) => setTimeout(r, 10_000))]);
    if (nextServer.exitCode === null) nextServer.kill('SIGKILL');
  }
  await fakeAuth?.close();
  await t?.close();
  await stopServer();
});

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, video: 'off', trace: 'off' });

test('the wizard refuses to advance on an empty yard name', async ({ context, page }) => {
  const cookies = await mintOwnerSessionCookies(fakeAuth, OWNER);
  await context.addCookies(cookies.map((cookie) => ({ name: cookie.name, value: cookie.value, domain: 'localhost', path: '/' })));

  await page.goto(`${baseUrl}/setup`);
  const yardName = page.locator('#setup-yard-name');
  await expect(yardName).toBeVisible();
  await yardName.fill('');
  await page.getByRole('button', { name: ar.setup.nextAction }).click();

  // Blocked in place: an Arabic alert appears and the name step is still the one on screen.
  await expect(page.getByRole('alert').filter({ hasText: ar.form.required })).toBeVisible();
  await expect(yardName).toBeVisible();
  await expect(page.getByText(ar.setup.materialsStepTitle)).toHaveCount(0);
});

test('operators are kept out of the owner wizard and the owner first-run page', async ({ page }) => {
  await page.goto(`${baseUrl}/login`);
  await page.locator('details.login-operator > summary').click();
  const form = page.locator('form').filter({ has: page.locator('input[name="operator_login_code"]') });
  await form.locator('input[name="operator_login_code"]').fill(operatorLoginCode);
  await form.locator('input[name="display_name"]').fill('عامل جوال');
  await form.locator('input[name="pin"]').fill('4271');
  await form.locator('button[type="submit"]').click();
  await page.waitForURL(`${baseUrl}/today`);

  await page.goto(`${baseUrl}/setup`);
  await expect(page.getByText(ar.setup.forbiddenDescription)).toBeVisible();
  await page.goto(`${baseUrl}/start`);
  await expect(page.getByText(ar.firstRun.ownerOnly)).toBeVisible();
});

test('owner configures a fresh yard once, then reads it as ready with optional next steps', async ({ context, page }) => {
  const cookies = await mintOwnerSessionCookies(fakeAuth, OWNER);
  expect(cookies.some((cookie) => /^sb-.+-auth-token/i.test(cookie.name))).toBe(true);
  await context.addCookies(cookies.map((cookie) => ({ name: cookie.name, value: cookie.value, domain: 'localhost', path: '/' })));

  // An unconfigured yard is told so on the today screen, and the banner leads to /start.
  await mkdir(evidenceDir, { recursive: true });
  await page.goto(`${baseUrl}/today`);
  await expect(page.getByText(ar.firstRun.bannerTitle)).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/owner-01-today-banner.png`, fullPage: true });
  await page.getByRole('link', { name: ar.firstRun.bannerAction }).click();
  await page.waitForURL(`${baseUrl}/start`);

  // /start sends the owner to the wizard instead of showing a checklist.
  const openWizard = page.getByRole('link', { name: ar.firstRun.finishSetupAction });
  await expect(openWizard).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/owner-02-start-pending.png`, fullPage: true });
  await openWizard.click();
  await page.waitForURL(`${baseUrl}/setup`);

  // Wizard: name, materials (starter list prefilled), opening cash, skip stock, review, start.
  await page.locator('#setup-yard-name').fill('ساحة جوال');
  await page.getByRole('button', { name: ar.setup.nextAction }).click();
  await page.getByRole('button', { name: ar.setup.nextAction }).click();
  await page.locator('#setup-opening-cash').fill('1500.00');
  await page.getByRole('button', { name: ar.setup.nextAction }).click();
  // Opening stock step: real quantity and cost for the first starter material only.
  await page.locator('[id$="-stock-quantity"]').first().fill('250.00');
  await page.locator('[id$="-stock-cost"]').first().fill('12.50');
  await page.getByRole('button', { name: ar.setup.nextAction }).click();
  await page.getByRole('button', { name: ar.setup.startAction }).click();
  await expect(page.getByText(ar.setup.doneTitle)).toBeVisible({ timeout: 60_000 });
  // No partial-failure notice: every opening row was accepted.
  await expect(page.getByText(ar.setup.openingStockPartial)).toHaveCount(0);

  // The ledger holds exactly what the owner typed: one posted opening cash movement
  // and one stock balance of 250 kg at 12.50 per kg (value 3125.00).
  const cash = await t.admin.query<{ n: string; total: string }>(
    "SELECT count(*)::text AS n, COALESCE(sum(amount),0)::text AS total FROM app.cash_movements WHERE yard_id = $1 AND source = 'opening' AND status = 'posted'", [seed.yardId]);
  expect(cash.rows[0]).toEqual({ n: '1', total: '1500.00' });
  const stock = await t.admin.query<{ quantity_kg: string; total_value: string }>(
    'SELECT quantity_kg::text, total_value::text FROM app.stock_balances WHERE yard_id = $1', [seed.yardId]);
  expect(stock.rows).toHaveLength(1);
  expect(Number(stock.rows[0]!.quantity_kg)).toBe(250);
  expect(Number(stock.rows[0]!.total_value)).toBe(3125);

  // The yard is configured now: the today screen stops asking, and /start reads ready.
  await page.goto(`${baseUrl}/today`);
  await expect(page.getByText(ar.firstRun.bannerTitle)).toHaveCount(0);
  await page.goto(`${baseUrl}/start`);
  await expect(page.getByText(ar.firstRun.allDoneDescription)).toBeVisible();
  await expect(page.getByText(ar.firstRun.nextStepsTitle)).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/owner-03-start-ready.png`, fullPage: true });
  await expect(page.getByRole('link', { name: new RegExp(ar.firstRun.steps.parties.action) })).toBeVisible();
  await expect(page.getByText(ar.firstRun.stepPending)).toHaveCount(0);
});
