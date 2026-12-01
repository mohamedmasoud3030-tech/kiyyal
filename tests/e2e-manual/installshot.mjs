// Capture /today with the install hint visible (fake beforeinstallprompt) at 390x844.
import { chromium } from 'playwright';

const base = 'http://localhost:57321';
const loginCode = process.argv[2];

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
await page.waitForLoadState('networkidle');
await page.waitForTimeout(1500);

await page.evaluate(() => {
  const e = new Event('beforeinstallprompt');
  e.prompt = async () => undefined;
  e.userChoice = Promise.resolve({ outcome: 'dismissed' });
  window.dispatchEvent(e);
});
await page.waitForSelector('.install-hint', { timeout: 15000 });
await page.waitForTimeout(400);
await page.screenshot({ path: '/downloads/ky-install-hint-today.png' });

// Back-link tap target on /purchase after the CSS fix.
await page.goto(`${base}/purchase`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
const back = await page.locator('.page-header__back').boundingBox();
const inline = await page.locator('main a.ui-link').first().boundingBox();
console.log(JSON.stringify({ backH: back?.height, inlineH: inline?.height }));
await page.screenshot({ path: '/downloads/ky-purchase-taptargets.png' });
await browser.close();
