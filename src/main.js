import '@fontsource-variable/archivo/standard.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import { orgs, byId, TYPES, typeOf, REPO, month, search } from './data.js';
import { CITY_NORTH, createMap } from './map.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; };
const phone = matchMedia('(max-width: 759px)');
const collator = new Intl.Collator('fr-CA', { sensitivity: 'base', numeric: true });
const sorted = [...orgs].sort((a, b) => collator.compare(a.name, b.name));

/* State lives in the address bar, so any view can be shared. */
const state = { area: 'montreal', types: new Set(), q: '', sort: 'name', org: null, place: null, view: null };
function read() {
  const p = new URLSearchParams(location.search);
  state.area = p.get('area') === 'greater' ? 'greater' : 'montreal';
  state.types = new Set((p.get('type') || '').split(',').filter(t => typeOf[t]));
  state.q = (p.get('q') || '').slice(0, 80);
  state.sort = p.get('sort') === 'round' ? 'round' : 'name';
  state.org = byId.has(p.get('org')) ? p.get('org') : null;
  const at = byId.get(p.get('at')); state.place = !state.org && at ? at.place : null;
  const v = (p.get('map') || '').split(',').map(Number);
  state.view = v.length === 4 && v.every(Number.isFinite) && Math.abs(v[1]) < 90 ? v : null;
  const o = state.org ? byId.get(state.org) : at;
  if (o && o.zone === 'greater') state.area = 'greater';
}
function write(push) {
  const p = [];
  if (state.area === 'greater') p.push('area=greater');
  if (state.types.size) p.push('type=' + TYPES.filter(t => state.types.has(t.id)).map(t => t.id).join(','));
  if (state.q) p.push('q=' + encodeURIComponent(state.q));
  if (state.sort === 'round') p.push('sort=round');
  if (state.org) p.push('org=' + state.org);
  if (state.place) p.push('at=' + orgs.find(o => o.place === state.place).id);
  if (state.view) p.push('map=' + state.view.join(','));
  const url = location.pathname + (p.length ? '?' + p.join('&') : '');
  if (url === location.pathname + location.search) return;
  history[push ? 'pushState' : 'replaceState'](null, '', url);
}

/* Filters */
const inArea = (o, a = state.area) => a === 'greater' || o.zone === 'montreal';
const buttons = TYPES.map(t => {
  const n = make('span', { className: 'n' });
  const b = make('button', { type: 'button', className: 'type' }, make('i'), make('span', { textContent: t.label }), n);
  b.style.setProperty('--c', t.color); b.dataset.type = t.id;
  b.onclick = () => { state.types.has(t.id) ? state.types.delete(t.id) : state.types.add(t.id); if (state.types.size === TYPES.length) state.types.clear(); state.org = state.place = null; update(); };
  $('types').append(b);
  const s = make('i'); s.style.background = t.color; $('mix').append(s);
  return { t, b, n, s };
});
let map = null, shown = [], lastRow = null;

function row(o) {
  const t = typeOf[o.type];
  const b = make('button', { type: 'button', className: 'row' }, make('i'),
    make('span', { className: 'name', textContent: o.name }),
    make('span', { className: 'about', textContent: o.about }),
    o.round ? make('span', { className: 'round', textContent: `${o.round} · ${month(o.roundDate)}` }) : null,
    make('span', { className: 'sr', textContent: `, ${t.one}` }));
  b.style.setProperty('--c', t.color); b.dataset.id = o.id;
  return make('li', {}, b);
}
const rows = new Map(orgs.map(o => [o.id, row(o)]));

function update({ push = false, camera = false } = {}) {
  const match = search(state.q), found = sorted.filter(o => match(o)), here = found.filter(o => inArea(o));
  const total = here.length;
  for (const { t, b, n, s } of buttons) {
    const c = here.filter(o => o.type === t.id).length, on = state.types.has(t.id);
    n.textContent = c; b.setAttribute('aria-pressed', on); b.classList.toggle('dim', state.types.size > 0 && !on); b.classList.toggle('zero', !c);
    s.style.flexGrow = c && (!state.types.size || on) ? c / Math.max(total, 1) * 100 : 0; s.classList.toggle('off', s.style.flexGrow === '0');
  }
  shown = here.filter(o => !state.types.size || state.types.has(o.type));
  if (state.sort === 'round') shown = [...shown].sort((a, b) => b.roundDate.localeCompare(a.roundDate) || collator.compare(a.name, b.name));
  $('list').replaceChildren(...shown.map(o => rows.get(o.id)));
  $('count').textContent = `${shown.length} ${shown.length === 1 ? 'organization' : 'organizations'}`;
  $('clear').hidden = !state.types.size && !state.q;
  $('sort').textContent = state.sort === 'round' ? 'Sort: latest round' : 'Sort: A to Z';
  $('sort').setAttribute('aria-label', `Sorted ${state.sort === 'round' ? 'by latest round' : 'by name'}. Change order.`);
  document.querySelector(`#area input[value=${state.area}]`).checked = true;
  if ($('q').value !== state.q) $('q').value = state.q;
  const beyond = found.filter(o => !inArea(o) && (!state.types.size || state.types.has(o.type))).length;
  $('none').hidden = !!shown.length;
  if (!shown.length) $('none').replaceChildren(beyond ? `Nothing on the island. ${beyond} in Greater Montréal. ` : 'No organization matches. Try a shorter word. ',
    beyond ? make('button', { type: 'button', className: 'link', textContent: 'Show Greater Montréal', onclick: () => { state.area = 'greater'; state.view = null; update({ camera: true }); } }) : '');
  map?.setOrgs(shown);
  detail(); write(push);
  if (camera) map?.showArea(state.area);
}

/* Detail card, for one organization or one building */
function issue(o) {
  const title = o ? `Edit: ${o.name}` : 'Add an organization';
  const body = o ? `Entry: ${o.id}\n\nWhat should change?\n\nPublic page that shows it:\n` : 'Name:\nWebsite:\nType (startup, accelerator, investor, space, lab, support):\nPublic page that shows the address:\n';
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}
$('add').href = issue();
const out = (href, text, cls = '') => make('a', { href, textContent: text, target: '_blank', rel: 'noopener', className: cls });
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
let current = null;
function detail() {
  const key = state.org || state.place, box = $('detail');
  document.body.classList.toggle('open', !!key);
  $('browse').inert = !!key; box.hidden = !key;
  if (key === current) return;
  const before = current; current = key;
  if (!key) { document.title = 'Montréal startup map'; map?.focus(); if (before) { (lastRow?.isConnected ? lastRow : $('q')).focus({ preventScroll: true }); lastRow = null; if (phone.matches) sheet(lastSheet); } return; }
  const back = make('button', { type: 'button', className: 'back', onclick: close }, svg('M12 4 6 10l6 6'), 'All organizations');
  const small = o => { const li = row(o); li.firstChild.querySelector('.about').remove(); li.firstChild.querySelector('.round')?.remove(); return li; };
  if (state.org) {
    const o = byId.get(state.org), t = typeOf[o.type], near = o.place ? sorted.filter(x => x.place === o.place && x !== o) : [];
    const facts = make('dl');
    const fact = (k, ...v) => facts.append(make('div', {}, make('dt', { textContent: k }), make('dd', {}, ...v)));
    if (o.sector) fact('Sector', o.sector);
    if (o.round) fact('Latest public round', `${o.round}, ${month(o.roundDate)}`);
    if (o.address) fact('Address', o.address, make('br'), `${o.city}${o.postal ? ' ' + o.postal : ''}`);
    else fact('Location', o.city, make('small', { textContent: 'No office address found on a public page, so there is no pin.' }));
    const src = make('span', { className: 'sources' }); o.sources.forEach(s => src.append(out(s, host(s))));
    fact('Sources', src, make('small', { textContent: `Checked ${new Date(o.checked + 'T12:00:00').toLocaleDateString('en-CA', { day: 'numeric', month: 'long', year: 'numeric' })}` }));
    const tag = make('p', { className: 'tag' }, make('i'), t.one); tag.style.setProperty('--c', t.color);
    box.replaceChildren(back, make('div', { className: 'card' }, tag, make('h2', { textContent: o.name, tabIndex: -1 }), make('p', { className: 'lead', textContent: o.about }),
      out(o.website, `Visit ${host(o.website)}`, 'visit'), facts,
      near.length ? make('h3', { textContent: `Also at ${o.address.split(',')[0]}` }) : null, near.length ? make('ul', { className: 'near' }, ...near.map(small)) : null,
      make('p', { className: 'edit' }, out(issue(o), 'Suggest an edit'))));
    document.title = `${o.name} · Montréal startup map`;
    map?.focus(o);
  } else {
    const all = shown.filter(o => o.place === state.place), list = all.length ? all : sorted.filter(o => o.place === state.place), o = list[0];
    box.replaceChildren(back, make('div', { className: 'card' }, make('p', { className: 'tag plain', textContent: `${list.length} organizations in one building` }),
      make('h2', { textContent: o.address.split(',')[0], tabIndex: -1 }), make('p', { className: 'lead', textContent: o.city }), make('ul', { className: 'near' }, ...list.map(x => row(x)))));
    document.title = `${o.address.split(',')[0]} · Montréal startup map`;
    map?.focus(...list);
  }
  box.scrollTop = 0;
  if (phone.matches) { if (!before) lastSheet = snap; sheet('half'); }
  if (ready) box.querySelector('h2').focus({ preventScroll: true });
}
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
function openOrg(id, from, move = true) { if (from && !current) lastRow = from; state.org = id; state.place = null; state.view = null; update({ push: true }); if (move) map?.showOrg(byId.get(id)); }
function openPlace(place) { state.place = place; state.org = null; update({ push: true }); const o = orgs.find(x => x.place === place); if (map) map.go({ center: [o.lng, o.lat] }, 600); }
function close() { state.org = state.place = null; update({ push: true }); }

/* Events */
$('panel').addEventListener('click', e => { const b = e.target.closest('.row'); if (b) openOrg(b.dataset.id, b.closest('#list') ? b : null); });
let hoverId = null;
$('list').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const id = e.target.closest('.row')?.dataset.id; if (id !== hoverId) { hoverId = id; id ? map?.focus(byId.get(id)) : map?.focus(); } });
$('list').addEventListener('pointerleave', () => { hoverId = null; if (!current) map?.focus(); });
$('area').addEventListener('change', e => { state.area = e.target.value; state.org = state.place = state.view = null; update({ camera: true }); });
let typing; $('q').addEventListener('input', e => { clearTimeout(typing); typing = setTimeout(() => { state.q = e.target.value.trim(); update(); $('panel').scrollTop = 0; }, 90); });
$('q').addEventListener('focus', () => { if (phone.matches && snap === 'peek') sheet('full'); });
$('clear').onclick = () => { state.types.clear(); state.q = ''; update(); $('q').focus({ preventScroll: true }); };
$('sort').onclick = () => { state.sort = state.sort === 'name' ? 'round' : 'name'; update(); };
addEventListener('popstate', () => { read(); update(); if (state.org) map?.showOrg(byId.get(state.org)); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (current) close(); else if (document.activeElement === $('q') && $('q').value) { $('q').value = state.q = ''; update(); } }
  else if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (current) close(); $('q').focus(); }
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (document.activeElement.matches('.row') || (document.activeElement === $('q') && e.key === 'ArrowDown'))) {
    const all = [...(current ? $('detail') : $('list')).querySelectorAll('.row')], i = all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
    e.preventDefault(); i < 0 ? $('q').focus() : all[Math.min(i, all.length - 1)]?.focus();
  }
});

/* Bottom sheet on phones: three stops, follows the finger, and a flick decides where it lands. */
let snap = 'peek', lastSheet = 'peek';
const stops = () => { const h = innerHeight; return { full: 12, half: Math.round(h * .46), peek: h - $('grip').offsetHeight - $('top').offsetHeight - $('types').offsetHeight - 12 }; };
function sheet(to) {
  snap = to; const y = stops()[to];
  $('panel').style.setProperty('--y', y + 'px'); $('panel').dataset.snap = to;
  $('stage').style.setProperty('--sheet', `${innerHeight - Math.max(y, innerHeight * .46)}px`);
  $('grip').setAttribute('aria-expanded', to !== 'peek'); $('grip').setAttribute('aria-label', to === 'full' ? 'Shrink the list' : 'Expand the list');
}
{
  let y0, base, y, moved, track = [];
  const panel = $('panel');
  const down = e => { if (!phone.matches || !e.isPrimary || (e.target.closest('input,#types') )) return; y0 = e.clientY; base = stops()[snap]; track = [[e.timeStamp, y0]]; y = base; moved = false; };
  const move = e => { if (y0 === undefined || !e.isPrimary) return; const d = e.clientY - y0; track = [...track.filter(p => e.timeStamp - p[0] < 100), [e.timeStamp, e.clientY]]; if (!moved && Math.abs(d) < 6) return;
    if (!moved) { moved = true; panel.setPointerCapture(e.pointerId); panel.classList.add('drag'); }
    const s = stops(); y = base + d; if (y < s.full) y = s.full - (s.full - y) * .25; if (y > s.peek) y = s.peek + (y - s.peek) * .25; panel.style.setProperty('--y', y + 'px'); };
  const up = e => { if (y0 === undefined) return; const recent = track.filter(p => e.timeStamp - p[0] < 100), v = recent.length ? (e.clientY - recent[0][1]) / Math.max(1, e.timeStamp - recent[0][0]) : 0; y0 = undefined; panel.classList.remove('drag'); if (!moved) return; setTimeout(() => { moved = false; });
    const s = stops(), order = ['full', 'half', 'peek']; let to = order.reduce((a, b) => Math.abs(s[b] - y) < Math.abs(s[a] - y) ? b : a);
    if (Math.abs(v) > .45) to = v > 0 ? order.find(o => s[o] > y) ?? 'peek' : order.findLast(o => s[o] < y) ?? 'full'; sheet(to); };
  // Not touch-action: none, which makes Chrome drop the first tap after a swipe.
  for (const id of ['grip', 'top']) $(id).addEventListener('touchmove', e => { if (y0 !== undefined && e.cancelable) e.preventDefault(); }, { passive: false });
  // The sheet moves off the credit link below it, which the browser would then start dragging.
  addEventListener('dragstart', e => { if (y0 !== undefined) e.preventDefault(); });
  $('grip').addEventListener('pointerdown', down); $('top').addEventListener('pointerdown', down);
  for (const [t, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) addEventListener(t, f);
  $('grip').addEventListener('click', () => { if (moved) { moved = false; return; } sheet(snap === 'full' ? 'peek' : snap === 'peek' ? 'half' : 'full'); });
  const fit = () => { if (phone.matches) sheet(snap); }; addEventListener('resize', fit); phone.addEventListener('change', fit); document.fonts.ready.then(fit);
}
const pad = () => phone.matches ? { top: 20, left: 16, right: 16, bottom: Math.min(innerHeight * .56, innerHeight - (stops()[snap] || 0)) + 12 } : { top: 40, bottom: 40, left: 40, right: 40 };

/* Start: the list first, then the map. */
let ready = false;
read(); update(); if (phone.matches) sheet(state.org || state.place ? 'half' : 'peek'); ready = true;
createMap($('map'), { onOrg: id => openOrg(id, null, false), onPlace: openPlace, onMove: () => { state.view = map.view(); write(); }, view: state.view, area: state.area, pad }).then(m => {
  map = m; map.setOrgs(shown);
  if (state.org) { const o = byId.get(state.org); map.focus(o); if (!state.view) map.showOrg(o); }
  else if (state.place) { const list = shown.filter(x => x.place === state.place); if (list[0]) { map.focus(...list); if (!state.view) map.showOrg(list[0]); } }
  const g = m.map; $('in').onclick = () => map.go({ zoom: g.getZoom() + 1 }, 300); $('out').onclick = () => map.go({ zoom: g.getZoom() - 1 }, 300);
  const turn = () => { const b = g.getBearing(), isTrue = Math.abs(b) < 1; $('north').querySelector('svg').style.transform = `rotate(${-b}deg)`; $('north').setAttribute('aria-pressed', isTrue); const l = isTrue ? 'Turn the map to Montréal north' : 'Turn the map to true north'; $('north').setAttribute('aria-label', l); $('north').title = l; };
  $('north').onclick = () => { map.go({ bearing: Math.abs(g.getBearing()) < 1 ? CITY_NORTH : 0 }, 800); state.view = null; };
  g.on('rotate', turn); turn();
  g.once('idle', () => { document.documentElement.dataset.ready = '1'; });
  window.__map = g;
}).catch(err => { console.warn(err); $('fallback').hidden = false; $('tools').hidden = true; });
