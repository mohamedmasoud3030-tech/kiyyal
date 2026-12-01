/**
 * Real browser proof for the implemented shared-device operator workflow.
 *
 * The spec starts a disposable real PostgreSQL instance and an actual Next
 * development server. It intentionally does not mock fetch, React hooks, or
 * route handlers: a successful save is verified again through both a reload and
 * a direct database query. Owner browser SSO is separately documented as an
 * environment-limited integration because this checkout has no disposable
 * Supabase tenant credentials.
 */
import { mkdir } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { hashPin } from '../../src/auth/hash.js';
import { ar } from '../../src/ui/copy/ar.js';
import { freshRealDatabase, seedYard, stopServer, type Seed, type TestDb } from '../db/pg-harness.js';
import { startServer, type RunningServer } from './server-harness.js';

let t: TestDb;
let operator: Seed;
let loginCode: string;
let baseUrl: string;
let server: RunningServer | undefined;
/** أدلة الرحلة المتصفحية تُفصل عن أدلة اختبارات الخدمات (ملاحظة المالك 8). */
const evidenceDir = process.env.BROWSER_EVIDENCE_DIR ?? 'ci/browser-evidence/latest';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  test.setTimeout(360_000);
  t = await freshRealDatabase();
  operator = await seedYard(t.admin, 'متصفح', await hashPin('4271'));
  loginCode = (await t.admin.query<{ operator_login_code: string }>(
    'SELECT operator_login_code FROM app.yards WHERE id = $1', [operator.yardId],
  )).rows[0]!.operator_login_code;
  server = await startServer(t);
  baseUrl = server.baseUrl;
});

test.afterAll(async () => {
  await server?.stop();
  await t?.close();
  await stopServer();
});

test('operator login, protected deep-link, purchase persistence, reload, responsive shell, receipt, and sign-out/sign-in', async ({ page }) => {
  await mkdir(evidenceDir, { recursive: true });
  await page.goto(`${baseUrl}/login`);
  // دخول الموظف داخل <details> قابلة للطي (المالك أولوية في الشاشة) — يُفتح أولًا.
  await page.locator('details.login-operator > summary').click();
  const operatorForm = page.locator('form').filter({ has: page.locator('input[name="operator_login_code"]') });
  await expect(operatorForm).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/01-login.png` });
  await expect(operatorForm.locator('button[type="submit"]')).toBeEnabled();
  await operatorForm.locator('input[name="operator_login_code"]').fill(loginCode);
  await operatorForm.locator('input[name="display_name"]').fill('عامل متصفح');
  await operatorForm.locator('input[name="pin"]').fill('4271');
  await operatorForm.locator('button[type="submit"]').click();

  await page.waitForURL(`${baseUrl}/today`);
  await expect(page.getByRole('heading', { name: ar.today.title })).toBeVisible();
  await expect(page.locator('main')).toContainText(ar.today.noTransactionsTitle);
  await page.screenshot({ path: `${evidenceDir}/02-today-empty.png` });

  await page.goto(`${baseUrl}/purchase`);
  const transactionForm = page.locator('form.transaction-entry');
  await expect(transactionForm).toBeVisible();
  await transactionForm.locator('select[name="line-0-material"]').selectOption(operator.copperId);
  await transactionForm.locator('input[name="line-0-gross"]').fill('10.00');
  await transactionForm.locator('input[name="line-0-price"]').fill('20.0000');
  await transactionForm.locator('input[name="amount_cash"]').fill('0.00');
  await transactionForm.locator('input[name="note"]').fill('شراء مثبت في المتصفح');
  await transactionForm.locator('button[type="submit"]').click();

  await expect(page.getByRole('heading', { name: ar.transactionEntry.savedTitle })).toBeVisible();
  await expect(page.locator('.transaction-result__amount')).toContainText('200.00');
  await page.screenshot({ path: `${evidenceDir}/03-purchase-saved.png` });
  const transactionHref = await page.locator('a').filter({ hasText: ar.transactionEntry.viewTransactionAction }).getAttribute('href');
  expect(transactionHref).toMatch(/^\/transactions\/[0-9a-f-]{36}$/);
  const transactionId = transactionHref!.split('/').at(-1)!;

  // إيصال الحركة من المتصفح نفسه (ملاحظة المالك 8): مسار الإيصال المرقم بالمبلغ.
  await page.goto(`${baseUrl}${transactionHref}/receipt`);
  await expect(page.locator('.transaction-receipt')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.transaction-receipt')).toContainText('200.00');
  await page.screenshot({ path: `${evidenceDir}/04-receipt.png` });

  const persisted = await t.admin.query<{ total_amount: string; status: string; n: string }>(
    `SELECT total_amount::text, status,
            (SELECT count(*)::text FROM app.transaction_lines WHERE transaction_id = t.id) AS n
       FROM app.transactions t WHERE id = $1`,
    [transactionId],
  );
  expect(persisted.rows[0]).toEqual({ total_amount: '200.00', status: 'posted', n: '1' });

  await page.goto(`${baseUrl}/today`);
  await expect(page.getByRole('heading', { name: ar.today.title })).toBeVisible();
  // واجهة «اليوم» الحالية تعرض نوع الحركة وتاريخها ومبلغها وحالتها ورابط تفاصيلها،
  // ولا تعرض خانة الملاحظة — التوقع على ما تعقده الواجهة فعلًا، لا على ملاحظة قديمة.
  await expect(page.locator('main')).toContainText('شراء');
  await expect(page.locator('main')).toContainText('200.00');
  await expect(page.locator(`main a[href="/transactions/${transactionId}"]`)).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator('.app-shell__mobile-header')).toBeVisible();
  // العرض المحمول يكثّف صف الحركة (النوع/المبلغ/الحالة/رابط التفاصيل) ويُسقط خانة
  // الملاحظة؛ الثبات المطلوب بعد إعادة التحميل يُثبَّت على ما تعقده واجهة الموبايل.
  await expect(page.locator('main')).toContainText('200.00');
  await expect(page.locator(`main a[href="/transactions/${transactionId}"]`)).toBeVisible();
  expect(await page.locator('body').evaluate((body) => body.scrollWidth <= body.clientWidth)).toBe(true);

  await page.screenshot({ path: `${evidenceDir}/05-after-reload-mobile.png` });
  await page.getByRole('button', { name: ar.auth.signOutAction }).click();
  await page.waitForURL(`${baseUrl}/login`);
  await page.goto(`${baseUrl}/today`);
  await page.waitForURL(`${baseUrl}/login`);

  // دخول ثانٍ بعد الخروج (ملاحظة المالك 8): الجلسة الجديدة تعمل، والبيانات
  // المدخلة في الجلسة السابقة باقية — دليل «خروج ودخول» لا مجرد إخفاء واجهة.
  await page.locator('details.login-operator > summary').click();
  await expect(operatorForm).toBeVisible();
  await operatorForm.locator('input[name="operator_login_code"]').fill(loginCode);
  await operatorForm.locator('input[name="display_name"]').fill('عامل متصفح');
  await operatorForm.locator('input[name="pin"]').fill('4271');
  await operatorForm.locator('button[type="submit"]').click();
  await page.waitForURL(`${baseUrl}/today`);
  await expect(page.locator('main')).toContainText('200.00');
  await expect(page.locator(`main a[href="/transactions/${transactionId}"]`)).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/06-relogin-persistence.png` });
});
