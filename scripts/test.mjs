// Browser tests on the built site, served under a sub-path the way GitHub Pages does.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const SUB = '/montreal-startup-map/', TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.gz': 'application/gzip', '.webp': 'image/webp' };
// The same security headers as the published site, so a rule that blocks something fails a test.
const SAFE = Object.fromEntries(JSON.parse(fs.readFileSync('vercel.json')).headers.find(h => h.source === '/(.*)').headers.map(h => [h.key, h.value]));
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join('dist', u.slice(SUB.length).replace(/(^|\/)$/, '$1index.html'));
  if (!u.startsWith(SUB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { ...SAFE, 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}${SUB}`;
const orgs = JSON.parse(fs.readFileSync('data/orgs.json')), island = orgs.filter(o => o.zone === 'montreal');
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let failed = 0, passed = 0; const noise = [];
const eq = (n, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? passed++ : failed++; console.log(ok ? 'ok  ' : 'FAIL', n, ok ? '' : `got ${JSON.stringify(a)}, expected ${JSON.stringify(e)}`); };
const yes = (n, v) => eq(n, !!v, true);
async function open(q = '', o = {}) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...o }), p = await c.newPage(); p.setDefaultTimeout(10000);
  p.on('console', m => ['error', 'warning'].includes(m.type()) && noise.push(m.text())); p.on('pageerror', e => noise.push(e.message));
  p.on('response', r => r.status() >= 400 && noise.push(`${r.status()} ${r.url()}`)); p.on('request', r => !r.url().startsWith(base) && !/^(blob|data):/.test(r.url()) && noise.push('outside request ' + r.url()));
  await p.goto(base + q); await p.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 20000 }); return p;
}
const count = p => p.locator('#count').textContent().then(parseInt);
const settle = p => p.waitForFunction(() => !window.__map.isMoving());
const drawn = p => p.evaluate(async () => { const s = await window.__map.getSource('orgs').getData(); return s.features.filter(f => !f.properties.cluster).reduce((a, f) => a + f.properties.n, 0); });
const params = p => new URL(p.url()).search;

const desktop = async () => {
  const p = await open();
  eq('opens on Montréal', await count(p), island.length);
  eq('every pinned organization is on the map', await drawn(p), island.filter(o => o.lat).length);
  const z = await p.evaluate(() => window.__map.getZoom());
  await p.locator('#area').getByText('Greater Montréal', { exact: true }).click();
  yes('camera glides to Greater Montréal', await p.evaluate(() => window.__map.isMoving())); await settle(p);
  eq('Greater Montréal shows all', await count(p), orgs.length); yes('zoomed out', await p.evaluate(() => window.__map.getZoom()) < z - .8);
  yes('area is in the address', params(p).includes('area=greater'));
  for (const t of ['startup', 'company', 'accelerator', 'vc', 'space', 'lab', 'support']) {
    const all = orgs.filter(o => o.type === t), chip = p.locator(`.chip[data-type=${t}]`);
    eq(`${t}: live count`, parseInt(await chip.locator('.n').textContent()), all.length);
    await chip.click(); eq(`${t}: list`, await count(p), all.length); eq(`${t}: pins`, await drawn(p), all.filter(o => o.lat).length); eq(`${t}: pressed`, await chip.getAttribute('aria-pressed'), 'true');
    await chip.click();
  }
  await p.locator('.chip[data-type=vc]').click(); await p.locator('.chip[data-type=lab]').click();
  eq('two types together', await count(p), orgs.filter(o => ['vc', 'lab'].includes(o.type)).length); yes('types in the address', params(p).includes('type=vc,lab'));
  await p.locator('#clear').click(); eq('clear filters', await count(p), orgs.length);
  await p.locator('#q').fill('ecole des ent'); await p.waitForFunction(() => document.querySelector('#count').textContent.startsWith('1 organization ')); passed++;
  eq('search ignores accents', await p.locator('#list .name').first().textContent(), 'École des entrepreneurs du Québec');
  yes('search in the address', params(p).includes('q=ecole'));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); eq('picking a name empties the search', await p.locator('#q').inputValue(), '');
  eq('keyboard opens the card', await p.locator('#detail h2').textContent(), 'École des entrepreneurs du Québec'); eq('focus moves to the card', await p.evaluate(() => document.activeElement.tagName), 'H2');
  yes('neighbours in the building', await p.locator('#detail .near').first().locator('.row').count() > 4);
  yes('edit link goes to GitHub issues', (await p.locator('.edit a').getAttribute('href')).startsWith('https://github.com/OlivierCesar/montreal-startup-map/issues/new?title='));
  yes('its card is marked in the strip', await p.locator('.org.sel .name').textContent() === 'École des entrepreneurs du Québec');
  const link = p.url(); await p.keyboard.press('Escape'); eq('Escape closes', await p.locator('#detail').isHidden(), true); eq('focus returns to the search', await p.evaluate(() => document.activeElement.id), 'q'); await p.locator('#list .row').first().click(); await p.keyboard.press('Escape'); eq('or to the row it came from', await p.evaluate(() => document.activeElement.className), 'row'); await p.goBack(); await p.goBack();
  await p.goBack(); eq('browser Back reopens', await p.locator('#detail').isVisible(), true);
  const s = await open(link.slice(base.length)); eq('shared link restores the card', await s.locator('#detail h2').textContent(), 'École des entrepreneurs du Québec'); await s.context().close();
  await p.goto(base); await p.waitForFunction(() => document.documentElement.dataset.ready);
  const name = () => p.locator('#list .name').first().textContent(), byName = [...island].sort((a, b) => new Intl.Collator('fr-CA', { sensitivity: 'base', numeric: true }).compare(a.name, b.name));
  for (const width of [1440, 1024, 800]) { await p.setViewportSize({ width, height: 900 }); yes(`${width}px: the bar fits`, await p.evaluate(() => document.querySelector('#bar').lastElementChild.getBoundingClientRect().right <= innerWidth - 16 && document.documentElement.scrollWidth <= innerWidth)); }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.locator('#sort').selectOption('name'); eq('sort by name', await name(), byName[0].name.replace(/'/g, '’'));
  await p.locator('#sort').selectOption('round'); eq('sort by latest round', await p.locator('#list .round').first().textContent().then(t => t.split(' · ')[0]), island.filter(o => o.round).sort((a, b) => b.roundDate.localeCompare(a.roundDate) || byName.indexOf(a) - byName.indexOf(b))[0].round);
  await p.locator('#sort').selectOption('near'); yes('nearest is the default and stays out of the address', !params(p).includes('sort'));
  await p.locator('#next').click(); await p.waitForFunction(() => !/^1–/.test(document.querySelector('#pos').textContent)); yes('card arrows move the strip', true);
  const second = p.locator('#list .row').nth(5); await second.click(); const opened = await p.locator('#detail h2').textContent(); await p.locator('#after').click(); yes('next goes to another organization', await p.locator('#detail h2').textContent() !== opened);
  await p.locator('#before').click(); eq('previous comes back', await p.locator('#detail h2').textContent(), opened); await p.locator('#close').click(); eq('close button', await p.locator('#detail').isHidden(), true);
  const logos = JSON.parse(fs.readFileSync('data/logos.json'));
  eq('every logo has a picture and an organization', Object.keys(logos).filter(id => !fs.existsSync(`dist/logos/${id}.webp`) || !orgs.some(o => o.id === id)), []);
  eq('cards show logos, or letters when there is none', await p.locator('#list .tile img').count(), island.filter(o => logos[o.id]).length);
  yes('the logos in view are drawn', await p.waitForFunction(() => [...document.querySelectorAll('#list img')].slice(0, 3).every(i => i.complete && i.naturalWidth === 128)));
  await p.locator('#view').click(); yes('list view is in the address', params(p).includes('view=list')); eq('list view shows every card', await p.locator('.list #list .org').count(), island.length); await p.locator('#view').click(); eq('back to the map', await p.locator('body.list').count(), 0);
  await p.context().close();
};
const themes = async () => {
  const p = await open('', { colorScheme: 'light' }), land = () => p.evaluate(() => window.__map.getPaintProperty('bg', 'background-color'));
  const look = () => p.evaluate(() => document.documentElement.dataset.theme), day = await land();
  eq('follows the system: light', await look(), 'light'); await p.locator('#theme').click(); eq('theme button', await look(), 'dark'); const icon = async () => { await p.waitForTimeout(350); return p.evaluate(() => ['sun', 'moon'].filter(c => getComputedStyle(document.querySelector('#theme .' + c)).opacity === '1').join()); }; eq('dark mode shows a sun', await icon(), 'sun'); await p.locator('#theme').click(); eq('the sun brings back the light', await look(), 'light'); eq('light mode shows a moon', await icon(), 'moon'); await p.locator('#theme').click(); yes('the map changes too', await land() !== day);
  await p.reload(); await p.waitForFunction(() => document.documentElement.dataset.ready); eq('the choice is remembered', await look(), 'dark');
  eq('the GitHub icon opens the repo', await p.locator('#code').evaluate(e => [e.href, e.target]), ['https://github.com/OlivierCesar/montreal-startup-map', '_blank']); await p.context().close();
  const d = await open('', { colorScheme: 'dark' }); eq('follows the system: dark', await d.evaluate(() => document.documentElement.dataset.theme), 'dark');
  const lit = () => d.evaluate(() => [0, 3].map(i => window.__map.getPaintProperty(`cell-${i}`, 'circle-opacity')[4] > 0)); eq('colour shows for every type', await lit(), [true, true]);
  await d.locator('.chip[data-type=vc]').click(); eq('and follows the type filter', await lit(), [false, true]); await d.context().close();
};
const mapClicks = async () => {
  const p = await open('?map=-73.5605,45.5035,15,-56');
  const at = id => p.evaluate(id => { const f = window.__map.queryRenderedFeatures({ layers: ['orgs'] }).find(f => f.properties.id === id); const q = window.__map.project(f.geometry.coordinates), r = document.querySelector('#map').getBoundingClientRect(); return [q.x + r.x, q.y + r.y]; }, id);
  // A tile with letters is mostly one flat type colour. A tile with a logo only has it in the rim.
  const flat = await p.evaluate(() => [...new Set(window.__map.queryRenderedFeatures({ layers: ['orgs'] }).filter(f => f.properties.n === 1).map(f => `light||${f.properties.type}|${f.properties.mono}|${f.properties.id}`))].map(k => {
    const { width: w, height, data: d } = window.__map.getImage(k).data, size = 34 * window.__map.getImage(k).pixelRatio; let n = 0;
    const hex = getComputedStyle(document.querySelector(`.chip[data-type=${k.split('|')[2]}]`)).getPropertyValue('--c').trim().slice(1), c = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)); for (let i = 0; i < w * height * 4; i += 4) n += c.every((v, j) => Math.abs(d[i + j] - v) < 4); return [k.split('|')[4], n / size ** 2]; }));
  const letters = flat.filter(x => x[1] > .5).map(x => x[0]), withLogo = JSON.parse(fs.readFileSync('data/logos.json'));
  const groups = await p.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['orgs'] }).filter(f => f.properties.n > 1).map(f => [f.properties.n, (f.properties.pics + f.properties.more).length / 3]));
  yes(`${groups.length} groups on screen`, groups.length > 5); eq('every group carries logos', groups.filter(([n, k]) => k < Math.min(n, 3) - 1), []);
  yes(`checked ${flat.length} pins`, flat.length > 15); eq('every pin with a logo shows it', letters.filter(id => withLogo[id]), []);
  const see = async where => { await p.goto(base + `?map=${where},16.2,-56`); await p.waitForFunction(() => document.documentElement.dataset.ready); await p.waitForTimeout(500); };
  await see('-73.5587,45.5009'); await p.mouse.move(...await at('cqdm')); yes('popup names the tile', await p.locator('#tip.on b').textContent() === 'CQDM');
  await p.mouse.click(...await at('cqdm')); eq('click on a dot', await p.locator('#detail h2').textContent(), 'CQDM'); await p.keyboard.press('Escape'); await see('-73.5696,45.5018');
  const first = orgs.filter(o => o.address.startsWith('3 Place Ville Marie')).length;
  const pvm = await p.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['orgs'] }).find(f => f.properties.label === '3 Place Ville Marie').properties.id);
  await p.mouse.click(...await at(pvm)); eq('click on a building lists it', await p.locator('#detail .row').count(), first); await settle(p);
  await p.goto(base); await p.waitForFunction(() => document.documentElement.dataset.ready); await settle(p);
  const lone = await p.evaluate(() => { const r = innerHeight - 262; return window.__map.queryRenderedFeatures({ layers: ['orgs'] }).filter(f => f.properties.n === 1).map(f => [window.__map.project(f.geometry.coordinates), f.properties.label, f.geometry.coordinates]).find(([q]) => q.x > 60 && q.x < innerWidth - 120 && q.y > 150 && q.y < r); });
  await p.mouse.click(lone[0].x, lone[0].y); await settle(p); eq('a click on an organization alone opens it', await p.locator('#detail h2').textContent(), lone[1]);
  const [zoomed, spot] = await p.evaluate(c => [window.__map.getZoom(), window.__map.project(c)], lone[2]); yes('and zooms in to it', zoomed > 15 && spot.x > 300 && spot.x < 1000 && spot.y > 150 && spot.y < 640);
  await p.goto(base); await p.waitForFunction(() => document.documentElement.dataset.ready); await settle(p);
  const [gx, gy, gn] = await p.evaluate(() => { const f = window.__map.queryRenderedFeatures({ layers: ['orgs'] }).filter(f => f.properties.cluster).sort((a, b) => b.properties.n - a.properties.n)[0], q = window.__map.project(f.geometry.coordinates), r = document.querySelector('#map').getBoundingClientRect(); return [q.x + r.x, q.y + r.y, f.properties.n]; });
  await p.mouse.move(gx, gy); await p.waitForSelector('#tip.on.many'); eq('popup over a group lists everyone in it', await p.locator('#tip .row').count(), gn);
  const box = await p.locator('#tip').boundingBox(); yes('the popup stays on the screen', box.x >= 0 && box.x + box.width <= 1440 && box.y > 76 && box.y + box.height < 745);
  await p.mouse.move(box.x > gx ? box.x + 60 : box.x + box.width - 60, gy, { steps: 6 }); await p.waitForTimeout(500); eq('the popup stays while the mouse is in it', await p.locator('#tip.on').count(), 1);
  const zoom0 = await p.evaluate(() => window.__map.getZoom()); await p.mouse.wheel(0, 900); await p.waitForFunction(() => document.querySelector('#tip').scrollTop > 100); eq('the wheel scrolls the list, not the map', await p.evaluate(() => window.__map.getZoom()), zoom0);
  const pick = p.locator('#tip .row').nth(40), picked = await pick.locator('.name').textContent(); await pick.click(); eq('a name in the popup opens its card', await p.locator('#detail h2').textContent(), picked); eq('and the popup closes', await p.locator('#tip.on').count(), 0);
  await p.keyboard.press('Escape'); await settle(p); await p.mouse.move(700, 850);
  await p.goto(base + '?area=greater'); await p.waitForFunction(() => document.documentElement.dataset.ready);
  const c = await p.evaluate(() => { const f = window.__map.queryRenderedFeatures({ layers: ['orgs'] }).filter(f => f.properties.cluster).sort((a, b) => b.properties.n - a.properties.n)[0]; const q = window.__map.project(f.geometry.coordinates), r = document.querySelector('#map').getBoundingClientRect(); return [q.x + r.x, q.y + r.y]; });
  const z = await p.evaluate(() => window.__map.getZoom()); await p.mouse.click(...c); await p.waitForFunction(z => window.__map.getZoom() > z + .4, z); passed++; await settle(p);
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
  const q = await open('', { reducedMotion: 'reduce' }); await q.locator('#area').getByText('Greater Montréal', { exact: true }).click(); eq('reduced motion: no camera glide', await q.evaluate(() => window.__map.isMoving()), false); await q.context().close();
  const names = await open(); const unnamed = await names.evaluate(() => [...document.querySelectorAll('button,a,input,select')].filter(e => !(e.textContent.trim() || e.getAttribute('aria-label') || e.labels?.[0]?.textContent)).length); eq('every control has a name', unnamed, 0); await names.context().close();
  const c = await b.newContext(); const n = await c.newPage(); await n.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t.startsWith('webgl') ? null : g.call(this, t, ...a); }; });
  await n.goto(base); await n.waitForSelector('#fallback:not([hidden])'); eq('without WebGL the list still works', await count(n), island.length); await c.close();
};
const phone = async () => {
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const p = await open('', { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    eq(`${w}px: no sideways scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    yes(`${w}px: touch targets are 40px or more`, await p.evaluate(() => [...document.querySelectorAll('#types button, #area label, #tools button, #bar button, #code')].filter(e => e.offsetParent).every(e => e.getBoundingClientRect().height >= 40)));
    yes(`${w}px: filters do not overlap`, await p.evaluate(() => { const r = [...document.querySelectorAll('#area, #more')].map(e => e.getBoundingClientRect()); return r[1].left >= r[0].right && r[1].right <= innerWidth - 10; }));
    await p.locator('#more').tap(); await p.waitForTimeout(250); const box = await p.locator('#panel').boundingBox(); yes(`${w}px: every toggle fits in the panel`, box.x >= 0 && box.x + box.width <= w && box.y + box.height <= h && await p.evaluate(() => { const e = document.querySelector('#panel'), all = [...e.querySelectorAll('.chip, #order')]; return all.length === 9 && e.scrollHeight <= e.clientHeight + 1 && all.every(c => c.scrollWidth <= c.clientWidth + 1 && c.offsetHeight >= 44); }));
    await p.locator('.chip[data-type=vc]').tap(); await p.locator('.chip[data-type=lab]').tap(); eq(`${w}px: two toggles, one visit`, [await count(p), await p.locator('#more b').textContent()], [island.filter(o => ['vc', 'lab'].includes(o.type)).length, '2']); yes(`${w}px: the button still fits`, await p.evaluate(() => document.querySelector('#more').getBoundingClientRect().right <= innerWidth - 10));
    await p.locator('#sort').selectOption('name'); yes(`${w}px: sort works there too`, params(p).includes('sort=name')); await p.locator('#sort').selectOption('near');
    await p.touchscreen.tap(40, box.y + box.height + 25); await p.waitForTimeout(250); eq(`${w}px: a tap outside closes it`, await p.locator('#panel').isVisible(), false); if (await p.locator('#detail').isVisible()) await p.locator('#close').tap(); await p.locator('#clear').tap();
    yes(`${w}px: the bar fits`, await p.evaluate(() => document.querySelector('#bar').getBoundingClientRect().right <= innerWidth - 10));
    yes(`${w}px: the count stays on one line`, await p.locator('#count').evaluate(e => e.getBoundingClientRect().height <= 42));
    const topOf = s => p.locator(s).evaluate(e => e.getBoundingClientRect().top), still = (s, y) => p.waitForFunction(([s, y]) => Math.abs(document.querySelector(s).getBoundingClientRect().top - y) < 2, [s, y], { timeout: 5000 }).catch(async () => { throw new Error(`${w}px: ${s} expected at ${y}, is at ${await topOf(s)}`); });
    const peek = h - 228, full = await p.locator('#top').evaluate(e => e.getBoundingClientRect().bottom + 8), half = Math.round(h * .46);
    await still('#dock', peek); yes(`${w}px: map keeps ${Math.round((peek - full) / h * 100)}% of the screen clear`, peek - full > h * .4);
    const cdp = await p.context().newCDPSession(p), touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: w / 2, y }] });
    const swipe = async (s, to, steps) => { const g = await p.locator(s + ' .grip').boundingBox(), y = g.y + 10; await touch('touchStart', y); for (let i = 1; i <= steps; i++) await touch('touchMove', y + (to - y) * i / steps); await touch('touchEnd'); };
    await swipe('#dock', 80, 10); await still('#dock', full); eq(`${w}px: swipe up opens the full list`, await p.locator('body.list').count(), 1);
    await swipe('#dock', peek - 20, 10); await still('#dock', peek); eq(`${w}px: swipe down shows the map again`, await p.locator('body.list').count(), 0);
    await p.locator('#dock .grip').tap(); await still('#dock', full); await p.locator('#dock .grip').tap(); await still('#dock', peek); yes(`${w}px: the handle works by tap`, true);
    const low = h - 72; await swipe('#dock', h - 5, 10); await still('#dock', low); eq(`${w}px: swipe down again hides the cards`, await p.locator('#fold').getAttribute('aria-expanded'), 'false');
    await p.locator('#dock .grip').tap(); await still('#dock', peek); await p.locator('#fold').tap(); await still('#dock', low); yes(`${w}px: the button hides them too`, true); await p.locator('#fold').tap(); await still('#dock', peek);
    await p.locator('#q').tap(); await p.locator('#q').pressSequentially('saint-lau'); const pop = await p.locator('#hints').boundingBox(); yes(`${w}px: suggestions fit the screen`, pop.x >= 0 && pop.x + pop.width <= w && pop.y + pop.height <= h);
    yes(`${w}px: suggestions are easy to tap`, await p.evaluate(() => [...document.querySelectorAll('.hint-row')].every(e => e.offsetHeight >= 44))); await p.locator('.hint-row', { hasText: 'boulevard Saint-Laurent' }).tap(); eq(`${w}px: a tap picks a street`, await count(p), street('Saint-Laurent').length); await p.locator('#clear').tap();
    await p.locator('#view').tap(); await still('#dock', full); await p.locator('#list .row').nth(3).tap(); await still('#detail', half); yes(`${w}px: tap opens the card`, await p.locator('#detail h2').isVisible());
    await swipe('#detail', 30, 10); await still('#detail', 12); await swipe('#detail', h - 5, 10); await p.waitForFunction(() => document.querySelector('#detail').hidden); yes(`${w}px: swipe down closes the card`, true);
    await p.locator('#list .row').nth(2).tap(); await still('#detail', half); await p.locator('#close').tap(); eq(`${w}px: close button`, await p.locator('#detail').isHidden(), true); await p.context().close();
  }
};
const street = s => island.filter(o => o.address.split(',')[0].endsWith(' ' + s));
// Suggestions while typing, and the bottom bar that folds.
const suggest = async () => {
  const p = await open(), ask = async t => { await p.locator('#q').fill(''); await p.locator('#q').pressSequentially(t); return p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#hints > div')].map(g => [g.firstChild.textContent, [...g.querySelectorAll('.name')].map(n => n.textContent)]))); };
  const la = await ask('la'); eq('"la" gives three groups, in order', Object.keys(la), ['Names', 'Sectors', 'Streets']);
  yes('names that start with it come first', la.Names.every(n => /^la/i.test(n))); eq('the busiest street comes first', la.Streets[0], 'boulevard Saint-Laurent'); eq('the letters are marked', await p.locator('.hint-row mark').first().textContent(), 'La');
  eq('sectors', (await ask('rob')).Sectors, ['Robotics']); eq('accents and capitals do not matter', [(await ask('ECOLE DES ENT')).Names[0], (await ask('decarie')).Streets[0]], ['École des entrepreneurs du Québec', 'boulevard Décarie']);
  eq('several words: only close matches', (await ask('st-l')).Streets, ['boulevard Saint-Laurent']); eq('St- means Saint-', (await ask('st-laurent')).Streets[0], 'boulevard Saint-Laurent'); eq('one street, however it is spelled', (await ask('maisonneuve ouest')).Streets.length, 1);
  await ask('zzzz'); eq('nothing to suggest, no box', await p.locator('#hints').isVisible(), false);
  await ask('robotics'); await p.locator('.hint-row', { hasText: /^Robotics/ }).click(); eq('a sector filters exactly', await count(p), island.filter(o => o.sector === 'Robotics').length); yes('and is in the address', params(p).includes('sector=robotics')); eq('its name stays in the box', await p.locator('#q').inputValue(), 'Robotics'); eq('the box closes', await p.locator('#hints').isVisible(), false);
  yes('the camera goes there', await p.evaluate(() => window.__map.isMoving())); await settle(p);
  const s = await open(params(p)); eq('a shared link keeps the sector', await count(s), await count(p)); await s.context().close();
  await ask('saint-laurent'); await p.locator('.hint-row', { hasText: 'boulevard Saint-Laurent' }).click(); eq('a street filters exactly', await count(p), street('Saint-Laurent').length); await settle(p);
  yes('all its pins are in view', await p.evaluate(async () => (await window.__map.getSource('orgs').getData()).features.map(f => window.__map.project(f.geometry.coordinates)).every(q => q.x > 0 && q.x < innerWidth && q.y > 120 && q.y < innerHeight - 224)));
  await ask('labs'); await p.locator('.hint-row', { hasText: 'Labs & schools' }).click(); eq('a type presses its filter', await p.locator('.chip[data-type=lab]').getAttribute('aria-pressed'), 'true'); eq('and empties the box', await p.locator('#q').inputValue(), '');
  await ask('kinova'); await p.keyboard.press('ArrowDown'); eq('the arrow keys choose', await p.locator('.hint-row[aria-selected=true]').count(), 1); await p.keyboard.press('Enter'); eq('a name off the island opens too', [await p.locator('#detail h2').textContent(), await count(p)], ['Kinova', orgs.length]); await p.keyboard.press('Escape');
  await ask('robo'); await p.keyboard.press('Escape'); eq('Escape closes the box first', [await p.locator('#hints').isVisible(), await p.locator('#q').inputValue()], [false, 'robo']); await p.keyboard.press('Escape'); eq('then empties the search', await p.locator('#q').inputValue(), '');
  await ask('robo'); await p.mouse.click(1300, 500); eq('a click elsewhere closes it', await p.locator('#hints').isVisible(), false);
  await p.locator('#q').fill('la '); await p.waitForTimeout(200); eq('a space is not eaten while typing', await p.locator('#q').inputValue(), 'la '); await p.context().close();
};
const bar = async () => {
  const f = await open('?area=greater'), top = () => f.locator('#dock').evaluate(e => Math.round(innerHeight - e.getBoundingClientRect().top)), rest = async () => { await f.waitForTimeout(600); await settle(f); };
  const zoom = () => f.evaluate(() => window.__map.getZoom()), z = await zoom(); eq('the bar starts open', await top(), 224);
  await f.locator('#fold').click(); await rest(); eq('the bar folds to one line', await top(), 56); eq('hidden cards are out of the tab order', await f.locator('#list .row').first().isVisible(), false); yes('the map uses the room', await zoom() > z + .05);
  await f.locator('#view').click(); eq('the list still opens', await f.locator('#list .row').first().isVisible(), true); await f.locator('#view').click(); await rest(); eq('and folds back', await top(), 56);
  await f.reload(); await f.waitForFunction(() => document.documentElement.dataset.ready); eq('it stays folded next time', await top(), 56);
  await f.locator('#q').fill('zzzz'); await f.waitForSelector('#none:not([hidden])'); await rest(); eq('it opens to say nothing matches', await f.locator('#none').isVisible(), true); await f.locator('#clear').click(); await rest(); eq('then folds again', await top(), 56);
  await f.locator('#fold').click(); await rest(); eq('and opens again', await top(), 224); yes('the map makes room', Math.abs(await zoom() - z) < .01); await f.context().close();
};
// After moving around, one button goes back to the view the area opens with.
// A pin that stands alone shrinks as you zoom out, a group does not, and the small pin is still as easy to hit.
const pins = async () => {
  const p = await open('?area=greater'); await settle(p); await p.waitForTimeout(1500);
  // The width a feature is drawn at: walk outwards from its centre until it is no longer there.
  const widths = () => p.evaluate(() => { const m = window.__map, all = m.queryRenderedFeatures({ layers: ['orgs'] }), out = { zoom: m.getZoom(), lone: [], group: [] };
    for (const f of all) { const c = m.project(f.geometry.coordinates), id = f.properties.id ?? f.properties.cluster_id; let d = 0; while (d < 60 && m.queryRenderedFeatures([c.x + d, c.y], { layers: ['orgs'] }).some(g => (g.properties.id ?? g.properties.cluster_id) === id)) d += .5; if (d) out[f.properties.n === 1 ? 'lone' : 'group'].push([d * 2, c.x, c.y, f.properties.id, f.properties.n]); } return out; });
  await p.evaluate(() => window.__map.jumpTo({ zoom: 9.6 })); await p.waitForTimeout(800);
  const mid = l => l.map(v => v[0]).sort((a, b) => a - b)[l.length >> 1], far = await widths();
  yes(`${far.lone.length} lone and ${far.group.length} groups seen from far`, far.lone.length && far.group.length > 3);
  await p.evaluate(() => window.__map.jumpTo({ center: [-73.6, 45.52], zoom: 11.5 })); await p.waitForTimeout(800); const half = await widths();
  await p.evaluate(() => window.__map.jumpTo({ center: [-73.57, 45.50], zoom: 14.5 })); await p.waitForTimeout(800); const near = await widths();
  const [a, b, c] = [far, half, near].map(v => mid(v.lone)); yes(`a lone pin grows as you zoom in (${a}, ${b}, ${c})`, a < b && b < c && a / c < .75);
  yes('groups keep their size', Math.min(...far.group.map(v => v[0])) >= Math.min(...near.group.map(v => v[0])) - 1);
  await p.evaluate(() => window.__map.jumpTo({ center: [-73.6, 45.52], zoom: 11.5 })); await p.waitForTimeout(800); const again = await widths();
  const free = again.lone.find(([, x, y, id]) => x > 480 && x < 1300 && y > 150 && y < 700 && again.lone.concat(again.group).every(o => o[3] === id && o[4] === 1 || Math.hypot(o[1] - x, o[2] - y) > 70));
  yes('there is a pin with room around it', free); await p.mouse.click(free[1] + free[0] / 2 + 3, free[2]); await p.waitForFunction(() => location.search.includes('org=')); eq('a click just beside a small pin opens it', new URLSearchParams(params(p)).get('org'), free[3]);
  await p.context().close();
};
// At every zoom level, no two tiles touch, and a chosen organization is shown by itself.
const apart = async () => {
  const p = await open('?area=greater'), size = n => (n === 1 ? 34 : n < 6 ? 50 : n < 20 ? 55 : 62) + 4;
  for (const where of ['', 'vc', 'startup']) {
    if (where) { await p.goto(base + `?area=greater&type=${where}`); await p.waitForFunction(() => document.documentElement.dataset.ready); }
    const bad = await p.evaluate(async () => { const { features } = await window.__map.getSource('orgs').getData(), sum = l => l.reduce((a, f) => a + f.properties.n, 0), all = sum(features.filter(f => !f.properties.cluster)), out = [];
      const size = (n, z) => ((n === 1 ? 34 : n < 6 ? 50 : n < 20 ? 55 : 62) + 4) * (n === 1 ? .6 + .4 * Math.min(1, Math.max(0, (z - 9.5) / 3.7)) : 1), xy = ([x, y]) => [(x + 180) / 360 * 512, (.5 - Math.log(Math.tan(Math.PI / 4 + y * Math.PI / 360)) / (2 * Math.PI)) * 512];
      for (let z = 6; z <= 18; z += .25) { const l = features.filter(f => f.properties.from <= Math.floor(z) && f.properties.to >= Math.floor(z)); if (sum(l) !== all) out.push([z, 'lost', sum(l), all]);
        l.forEach((a, i) => l.slice(0, i).forEach(b => { const [p, q] = [a, b].map(f => xy(f.geometry.coordinates)); if (Math.hypot(p[0] - q[0], p[1] - q[1]) * 2 ** z < (size(a.properties.n, z) + size(b.properties.n, z)) / 2) out.push([z, a.properties.label, b.properties.label]); })); }
      return out; });
    eq(`${where || 'all'}: no two tiles touch at any zoom`, bad, []);
  }
  await p.goto(base + '?map=-73.5735,45.5015,15.6,-56'); await p.waitForFunction(() => document.documentElement.dataset.ready); await p.waitForTimeout(1200);
  const seen = await p.evaluate(() => { const l = window.__map.queryRenderedFeatures({ layers: ['orgs'] }), one = new Map(l.map(f => [f.geometry.coordinates.map(v => v.toFixed(4)).join(), f])); return [...one.values()].map(f => [f.properties.n, window.__map.project(f.geometry.coordinates)]); });
  yes(`${seen.length} tiles drawn downtown, none on top of another`, seen.length > 8 && seen.every(([n, a], i) => seen.slice(0, i).every(([m, b]) => Math.hypot(a.x - b.x, a.y - b.y) >= (size(n) + size(m)) / 2)));
  const inside = await p.evaluate(async () => (await window.__map.getSource('orgs').getData()).features.filter(f => f.properties.n === 1 && !f.properties.cluster).sort((a, b) => b.properties.from - a.properties.from)[0].properties);
  await p.goto(base + `?org=${inside.id}`); await p.waitForFunction(() => document.documentElement.dataset.ready); await settle(p); yes(`opening ${inside.id} goes close enough to see it alone`, inside.from > 15 && await p.evaluate(() => window.__map.getZoom()) >= inside.from);
  await p.context().close();
};
const center = async () => Promise.all([[1440, 900], [1024, 700], [390, 844]].flatMap(([width, height]) => ['', '?area=greater'].map(async q => {
  const n = `${width}px${q} center`, touch = width < 500, p = await open(q, { viewport: { width, height }, isMobile: touch, hasTouch: touch }), b = p.locator('#center');
  const cam = () => p.evaluate(() => { const m = window.__map, c = m.getCenter(); return [c.lng, c.lat, m.getZoom(), m.getBearing()]; }), off = () => b.getAttribute('aria-disabled');
  const near = (a, c) => Math.abs(a[0] - c[0]) < .002 && Math.abs(a[1] - c[1]) < .002 && Math.abs(a[2] - c[2]) < .03 && Math.abs(a[3] - c[3]) < .5;
  await settle(p); const home = await cam(); eq(`${n}: dim at the start`, await off(), 'true'); eq(`${n}: says where`, await b.getAttribute('aria-label'), q ? 'Center on Greater Montréal' : 'Center on Montréal');
  await p.evaluate(() => window.__map.jumpTo({ center: [-73.75, 45.56], zoom: 13, bearing: 20 })); eq(`${n}: lights up after a move`, await off(), 'false');
  await b.click(); await settle(p); yes(`${n}: back to the starting view`, near(await cam(), home)); eq(`${n}: dim again`, await off(), 'true');
  await p.locator('#north').click(); await settle(p); await p.evaluate(() => window.__map.jumpTo({ center: [-73.6, 45.52], zoom: 14 })); await b.click(); await settle(p); eq(`${n}: keeps true north`, [await p.evaluate(() => Math.round(window.__map.getBearing())), await off()], [0, 'true']);
  if (!q && !touch) { await p.mouse.move(700, 400); await p.mouse.down(); await p.mouse.move(500, 330, { steps: 4 }); await p.mouse.up(); await p.waitForFunction(() => location.search.includes('map=')); await settle(p); await b.click(); await settle(p); eq(`${n}: the address is clean again`, params(p), ''); }
  await p.context().close();
})));
// Dragging the window narrower: the type buttons shrink and stay whole, and the area switch keeps its distance from the edge.
const resize = async () => {
  const p = await open('?area=greater'), bad = [], gap = new Set(), high = new Set();
  for (let width = 1500; width >= 320; width -= 10) {
    await p.setViewportSize({ width, height: 860 });
    const r = await p.evaluate(() => { const box = e => e.getBoundingClientRect(), $ = s => document.querySelector(s), row = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(box), clear = l => l.every((a, i) => !i || a.left >= l[i - 1].right + 3);
      const t = $('#types'); return { row: clear(row('#area, #more')) && box($('#more')).right <= innerWidth - 10, chips: t.scrollWidth <= t.clientWidth + 1, clear: clear(row('.chip, #order')), bar: clear(row('#bar > *')), search: box($('#find')).width, edge: Math.round(innerWidth - box($('#area')).right), high: box($('.chip')).height, page: document.documentElement.scrollWidth <= innerWidth, icons: Math.round(innerWidth - box($('#code')).right) }; });
    if (!((width < 760 ? r.row : r.chips && r.clear) && r.bar && r.page && r.search >= (width < 380 ? 130 : 180) && r.icons < 30)) bad.push([width, r]);
    if (width >= 760) gap.add(r.edge); high.add(Math.round(r.high));
  }
  eq('320 to 1500px: nothing is cut off, nothing overlaps', bad, []); eq('the area switch never jumps', gap.size, 1); yes('the buttons get smaller step by step', high.size >= 4);
  await p.context().close();
};
// Zoomed out, every pin fits and there is map in all four corners. A click on a group reaches the street in two or three steps:
// there, only a few close neighbours still share a tile.
const wide = async () => {
  const bare = p => p.evaluate(() => { const m = window.__map, w = innerWidth, h = innerHeight; return [[4, 4], [w - 4, 4], [4, h - 240], [w - 4, h - 240], [w / 2, 4]].filter(q => !m.queryRenderedFeatures(q).some(f => /^(wide|base|mid|deep)-/.test(f.layer.id))).length; });
  const cut = p => p.evaluate(async () => (await window.__map.getSource('orgs').getData()).features.map(f => window.__map.project(f.geometry.coordinates)).filter(q => q.x < 16 || q.x > innerWidth - 16 || q.y < 90 || q.y > innerHeight - 228).length);
  const still = async p => { await settle(p); await p.waitForFunction(() => window.__map.areTilesLoaded()); await p.waitForTimeout(300); };
  await Promise.all([[1440, 900], [2560, 1200], [390, 844], [820, 1180]].map(async ([width, height]) => {
    const n = `${width}x${height}`, p = await open('?area=greater', { viewport: { width, height }, isMobile: width < 500, hasTouch: width < 500 });
    await p.evaluate(() => window.__map.jumpTo({ zoom: 0, center: [-60, 50] })); await still(p);
    eq(`${n} zoomed out: every pin fits`, await cut(p), 0); eq(`${n} zoomed out: no bare corner`, await bare(p), 0);
    await p.evaluate(() => window.__map.jumpTo({ zoom: 10, center: [-60, 50] })); await still(p); eq(`${n} pushed to the edge: no bare corner`, await bare(p), 0);
    await p.locator('#north').click(); await still(p); await p.evaluate(() => window.__map.jumpTo({ zoom: 0 })); await still(p); eq(`${n} true north: every pin fits`, await cut(p), 0); eq(`${n} true north: no bare corner`, await bare(p), 0);
    if (width < 500) { await p.setViewportSize({ width: 430, height: 932 }); await still(p); eq('after a resize: every pin fits', await cut(p), 0); }
    await p.context().close();
    for (const [q, most] of [['', 2], ['?area=greater', 3]]) {
      const g = await open(q, { viewport: { width, height } }); let clicks = 0;
      for (; clicks < 6; clicks++) {
        await still(g);
        const at = await g.evaluate(() => { const c = window.__map.queryRenderedFeatures({ layers: ['orgs'] }).filter(f => f.properties.cluster && (window.__map.getZoom() < 15 || f.properties.buildings > 4)).map(f => [f.properties.n, window.__map.project(f.geometry.coordinates)]).filter(([, q]) => q.x > 20 && q.x < innerWidth - 60 && q.y > 140 && q.y < innerHeight - 250).sort((a, b) => b[0] - a[0])[0]; return c && [c[1].x, c[1].y]; });
        if (!at) break; const z = await g.evaluate(() => window.__map.getZoom()); await g.mouse.click(...at); await g.waitForFunction(z => window.__map.getZoom() > z, z);
      }
      yes(`${n}${q} biggest group to the street in ${clicks} clicks`, clicks > 0 && clicks <= most); yes(`${n}${q} and there is something to see`, await g.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['orgs'] }).length) > 4);
      await g.context().close();
    }
  }));
};
// `npm test` runs everything. `npm test -- phone edge` runs only those groups.
const groups = { desktop, themes, suggest, bar, pins, apart, center, resize, map: mapClicks, edge, phone, wide }, only = process.argv.slice(2);
try { await Promise.all(Object.entries(groups).filter(([n]) => !only.length || only.includes(n)).map(([, run]) => run())); } catch (e) { failed++; console.log('FAIL', e.message, e.stack.split('\n').find(l => l.includes('test.mjs:'))); }
eq('no console errors, failed requests or outside requests', noise.filter(n => !n.includes('WebGL 2 is not available')), []);
await b.close(); server.close(); console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
