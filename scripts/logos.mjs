// Collects each organization's own site icon and saves it as a small square picture in public/logos.
// Usage: node scripts/logos.mjs [id ...]   No ids: every organization that has no logo yet.
// Add --page when a site's icon is only its builder's default: the logo inside the page is used instead.
// To choose the picture yourself: id=address, then #left (square at the left end, #left.8 for a narrower one), #mid (square in the middle)
// or #dark / #light (the tile it needs). id=svg:0 takes the first drawing inside the page.
// Where each picture came from is written to data/logos.json.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const orgs = JSON.parse(fs.readFileSync('data/orgs.json', 'utf8')), FILE = 'data/logos.json';
const known = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}, args = process.argv.slice(2), mine = Object.fromEntries(args.filter(a => a.includes('=')).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])), want = args.filter(a => a !== '--page').map(a => a.split('=')[0]), pageOnly = args.includes('--page');
const todo = orgs.filter(o => want.length ? want.includes(o.id) : !known[o.id]);
fs.mkdirSync('public/logos', { recursive: true });
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', 'Accept-Language': 'en-CA,fr;q=0.8' };
const get = async (u, max = 3e6) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status); const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw new Error('too large'); return { b, url: r.url, type: r.headers.get('content-type') || '' }; };
const attr = (tag, n) => tag.match(new RegExp(`\\b${n}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(2).find(Boolean)?.replace(/&amp;/g, '&');
async function candidates(o) {
  const list = []; let base = o.website;
  const add = (href, rank) => { try { const u = new URL(href, base); if (/^(https?|data):$/.test(u.protocol)) list.push([u.href, rank]); } catch { /* not an address */ } };
  try {
    const page = await get(o.website), html = page.b.toString('utf8'); base = page.url;
    for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
      const rel = (attr(tag, 'rel') || '').toLowerCase(), href = attr(tag, 'href'); if (!href) continue;
      const size = parseInt(attr(tag, 'sizes')) || 0;
      if (rel.includes('apple-touch-icon')) add(href, 1000 + size);
      else if (/\bicon\b/.test(rel) && !rel.includes('mask')) add(href, /svg/.test(href + attr(tag, 'type')) ? 900 : size || 40);
      else if (rel === 'manifest') try { const m = await get(new URL(href, base)); for (const i of JSON.parse(m.b).icons || []) add(new URL(i.src, m.url), /maskable/.test(i.purpose) ? 300 : 500 + Math.min(400, parseInt(i.sizes) || 0)); } catch { /* no manifest */ }
    }
  } catch { /* the page refuses scripts: try the usual addresses */ }
  add('/apple-touch-icon.png', 200); add('/favicon.ico', 10);
  return [...new Map(list.sort((a, b) => b[1] - a[1]).map(c => [c[0], c])).keys()].slice(0, 7);
}
const b = await chromium.launch({ channel: 'chrome' }), ctx = await b.newContext(); await ctx.route('**', r => r.abort());
const pages = await Promise.all([1, 2, 3, 4].map(() => ctx.newPage())); let turn = 0;
// Redraws the picture at 128 px, so nothing from the original file but its pixels is kept.
const draw = (url, wide = 1.6, part = '') => pages[turn++ % 4].evaluate(async ([url, wide, part]) => {
  const i = new Image(); i.src = url; await Promise.race([i.decode(), new Promise((_, no) => setTimeout(no, 4000))]);
  let w = i.naturalWidth || 128, h = i.naturalHeight || 128, sx = 0, sy = 0; if (h < 300 && /svg/.test(url.slice(0, 40))) { i.width = w = w * 300 / h; i.height = h = 300; }
  if (part) { sx = part === 'mid' ? (w - h) / 2 : 0; w = h * (+part.slice(4) || 1); }
  else { // Cut empty see-through margins.
    const t = document.createElement('canvas'), k = Math.min(1, 400 / Math.max(w, h)); t.width = w * k; t.height = h * k; const y = t.getContext('2d'); y.drawImage(i, 0, 0, t.width, t.height);
    const d = y.getImageData(0, 0, t.width, t.height).data; let a = t.width, b = t.height, c = 0, e = 0;
    for (let q = 0; q < t.height; q++) for (let p = 0; p < t.width; p++) if (d[(q * t.width + p) * 4 + 3] > 20) { a = Math.min(a, p); b = Math.min(b, q); c = Math.max(c, p + 1); e = Math.max(e, q + 1); }
    if (c > a) { sx = a / k; sy = b / k; w = (c - a) / k; h = (e - b) / k; }
  }
  if (Math.max(w, h) / Math.min(w, h) > wide) return null;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  const k = 128 / Math.max(w, h); const src = document.createElement('canvas'); src.width = i.width || i.naturalWidth; src.height = i.height || i.naturalHeight; src.getContext('2d').drawImage(i, 0, 0, src.width, src.height);
  x.drawImage(src, sx, sy, w, h, (128 - w * k) / 2, (128 - h * k) / 2, w * k, h * k);
  const d = x.getImageData(0, 0, 128, 128).data; let ink = 0, clear = 0, light = 0;
  for (let p = 0; p < d.length; p += 4) { if (d[p + 3] < 40) { clear++; continue; } ink++; if (d[p] > 225 && d[p + 1] > 225 && d[p + 2] > 225) light++; }
  if (ink < 300 || (light / ink > .995 && !clear)) return null;
  return { px: Math.max(w, h), data: c.toDataURL('image/webp', .86), clear: clear / 16384, light: light / ink };
}, [url, wide, part]).catch(() => null);
const mime = (r, u) => /svg/.test(r.type + u) ? 'image/svg+xml' : /^image\//.test(r.type) ? r.type.split(';')[0] : 'image/x-icon';
// Some sites only show their pictures to a real browser, or have no icon but a logo in the page.
const live = await b.newContext({ locale: 'en-CA', viewport: { width: 1280, height: 800 } });
async function seen(o, nth) {
  const p = await live.newPage(); try {
    await p.goto(o.website, { timeout: 12000, waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
    const found = await p.evaluate(pageOnly => [
      ...(pageOnly ? [] : [...document.querySelectorAll('link[rel*=apple-touch-icon], link[rel~=icon]')]).map(l => l.href),
      ...[...document.querySelectorAll('header img, nav img, a[href="/"] img, img[alt*=logo i], img[src*=logo i], img[class*=logo i]')].slice(0, 4).map(i => i.currentSrc || i.src),
      ...[...document.querySelectorAll('header svg, nav svg, a[href="/"] svg, [class*=logo i] svg')].filter(s => s.getBoundingClientRect().width > 24).slice(0, 2).map(s => { const c = s.cloneNode(true), r = s.getBoundingClientRect(); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', r.width * 3); c.setAttribute('height', r.height * 3); c.style.color = getComputedStyle(s).color; return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.outerHTML); }),
    ].filter(Boolean), pageOnly);
    if (nth !== undefined) { const pic = await draw(found.filter(u => u.startsWith('data:image/svg'))[nth], 9); return pic && { ...pic, url: p.url() }; }
    let best = null;
    for (const u of [...new Set(found)]) { try {
      const r = u.startsWith('data:') ? null : await p.request.get(u, { timeout: 8000 }); if (r && !r.ok()) continue;
      const pic = await draw(r ? `data:${mime({ type: r.headers()['content-type'] || '' }, u)};base64,${(await r.body()).toString('base64')}` : u, 4.5);
      if (pic && (!best || pic.px > best.px * 1.5)) best = { ...pic, url: u.startsWith('data:') ? p.url() : u };
      if (best?.px >= 96) break;
    } catch { /* next one */ } }
    return best;
  } catch { return null; } finally { await p.close(); }
}
const failed = [];
await Promise.all(Array.from({ length: 12 }, async () => {
  for (let o; (o = todo.shift());) {
    let best = null;
    if (mine[o.id]) {
      const [u, part = ''] = mine[o.id].split('#'); let pic;
      if (u.startsWith('svg:')) pic = await seen(o, +u.slice(4));
      else { const r = await get(u); pic = await draw(`data:${mime(r, u)};base64,${r.b.toString('base64')}`, 9, /dark|light/.test(part) ? '' : part); if (pic) pic.url = u; }
      best = pic && { ...pic, own: part === 'dark', ...(part === 'light' ? { light: 0 } : {}) };
    } else for (const u of pageOnly ? [] : await candidates(o)) {
      try {
        const r = u.startsWith('data:') ? null : await get(u); if (r && /html/.test(r.type)) continue;
        const pic = await draw(r ? `data:${mime(r, u)};base64,${r.b.toString('base64')}` : u);
        if (pic && (!best || pic.px > best.px)) best = { ...pic, url: u.startsWith('data:') ? o.website : u };
        if (best?.px >= 96) break;
      } catch { /* next one */ }
    }
    if ((!best || best.px < 32) && !mine[o.id]) best = await seen(o) || best;
    // Last resort: the copy of the site's icon that Google keeps.
    if ((!best || best.px < 32) && !pageOnly && !mine[o.id]) try { const u = `https://www.google.com/s2/favicons?domain=${new URL(o.website).hostname}&sz=128`, r = await get(u), pic = await draw(`data:image/png;base64,${r.b.toString('base64')}`); if (pic?.px >= 32) best = { ...pic, url: u }; } catch { /* none */ }
    if (!best || best.px < (mine[o.id] ? 20 : 32)) { failed.push(`${o.id} ${o.website} ${best ? best.px + 'px' : ''}`); continue; }
    fs.writeFileSync(`public/logos/${o.id}.webp`, Buffer.from(best.data.split(',')[1], 'base64'));
    // `dark`: a see-through picture in white ink, which needs a dark tile behind it.
    known[o.id] = { source: best.url, px: best.px, ...(best.own || best.clear > .1 && best.light > .8 ? { dark: true } : {}) };
  }
}));
// `full`: the picture reaches its corners, so it can fill the tile. The others get a margin.
// `last`: a wide word that is hard to read when small, or the same picture as an earlier entry. Groups on the map show it last.
const twins = new Set();
for (const id of Object.keys(known)) {
  const file = fs.readFileSync(`public/logos/${id}.webp`).toString('base64');
  const [full, wide] = await pages[0].evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, 128, 128).data, c0 = [...d.slice(516, 520)]; let top = 128, end = 0;
    for (let q = 0; q < 128; q++) for (let r = 0; r < 128; r++) { const z = (q * 128 + r) * 4; if (d[z + 3] > 60 && (c0[3] < 60 || Math.abs(d[z] - c0[0]) + Math.abs(d[z + 1] - c0[1]) + Math.abs(d[z + 2] - c0[2]) > 90)) { top = Math.min(top, q); end = q; } }
    return [[[1, 1], [126, 1], [1, 126], [126, 126]].every(([a, b]) => x.getImageData(a, b, 1, 1).data[3] > 230), end - top < 58]; }, `data:image/webp;base64,${file}`);
  if (full) known[id].full = true; else delete known[id].full;
  if (wide || twins.has(file)) known[id].last = true; else delete known[id].last;
  twins.add(file);
}
await b.close();
fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(known).sort(([a], [c]) => a < c ? -1 : 1)), null, 1) + '\n');
console.log(`${Object.keys(known).length} logos, ${failed.length} without one`); failed.sort().forEach(f => console.log('  no logo:', f));
