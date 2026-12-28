import { cellLayers } from './cells.js';
import hoods from './hoods.json';
import { FAR, LOOK, ROOM } from './looks.js';
import { MAINLAND } from './veil.js';
// The basemap: vector tiles that ship with the site (OpenStreetMap data, cut from the Protomaps build).
// Four sets of tiles overlap: a light one far around the region, zoom 8-12 for the region, 13 for the inner region, 14 for the centre.
// Each deeper set paints its own land first, so it cleanly covers the coarser one below it.
const SETS = [
  { id: 'wide', path: 'wide/', min: 6, max: 8, bounds: [-76.6, 43.9, -71.0, 47.3] },
  { id: 'base', min: 8, max: 12, bounds: [-74.35, 45.22, -73.05, 45.86] },
  { id: 'mid', min: 13, max: 13, bounds: [-73.98, 45.38, -73.38, 45.72] },
  { id: 'deep', min: 14, max: 14, bounds: [-73.70, 45.44, -73.50, 45.57] },
];
export function tileProtocol(root) {
  return async ({ url }, abort) => {
    const path = url.replace('mtl://', '');
    const r = await fetch(new URL(`tiles/${path}.gz`, root), { signal: abort.signal });
    if (!r.ok) return { data: new ArrayBuffer(0) };
    const buf = await r.arrayBuffer(), b = new Uint8Array(buf, 0, 2);
    if (b[0] !== 0x1f || b[1] !== 0x8b) return { data: buf }; // a server already unzipped it
    return { data: await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() };
  };
}
const w = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];
export function basemap(c, font, places) {
  // In the trial looks the streets only appear on the way in: from afar the island is one shape.
  const near = LOOK ? { 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11.7, 0, 13, 1] } : {};
  const sources = {}, layers = [{ id: 'bg', type: 'background', paint: { 'background-color': c.land } }];
  for (const s of SETS) {
    sources[s.id] = { type: 'vector', tiles: [`mtl://${s.path ?? ''}{z}/{x}/{y}`], minzoom: s.min, maxzoom: s.max, bounds: s.bounds,
      attribution: s.id === 'base' ? '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a>' : undefined };
    const add = (id, layer, type, filter, paint, extra = {}) => layers.push({ id: `${s.id}-${id}`, source: s.id, 'source-layer': layer, type, minzoom: s.min <= 8 ? 0 : s.min, ...(filter ? { filter } : {}), paint, ...extra });
    const kind = (...k) => ['match', ['get', 'kind'], k, true, false];
    const area = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
    const round = { layout: { 'line-cap': 'round', 'line-join': 'round' } };
    add('earth', 'earth', 'fill', area, { 'fill-color': c.land });
    add('industry', 'landuse', 'fill', kind('industrial', 'commercial', 'railway', 'aerodrome', 'college', 'university', 'hospital'), { 'fill-color': c.block });
    add('park', 'landuse', 'fill', kind('park', 'cemetery', 'golf_course', 'wood', 'forest', 'nature_reserve', 'grass', 'garden', 'recreation_ground'), { 'fill-color': c.park });
    // Under the water, so the river and the lake give the colour a clean shore.
    if (s.id === 'base') { sources.cells = { type: 'geojson', tolerance: .02, data: { type: 'FeatureCollection', features: [] } }; layers.push(...cellLayers()); }
    if (LOOK) {
      const z = { minzoom: s.min <= 8 ? 0 : s.min }, quick = { duration: 360, delay: 0 }, none = { type: 'geojson', tolerance: .1, data: { type: 'FeatureCollection', features: [] } };
      if (s.id === 'wide') { sources['veil-a'] = none; sources['veil-b'] = { ...none }; sources.mainland = { type: 'geojson', data: MAINLAND }; }
      else for (const v of ['a', 'b']) layers.push(
        { id: `${s.id}-veil-${v}`, source: `veil-${v}`, type: 'fill', ...z, paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0, 'fill-opacity-transition': quick } },
        { id: `${s.id}-seam-${v}`, source: `veil-${v}`, type: 'line', ...z, paint: { 'line-color': ['get', 'e'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, .5, 14, 1], 'line-opacity': 0, 'line-opacity-transition': quick } });
      layers.push({ id: `${s.id}-mainland`, source: 'mainland', type: 'fill', ...z, paint: { 'fill-color': FAR, 'fill-opacity': 1, 'fill-opacity-transition': { duration: 600, delay: 0 } } });
    }
    if (ROOM) {
      if (s.id === 'wide') sources.mainland = { type: 'geojson', data: MAINLAND };
      layers.push({ id: `${s.id}-mainland`, source: 'mainland', type: 'fill', minzoom: s.min <= 8 ? 0 : s.min, paint: { 'fill-color': c.far, 'fill-opacity': 1, 'fill-opacity-transition': { duration: 600, delay: 0 } } });
    }
    add('water', 'water', 'fill', ['all', area, ['!=', ['get', 'kind'], 'swimming_pool']], { 'fill-color': c.water });
    add('waves', 'water', 'fill', ['all', area, ['!=', ['get', 'kind'], 'swimming_pool']], { 'fill-pattern': 'waves' + c.wave });
    if (s.id === 'deep') add('buildings', 'buildings', 'fill', null, { 'fill-color': c.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.8, 1] });
    if (s.min > 8) add('minor', 'roads', 'line', kind('minor_road'), { ...near, 'line-color': c.minor, 'line-width': w(13, .5, 15, 2.2, 18, 12) }, round);
    add('rail', 'roads', 'line', ['==', ['get', 'kind_detail'], 'rail'], { ...near, 'line-color': c.rail, 'line-width': w(11, .4, 15, 1) });
    add('street', 'roads', 'line', kind('major_road'), { ...near, 'line-color': c.street, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, .35, 12, ['match', ['get', 'kind_detail'], ['trunk', 'primary'], 1.5, .9], 15, ['match', ['get', 'kind_detail'], ['trunk', 'primary'], 6, 4], 18, 22] }, round);
    add('highway', 'roads', 'line', kind('highway'), { ...near, 'line-color': c.highway, 'line-width': w(8, .6, 11, 1.6, 15, 7, 18, 24) }, round);
    if (s.min > 8) add('road-name', 'roads', 'symbol', ['all', kind('major_road', 'minor_road'), ['has', 'name']], { 'text-color': c.roadText, 'text-halo-color': c.land, 'text-halo-width': 1.4 },
      { minzoom: s.id === 'mid' ? 13.6 : 14.4, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': [font], 'text-size': 11, 'symbol-spacing': 320 } });
  }
  const place = (id, filter, size, min, max, extra = {}, source = 'base') => layers.push({ id, source, 'source-layer': 'places', type: 'symbol', minzoom: min, maxzoom: max, filter,
    layout: { 'text-field': ['get', 'name'], 'text-font': [places], 'text-size': size, 'text-max-width': 7, 'text-padding': 6, 'symbol-sort-key': ['get', 'sort_key'], ...extra },
    paint: { 'text-color': c.placeText, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } });
  sources.hoods = { type: 'geojson', data: { type: 'FeatureCollection', features: hoods.map(([name, lng, lat], i) => ({ type: 'Feature', properties: { name, i }, geometry: { type: 'Point', coordinates: [lng, lat] } })) } };
  layers.push({ id: 'hoods', source: 'hoods', type: 'symbol', minzoom: LOOK ? 12.6 : 10.8, maxzoom: 15.5,
    layout: { 'text-field': ['get', 'name'], 'text-font': [places], 'text-size': 12.5, 'text-max-width': 7, 'text-padding': 4, 'symbol-sort-key': ['get', 'i'], 'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right'], 'text-radial-offset': 1.2 },
    paint: { 'text-color': c.placeText, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } });
  place('towns', ['all', ['==', ['get', 'kind'], 'locality'], ['match', ['get', 'kind_detail'], ['city', 'town'], true, false], ['!=', ['get', 'name'], 'Montréal']], ['interpolate', ['linear'], ['get', 'population_rank'], 6, 11.5, 10, 15], LOOK ? 11.8 : 8, 14);
  place('cities', ['all', ['==', ['get', 'kind'], 'locality'], ['>=', ['get', 'population_rank'], 8], ['!=', ['get', 'name'], 'Montréal']], 12, 0, 8, {}, 'wide');
  // The fog lies over the map and its names, and under the pins.
  sources.fog = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
  layers.push({ id: 'fog', source: 'fog', type: 'fill', paint: { 'fill-color': c.fog || c.land, 'fill-opacity': ['get', 'o'], 'fill-antialias': false } });
  return { version: 8, sources, layers };
}
