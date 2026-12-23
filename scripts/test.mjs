// Browser tests on the built site, served under a sub-path the way GitHub Pages does.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const SUB = '/montreal-startup-map/', TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.gz': 'application/gzip' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join('dist', u.slice(SUB.length) || 'index.html');
  if (!u.startsWith(SUB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}${SUB}`;
const orgs = JSON.parse(fs.readFileSync('data/orgs.json')), island = orgs.filter(o => o.zone === 'montreal');
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let failed = 0, passed = 0; const noise = [];
const eq = (n, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? passed++ : failed++; console.log(ok ? 'ok  ' : 'FAIL', n, ok ? '' : `got ${JSON.stringify(a)}, expected ${JSON.stringify(e)}`); };
const yes = (n, v) => eq(n, !!v, true);
async function open(q = '', o = {}) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...o }), p = await c.newPage();
  p.on('console', m => ['error', 'warning'].includes(m.type()) && noise.push(m.text())); p.on('pageerror', e => noise.push(e.message));
  p.on('response', r => r.status() >= 400 && noise.push(`${r.status()} ${r.url()}`)); p.on('request', r => !r.url().startsWith(base) && !/^(blob|data):/.test(r.url()) && noise.push('outside request ' + r.url()));
  await p.goto(base + q); await p.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 20000 }); return p;
}
const count = p => p.locator('#count').textContent().then(parseInt);
const settle = p => p.waitForFunction(() => !window.__map.isMoving());
const drawn = p => p.evaluate(async () => { const s = await window.__map.getSource('orgs').getData(); return s.features.reduce((a, f) => a + f.properties.n, 0); });
const params = p => new URL(p.url()).search;

const desktop = async () => {
  const p = await open();
  eq('opens on Montréal', await count(p), island.length);
  eq('every pinned organization is on the map', await drawn(p), island.filter(o => o.lat).length);
  const z = await p.evaluate(() => window.__map.getZoom());
  await p.getByText('Greater Montréal', { exact: true }).click();
  yes('camera glides to Greater Montréal', await p.evaluate(() => window.__map.isMoving())); await settle(p);
  eq('Greater Montréal shows all', await count(p), orgs.length); yes('zoomed out', await p.evaluate(() => window.__map.getZoom()) < z - .8);
  yes('area is in the address', params(p).includes('area=greater'));
  for (const t of ['startup', 'accelerator', 'vc', 'space', 'lab', 'support']) {
    const all = orgs.filter(o => o.type === t), chip = p.locator(`.type[data-type=${t}]`);
    eq(`${t}: live count`, parseInt(await chip.locator('.n').textContent()), all.length);
    await chip.click(); eq(`${t}: list`, await count(p), all.length); eq(`${t}: pins`, await drawn(p), all.filter(o => o.lat).length); eq(`${t}: pressed`, await chip.getAttribute('aria-pressed'), 'true');
    await chip.click();
  }
  await p.locator('.type[data-type=vc]').click(); await p.locator('.type[data-type=lab]').click();
  eq('two types together', await count(p), orgs.filter(o => ['vc', 'lab'].includes(o.type)).length); yes('types in the address', params(p).includes('type=vc,lab'));
  await p.locator('#clear').click(); eq('clear filters', await count(p), orgs.length);
  await p.keyboard.type('ecole des ent'); await p.waitForFunction(() => document.querySelector('#count').textContent === '1 organization'); passed++;
  eq('search ignores accents', await p.locator('#list .name').first().textContent(), 'École des entrepreneurs du Québec');
  yes('search in the address', params(p).includes('q=ecole'));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  eq('keyboard opens the card', await p.locator('#detail h2').textContent(), 'École des entrepreneurs du Québec'); eq('focus moves to the card', await p.evaluate(() => document.activeElement.tagName), 'H2');
  yes('neighbours in the building', await p.locator('#detail .near .row').count() > 4);
  yes('edit link goes to GitHub issues', (await p.locator('.edit a').getAttribute('href')).startsWith('https://github.com/OlivierCesar/montreal-startup-map/issues/new?title='));
  const link = p.url(); await p.keyboard.press('Escape'); eq('Escape closes', await p.locator('#detail').isHidden(), true); eq('focus returns to the row', await p.evaluate(() => document.activeElement.className), 'row');
  await p.goBack(); eq('browser Back reopens', await p.locator('#detail').isVisible(), true);
  const s = await open(link.slice(base.length)); eq('shared link restores the card', await s.locator('#detail h2').textContent(), 'École des entrepreneurs du Québec'); await s.context().close();
  await p.context().close();
};
const mapClicks = async () => {
  const p = await open('?map=-73.5605,45.5035,15,-56');
  const at = id => p.evaluate(id => { const f = window.__map.queryRenderedFeatures({ layers: ['orgs'] }).find(f => f.properties.id === id); const q = window.__map.project(f.geometry.coordinates), r = document.querySelector('#map').getBoundingClientRect(); return [q.x + r.x, q.y + r.y]; }, id);
  await p.mouse.move(...await at('cqdm')); yes('tooltip names the dot', await p.locator('#tip.on').textContent() === 'CQDM');
  await p.mouse.click(...await at('cqdm')); eq('click on a dot', await p.locator('#detail h2').textContent(), 'CQDM'); await p.keyboard.press('Escape');
  const first = orgs.filter(o => o.address.startsWith('3 Place Ville Marie')).length;
  const pvm = await p.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['orgs'] }).find(f => f.properties.label === '3 Place Ville Marie').properties.id);
  await p.mouse.click(...await at(pvm)); eq('click on a building lists it', await p.locator('#detail .row').count(), first); await settle(p);
  await p.goto(base + '?area=greater'); await p.waitForFunction(() => document.documentElement.dataset.ready);
  const c = await p.evaluate(() => { const f = window.__map.queryRenderedFeatures({ layers: ['orgs'] }).filter(f => f.properties.cluster).sort((a, b) => b.properties.n - a.properties.n)[0]; const q = window.__map.project(f.geometry.coordinates), r = document.querySelector('#map').getBoundingClientRect(); return [q.x + r.x, q.y + r.y]; });
  const z = await p.evaluate(() => window.__map.getZoom()); await p.mouse.click(...c); await p.waitForFunction(z => window.__map.getZoom() > z + .5, z); passed++; await settle(p);
  await p.locator('#north').click(); await settle(p); eq('true north button', await p.evaluate(() => Math.round(window.__map.getBearing())), 0);
  yes('camera is in the address after a drag', await (async () => { await p.mouse.move(900, 500); await p.mouse.down(); await p.mouse.move(980, 540, { steps: 4 }); await p.mouse.up(); await p.waitForFunction(() => location.search.includes('map='), null, { timeout: 4000 }); return true; })());
  await p.context().close();
};
const edge = async () => {
  const p = await open('?q=kinova'); yes('points to Greater Montréal when the island has no match', (await p.locator('#none').textContent()).includes('1 in Greater Montréal'));
  await p.locator('#none button').click(); eq('and takes you there', await count(p), 1);
  await p.locator('#q').fill('zzzz'); await p.waitForFunction(() => /No organization/.test(document.querySelector('#none').textContent)); passed++;
  await p.goto(base + '?org=onix'); yes('city-level entry says so', (await p.locator('#detail').textContent()).includes('no pin')); await p.context().close();
  const bad = await open('?org=nope&type=xx&area=mars&map=a,b'); eq('nonsense address falls back', await count(bad), island.length); await bad.context().close();
  const q = await open('', { reducedMotion: 'reduce' }); await q.getByText('Greater Montréal', { exact: true }).click(); eq('reduced motion: no camera glide', await q.evaluate(() => window.__map.isMoving()), false); await q.context().close();
  const names = await open(); const unnamed = await names.evaluate(() => [...document.querySelectorAll('button,a,input')].filter(e => !(e.textContent.trim() || e.getAttribute('aria-label') || e.labels?.[0]?.textContent)).length); eq('every control has a name', unnamed, 0); await names.context().close();
  const c = await b.newContext(); const n = await c.newPage(); await n.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t.startsWith('webgl') ? null : g.call(this, t, ...a); }; });
  await n.goto(base); await n.waitForSelector('#fallback:not([hidden])'); eq('without WebGL the list still works', await count(n), island.length); await c.close();
};
const phone = async () => {
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const p = await open('', { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    eq(`${w}px: no sideways scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    yes(`${w}px: touch targets are 40px or more`, await p.evaluate(() => [...document.querySelectorAll('#types button, #area span, #tools button')].every(e => e.getBoundingClientRect().height >= 40)));
    const top = () => p.locator('#panel').evaluate(e => e.getBoundingClientRect().top), still = y => p.waitForFunction(y => Math.abs(document.querySelector('#panel').getBoundingClientRect().top - y) < 2, y, { timeout: 5000 }).catch(async () => { throw new Error(`sheet expected at ${y}, is at ${await top()} (${await p.locator('#panel').getAttribute('data-snap')})`); });
    yes(`${w}px: map keeps ${Math.round(await top() / h * 100)}% of the screen`, await top() > h * .5);
    const cdp = await p.context().newCDPSession(p), touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: w / 2, y }] });
    const swipe = async (to, steps) => { const g = await p.locator('#grip').boundingBox(), y = g.y + 10; await touch('touchStart', y); for (let i = 1; i <= steps; i++) await touch('touchMove', y + (to - y) * i / steps); await touch('touchEnd'); };
    const half = Math.round(h * .46), peek = await top();
    await swipe(40, 10); await still(12); yes(`${w}px: swipe to the top opens the full list`, true);
    await swipe(h - 20, 10); await still(peek); yes(`${w}px: swipe down shows the map again`, true);
    await p.locator('#grip').tap(); await still(half); await p.locator('#grip').tap(); await still(12); yes(`${w}px: the handle works by tap`, true);
    const g = await p.locator('#grip').boundingBox(); await p.mouse.move(w / 2, g.y + 10); await p.mouse.down(); await p.mouse.move(w / 2, h - 10, { steps: 3 }); await p.mouse.up(); await still(peek); yes(`${w}px: mouse drag works too`, true);
    await p.locator('#grip').tap(); await still(half); await p.locator('#grip').tap(); await still(12);
    await p.locator('#list .row').nth(3).tap(); await still(half); yes(`${w}px: tap opens the card`, await p.locator('#detail h2').isVisible());
    await p.locator('.back').tap(); eq(`${w}px: back to the list`, await p.locator('#detail').isHidden(), true); await p.context().close();
  }
};
try { await Promise.all([desktop(), mapClicks(), edge(), phone()]); } catch (e) { failed++; console.log('FAIL', e.message, e.stack.split('\n').find(l => l.includes('test.mjs:'))); }
eq('no console errors, failed requests or outside requests', noise.filter(n => !n.includes('WebGL 2 is not available')), []);
await b.close(); server.close(); console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
