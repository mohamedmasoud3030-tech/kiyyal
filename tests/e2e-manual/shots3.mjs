// Screenshot all main pages at 390x844 as operator + measure horizontal overflow.
import { chromium } from 'playwright';

const base = 'http://localhost:57321';
const loginCode = process.argv[2];
const tag = process.argv[3] ?? 'audit';
const pages = ['/today','/purchase','/sale','/expense','/payment','/history','/inventory','/parties','/cash','/reports','/settings','/users','/materials','/directory','/regrade'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

await page.goto(`${base}/login`);
await page.locator('details.login-operator > summary').click();
const form = page.locator('form').filter({ has: page.locator('input[name="operator_login_code"]') });
await form.locator('input[name="operator_login_code"]').fill(loginCode);
await form.locator('input[name="display_name"]').fill('عامل لقطات');
await form.locator('input[name="pin"]').fill('4271');
await form.locator('button[type="submit"]').click();
await page.waitForURL(`${base}/today`, { timeout: 30000 });

const results = [];
for (const p of pages) {
  await page.goto(`${base}${p}`, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  const metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    title: document.title,
    bodyText: document.body.innerText.slice(0, 120),
  }));
  const name = p.replaceAll('/', '_') || '_root';
  await page.screenshot({ path: `/downloads/ky-${tag}${name}.png`, fullPage: false });
  results.push({ page: p, overflow: metrics.scrollW > metrics.clientW + 1, scrollW: metrics.scrollW, clientW: metrics.clientW });
}
console.log(JSON.stringify(results, null, 1));
await browser.close();
