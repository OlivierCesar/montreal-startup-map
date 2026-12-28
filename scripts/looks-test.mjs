// Checks for the trial looks, on the running preview server. Usage: node scripts/looks-test.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const base = 'http://localhost:5192/', shots = process.argv[2], orgs = JSON.parse(fs.readFileSync('data/orgs.json')), island = orgs.filter(o => o.zone === 'montreal');
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }); let bad = 0, good = 0;
const yes = (n, v, got = '') => { v ? good++ : bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : got); };
async function open(q, o = {}) { const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, ...o })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => yes('no page error', false, e.message)); p.on('console', m => ['error', 'warning'].includes(m.type()) && yes('quiet console', false, m.text())); await p.goto(base + q); await p.waitForFunction(() => document.documentElement.dataset.ready); await p.waitForTimeout(700); return p; }
const count = p => p.locator('#count').textContent().then(parseInt), title = p => p.locator('#title > div:not(.out) h2').textContent(), q = p => new URL(p.url()).searchParams, still = p => p.waitForFunction(() => !window.__map.isMoving());
const n = t => island.filter(o => o.type === t).length;
const tests = {
  async density() {
    const p = await open('?look=density'); yes('density: count', await count(p) === island.length);
    await p.locator('.chip[data-type=vc]').click(); yes('density: title follows filter', await title(p) === 'Investors'); yes('density: look and type in address', q(p).get('look') === 'density' && q(p).get('type') === 'vc');
    await p.locator('.chip').first().click(); await p.locator('#play').click(); await p.waitForTimeout(300); yes('play: first layer', await title(p) === 'Startups', await title(p));
    await p.waitForTimeout(1500); yes('play: moves on', await title(p) === 'Big tech', await title(p)); yes('play: filters untouched', await count(p) === island.length);
    await p.locator('#play').click(); yes('play: stops', await title(p) === 'Every organization');
    await p.locator('#area').getByText('Greater Montréal', { exact: true }).click(); await still(p); yes('density: greater', await count(p) === orgs.length);
    await p.locator('#in').click(); await still(p); await p.waitForTimeout(400); yes('title leaves when zoomed in', !await p.locator('#title').isVisible());
  },
  async mosaic() {
    const p = await open('?look=mosaic'); const at = await p.evaluate(() => { const q = window.__map.project([-73.70, 45.50]); return [q.x, q.y]; });
    await p.mouse.move(...at, { steps: 3 }); await p.waitForTimeout(300); yes('mosaic: hover names the owner', await p.locator('#tip.on').isVisible());
    if (shots) await p.screenshot({ path: shots + '/mosaic-hover.png' });
    await p.mouse.click(...at); await p.waitForTimeout(300); yes('mosaic: click opens it', q(p).get('org') || q(p).get('at')); await still(p); await p.locator('#close').click(); yes('mosaic: closes', !q(p).get('org'));
  },
  async water() { const p = await open('?look=mosaic'), at = await p.evaluate(() => { const q = window.__map.project([-73.83, 45.42]); return [q.x, q.y]; }); await p.mouse.move(...at, { steps: 3 }); await p.waitForTimeout(300); yes('mosaic: the lake belongs to nobody', !await p.locator('#tip.on').isVisible()); },
  async stack() {
    const p = await open('?look=stack'); await p.waitForTimeout(900); const labels = await p.locator('#sheets button').allTextContents(); yes('stack: seven sheets with counts', labels.length === 7 && labels[0] === 'Startups' + n('startup'), labels);
    await p.locator('#sheets button').nth(3).hover(); await p.waitForTimeout(400); if (shots) await p.screenshot({ path: shots + '/stack-hover.png' });
    await p.locator('#sheets button').nth(3).click(); await p.waitForTimeout(430); if (shots) await p.screenshot({ path: shots + '/stack-mid.png' }); await p.waitForTimeout(1100);
    yes('stack: sheet lies on the map', !await p.locator('#stack').isVisible() && q(p).get('type') === 'vc' && await title(p) === 'Investors');
    await p.locator('.chip').first().click(); await p.waitForTimeout(1300); yes('stack: All lifts it back', await p.locator('#stack').isVisible());
    await p.mouse.move(560, 450); await p.mouse.down(); await p.mouse.move(760, 460, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200); yes('stack: a drag turns, it does not pick', !q(p).get('type'));
    if (shots) await p.screenshot({ path: shots + '/stack-turn.png' });
    await p.waitForTimeout(1500); await p.mouse.click(600, 600); await p.waitForTimeout(1300); yes('stack: clicking a sheet picks it', q(p).get('type'));
  },
  async search() { const p = await open('?look=stack'); await p.locator('#q').fill('haply'); await p.locator('.hint-row').first().click(); await p.waitForTimeout(1600); yes('stack: search opens a card on the map', await p.locator('#detail').isVisible() && !await p.locator('#stack').isVisible()); await p.locator('#close').click(); await p.waitForTimeout(1300); yes('stack: closing brings the stack back', await p.locator('#stack').isVisible()); },
  async calm() { const p = await open('?look=stack', { reducedMotion: 'reduce' }); await p.locator('#sheets button').first().click(); await p.waitForTimeout(400); yes('reduced motion: no flight', !await p.locator('#stack').isVisible()); },
  async phone() { const p = await open('?look=stack', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await p.waitForTimeout(700); await p.locator('#sheets button').nth(5).tap(); await p.waitForTimeout(1400); yes('phone: tap a label', q(p).get('type') === 'lab'); yes('phone: no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); },
  async links() { const p = await open('?look=density'); await p.locator('#looks').getByText('Mosaic').click(); await p.waitForFunction(() => document.documentElement.dataset.look === 'mosaic'); yes('switch between looks', true); },
};
const jobs = Object.entries(tests); await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) await j[1]().catch(e => yes(j[0], false, e.message.slice(0, 300))); })); await b.close(); console.log(good, 'passed,', bad, 'failed'); process.exitCode = bad ? 1 : 0;
