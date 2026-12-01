// Audit tap-target heights of interactive elements on main pages at 390x844.
import { chromium } from 'playwright';

const base = 'http://localhost:57321';
const loginCode = process.argv[2];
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

for (const p of pages) {
  await page.goto(`${base}${p}`, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  const small = await page.evaluate(() => {
    const out = [];
    const els = document.querySelectorAll('main button, main a, main input, main select, main textarea, main summary');
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.height === 0 || r.width === 0) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (r.height < 40) {
        out.push({ tag: el.tagName, cls: (el.className.baseVal ?? el.className).toString().slice(0, 60), h: Math.round(r.height), text: (el.innerText || el.value || '').slice(0, 30) });
      }
    }
    return out;
  });
  if (small.length) console.log(`\n${p}:`);
  for (const s of small.slice(0, 12)) console.log(`  <${s.tag}> h=${s.h} [${s.cls}] "${s.text}"`);
}
await browser.close();
