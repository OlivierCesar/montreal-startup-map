import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import './look.css';
import './skin.css';
import { LOOK, LOOKS, RAMPS } from './looks.js';
import { orgs, byId, TYPES, typeOf, REPO, month, search, logoUrl } from './data.js';
import { CITY_NORTH, createMap } from './map.js';
import { fold, GROUPS, pieces, suggest } from './suggest.js';
import { theme, setTheme, onSystemTheme } from './theme.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; };
const phone = matchMedia('(max-width: 759px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
const collator = new Intl.Collator('fr-CA', { sensitivity: 'base', numeric: true });
const sorted = [...orgs].sort((a, b) => collator.compare(a.name, b.name));
const num = n => n.toLocaleString('en-CA');
const tint = (e, t) => { e.style.setProperty('--c', t.color); e.style.setProperty('--k', t.ink); return e; };

/* State lives in the address bar, so any view can be shared. */
const state = { area: 'montreal', types: new Set(), q: '', by: null, sort: 'near', list: false, org: null, place: null, view: null };
function read() {
  const p = new URLSearchParams(location.search);
  state.area = p.get('area') === 'greater' ? 'greater' : 'montreal';
  state.types = new Set((p.get('type') || '').split(',').filter(t => typeOf[t]));
  state.q = (p.get('q') || '').slice(0, 80);
  // A sector or street picked from the suggestions: an exact filter, in place of the words.
  state.by = GROUPS.sector.get(p.get('sector')) || GROUPS.street.get(p.get('street')) || null; if (state.by) state.q = '';
  state.sort = ['name', 'round'].includes(p.get('sort')) ? p.get('sort') : 'near';
  state.list = p.get('view') === 'list';
  state.org = byId.has(p.get('org')) ? p.get('org') : null;
  const at = byId.get(p.get('at')); state.place = !state.org && at ? at.place : null;
  const v = (p.get('map') || '').split(',').map(Number);
  state.view = v.length === 4 && v.every(Number.isFinite) && Math.abs(v[1]) < 90 ? v : null;
  const o = state.org ? byId.get(state.org) : at;
  if (o && o.zone === 'greater') state.area = 'greater';
}
function write(push) {
  const p = LOOK ? ['look=' + LOOK] : [];
  if (import.meta.env.DEV) { const d = new URLSearchParams(location.search).get('data'); if (d) p.push('data=' + d); }
  if (state.area === 'greater') p.push('area=greater');
  if (state.types.size) p.push('type=' + TYPES.filter(t => state.types.has(t.id)).map(t => t.id).join(','));
  if (state.q) p.push('q=' + encodeURIComponent(state.q));
  if (state.by) p.push(`${state.by.kind}=${encodeURIComponent(state.by.key)}`);
  if (state.sort !== 'near') p.push('sort=' + state.sort);
  if (state.list) p.push('view=list');
  if (state.org) p.push('org=' + state.org);
  if (state.place) p.push('at=' + orgs.find(o => o.place === state.place).id);
  if (state.view) p.push('map=' + state.view.join(','));
  const url = location.pathname + (p.length ? '?' + p.join('&') : '');
  if (url === location.pathname + location.search) return;
  history[push ? 'pushState' : 'replaceState'](null, '', url);
}

/* Filters */
const inArea = (o, a = state.area) => a === 'greater' || o.zone === 'montreal';
function chip(label, t, onclick) {
  const n = make('span', { className: 'n' }), b = make('button', { type: 'button', className: 'chip', onclick }, t ? make('i') : null, make('span', { textContent: label }), n);
  if (t) { tint(b, t); b.dataset.type = t.id; }
  $('types').append(b); return { t, b, n };
}
const pick = f => { f(); state.org = state.place = null; update(); $('list').scrollTo(0, 0); };
const all = chip('All', null, () => pick(() => state.types.clear()));
const chips = TYPES.map(t => chip(t.label, t, () => pick(() => { state.types.has(t.id) ? state.types.delete(t.id) : state.types.add(t.id); if (state.types.size === TYPES.length) state.types.clear(); })));
let map = null, shown = [], lastRow = null;

function tile(o) {
  const e = tint(make('span', { className: 'tile', ariaHidden: 'true' }), typeOf[o.type]), k = o.logo;
  if (k === null) { e.textContent = o.mono; return e; }
  e.className = `tile logo${k.includes('d') ? ' dark' : ''}${k.includes('f') ? ' full' : ''}`;
  const i = make('img', { loading: 'lazy', decoding: 'async', alt: '', width: 128, height: 128 });
  i.onerror = () => { e.className = 'tile'; e.replaceChildren(o.mono); };
  i.src = logoUrl(o.id); e.append(i); return e;
}
const meta = o => [typeOf[o.type].short, o.sector].filter(Boolean).join(' · ');
function row(o) {
  const b = make('button', { type: 'button', className: 'row' }, tile(o), make('span', { className: 'name', textContent: o.name }), make('span', { className: 'meta', textContent: meta(o) }));
  b.dataset.id = o.id; return b;
}
const cards = new Map(orgs.map(o => [o.id, tint(make('li', { className: 'org' }, row(o), make('p', { className: 'about', textContent: o.about }),
  make('div', { className: 'foot' }, o.round ? make('span', { className: 'round' }, make('span', { textContent: o.round }), ` · ${month(o.roundDate)}`) : null,
    Object.assign(out(o.website, 'Visit site', 'site'), { ariaLabel: `Visit the site of ${o.name}` }))), typeOf[o.type])]));

/* "Nearest" means nearest to the middle of the map you see, or downtown before the map is up.
   The point stays put while a card is open, so Previous and Next keep their order. */
let centre = { lng: -73.567, lat: 45.502 };
const far = (o, c) => o.place ? Math.hypot((o.lng - c.lng) * .7, o.lat - c.lat) : 99;
function order(list) {
  if (state.sort === 'round') return [...list].sort((a, b) => b.roundDate.localeCompare(a.roundDate) || collator.compare(a.name, b.name));
  if (state.sort === 'name') return list;
  return list.map(o => [far(o, centre), o]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const LABEL = { near: 'nearest first', name: 'A to Z', round: 'latest round first' };
function place() {
  const els = shown.map(o => cards.get(o.id)), list = $('list');
  if (els.length !== list.children.length || els.some((e, i) => e !== list.children[i])) list.replaceChildren(...els);
  pages();
}

function update({ push = false, camera = false } = {}) {
  const match = state.by ? o => state.by.ids.has(o.id) : search(state.q), found = sorted.filter(o => match(o)), here = found.filter(o => inArea(o));
  for (const { t, b, n } of chips) {
    const c = here.filter(o => o.type === t.id).length;
    n.textContent = num(c); b.setAttribute('aria-pressed', state.types.has(t.id)); b.classList.toggle('zero', !c);
  }
  all.n.textContent = num(here.length); all.b.setAttribute('aria-pressed', !state.types.size);
  shown = order(here.filter(o => !state.types.size || state.types.has(o.type)));
  place();
  const one = state.types.size === 1 ? TYPES.find(t => state.types.has(t.id)) : null;
  $('count').replaceChildren(`${num(shown.length)} ${one ? (shown.length === 1 ? one.short : one.many).toLowerCase() : shown.length === 1 ? 'organization' : 'organizations'}`, make('small', { textContent: ` · ${LABEL[state.sort]}` }));
  $('clear').hidden = !state.types.size && !state.q && !state.by;
  $('sort').value = state.sort;
  const on = state.types.size, badge = $('more').querySelector('b'); badge.textContent = on; badge.hidden = !on; $('more').setAttribute('aria-label', on ? `Filters, ${on} on` : 'Filters');
  document.querySelector(`#area input[value=${state.area}]`).checked = true;
  const words = state.by ? state.by.label : state.q; if ($('q').value.trim() !== words) $('q').value = words;
  const beyond = found.filter(o => !inArea(o) && (!state.types.size || state.types.has(o.type))).length;
  $('none').hidden = !!shown.length; $('list').hidden = !shown.length;
  if (!shown.length) $('none').replaceChildren(beyond ? `Nothing on the island. ${beyond} in Greater Montréal. ` : !orgs.length ? 'No organizations here yet. ' : `No organization matches. ${state.q ? 'Try a shorter word' : 'Try fewer filters'}. `,
    beyond ? make('button', { type: 'button', className: 'link', textContent: 'Show Greater Montréal', onclick: () => { state.area = 'greater'; state.view = null; update({ camera: true }); } }) : '');
  document.body.classList.toggle('list', state.list); dressFold();
  $('view').lastElementChild.textContent = state.list ? 'Back to map' : phone.matches ? 'List' : 'List view';
  map?.setOrgs(shown, here, state.types, state.area); if (LOOK) headline(here);
  detail(); write(push); dressCenter();
  if (camera) map?.showArea(state.area);
}
// The center button is dim while the map is already on its starting view.
function dressCenter() {
  const l = `Center on ${state.area === 'greater' ? 'Greater Montréal' : 'Montréal'}`, b = $('center'); b.setAttribute('aria-label', l); b.title = l;
  if (map && !map.map.isMoving()) b.setAttribute('aria-disabled', map.centered(state.area));
}
function setList(on) { if (state.list === on) return; state.list = on; update(); $('list').scrollTo(0, 0); pages(); }

/* The bottom bar folds down to its first line. The choice is remembered. */
const BAR = 56, LOW = 72;
let folded = !!LOOK; try { folded = (localStorage.getItem('fold') ?? (LOOK ? '1' : '0')) === '1'; } catch { /* private mode */ }
const rest = () => folded ? 'low' : 'peek';
function dressFold() {
  // It opens by itself when it has to say that nothing matches.
  const on = folded && (phone.matches || !!shown.length); document.body.classList.toggle('fold', on);
  const l = on ? 'Show the cards' : 'Hide the cards'; $('fold').setAttribute('aria-expanded', !on); $('fold').setAttribute('aria-label', l); $('fold').title = l;
}
function setFold(on) {
  if (folded === on) return; folded = on; try { localStorage.setItem('fold', on ? '1' : '0'); } catch { /* private mode */ }
  dressFold(); map?.refit(); pages();
}

/* The card strip: which cards are in view, and buttons for people without a trackpad */
function pages() {
  $('pages').hidden = !shown.length;
  if (state.list || phone.matches || !shown.length) return;
  const l = $('list'), step = 328, first = Math.min(shown.length, Math.floor((l.scrollLeft + 40) / step) + 1), last = Math.min(shown.length, Math.max(first, Math.floor((l.scrollLeft + l.clientWidth + 40) / step)));
  $('pos').textContent = `${num(first)}–${num(last)} of ${num(shown.length)}`;
  $('prev').disabled = l.scrollLeft < 4; $('next').disabled = l.scrollLeft + l.clientWidth > l.scrollWidth - 4;
}
const slide = d => $('list').scrollBy({ left: d * Math.max(328, Math.floor($('list').clientWidth / 328 - .3) * 328), behavior: still.matches ? 'auto' : 'smooth' });
$('prev').onclick = () => slide(-1); $('next').onclick = () => slide(1);
$('list').addEventListener('scroll', pages, { passive: true });
$('list').addEventListener('wheel', e => { if (state.list || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.ctrlKey || e.shiftKey) return; e.preventDefault(); $('list').scrollLeft += e.deltaMode ? e.deltaY * 30 : e.deltaY; }, { passive: false });
function toCard(id, smooth) {
  const c = cards.get(id), l = $('list'); if (!c?.isConnected) return;
  const behavior = smooth && !still.matches ? 'smooth' : 'auto';
  state.list ? c.scrollIntoView({ block: 'nearest', behavior }) : l.scrollTo({ left: c.offsetLeft - 16, behavior });
}

/* Details, for one organization or one building */
function issue(o) {
  const title = o ? `Edit: ${o.name}` : 'Add an organization';
  const body = o ? `Entry: ${o.id}\n\nWhat should change?\n\nPublic page that shows it:\n` : 'Name:\nWebsite:\nType (startup, big tech, accelerator, investor, space, lab, support):\nPublic page that shows the address:\n';
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}
$('add').href = issue();
function out(href, text, cls = '') { return make('a', { href, textContent: text, target: '_blank', rel: 'noopener', className: cls }); }
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const metres = (a, b) => Math.hypot((a.lng - b.lng) * 77900, (a.lat - b.lat) * 111200);
const list = items => make('ul', { className: 'near' }, ...items.map(o => make('li', {}, row(o))));
let current = null;
function detail() {
  const key = state.org || state.place, box = $('detail');
  document.body.classList.toggle('open', !!key); box.hidden = !key;
  const i = shown.findIndex(o => o.id === state.org);
  $('before').hidden = $('after').hidden = !state.org || i < 0; $('before').disabled = i < 1; $('after').disabled = i >= shown.length - 1;
  if (key === current) return;
  const before = current; current = key; box.dataset.type = state.org ? tint(box, typeOf[byId.get(state.org).type]) && byId.get(state.org).type : '';
  document.querySelector('.org.sel')?.classList.remove('sel'); $('share').textContent = 'Copy link';
  if (!key) {
    document.title = 'Montréal startup map'; map?.focus();
    (lastRow?.isConnected && lastRow.checkVisibility({ visibilityProperty: true }) ? lastRow : $('q')).focus({ preventScroll: true }); lastRow = null; pages(); return;
  }
  const title = text => make('h2', { textContent: text, tabIndex: -1 });
  if (state.org) {
    const o = byId.get(state.org), here = o.place ? sorted.filter(x => x.place === o.place && x !== o) : [];
    const close = o.place ? sorted.filter(x => x.place && x.place !== o.place).map(x => [metres(o, x), x]).sort((a, b) => a[0] - b[0]).filter(x => x[0] < 1500).slice(0, 4).map(x => x[1]) : [];
    const facts = make('dl'), fact = (k, ...v) => facts.append(make('div', {}, make('dt', { textContent: k }), make('dd', {}, ...v)));
    if (o.round) fact('Latest public round', `${o.round}, ${month(o.roundDate)}`);
    if (o.address) fact('Address', o.address, make('br'), `${o.city}${o.postal ? ' ' + o.postal : ''}`);
    else fact('Location', o.city, make('small', { textContent: 'No office address found on a public page, so there is no pin.' }));
    const src = make('span', { className: 'sources' }); o.sources.forEach(s => src.append(out(s, host(s))));
    fact('Sources', src, make('small', { textContent: `Checked ${new Date(o.checked + 'T12:00:00').toLocaleDateString('en-CA', { day: 'numeric', month: 'long', year: 'numeric' })}` }));
    $('card').replaceChildren(make('div', { className: 'who' }, tile(o), make('div', {}, title(o.name), make('p', { textContent: meta(o) }))),
      make('p', { className: 'lead', textContent: o.about }), out(o.website, `Visit ${host(o.website)}`, 'visit'), facts,
      ...(here.length ? [make('h3', { textContent: `Also at ${o.address.split(',')[0]}` }), list(here)] : []),
      ...(close.length ? [make('h3', { textContent: 'Nearby' }), list(close)] : []),
      make('p', { className: 'edit' }, out(issue(o), 'Suggest an edit')));
    document.title = `${o.name} · Montréal startup map`;
    cards.get(o.id).classList.add('sel'); map?.focus(o);
  } else {
    const some = shown.filter(o => o.place === state.place), inside = some.length ? some : sorted.filter(o => o.place === state.place), o = inside[0];
    $('card').replaceChildren(make('div', { className: 'who' }, make('span', { className: 'tile many', textContent: inside.length, ariaHidden: 'true' }), make('div', {}, title(o.address.split(',')[0]), make('p', { textContent: `${inside.length} organizations in one building` }))), list(inside));
    document.title = `${o.address.split(',')[0]} · Montréal startup map`; map?.focus(...inside);
  }
  $('card').scrollTop = 0;
  if (phone.matches) detailSheet.to(before ? detailSheet.at : 'half');
  if (ready) $('card').querySelector('h2').focus({ preventScroll: true });
}
function openOrg(id, from, move = true) {
  if (from && !current) lastRow = from;
  state.org = id; state.place = null; state.view = null; update({ push: true });
  if (from !== 'card') toCard(id, true);
  const o = byId.get(id); move ? map?.showOrg(o) : map?.reveal(o);
}
function openPlace(p) { state.place = p; state.org = null; update({ push: true }); map?.showOrg(orgs.find(x => x.place === p)); }
function close() { state.org = state.place = null; update({ push: true }); }
const step = d => { const o = shown[shown.findIndex(o => o.id === state.org) + d]; if (o) openOrg(o.id); };

/* What the popup over a tile says */
function describe(p, places) {
  const hint = t => make('p', { className: 'hint', textContent: t });
  if (p.n === 1) { const o = byId.get(p.id); return [make('b', { textContent: o.name }), hint(meta(o)), make('p', { textContent: o.about })]; }
  // Everyone in the group, type by type, with a small logo each.
  const at = new Set(places), inside = shown.filter(o => at.has(o.place)).sort((a, b) => typeOf[a.type].i - typeOf[b.type].i || collator.compare(a.name, b.name));
  const all = TYPES.flatMap(t => { const some = inside.filter(o => o.type === t.id); return some.length ? [tint(make('p', { className: 'dot', textContent: t.label }, make('span', { textContent: some.length })), t), make('ul', {}, ...some.map(o => { const r = row(o); r.tabIndex = -1; r.lastChild.remove(); return make('li', {}, r); }))] : []; });
  return [make('header', {}, make('b', { textContent: p.cluster ? `${p.n} organizations` : p.label }), hint(p.cluster ? 'Click the group to zoom in' : `${p.n} organizations in one building`)), ...all];
}

/* On a phone the type buttons and the sort live in a panel under one button. It stays open, so several can be picked. */
function panel(on) { $('panel').classList.toggle('on', on); $('more').setAttribute('aria-expanded', on); }
$('more').onclick = () => panel(!$('panel').classList.contains('on'));
addEventListener('pointerdown', e => { if (!e.target.closest?.('#panel, #more')) panel(false); }, true);
$('panel').addEventListener('focusout', e => { if (e.relatedTarget && !e.relatedTarget.closest('#panel, #more')) panel(false); });

/* Suggestions under the search box, in three groups */
const ICONS = { sector: 'M3.5 10.6V4.5a1 1 0 0 1 1-1h6.1l6 6a1 1 0 0 1 0 1.4l-5.7 5.7a1 1 0 0 1-1.4 0zM7.2 7.2v.1', street: 'M7 3 4 17M13 3l3 14M10 4v2M10 9v2M10 14v2' };
const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
const tally = all => all.filter(o => inArea(o)).length || all.length;
let options = [], active = -1;
function hints(open = true) {
  const text = $('q').value, groups = open ? suggest(text, tally) : [], box = $('hints'); options = []; active = -1;
  box.replaceChildren(...groups.map(([title, items], g) => {
    const head = make('p', { id: 'hint-' + g, textContent: title }), all = make('div', {}, head, ...items.map(e => {
      const name = make('span', { className: 'name' }, ...pieces(e.label, text).map(([t, on]) => on ? make('mark', { textContent: t }) : t));
      const cities = e.kind === 'street' ? [...new Set(e.all.map(o => o.city))].filter(c => c !== 'Montréal') : [];
      const li = make('div', { className: 'hint-row', id: 'opt-' + options.length }, e.org ? tile(e.org) : e.type ? tint(make('i', { className: 'type' }), e.type) : icon(ICONS[e.kind]), name,
        make('span', { className: 'side', textContent: e.org ? meta(e.org) : e.kind === 'street' && cities.length === 1 && e.all.every(o => o.city === cities[0]) ? `${cities[0]} · ${e.n}` : e.n }));
      li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); li.onclick = () => choose(e); options.push({ e, li }); return li;
    }));
    all.setAttribute('role', 'group'); all.setAttribute('aria-labelledby', head.id); return all;
  }));
  box.hidden = !options.length; $('q').setAttribute('aria-expanded', !!options.length); $('q').removeAttribute('aria-activedescendant');
  if (options.length) { box.style.maxHeight = `${(window.visualViewport?.height ?? innerHeight) - $('bar').getBoundingClientRect().bottom - 18}px`; box.scrollTop = 0; }
}
function choose(e) {
  clearTimeout(typing); hints(false); state.q = ''; state.by = null;
  if (e.org) {
    if (e.org.zone === 'greater') state.area = 'greater';
    if (state.types.size && !state.types.has(e.org.type)) state.types.clear();
    return openOrg(e.key);
  }
  state.types = new Set(e.type ? [e.key] : []); if (e.kind !== 'type') state.by = GROUPS[e.kind].get(e.key);
  if (!e.all.some(o => inArea(o))) state.area = 'greater';
  state.org = state.place = state.view = null; update({ push: true }); $('list').scrollTo(0, 0); map?.showAll(shown);
  if (phone.matches) $('q').blur();
}
function hintKey(e) {
  const open = !$('hints').hidden, move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (e.isComposing) return false;
  if (e.key === 'Escape' && open) { e.preventDefault(); hints(false); return true; }
  if (e.key === 'Enter') { if (active >= 0) choose(options[active].e); else { hints(false); clearTimeout(typing); if (!state.by) state.q = $('q').value.trim(); update(); if (state.q && shown.length) map?.showAll(shown); if (phone.matches) $('q').blur(); } return true; }
  if (!move || !fold($('q').value).trim()) return false;
  if (!open) hints(); if (!options.length) return false;
  e.preventDefault(); options[active]?.li.setAttribute('aria-selected', 'false');
  active = active + move; if (active >= options.length) active = -1; else if (active < -1) active = options.length - 1;
  const at = options[active]?.li; if (!at) { $('q').removeAttribute('aria-activedescendant'); return true; }
  at.setAttribute('aria-selected', 'true'); at.scrollIntoView({ block: 'nearest' }); $('q').setAttribute('aria-activedescendant', at.id); return true;
}
$('hints').addEventListener('mousedown', e => e.preventDefault()); // keeps the cursor in the box
$('q').addEventListener('click', () => { if ($('hints').hidden && !state.by) hints(); });
$('find').addEventListener('focusout', e => { if (!$('find').contains(e.relatedTarget)) hints(false); });
addEventListener('pointerdown', e => { if (!$('find').contains(e.target)) hints(false); }, true);

/* Events */
document.addEventListener('click', e => { const b = e.target.closest('.row'); if (b) openOrg(b.dataset.id, b.closest('#list') ? b : null); });
// A name that does not fit shows in full when you point at it.
document.addEventListener('pointerover', e => { const b = e.target.closest?.('.row, .hint-row'), n = b?.querySelector('.name'); if (n) b.title = n.scrollWidth > n.clientWidth ? n.textContent : ''; });
let hoverId = null;
$('list').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' || current || state.list) return; const id = e.target.closest('.org')?.firstChild.dataset.id ?? null; if (id !== hoverId) { hoverId = id; id ? map?.focus(byId.get(id)) : map?.focus(); } });
$('list').addEventListener('pointerleave', () => { hoverId = null; if (!current) map?.focus(); });
$('area').addEventListener('change', e => { state.area = e.target.value; state.org = state.place = state.view = null; update({ camera: true }); $('list').scrollTo(0, 0); });
let typing; $('q').addEventListener('input', e => { clearTimeout(typing); typing = setTimeout(() => { state.q = e.target.value.trim(); state.by = null; update(); $('list').scrollTo(0, 0); }, 90); hints(); });
$('clear').onclick = () => { clearTimeout(typing); state.types.clear(); state.q = ''; state.by = null; update(); $('q').focus({ preventScroll: true }); };
$('sort').onchange = e => { state.sort = e.target.value; update(); $('list').scrollTo(0, 0); };
$('view').onclick = () => { setList(!state.list); if (phone.matches) dockSheet.to(state.list ? 'full' : rest()); };
$('fold').onclick = () => { setFold(!document.body.classList.contains('fold')); if (phone.matches) dockSheet.to(rest()); };
$('before').onclick = () => step(-1); $('after').onclick = () => step(1); $('close').onclick = close;
$('share').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Link copied'; } catch { $('share').textContent = 'Copy it from the address bar'; } };
$('home').onclick = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); Object.assign(state, { area: 'montreal', types: new Set(), q: '', by: null, sort: 'near', list: false, org: null, place: null, view: null }); update({ push: true, camera: true }); if (phone.matches) dockSheet.to(rest()); };
$('add').href = issue();
const dress = t => { document.documentElement.dataset.theme = t; const l = t === 'dark' ? 'Use the light theme' : 'Use the dark theme'; $('theme').setAttribute('aria-label', l); $('theme').title = l; map?.setTheme(t); };
$('theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; setTheme(t); dress(t); };
onSystemTheme(dress); dress(theme());
addEventListener('popstate', () => { read(); update(); if (phone.matches) dockSheet.to(state.list ? 'full' : rest()); if (state.org) { toCard(state.org); map?.showOrg(byId.get(state.org)); } });
addEventListener('keydown', e => {
  const at = document.activeElement, typingIn = /INPUT|TEXTAREA|SELECT/.test(at.tagName);
  if (at === $('q') && hintKey(e)) return;
  if (e.key === 'Escape' && $('panel').classList.contains('on')) { panel(false); $('more').focus(); return; }
  if (e.key === 'Escape') { if (current) close(); else if (at === $('q') && $('q').value) { clearTimeout(typing); $('q').value = state.q = ''; state.by = null; update(); } else if (state.list) setList(false); }
  else if (e.key === '/' && !typingIn && !e.ctrlKey && !e.metaKey) { e.preventDefault(); $('q').focus(); }
  else if (/^Arrow/.test(e.key) && (at.matches('.row') || (at === $('q') && e.key === 'ArrowDown'))) {
    const strip = !at.closest('#detail') && !state.list, back = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
    if (at === $('q') || strip || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const rows = [...(at.closest('#detail') ?? $('list')).querySelectorAll('.row')], i = rows.indexOf(at) + (back ? -1 : 1);
      e.preventDefault(); if (i < 0) $('q').focus(); else { const r = rows[Math.min(i, rows.length - 1)]; r?.focus({ preventScroll: true }); r?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    }
  }
});

/* Bottom sheets on phones: they follow the finger, and a flick decides where they land. */
function makeSheet(el, handles, stops, names, landed) {
  const grip = el.querySelector('.grip'), self = { at: names.at(-1), to(name) {
    self.at = name; const s = stops(); el.style.setProperty('--h', `${innerHeight - s.full}px`); el.style.setProperty('--y', s[name] + 'px'); el.dataset.snap = name;
    grip.setAttribute('aria-expanded', name === 'full');
  } };
  let y0, base, y, moved, track = [];
  const down = e => { if (!phone.matches || !e.isPrimary) return; y0 = e.clientY; base = y = stops()[self.at]; track = [[e.timeStamp, y0]]; moved = false; };
  const move = e => {
    if (y0 === undefined || !e.isPrimary) return;
    const d = e.clientY - y0; track = [...track.filter(p => e.timeStamp - p[0] < 100), [e.timeStamp, e.clientY]];
    if (!moved && Math.abs(d) < 6) return;
    if (!moved) { moved = true; el.setPointerCapture(e.pointerId); el.classList.add('drag'); }
    const s = stops(), low = s[names.at(-1)]; y = base + d; if (el.id === 'dock' && y < s.peek) setList(true); if (y < s.full) y = s.full - (s.full - y) * .2; if (y > low) y = low + (y - low) * .2;
    el.style.setProperty('--y', y + 'px');
  };
  const up = e => {
    if (y0 === undefined) return;
    const recent = track.filter(p => e.timeStamp - p[0] < 100), v = recent.length ? (e.clientY - recent[0][1]) / Math.max(1, e.timeStamp - recent[0][0]) : 0;
    y0 = undefined; el.classList.remove('drag'); if (!moved) return; setTimeout(() => { moved = false; });
    const s = stops(); let to = names.reduce((a, b) => Math.abs(s[b] - y) < Math.abs(s[a] - y) ? b : a);
    if (Math.abs(v) > .45) to = v > 0 ? names.find(o => s[o] > y) ?? names.at(-1) : names.findLast(o => s[o] < y) ?? 'full';
    self.to(to); landed(to);
  };
  // Not touch-action: none, which makes Chrome drop the first tap after a swipe.
  for (const h of handles) { h.addEventListener('pointerdown', down); h.addEventListener('touchmove', e => { if (y0 !== undefined && e.cancelable) e.preventDefault(); }, { passive: false }); }
  addEventListener('dragstart', e => { if (y0 !== undefined) e.preventDefault(); });
  for (const [t, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) addEventListener(t, f);
  el.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  grip.addEventListener('click', () => { const to = self.at === 'full' || self.at === 'low' ? names[1] : 'full'; self.to(to); landed(to); });
  return self;
}
const under = () => $('top').getBoundingClientRect().bottom + 8;
const dockSheet = makeSheet($('dock'), [$('dock').querySelector('.grip'), $('status')], () => ({ full: under(), peek: innerHeight - 228, low: innerHeight - LOW }), ['full', 'peek', 'low'], to => { setList(to === 'full'); if (to !== 'full') setFold(to === 'low'); });
const detailSheet = makeSheet($('detail'), [$('detail').querySelector('.grip'), $('head')], () => ({ full: 12, half: Math.round(innerHeight * .46), gone: innerHeight }), ['full', 'half', 'gone'], to => { if (to === 'gone') setTimeout(close, still.matches ? 0 : 260); });
function fit() {
  // The area switch sits in the bar on a wide screen and beside the Filters button on a phone.
  const home = phone.matches ? $('filters') : $('bar');
  if ($('area').parentElement !== home) { phone.matches ? home.prepend($('area')) : $('theme').before($('area')); panel(false); }
  if (phone.matches) { dockSheet.to(state.list ? 'full' : rest()); if (current) detailSheet.to(detailSheet.at === 'gone' ? 'half' : detailSheet.at); }
  pages();
}
// The room the bars take. `open` is for the views that must not depend on an open card.
const pad = (open = current) => {
  const small = document.body.classList.contains('fold'), dock = small ? (phone.matches ? LOW : BAR) : phone.matches ? 228 : innerHeight < 620 ? 184 : 224;
  return phone.matches ? { top: LOOK ? 210 : 124, left: 20, right: 20, bottom: open ? innerHeight * .54 + 16 : dock + 18, dock } : { top: LOOK ? 218 : 150, bottom: dock + (small || innerHeight >= 620 ? 38 : 26), left: 40, right: open ? 456 : 72, dock };
};

/* The trial looks: a title over the map that names the layer, a switch between the looks, and in Density a button that plays the layers one by one. */
const afar = () => document.body.classList.toggle('near', !!map && !map.afar() && !document.body.classList.contains('stacked'));
const HELP = { density: ['Every organization', 'Darker where more of them sit close together'], mosaic: ['Every address owns a patch', 'Each patch is the land closest to one address'], stack: ['One city, seven layers', 'Drag to turn, click a sheet to lay it on the map'] };
let titleKey = '', playTimer = 0, playing = false;
function setTitle(text, small, at) {
  const box = $('title'), key = text + small; if (key === titleKey) return; titleKey = key;
  const next = make('div', {}, make('h2', { textContent: text }), make('p', { textContent: small })); next.style.setProperty('--c', RAMPS[at || 'all'][2]);
  for (const old of box.querySelectorAll('div:not(.out)')) { old.classList.add('out'); setTimeout(() => old.remove(), 260); } box.prepend(next);
}
function headline(here) {
  if (playing) return; const on = TYPES.filter(t => state.types.has(t.id)), n = shown.length, where = state.area === 'greater' ? 'Greater Montréal' : 'Montréal';
  on.length ? setTitle(on.map(t => t.label).join(' + '), `${n} in ${where}`, on.length === 1 && on[0].id) : setTitle(...HELP[LOOK]);
  const s = map?.stack; if (s) { const down = on.length === 1 || state.org || state.place; down ? s.lay(on.length === 1 && !state.org ? on[0].id : null) : s.lift(); document.body.classList.toggle('stacked', !down); }
  if (map) { if (LOOK === 'mosaic' && !on.length && state.area === 'greater') setTitle(HELP.mosaic[0], 'Each patch is the land closest to one address, up to 9 km'); afar(); }
}
function stop() { if (!playing) return; clearTimeout(playTimer); playing = false; $('play').setAttribute('aria-pressed', 'false'); $('play').textContent = 'Play the layers'; map.play(null); update(); }
function play() {
  if (state.org || state.place) close(); playing = true; $('play').setAttribute('aria-pressed', 'true'); $('play').textContent = 'Stop'; let i = 0;
  const next = () => { if (i >= TYPES.length) return stop(); const t = TYPES[i++]; map.play(t.id); setTitle(t.label, `${orgs.filter(o => o.type === t.id && inArea(o)).length} in ${state.area === 'greater' ? 'Greater Montréal' : 'Montréal'}`, t.id); playTimer = setTimeout(next, 1500); }; next();
}
if (LOOK) {
  const box = make('div', { id: 'title' }); $('stage').after(box); $('theme').hidden = true;
  if (LOOK === 'density') { box.append(make('button', { type: 'button', id: 'play', textContent: 'Play the layers', onclick: () => playing ? stop() : play() })); $('play').setAttribute('aria-pressed', 'false'); $('top').addEventListener('pointerdown', stop, true); $('dock').addEventListener('pointerdown', stop, true); }
  const nav = make('nav', { id: 'looks', ariaLabel: 'Look' }, ...Object.entries(LOOKS).map(([id, name]) => { const a = make('a', { href: '?look=' + id, textContent: name }); if (id === LOOK) a.setAttribute('aria-current', 'page'); return a; })); $('stage').after(nav);
}
// The room for the stack: under the title, above the bar.
const free = () => ({ left: phone.matches ? 12 : 60, right: innerWidth - (phone.matches ? 8 : 90), top: phone.matches ? 230 : 236, bottom: innerHeight - pad(false).dock - (phone.matches ? 70 : 58) });

/* Start: the cards first, then the map. */
let ready = false;
read(); fit(); update(); fit(); ready = true;
addEventListener('resize', fit); phone.addEventListener('change', () => { fit(); update(); }); document.fonts.ready.then(fit);
createMap($('map'), { free, onType: id => pick(() => { state.types = new Set([id]); }), onOrg: id => openOrg(id), onPlace: openPlace, describe, view: state.view, area: state.area, pad, theme: theme(),
  onMove: byHand => { dressCenter(); if (byHand) { state.view = map.view(); write(); } if (map && !current && !state.list) centre = map.middle(); if (state.sort === 'near' && !current && !state.list) { shown = order(shown); place(); $('list').scrollTo(0, 0); } } }).then(m => {
  map = m; if (!current) centre = map.middle(); update();
  if (state.org) { const o = byId.get(state.org); map.focus(o); toCard(o.id); if (!state.view) map.showOrg(o); }
  else if (state.place) { const inside = shown.filter(x => x.place === state.place); if (inside[0]) { map.focus(...inside); if (!state.view) map.showOrg(inside[0]); } }
  else map.bloom();
  const g = m.map; $('in').onclick = () => map.go({ zoom: g.getZoom() + 1 }, 300); $('out').onclick = () => map.go({ zoom: g.getZoom() - 1 }, 300);
  const turn = () => { const b = g.getBearing(), isTrue = Math.abs(b) < 1; $('north').querySelector('svg').style.transform = `rotate(${-b}deg)`; $('north').setAttribute('aria-pressed', isTrue); const l = isTrue ? 'Turn the map to Montréal north' : 'Turn the map to true north'; $('north').setAttribute('aria-label', l); $('north').title = l; };
  $('north').onclick = () => { map.go({ bearing: Math.abs(g.getBearing()) < 1 ? CITY_NORTH : 0 }, 800); state.view = null; };
  $('center').onclick = () => { if ($('center').getAttribute('aria-disabled') === 'true') return; state.view = null; write(); map.recenter(state.area); };
  g.on('rotate', turn); turn(); if (LOOK) g.on('zoom', afar);
  g.once('idle', () => { document.documentElement.dataset.ready = '1'; });
  window.__map = g;
}).catch(err => { console.warn(err); $('fallback').hidden = false; $('tools').hidden = true; setList(true); if (phone.matches) dockSheet.to('full'); $('view').hidden = true; });
if (import.meta.env.DEV) import('../data/worst.js').then(t => t.bar());
