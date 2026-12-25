// Is there ever a large blank area above the route plan on a real screen? Scrolls through a check like a reader, without full-page screenshots.
// URL_: verify/netlify-local.ts with STUB=1, or npm start.
import { mkdirSync } from 'node:fs'; import { launch } from './browser.ts';
const b = await launch(), dir = new URL('../results/screens/sticky/', import.meta.url).pathname.replaceAll('%20', ' '); mkdirSync(dir, { recursive: true }); let bad = 0;
for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080], [900, 700]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.goto(process.env.URL_!); await p.locator('[data-sample]').click(); await p.locator('.result h2').waitFor();
  const q = p.locator('[data-item] input:not(:checked)'); while (await q.count()) await q.first().click(); for (const k of ['steps', 'objects', 'other']) await p.locator(`[data-hazard=${k}] input[value=none]`).check(); await p.locator('.question .ask').waitFor(); await p.waitForTimeout(400);
  const end = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight); let worst = 0, at = 0;
  for (let y = 0; y <= end; y += 40) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(16); const g = await p.evaluate(() => { const c = document.querySelector('.plan-col')!.getBoundingClientRect(), r = document.querySelector('.result')!.getBoundingClientRect(); return c.top - Math.max(0, r.bottom); }); if (g > worst) { worst = g; at = y; } if (y === 0 || Math.abs(y - end / 2) < 20 || y + 40 > end) await p.screenshot({ path: `${dir}${w}-scroll-${y}.png` }); }
  await p.evaluate(() => scrollTo(0, 0)); if (worst > 60) bad++; console.log(worst > 60 ? 'FAIL' : 'PASS', `${w} × ${h}: largest blank space above the plan while scrolling ${end} px: ${Math.round(worst)} px (at ${at})`);
}
await b.close(); process.exit(bad ? 1 : 0);
