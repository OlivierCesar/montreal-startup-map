// Takes review screenshots of the running dev or preview server. Usage: node scripts/shots.mjs [base] [outDir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const base = process.argv[2] || 'http://localhost:5191/', out = process.argv[3] || 'design/shots'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const D = { width: 1440, height: 900 }, M = { width: 390, height: 844 };
const jobs = [['desktop', '', D], ['greater', '?area=greater', D], ['org', '?org=haply-robotics', D], ['building', '?at=boreal-ventures', D], ['close', '?map=-73.5605,45.5035,15,-56', D], ['filter', '?type=vc,accelerator&sort=round', D], ['dark', '', D, 'dark'], ['dark-org', '?org=haply-robotics', D, 'dark'], ['list', '?view=list', D], ['small', '', { width: 1024, height: 768 }], ['m-list', '?view=list', M], ['m-dark', '', M, 'dark'], ['m-home', '', M], ['m-org', '?org=vention', M], ['m-greater', '?area=greater', M]];
const run = async ([n, q, v, look = 'light']) => {
  const t0 = Date.now();
  const p = await b.newPage({ colorScheme: look, viewport: v, deviceScaleFactor: v === M ? 2 : 1, isMobile: v === M, hasTouch: v === M });
  p.on('console', m => m.type() === 'error' && console.log(n, m.text())); p.on('pageerror', e => console.log(n, e.message));
  await p.goto(base + q); await p.waitForFunction(() => document.documentElement.dataset.ready && !window.__map.isMoving() && window.__map.areTilesLoaded(), null, { timeout: 30000 }).catch(async () => console.log(n, 'not settled', await p.evaluate(() => [document.documentElement.dataset.ready, window.__map?.isMoving(), window.__map?.areTilesLoaded(), window.__map?.loaded()])));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${n}.png` }); await p.close(); console.log(n, Date.now() - t0, 'ms');
};
const only = process.argv.slice(4); if (only.length) jobs.splice(0, jobs.length, ...jobs.filter(j => only.includes(j[0])));
await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = jobs.shift());) await run(j); }));
await b.close();
