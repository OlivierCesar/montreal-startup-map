// Review screenshots of the trial looks from the running preview server. Usage: node scripts/looks-shots.mjs outDir [name...]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const base = 'http://localhost:5192/', out = process.argv[2], only = process.argv.slice(3); fs.mkdirSync(out, { recursive: true });
const D = { width: 1440, height: 900 }, M = { width: 390, height: 844 };
const jobs = [
  ['density', 'look=density', D], ['density-vc', 'look=density&type=vc', D], ['density-greater', 'look=density&area=greater', D], ['density-near', 'look=density&map=-73.5605,45.5035,14.6,-56', D], ['density-phone', 'look=density', M],
  ['mosaic', 'look=mosaic', D], ['mosaic-lab', 'look=mosaic&type=lab', D], ['mosaic-mid', 'look=mosaic&map=-73.575,45.507,12.5,-56', D], ['mosaic-greater', 'look=mosaic&area=greater', D], ['mosaic-phone', 'look=mosaic', M],
  ['stack', 'look=stack', D], ['stack-startup', 'look=stack&type=startup', D], ['stack-org', 'look=stack&org=haply-robotics', D], ['stack-greater', 'look=stack&area=greater', D], ['stack-phone', 'look=stack', M], ['plain', '', D], ['room', 'look=room', D], ['room-dark', 'look=room', D, 'dark'], ['room-org', 'look=room&org=haply-robotics', D], ['room-vc', 'look=room&type=vc,lab', D], ['room-greater', 'look=room&area=greater', D], ['room-list', 'look=room&view=list', D], ['room-phone', 'look=room', M], ['plain-phone', '', M],
].filter(j => !only.length || only.includes(j[0]));
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = jobs.shift());) {
  const [n, q, v, tone = 'light'] = j, p = await b.newPage({ viewport: v, colorScheme: tone, deviceScaleFactor: process.env.X ? +process.env.X : 1, isMobile: v === M, hasTouch: v === M });
  p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log(n, m.text())); p.on('pageerror', e => console.log(n, e.message));
  await p.goto(base + '?' + q); await p.waitForFunction(() => document.documentElement.dataset.ready && !window.__map.isMoving(), null, { timeout: 15000 }).catch(() => console.log(n, 'not settled'));
  await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/${n}.png` }); await p.close();
} }));
await b.close(); console.log('done');
