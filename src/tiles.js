import { INK, SKINNED } from './looks.js';
import { TYPES, byId, logoUrl, orgs, typeOf } from './data.js';
// The markers: a round window with a logo in a ring of its type colour for one organization (initials when there is no logo), and a printed
// plate for several: three of their logos, the count, and a bar split by type. Drawn on a canvas and handed to the map as images.
const FONT = SKINNED ? 'Inter Tight Variable' : 'Geist Variable', SERIF = SKINNED ? FONT : 'Plate Serif', NIGHT = SKINNED ? INK : '#141413', BLUE = SKINNED ? '#3140FB' : '#3A6BD0';
const PAPER = { light: { card: '#FAF9F5', line: '#87867F', soft: '#CCCBC8', ink: '#141413', cell: '#F0EEE6' }, dark: { card: '#262624', line: '#87867F', soft: '#4A4945', ink: '#FAF9F5', cell: '#fff' } };
if (SKINNED) PAPER.dark = { card: '#1C1D22', line: '#5A5E6B', soft: '#383B44', ink: '#fff', cell: '#fff' };
if (SKINNED) PAPER.light = { card: '#fff', line: '#C3C6CF', soft: '#E6E8EC', ink: INK, cell: '#F3F4F7' };
export const sizeOf = n => n === 1 ? 34 : n < 6 ? 50 : n < 20 ? 55 : 62;
export const tileId = (theme, focus = '') => ['case', ['==', ['get', 'n'], 1],
  ['concat', `${theme}|${focus}|`, ['get', 'type'], '|', ['get', 'mono'], '|', ['get', 'id']],
  ['concat', `${theme}|${focus}|n|`, ...TYPES.flatMap((t, i) => [['to-string', ['get', `t${i}`]], i < TYPES.length - 1 ? ',' : '']), '|', ['slice', ['concat', ['get', 'pics'], ['get', 'more']], 0, PICS]]];
// The logos a group shows, as three digits each: the place of the organization in the list. Fixed width, so the map can cut the list short.
export const PICS = 9;
export const picsOf = (g, last) => g.filter(o => o.logo !== null && o.logo.includes('z') === last).slice(0, 3).map(o => String(orgs.indexOf(o)).padStart(3, '0')).join('');
// The dark pill behind the name of the open organization. It stretches to fit the text.
export function drawPill(ratio) {
  const c = document.createElement('canvas'); c.width = 28 * ratio; c.height = 24 * ratio;
  const x = c.getContext('2d'); x.scale(ratio, ratio); x.beginPath(); x.roundRect(0, 0, 28, 24, 8); x.fillStyle = NIGHT; x.fill();
  const r = (...v) => v.map(n => n * ratio);
  return [x.getImageData(0, 0, c.width, c.height), { pixelRatio: ratio, stretchX: [r(9, 19)], stretchY: [r(9, 15)], content: r(8, 4, 20, 20) }];
}
// The organizations whose logos a tile shows, and the pictures themselves (null for one that did not load).
const pictures = new Map();
const onTile = id => { const [, , type, , rest = ''] = id.split('|'); return type === 'n' ? (rest.match(/\d{3}/g) || []).map(i => orgs[+i]) : [byId.get(rest)].filter(o => o && o.logo !== null); };
export function logosOf(id) {
  if (id[0] === 's') return null;
  const all = onTile(id); if (!all.length) return null;
  return Promise.all(all.map(({ id }) => {
    if (!pictures.has(id)) { const i = new Image(); i.src = logoUrl(id); pictures.set(id, i.decode().then(() => i, () => null)); }
    return pictures.get(id);
  }));
}
// From afar the trial looks keep the layer in view: a dot for one organization, a small count for a group.
export const dotSize = n => n === 1 ? 17 : n < 10 ? 24 : n < 60 ? 29 : 36;
function drawDot(id, ratio) {
  const [, , type, value] = id.split('|'), one = type !== 'n', n = one ? 1 : value.split(',').reduce((a, b) => a + +b, 0), s = dotSize(n), e = document.createElement('canvas'); e.width = e.height = (s + 12) * ratio;
  const x = e.getContext('2d'); x.scale(ratio, ratio); x.translate(s / 2 + 6, s / 2 + 6); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgb(18 19 20 / .28)'; x.shadowBlur = 5 * ratio; x.shadowOffsetY = ratio; x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, s / 2, 0, 7); x.fill(); x.shadowColor = 'transparent';
  if (one) { x.fillStyle = typeOf[type].color; x.beginPath(); x.arc(0, 0, s / 2 - 3, 0, 7); x.fill(); } else { x.fillStyle = INK; x.font = `600 ${n > 99 ? 14 : s * .46}px "${FONT}"`; x.fillText(n, 0, .8); }
  return x.getImageData(0, 0, e.width, e.height);
}
export function drawTile(id, ratio, logos) {
  if (id[0] === 's') return drawDot(id, ratio);
  const [theme, focus, type, value, org] = id.split('|'), c = PAPER[theme], single = type !== 'n', members = single ? [] : onTile(id);
  const counts = single ? [] : value.split(',').map(Number), n = single ? 1 : counts.reduce((a, b) => a + b, 0);
  const s = sizeOf(n) * (focus ? single ? 1.22 : 1.1 : 1), box = Math.ceil(s + 26), e = document.createElement('canvas');
  e.width = e.height = box * ratio;
  const x = e.getContext('2d', { willReadFrequently: true }), done = () => x.getImageData(0, 0, e.width, e.height);
  x.scale(ratio, ratio); x.translate(box / 2, box / 2); x.textAlign = 'center'; x.textBaseline = 'middle'; x.imageSmoothingQuality = 'high';
  const slab = (w, r, fill) => { x.beginPath(); x.roundRect(-w / 2, -w / 2, w, w, r); x.fillStyle = fill; x.fill(); };
  if (single) {
    const t = typeOf[type], disc = (w, fill) => slab(w, w / 2, fill), logo = logos?.[0];
    if (focus) disc(s + 9, BLUE);
    disc(s + 4, c.card); disc(s + 1, t.color);
    if (!logo) { x.fillStyle = t.ink; x.font = `600 ${s * .4}px "${FONT}"`; x.fillText(value, 0, s * .03); return done(); }
    const k = byId.get(org).logo, w = s - 6; disc(s - 3, c.card);
    // A square logo in a round window keeps its corners when it does not fill its tile.
    disc(w, k.includes('d') ? NIGHT : '#fff'); x.clip(); const m = k.includes('f') ? 0 : w * .17; x.drawImage(logo, m - w / 2, m - w / 2, w - 2 * m, w - 2 * m);
    return done();
  }
  const r = 9; if (focus) slab(s + 9, r + 4, BLUE);
  slab(s + 5, r + 2.5, c.line); slab(s + 3, r + 1.5, c.card); slab(s, r, c.soft); slab(s - 1.6, r - .8, c.card); // a double frame
  // Two by two: logos first, the count in the last cell. A pair has its count under both.
  const pad = s * .11, gap = s * .055, h = Math.max(4, s * .07), cell = (s - 2 * pad - gap) / 2, tall = cell - h * .4, top = -s / 2 + pad * .9, row = tall + gap;
  members.forEach((o, i) => {
    const cx = -s / 2 + pad + (i % 2) * (cell + gap) + (cell - tall) / 2, cy = top + (i >> 1) * row, t = typeOf[o.type], logo = logos?.[i], m = o.logo.includes('f') ? 0 : tall * .08;
    x.save(); x.beginPath(); x.roundRect(cx, cy, tall, tall, tall / 2); x.fillStyle = !logo ? t.color : o.logo.includes('d') ? NIGHT : c.cell; x.fill(); x.clip();
    if (logo) x.drawImage(logo, cx + m, cy + m, tall - 2 * m, tall - 2 * m);
    else { x.fillStyle = t.ink; x.font = `600 ${tall * .45}px "${FONT}"`; x.fillText(o.mono, cx + tall / 2, cy + tall * .54); }
    x.restore();
  });
  x.fillStyle = c.ink; x.font = `700 ${cell * (n > 99 ? .56 : .7)}px "${SERIF}"`; x.fillText(n, members.length < 3 ? 0 : (cell + gap) / 2, top + row + tall * .54);
  const w = s - 2 * pad, line = s / 2 - h - s * .06, span = w - (counts.filter(Boolean).length - 1);
  x.beginPath(); x.roundRect(-w / 2, line, w, h, h / 2); x.clip();
  let at = -w / 2; counts.forEach((k, i) => { if (!k) return; const l = span * k / n; x.fillStyle = TYPES[i].color; x.fillRect(at, line, l, h); at += l + 1; });
  return done();
}
// The water is engraved: short waves, repeated.
export function drawWaves(color, ratio) {
  const w = 56, h = 28, e = document.createElement('canvas'); e.width = w * ratio; e.height = h * ratio;
  const x = e.getContext('2d'); x.scale(ratio, ratio); x.strokeStyle = color; x.lineCap = 'round';
  const wave = (a, b, l) => { x.beginPath(); x.moveTo(a, b); for (let i = 0; i < l; i++) x.quadraticCurveTo(a + i * 8 + 4, b + (i % 2 ? 3 : -3), a + i * 8 + 8, b); x.stroke(); };
  wave(6, 7, 3); wave(33, 21, 2);
  return x.getImageData(0, 0, e.width, e.height);
}
