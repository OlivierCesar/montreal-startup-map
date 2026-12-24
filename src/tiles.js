import { TYPES, byId, logoUrl, orgs, typeOf } from './data.js';
import { LOOK } from './looks/index.js';
import { drawLook } from './looks/draw.js';
// The markers: a rounded tile with a logo in a rim of its type colour for one organization (initials when there is no logo), a folder for several:
// three of their logos, the count, and a bar split by type. Drawn on a canvas and handed to the map as images.
const FONT = 'Archivo Variable', PILL = LOOK.pill ?? ['#1F4FFF', '#fff'];
export const pillInk = LOOK.pill?.[1] ?? '#fff';
export const sizeOf = n => n === 1 ? 34 : n < 6 ? 50 : n < 20 ? 55 : 62;
export const tileId = (theme, focus = '') => ['case', ['==', ['get', 'n'], 1],
  ['concat', `${theme}|${focus}|`, ['get', 'type'], '|', ['get', 'mono'], '|', ['get', 'id']],
  ['concat', `${theme}|${focus}|n|`, ...TYPES.flatMap((t, i) => [['to-string', ['get', `t${i}`]], i < TYPES.length - 1 ? ',' : '']), '|', ['slice', ['concat', ['get', 'pics'], ['get', 'more']], 0, PICS]]];
// The logos a group shows, as three digits each: the place of the organization in the list. Fixed width, so the map can cut the list short.
export const PICS = 9;
export const picsOf = (g, last) => g.filter(o => o.logo !== null && o.logo.includes('z') === last).slice(0, 3).map(o => String(orgs.indexOf(o)).padStart(3, '0')).join('');
// The blue pill behind the name of the open organization. It stretches to fit the text.
export function drawPill(ratio) {
  const c = document.createElement('canvas'); c.width = 28 * ratio; c.height = 24 * ratio;
  const x = c.getContext('2d'); x.scale(ratio, ratio); x.beginPath(); x.roundRect(0, 0, 28, 24, 8); x.fillStyle = PILL[0]; x.fill();
  const r = (...v) => v.map(n => n * ratio);
  return [x.getImageData(0, 0, c.width, c.height), { pixelRatio: ratio, stretchX: [r(9, 19)], stretchY: [r(9, 15)], content: r(8, 4, 20, 20) }];
}
// The organizations whose logos a tile shows, and the pictures themselves (null for one that did not load).
const pictures = new Map();
const onTile = id => { const [, , type, , rest = ''] = id.split('|'); return type === 'n' ? (rest.match(/\d{3}/g) || []).map(i => orgs[+i]) : [byId.get(rest)].filter(o => o && o.logo !== null); };
export function logosOf(id) {
  const all = onTile(id); if (!all.length) return null;
  return Promise.all(all.map(({ id }) => {
    if (!pictures.has(id)) { const i = new Image(); i.src = logoUrl(id); pictures.set(id, i.decode().then(() => i, () => null)); }
    return pictures.get(id);
  }));
}
export function drawTile(id, ratio, logos = []) {
  if (LOOK.draw) return drawLook(id, ratio, logos, id.split('|')[2] === 'n' ? onTile(id) : [], sizeOf);
  const [theme, focus, type, value, org] = id.split('|'), dark = theme === 'dark', single = type !== 'n';
  const counts = single ? [] : value.split(',').map(Number), n = single ? 1 : counts.reduce((a, b) => a + b, 0);
  const s = sizeOf(n) * (focus ? single ? 1.22 : 1.1 : 1), box = Math.ceil(s + 18), c = document.createElement('canvas');
  c.width = c.height = box * ratio;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.scale(ratio, ratio); x.translate(box / 2, box / 2);
  const slab = (w, r, fill, dy = 0) => { x.beginPath(); x.roundRect(-w / 2, -w / 2 + dy, w, w, r); x.fillStyle = fill; x.fill(); };
  const rim = dark ? '#0F1113' : '#fff', r = s * .29;
  x.shadowColor = dark ? 'rgb(0 0 0 / .5)' : 'rgb(11 18 32 / .22)'; x.shadowBlur = 5 * ratio; x.shadowOffsetY = 1.5 * ratio;
  if (focus) slab(s + 9, r + 4.5, '#2257FF');
  else if (!single) { slab(s - 9, r, dark ? '#39424A' : '#C9D2DA', -7); }
  slab(s + (single || focus ? 4 : 2), r + (single || focus ? 2 : 1), single || focus ? rim : dark ? '#4A545E' : '#D5DCE2');
  x.shadowColor = 'transparent';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (single) {
    const t = TYPES.find(t => t.id === type);
    slab(s, r, t.color); x.fillStyle = t.ink;
    const logo = logos[0];
    if (logo) {
      const k = byId.get(org).logo, edge = Math.max(2, s * .07), w = s - 2 * edge, m = k.includes('f') ? 0 : w * .1;
      slab(w, r - edge, k.includes('d') ? '#0B1220' : '#fff'); x.clip();
      x.imageSmoothingQuality = 'high'; x.drawImage(logo, m - w / 2, m - w / 2, w - 2 * m, w - 2 * m);
      return x.getImageData(0, 0, c.width, c.height);
    }
    x.font = `680 ${s * .43}px "${FONT}"`; x.fillText(value, 0, s * .03);
  } else {
    slab(s, r, dark ? '#1B2025' : '#fff');
    // Two by two: logos first, the count in the last cell. A pair has its count under both.
    const pad = s * .1, gap = s * .055, h = Math.max(4, s * .075), cell = (s - 2 * pad - gap) / 2, top = -s / 2 + pad * .85, step = cell - h * .35 + gap, tall = cell - h * .35;
    onTile(id).forEach((o, i) => {
      const cx = -s / 2 + pad + (i % 2) * (cell + gap) + (cell - tall) / 2, cy = top + (i >> 1) * step, k = o.logo;
      x.save(); x.beginPath(); x.roundRect(cx, cy, tall, tall, tall * .26); x.fillStyle = k.includes('d') ? '#0B1220' : dark || !logos[i] ? '#fff' : '#F3F6F9'; x.fill(); x.clip();
      const m = k.includes('f') ? 0 : tall * .08; x.imageSmoothingQuality = 'high';
      if (logos[i]) x.drawImage(logos[i], cx + m, cy + m, tall - 2 * m, tall - 2 * m);
      else { x.fillStyle = typeOf[o.type].color; x.fillRect(cx, cy, tall, tall); x.fillStyle = typeOf[o.type].ink; x.font = `680 ${tall * .45}px "${FONT}"`; x.fillText(o.mono, cx + tall / 2, cy + tall * .54); }
      x.restore();
    });
    const alone = onTile(id).length < 3;
    x.fillStyle = dark ? '#EDF1F4' : '#0B1220'; x.font = `700 ${cell * (n > 99 ? .58 : .72)}px "${FONT}"`; x.fillText(n, alone ? 0 : (cell + gap) / 2, top + step + tall * .54);
    const w = s - 2 * pad, used = counts.filter(Boolean).length, line = s / 2 - h - s * .055, span = w - (used - 1);
    let at = -w / 2; x.save(); x.beginPath(); x.roundRect(-w / 2, line, w, h, h / 2); x.clip();
    counts.forEach((k, i) => { if (!k) return; const l = span * k / n; x.fillStyle = TYPES[i].color; x.fillRect(at, line, l, h); at += l + 1; });
    x.restore();
  }
  return x.getImageData(0, 0, c.width, c.height);
}
