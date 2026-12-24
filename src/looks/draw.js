import { TYPES, byId, typeOf } from '../data.js';
import { LOOK } from './index.js';
// The tiles of the design versions. Same information as the live tiles: who is there, how many, and the mix of types.
const seed = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h >>> 0) % 1000) / 1000; };
const P = {
  plate: { light: { card: '#FAF9F5', line: '#87867F', soft: '#CCCBC8', ink: '#141413', cell: '#F0EEE6', focus: '#D97757' }, dark: { card: '#262624', line: '#87867F', soft: '#4A4945', ink: '#FAF9F5', cell: '#fff', focus: '#D97757' }, night: '#141413' },
  block: { light: { card: '#fff', line: '#C9C9C9', ink: '#171717', cell: '#F2F2F2', focus: '#171717' }, dark: { card: '#0A0A0A', line: '#454545', ink: '#EDEDED', cell: '#fff', focus: '#fff' }, night: '#0A0A0A' },
  sticker: { light: { card: '#fff', line: '#fff', ink: '#02093A', cell: '#F6F5F4', focus: '#0075DE' }, dark: { card: '#fff', line: '#fff', ink: '#02093A', cell: '#F6F5F4', focus: '#62AEF0' }, night: '#02093A' },
};
export function drawLook(id, ratio, logos, members, size) {
  const kind = LOOK.draw, [theme, focus, type, value, org] = id.split('|'), c = P[kind][theme], single = type !== 'n';
  const counts = single ? [] : value.split(',').map(Number), n = single ? 1 : counts.reduce((a, b) => a + b, 0);
  const s = size(n) * (focus ? single ? 1.22 : 1.1 : 1), box = Math.ceil(s + 26), e = document.createElement('canvas');
  e.width = e.height = box * ratio;
  const x = e.getContext('2d', { willReadFrequently: true });
  x.scale(ratio, ratio); x.translate(box / 2, box / 2); x.textAlign = 'center'; x.textBaseline = 'middle'; x.imageSmoothingQuality = 'high';
  const round = kind === 'plate' && single;
  const slab = (w, r, fill, dx = 0, dy = 0) => { x.beginPath(); x.roundRect(dx - w / 2, dy - w / 2, w, w, round ? w / 2 : Math.max(0, r)); x.fillStyle = fill; x.fill(); };
  const lift = on => { x.shadowColor = on ? 'rgb(2 9 58 / .24)' : 'transparent'; x.shadowBlur = 6 * ratio; x.shadowOffsetY = 2 * ratio; };
  const put = (o, img, cx, cy, w, r) => {
    const k = o.logo ?? '', t = typeOf[o.type]; x.save(); x.beginPath(); x.roundRect(cx, cy, w, w, r);
    x.fillStyle = !img ? t.color : k.includes('d') ? P[kind].night : c.cell; x.fill(); x.clip();
    const m = k.includes('f') ? 0 : w * .08;
    if (img) x.drawImage(img, cx + m, cy + m, w - 2 * m, w - 2 * m);
    else { x.fillStyle = t.ink; x.font = `600 ${w * .45}px "${LOOK.font}"`; x.fillText(o.mono, cx + w / 2, cy + w * .54); }
    x.restore();
  };
  // Stickers are put down by hand, so each one leans a little. The same sticker always leans the same way.
  const lean = kind === 'sticker' ? (seed(org || value + members.map(o => o.id)) - .5) * (single ? .26 : .14) : 0;
  if (single) {
    const t = typeOf[type], o = byId.get(org), r = kind === 'block' ? 6 : s * .3;
    x.rotate(lean);
    if (focus) slab(s + 9, r + 4.5, c.focus);
    if (kind === 'sticker') { lift(true); slab(s + 5, r + 2.5, '#fff'); lift(false); slab(s, r, t.color); }
    else if (kind === 'plate') { slab(s + 4, r, c.card); slab(s + 1, r, t.color); slab(s - 3, r, c.card); }
    else { slab(s + 4, r + 2, theme === 'dark' ? '#0A0A0A' : '#fff'); slab(s, r, t.color); }
    if (!logos?.[0]) { if (kind === 'plate') slab(s - 4, r, t.color); x.fillStyle = t.ink; x.font = `600 ${s * .4}px "${LOOK.font}"`; x.fillText(value, 0, s * .03); return x.getImageData(0, 0, e.width, e.height); }
    const k = o.logo, edge = kind === 'sticker' ? 2.5 : kind === 'plate' ? 3 : 2, w = s - 2 * edge;
    slab(w, r - edge, k.includes('d') ? P[kind].night : '#fff'); x.clip();
    // A square logo in a round window keeps its corners when it does not fill its tile.
    const m = k.includes('f') ? 0 : w * (round ? .17 : .1); x.drawImage(logos[0], m - w / 2, m - w / 2, w - 2 * m, w - 2 * m);
    return x.getImageData(0, 0, e.width, e.height);
  }
  const r = kind === 'block' ? 7 : kind === 'plate' ? 9 : s * .26, top = counts.map((k, i) => [k, i]).filter(k => k[0]).sort((a, b) => b[0] - a[0]);
  if (kind === 'sticker') { // Two sheets in the colours of the two largest types, then the white one.
    lift(true);
    x.save(); x.rotate(lean + .24); slab(s, r, TYPES[(top[1] ?? top[0])[1]].color); x.restore();
    x.save(); x.rotate(lean - .2); slab(s, r, TYPES[top[0][1]].color); x.restore();
    x.rotate(lean); if (focus) slab(s + 7, r + 3.5, c.focus); slab(s, r, c.card); lift(false);
  } else if (kind === 'plate') { // A printed plate: a double frame.
    if (focus) slab(s + 9, r + 4, c.focus);
    slab(s + 5, r + 2.5, c.line); slab(s + 3, r + 1.5, c.card); slab(s, r, c.soft); slab(s - 1.6, r - .8, c.card);
  } else { if (focus) slab(s + 8, r + 4, c.focus); slab(s + (focus ? 4 : 2), r + 1, focus ? c.card : c.line); slab(s, r, c.card); }
  const pad = s * .11, gap = s * .055, h = kind === 'block' ? 4 : Math.max(4, s * .07), cell = (s - 2 * pad - gap) / 2, tall = cell - h * .4, y = -s / 2 + pad * .9, row = tall + gap;
  members.forEach((o, i) => put(o, logos?.[i], -s / 2 + pad + (i % 2) * (cell + gap) + (cell - tall) / 2, y + (i >> 1) * row, tall, kind === 'block' ? 3 : kind === 'plate' ? tall / 2 : tall * .3));
  const alone = members.length < 3, face = kind === 'plate' ? 'Plate Serif' : kind === 'block' ? 'Geist Mono Variable' : LOOK.font;
  x.fillStyle = c.ink; x.font = `${kind === 'block' ? 600 : 700} ${cell * (n > 99 ? .56 : .7)}px "${face}"`;
  x.fillText(n, alone ? 0 : (cell + gap) / 2, y + row + tall * .54);
  // The mix of types: a bar along the foot of the tile.
  const flush = kind === 'block', w = flush ? s : s - 2 * pad, line = flush ? s / 2 - h : s / 2 - h - s * .06, used = top.length, step = kind === 'sticker' ? 0 : 1, span = w - (used - 1) * step;
  x.save(); x.beginPath(); flush ? x.roundRect(-s / 2, -s / 2, s, s, r) : x.roundRect(-w / 2, line, w, h, h / 2); x.clip();
  let at = -w / 2; counts.forEach((k, i) => { if (!k) return; const l = span * k / n; x.fillStyle = TYPES[i].color; x.fillRect(at, line, l, h); at += l + step; });
  x.restore();
  return x.getImageData(0, 0, e.width, e.height);
}
// Water in the field guide is engraved: short waves, repeated.
export function drawWaves(color, ratio) {
  const w = 56, h = 28, e = document.createElement('canvas'); e.width = w * ratio; e.height = h * ratio;
  const x = e.getContext('2d'); x.scale(ratio, ratio); x.strokeStyle = color; x.lineWidth = 1; x.lineCap = 'round';
  const wave = (a, b, l) => { x.beginPath(); x.moveTo(a, b); for (let i = 0; i < l; i++) x.quadraticCurveTo(a + i * 8 + 4, b + (i % 2 ? 3 : -3), a + i * 8 + 8, b); x.stroke(); };
  wave(6, 7, 3); wave(33, 21, 2);
  return x.getImageData(0, 0, e.width, e.height);
}
