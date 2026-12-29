// Checks the site with the worst realistic data (data/worst.js). Needs `npm run dev`. Usage: node scripts/worst-test.mjs [folder for screenshots]
import { chromium } from 'playwright-core';
const base = 'http://localhost:5191/', shots = process.argv[2];
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let passed = 0, failed = 0; const yes = (n, v, got = '') => { v ? passed++ : failed++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : got); };
async function open(q, width = 1440, height = 900) {
  const phone = width < 760, p = await (await b.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone })).newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', e => yes('no page error', false, e.message)); p.on('console', m => ['error', 'warning'].includes(m.type()) && !/404/.test(m.text()) && yes('no console error', false, m.text().slice(0, 200)));
  await p.goto(base + q); await p.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 25000 }); await p.waitForTimeout(700); return p;
}
const shoot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const pins = p => p.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['orgs'] }).length);
// The picture of a pin, not just its data: how many of the images the map asked for were drawn.
const drawn = p => p.evaluate(() => { const ids = window.__map.listImages().filter(i => i.includes('|n|')); return ids.length; });
const T = {
  async many() {
    const p = await open('?data=many'); yes('1,500: pins on the opening view', await pins(p) > 5 && await drawn(p) > 5, [await pins(p), await drawn(p)]); await shoot(p, 'many');
    yes('1,500: same number format', await p.locator('.chip .n').first().textContent() === '1,241' && (await p.locator('#pos').textContent()).endsWith('of 1,241'), await p.locator('#pos').textContent());
  },
  async suggest() {
    const p = await open('?data=worst', 390, 844); await p.locator('#q').fill('centre'); const w = await p.locator('.hint-row .name').first().evaluate(e => e.clientWidth); yes('suggestion keeps its name', w > 120, w); await shoot(p, 'suggest');
    await p.locator('#q').fill('fox'); yes('the right letters are marked', (await p.locator('mark').allTextContents()).join() === 'Fox', await p.locator('mark').allTextContents());
  },
  async card() {
    for (const w of [320, 390, 1440]) {
      const p = await open('?data=worst&org=worst-1', w, 844), r = await p.locator('.org.sel').evaluate(e => { const a = e.querySelector('.about').getBoundingClientRect(), f = e.querySelector('.round').getBoundingClientRect(), c = e.getBoundingClientRect(); return { inside: f.bottom <= c.bottom - 6, clear: f.top >= a.bottom - 1, line: f.height < 24, date: e.querySelector('.round').lastChild.textContent }; });
      yes(`${w}px: the round stays on one line inside its card`, r.inside && r.clear && r.line && r.date.includes('Sep 2026'), JSON.stringify(r)); await shoot(p, 'card-' + w);
    }
  },
  async names() {
    const p = await open('?data=worst'), row = p.locator('#list .row[data-id=worst-1]'); await row.scrollIntoViewIfNeeded(); await row.hover(); yes('a cut name shows in full on hover', (await row.getAttribute('title'))?.startsWith("Centre d’accompagnement"), await row.getAttribute('title'));
    const tiles = await p.locator('#list .tile:not(.logo)').allTextContents(); yes('initials are letters or digits', tiles.every(t => /^[\p{L}\p{N}\p{M}]+$/u.test(t)), tiles.filter(t => !/^[\p{L}\p{N}\p{M}]+$/u.test(t)));
  },
  async tower() { const p = await open('?data=worst&at=worst-14'); const f = await p.evaluate(async () => (await window.__map.getSource('focus').getData()).features?.[0]?.properties ?? (await window.__map.getSource('focus').getData()).properties); yes('a group without logos shows initials', f.more.length === 12, f.more); await shoot(p, 'tower'); },
  async label() { const p = await open('?data=worst&org=worst-3', 390, 844); await p.waitForTimeout(900); const m = await p.evaluate(() => window.__map.getLayoutProperty('focus-name', 'text-max-width')); yes('the name clears the buttons on a phone', m * 13 / 2 + 195 + 8 < 336, m); await shoot(p, 'label'); },
  async empty() { const p = await open('?data=empty'); yes('no data: the map still opens', await p.evaluate(() => !!window.__map)); yes('no data: honest message', (await p.locator('#none').textContent()).startsWith('No organizations here yet'), await p.locator('#none').textContent()); yes('no data: no arrows', !await p.locator('#pages').isVisible()); await shoot(p, 'empty'); },
  async one() { const p = await open('?data=one'); yes('one: singular', (await p.locator('#count').textContent()).startsWith('1 organization ·')); yes('one: the pin shows', await pins(p) === 1, await pins(p)); await shoot(p, 'one'); },
};
const jobs = Object.entries(T); await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) await j[1]().catch(e => yes(j[0], false, e.message.slice(0, 300))); }));
await b.close(); console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
