import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { basemap, tileProtocol } from './basemap.js';
import { cells, showCells } from './cells.js';
import { dotSize, drawPill, drawTile, drawWaves, logosOf, picsOf, sizeOf, tileId } from './tiles.js';
import { fog, hold, home, lnglat } from './home.js';
import { groups, LAST } from './groups.js';
import { MAPS } from './theme.js';
import { orgs, TYPES, typeOf } from './data.js';
import { LOOK, ROOM } from './looks.js';
import { density, fc, mosaic, SHORE } from './veil.js';
import { createStack } from './stack.js';

// Locals call the direction of boulevard Saint-Laurent "north". It is really about 56 degrees west of north.
export const CITY_NORTH = -56;
const ISLAND = [[-73.655, 45.470], [-73.535, 45.555]], PINS = orgs.filter(o => o.place).map(o => [o.lng, o.lat]), PINNED = PINS.length > 1 ? PINS : ISLAND;
const FONT = 'Inter Tight Variable', PLACES = FONT;
// The trial looks show plain dots until you are this close, then the logos. The mosaic has no pins at all before that: its patches are the pins.
const CLOSE = 12.6, icon = (t, f) => LOOK && !f ? ['step', ['zoom'], tileId('s'), CLOSE, tileId(t)] : tileId(t, f);
// An organization that stands alone gets a smaller pin as you zoom out, so it does not outweigh the ones inside a group.
const FAR = 9.5, NEAR = 13.2, SMALL = .6;
export const loneSize = z => SMALL + (1 - SMALL) * Math.min(1, Math.max(0, (z - FAR) / (NEAR - FAR)));
// The name of the open organization stays clear of the buttons on the right. A very long word may break after 16 letters.
const labelWidth = () => Math.max(10, Math.min(40, (innerWidth - 152) / 13)), splittable = s => s.replace(/[\p{L}\p{N}]{16}(?=[\p{L}\p{N}]{6})/gu, '$&\u200b');
const RATIO = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));

export async function createMap(el, { onOrg, onPlace, onType, free, onMove, describe, view, area, pad, theme }) {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL 2 is not available');
  await Promise.all([`500 14px "${FONT}"`, `600 14px "${FONT}"`, `500 14px "${PLACES}"`, `700 20px "${PLACES}"`].map(f => document.fonts.load(f)));
  maplibregl.setWorkerUrl(workerUrl);
  maplibregl.addProtocol('mtl', tileProtocol(new URL('./', document.baseURI)));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // Measured again when the screen or the direction of the map changes.
  const measure = bearing => home(PINNED, bearing, el.clientWidth, el.clientHeight, pad(false));
  const isle = (bearing, p = pad()) => { const h = home(SHORE, bearing, el.clientWidth, el.clientHeight, p); return { center: h.center, zoom: h.zoom }; };
  let wide = measure(view ? view[3] : CITY_NORTH), limit = wide;
  const map = new maplibregl.Map({
    container: el, style: basemap(MAPS[theme], FONT, PLACES), minZoom: 6, maxZoom: 18,
    transformConstrain: (c, z) => { if (!limit) return { center: c, zoom: z }; const h = hold(limit, c, z); return { center: new maplibregl.LngLat(h.lng, h.lat), zoom: h.zoom }; },
    bearing: view ? view[3] : CITY_NORTH, attributionControl: false, pitchWithRotate: false, maxPitch: 0,
    ...(view ? { center: [view[0], view[1]], zoom: view[2] } : area === 'greater' ? { center: wide.center, zoom: wide.zoom } : LOOK ? isle(CITY_NORTH) : { bounds: ISLAND, fitBoundsOptions: { bearing: CITY_NORTH, padding: pad() } }),
  });
  map.addControl(new maplibregl.AttributionControl({ compact: innerWidth < 760 }), 'bottom-right');
  map.getCanvas().setAttribute('aria-label', 'Map of organizations. The cards have the same information.');
  // The pins wait a moment for their logos. A logo that is slower than that replaces the initials when it comes.
  map.setMissingStyleImageResolver(async id => {
    if (id.startsWith('waves') && !map.hasImage(id)) map.addImage(id, drawWaves(id.slice(5), RATIO), { pixelRatio: RATIO });
    if (!id.includes('|') || map.hasImage(id)) return;
    const coming = logosOf(id), logos = coming && await Promise.race([coming, new Promise(r => setTimeout(r, 1200))]);
    if (map.hasImage(id)) return;
    map.addImage(id, drawTile(id, RATIO, logos), { pixelRatio: RATIO });
    if (coming && !logos) coming.then(l => map.updateImage(id, drawTile(id, RATIO, l)));
  });
  let loaded = false;
  await new Promise((ok, fail) => { map.on('error', e => loaded ? console.warn(e.error) : fail(e.error)); map.once('load', ok); });
  loaded = true;

  const frame = () => { const out = map.getZoom() < wide.zoom + .02; limit = wide = measure(map.getBearing()); map.getSource('fog').setData(fog(wide)); map.jumpTo({ center: out ? wide.center : map.getCenter(), zoom: out ? wide.zoom : map.getZoom() }); };
  map.getSource('fog').setData(fog(wide)); map.on('resize', frame); map.on('resize', () => map.setLayoutProperty('focus-name', 'text-max-width', labelWidth())); map.on('rotateend', frame);
  // The bottom bar opened or closed: the widest view changes size, so glide to it when you are there.
  const refit = () => {
    map.stop();
    const was = wide, z = map.getZoom(); wide = measure(map.getBearing()); map.getSource('fog').setData(fog(wide));
    if (z > Math.max(was.zoom, wide.zoom) + .02) { limit = wide; return; }
    limit = was.zoom < wide.zoom ? was : wide; map.once('moveend', frame);
    map.easeTo({ center: wide.center, zoom: wide.zoom, duration: still.matches ? 0 : 420, easing: t => 1 - (1 - t) ** 4 });
  };
  map.addImage('pill', ...drawPill(RATIO));
  map.addSource('orgs', { type: 'geojson', data: empty(), maxzoom: LAST });
  map.addSource('focus', { type: 'geojson', data: empty() });
  // Labels keep clear of the tile, which is larger when it stands for several organizations.
  const around = d => ['literal', ['left', [d, 0], 'right', [-d, 0], 'top', [0, d - .1], 'bottom', [0, .1 - d]]];
  const text = { 'text-field': ['get', 'label'], 'text-font': [FONT], 'text-size': 12.5, 'text-max-width': 11, 'text-justify': 'auto', 'text-padding': 3,
    'text-variable-anchor-offset': ['step', ['get', 'n'], around(1.6), 2, around(2.5), 6, around(2.7), 20, around(3)] };
  const paint = c => ({ 'text-color': c.label, 'text-halo-color': c.labelHalo, 'text-halo-width': 1.8 });
  // Each tile is drawn only at the zoom levels it was made for.
  const now = ['all', ['<=', ['get', 'from'], ['zoom']], ['>=', ['get', 'to'], ['zoom']]], alone = [...now, ['!', ['has', 'cluster']]];
  const own = t => [
    { id: 'names', type: 'symbol', source: 'orgs', minzoom: NEAR, filter: alone, layout: text, paint: paint(MAPS[t]) },
    { id: 'orgs', type: 'symbol', source: 'orgs', filter: now, ...(LOOK === 'mosaic' ? { minzoom: CLOSE } : {}), layout: { 'icon-image': icon(t), 'icon-size': ['interpolate', ['linear'], ['zoom'], FAR, ['case', ['==', ['get', 'n'], 1], SMALL, 1], NEAR, 1], 'icon-allow-overlap': true, 'icon-padding': 0, 'symbol-sort-key': ['get', 'n'] } },
    // The chosen organization is drawn again on top, so it stays visible even inside a cluster.
    { id: 'focus', type: 'symbol', source: 'focus', layout: { 'icon-image': tileId(t, 'f'), 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
    { id: 'focus-name', type: 'symbol', source: 'focus', layout: { 'icon-image': 'pill', 'icon-text-fit': 'both', 'icon-allow-overlap': true, 'text-field': ['get', 'label'], 'text-font': [FONT], 'text-size': 13, 'text-max-width': labelWidth(), 'text-allow-overlap': true, 'text-anchor': 'bottom', 'text-offset': ['step', ['get', 'n'], ['literal', [0, -2.3]], 2, ['literal', [0, -3.1]], 20, ['literal', [0, -3.6]]] }, paint: { 'text-color': '#FAF9F5' } },
  ];
  if (LOOK) map.addSource('spots', { type: 'geojson', data: empty() }), map.addLayer({ id: 'spots', type: 'circle', source: 'spots', maxzoom: CLOSE, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.2, 12, 2.4], 'circle-color': '#fff', 'circle-opacity': LOOK === 'mosaic' ? .95 : 0 } });
  if (LOOK) map.addSource('hot', { type: 'geojson', data: empty() }), map.addLayer({ id: 'hot', type: 'line', source: 'hot', layout: { 'line-join': 'round' }, paint: { 'line-color': '#121314', 'line-width': 2 } }, 'base-water');
  own(theme).forEach(l => map.addLayer(l));
  // The coloured layer has two copies: the new one fades in while the old one fades out.
  const DEEP = ['base', 'mid', 'deep']; let front = 'a', veilKey = '', given = { all: [], on: new Set(), area }, playing = null, seq = 0;
  const strength = v => LOOK === 'mosaic' ? ['interpolate', ['linear'], ['zoom'], 12.6, v, 14.6, v * .42] : ['interpolate', ['linear'], ['zoom'], 12.2, v, 14, v * .14];
  function veil() {
    const { all, on, area } = given, greater = area === 'greater', one = playing ?? (on.size === 1 ? [...on][0] : 'all'), list = one !== 'all' ? all.filter(o => o.type === one) : all.filter(o => !on.size || on.has(o.type));
    const key = [one, [...on], greater, all.length, all[0]?.id, all.at(-1)?.id].join('|'); if (key === veilKey) return; veilKey = key;
    const features = LOOK === 'mosaic' ? mosaic(all, playing ? new Set([playing]) : on, greater) : density(list, one, greater), back = front === 'a' ? 'b' : 'a', mine = ++seq;
    map.getSource(`veil-${back}`).setData(fc(features)); map.getSource('hot').setData(empty());
    if (LOOK === 'mosaic') map.getSource('spots').setData(fc(features.filter(f => f.properties.n).map(f => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [f.properties.lng, f.properties.lat] } }))));
    // A moment for the new shapes to be cut into tiles, so the fade starts with something to show.
    setTimeout(() => { if (mine !== seq) return; for (const s of DEEP) for (const [v, o] of [[back, 1], [front, 0]]) { map.setPaintProperty(`${s}-veil-${v}`, 'fill-opacity', strength(o)); map.setPaintProperty(`${s}-seam-${v}`, 'line-opacity', LOOK === 'mosaic' ? o * .8 : ['interpolate', ['linear'], ['zoom'], 11.5, o * .45, 12.8, 0]); } front = back; }, 60);
    for (const s of ['wide', ...DEEP]) map.setPaintProperty(`${s}-mainland`, 'fill-opacity', greater ? 0 : 1);
  }
  const patch = e => {
    if (LOOK !== 'mosaic' || map.getZoom() >= CLOSE + 1.4) return;
    const z = map.getZoom(), s = z >= 14 ? 'deep' : z >= 13 ? 'mid' : 'base', f = map.queryRenderedFeatures(e.point, { layers: [`${s}-water`, `${s}-veil-${front}`, ...(given.area === 'greater' ? [] : [`${s}-mainland`])] })[0];
    if (!f?.properties.n) return; const p = f.properties;
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] }, properties: { place: p.place, id: p.id, n: p.n, label: p.label, patch: true } };
  };
  const heat = f => { if (LOOK === 'mosaic') map.getSource('hot').setData(f?.properties.patch ? fc(mosaic(given.all, given.on, given.area === 'greater').filter(c => c.properties.place === f.properties.place)) : empty()); };
  const stack = LOOK === 'stack' ? createStack(el.parentElement, { map, free, onPick: onType }) : null;

  let types = new Set(), look = theme, tiles = [];
  const lit = id => !types.size || types.has(id);
  const near = (f, e) => { const p = map.project(f.geometry.coordinates); return Math.hypot(p.x - e.point.x, p.y - e.point.y); };
  const under = (e, d) => map.queryRenderedFeatures([[e.point.x - d, e.point.y - d], [e.point.x + d, e.point.y + d]], { layers: ['focus', 'orgs', 'names'] }).sort((a, b) => near(a, e) - near(b, e))[0];
  // A small pin stays as easy to hit as a full one: what is right under the pointer first, then a little around it.
  const hit = e => under(e, 4) || under(e, 4 + sizeOf(1) * (1 - loneSize(map.getZoom())) / 2) || patch(e);
  const tip = document.getElementById('tip');
  let tipFor = null, closing, opening;
  const hide = () => { if (tipFor) heat(); clearTimeout(closing); clearTimeout(opening); closing = null; tip.classList.remove('on'); tipFor = null; };
  // A group's popup is a list you can move into, so it waits a moment before it closes.
  const leave = () => { if (!tip.classList.contains('many') || !tip.classList.contains('on')) hide(); else closing ??= setTimeout(hide, 260); };
  const stay = () => { clearTimeout(closing); closing = null; };
  map.on('click', e => {
    const f = hit(e); if (!f) return;
    hide();
    const p = f.properties;
    if (p.cluster) {
      const t = tiles[p.cluster_id]; if (t) go(dive(t.places.map(l => l.at), t.to + 1), 700);
    } else if (p.n > 1) onPlace(p.place); else onOrg(p.id);
  });
  if (matchMedia('(hover: hover)').matches) {
    const show = (p, coordinates, key) => {
      const places = p.cluster ? (tiles[p.cluster_id]?.places || []).map(l => l.key) : [p.place];
      if (key !== tipFor || map.isMoving()) return;
      const many = p.n > 1, at = map.project(coordinates), gap = 12 + sizeOf(p.n) * (many ? 1 : loneSize(map.getZoom())) / 2, b = pad(), H = el.clientHeight;
      tip.classList.toggle('many', many); tip.style.maxHeight = many ? `${Math.min(400, H - b.top - b.bottom + 20)}px` : ''; tip.replaceChildren(...describe(p, places));
      const free = [at.x - gap - 4, el.clientWidth - b.right - 14 - at.x - gap], right = free[1] >= 380 || free[1] >= free[0], wide = Math.max(220, Math.min(380, free[+right]));
      tip.style.width = many ? wide + 'px' : ''; tip.classList.toggle('slim', many && wide < 320);
      const w = tip.offsetWidth, h = tip.offsetHeight;
      if (many) { // Beside the group, on the side with room, and clear of the bars.
        const y = Math.max(b.top - 14, Math.min(H - b.bottom + 6 - h, at.y - h / 2));
        tip.dataset.side = right ? 'right' : 'left'; tip.style.translate = `${right ? at.x + gap - 4 : Math.max(8, at.x - gap + 4 - w)}px ${y}px`;
      } else {
        const below = at.y - gap - h < b.top - 30, half = w / 2 + 12, x = Math.max(half, Math.min(el.clientWidth - half, at.x));
        tip.dataset.side = below ? 'below' : 'above';
        tip.style.translate = `calc(${x}px - 50%) ${below ? at.y + gap + 'px' : `calc(${at.y - gap}px - 100%)`}`;
      }
      tip.scrollTop = 0; tip.classList.add('on');
    };
    map.on('mousemove', e => {
      const f = hit(e); map.getCanvas().style.cursor = f ? 'pointer' : '';
      if (!f) return leave();
      const p = f.properties, key = p.cluster ? 'c' + p.cluster_id : p.place + p.n;
      if (key === tipFor) return stay();
      hide(); tipFor = key; heat(f); opening = setTimeout(show, p.n > 1 ? 80 : 0, p, f.geometry.coordinates, key);
    });
    tip.addEventListener('mouseenter', stay); tip.addEventListener('mouseleave', leave); tip.addEventListener('click', hide);
    map.on('mouseout', leave); map.on('movestart', hide);
  }
  map.on('moveend', e => onMove(!!e.originalEvent));

  // The floating bars cover the edges of the map, so "the middle" is the middle of what is left.
  const shift = () => { const p = pad(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; };
  function go(to, duration = 900) {
    const o = { ...(to.center ? { offset: shift() } : {}), duration: still.matches ? 0 : duration, easing: t => 1 - (1 - t) ** 4, ...to };
    map.easeTo(o);
  }
  // A click on a group goes deep: two or three clicks from anywhere to the street, where every building stands alone.
  // A small group fills the screen. A large one jumps to where most of its members are.
  function dive(at, open) {
    const now = map.getZoom(), px = at.map(c => map.project(c)), p = pad(), free = [el.clientWidth - p.left - p.right, el.clientHeight - p.top - p.bottom];
    const span = q => { const x = q.map(a => a.x), y = q.map(a => a.y), b = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; return { mid: map.unproject([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2]), fit: now + Math.log2(Math.min(free[0] / (b[1] - b[0] + 1), free[1] / (b[3] - b[2] + 1))) - .25 }; };
    const all = span(px), step = Math.max(open + .35, now + 2.4), street = z => Math.min(Math.max(16.4, open + .1), z > 14.2 ? Math.max(z, 15.2) : z);
    if (at.length <= 12 || all.fit >= step) return { center: all.mid, zoom: street(Math.max(all.fit, open + .35)) };
    const zoom = street(step), k = 2 ** (zoom - now) * 2.2, near = q => px.filter(a => Math.abs(a.x - q.x) < free[0] / k && Math.abs(a.y - q.y) < free[1] / k);
    const best = px.map(near).reduce((a, b) => b.length > a.length ? b : a);
    return { center: span(best).mid, zoom };
  }
  const feature = (place, g) => {
    const t = TYPES.map(() => 0); g.forEach(o => t[typeOf[o.type].i]++);
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [g[0].lng, g[0].lat] },
      properties: { place, id: g[0].id, type: g[0].type, mono: g[0].mono, pics: picsOf(g, false), more: picsOf(g, true), n: g.length, label: g.length > 1 ? g[0].address.split(',')[0] : splittable(g[0].name), ...Object.fromEntries(t.map((v, i) => [`t${i}`, v])) } };
  };
  // Close enough to see the pin by itself, not inside a group.
  const lone = place => tiles.find(t => t.places.length === 1 && t.places[0].key === place);
  const showOrg = o => o.place && go({ center: [o.lng, o.lat], zoom: Math.max(map.getZoom(), 15.4, lone(o.place)?.from || 0) }, 1000);
  const glide = (c, duration = 1400) => map.easeTo({ center: c.center, zoom: c.zoom, duration: still.matches ? 0 : duration, easing: t => 1 - (1 - t) ** 4 });
  // The view an area opens with. True north stays if you chose it; any other turn goes back to Montréal north.
  const start = a => {
    const bearing = Math.abs(map.getBearing()) < 1 ? 0 : CITY_NORTH, w = measure(bearing);
    const c = a === 'greater' ? w : LOOK ? isle(bearing) : map.cameraForBounds(ISLAND, { bearing, padding: pad() }), h = hold(w, maplibregl.LngLat.convert(c.center), c.zoom);
    return { center: [h.lng, h.lat], zoom: h.zoom, bearing };
  };
  return {
    map, go, showOrg, refit,
    recenter(a) {
      // The limit belongs to one direction of the map, so it is lifted while the map turns and set again on arrival.
      map.stop(); const to = start(a); limit = null; map.once('moveend', frame);
      map.easeTo({ ...to, duration: still.matches ? 0 : 900, easing: t => 1 - (1 - t) ** 4 });
    },
    centered(a) {
      const to = start(a), p = map.project(to.center), q = map.project(map.getCenter());
      return Math.abs(to.zoom - map.getZoom()) < .05 && Math.abs(to.bearing - map.getBearing()) < 1 && Math.hypot(p.x - q.x, p.y - q.y) < 12;
    },
    view: () => { const c = map.getCenter(); return [c.lng.toFixed(4), c.lat.toFixed(4), map.getZoom().toFixed(2), Math.round(map.getBearing())]; },
    middle: () => { const c = map.getContainer(), [x, y] = shift(); return map.unproject([c.clientWidth / 2 + x, c.clientHeight / 2 + y]); },
    // `list` becomes pins. `all` is the same search without the type filter: its colour stays loaded, so types can fade in and out.
    setOrgs(list, all, on, area) {
      const at = new Map();
      for (const o of list) if (o.place) (at.get(o.place) || at.set(o.place, []).get(o.place)).push(o);
      tiles = groups([...at].map(([key, list]) => ({ key, list, n: list.length, at: [list[0].lng, list[0].lat] })), (n, z) => LOOK && z < CLOSE ? dotSize(n) + 7 : (sizeOf(n) + 5) * (n === 1 ? loneSize(z) : 1), LOOK ? 40 : undefined);
      map.getSource('orgs').setData({ type: 'FeatureCollection', features: tiles.map((t, i) => {
        const f = feature(t.places[0].key, t.places.flatMap(p => p.list)); Object.assign(f.properties, { from: t.from, to: t.to });
        if (t.places.length > 1) { f.properties.cluster = true; f.properties.cluster_id = i; f.properties.buildings = t.places.length; f.geometry.coordinates = lnglat(t.xy); }
        return f;
      }) });
      if (LOOK) { given = { all, on: new Set(on), area }; types = given.on; veil(); stack?.draw(all, given.on, area === 'greater'); return; }
      if (ROOM) for (const s of ['wide', 'base', 'mid', 'deep']) map.setPaintProperty(`${s}-mainland`, 'fill-opacity', area === 'greater' ? 0 : 1);
      map.getSource('cells').setData(cells(all));
      types = new Set(on); showCells(map, lit, MAPS[look].cells);
    },
    stack,
    // The title belongs to the whole view; it leaves once you go in.
    afar: () => map.getZoom() < (given.area === 'greater' ? wide.zoom : isle(map.getBearing(), pad(false)).zoom) + .7,
    // Shows one layer without touching the filters: the pins step aside while the layers play.
    play(id) { playing = id; veil(); map.setPaintProperty('orgs', 'icon-opacity', id === null ? 1 : 0); },
    bloom() { if (!LOOK && !still.matches) showCells(map, lit, MAPS[look].cells, 90); },
    setTheme(t) {
      look = t;
      for (const l of [...basemap(MAPS[t], FONT, PLACES).layers, ...own(t)]) if (!/^cell-|-(veil|seam)-/.test(l.id)) for (const [k, v] of Object.entries(l.paint || {})) if (!(l.id.endsWith('-mainland') && k !== 'fill-color')) map.setPaintProperty(l.id, k, v);
      map.setLayoutProperty('orgs', 'icon-image', icon(t)); map.setLayoutProperty('focus', 'icon-image', tileId(t, 'f'));
      if (!LOOK) showCells(map, lit, MAPS[t].cells);
    },
    // One organization gets its own tile and name; a building gets its count and address.
    focus(...list) {
      map.setFilter('names', [...alone, ['!=', ['get', 'place'], list[0]?.place ?? '']]);
      map.getSource('focus').setData(list[0]?.place ? feature(list[0].place, list) : empty());
    },
    // Moves only when the pin would sit under a bar or a panel.
    reveal(o) {
      if (!o.place) return;
      const p = map.project([o.lng, o.lat]), b = pad(), c = map.getContainer();
      if (p.x < b.left || p.y < b.top || p.x > c.clientWidth - b.right || p.y > c.clientHeight - b.bottom) go({ center: [o.lng, o.lat] }, 600);
    },
    showArea(a, duration = 1400) { const c = a === 'greater' ? wide : LOOK ? isle(map.getBearing()) : map.cameraForBounds(ISLAND, { bearing: map.getBearing(), padding: pad() }); glide(c, duration); },
    // Every pin of a search, as close as they fit.
    showAll(list) {
      const at = list.filter(o => o.place).map(o => [o.lng, o.lat]); if (!at.length) return;
      const x = at.map(a => a[0]), y = at.map(a => a[1]);
      glide(map.cameraForBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { bearing: map.getBearing(), padding: pad(), maxZoom: 15.4 }), 900);
    },
  };
}
const empty = () => ({ type: 'FeatureCollection', features: [] });
