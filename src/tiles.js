import { TYPES, byId, logoUrl } from './data.js';
// The markers: a rounded tile with a logo in a rim of its type colour for one organization (initials when there is no logo), a stacked tile with a count and a
// colour split for several. Drawn on a canvas and handed to the map as images.
const FONT = 'Archivo Variable';
export const sizeOf = n => n === 1 ? 34 : n < 6 ? 34 : n < 20 ? 40 : 47;
export const tileId = (theme, focus = '') => ['case', ['==', ['get', 'n'], 1],
  ['concat', `${theme}|${focus}|`, ['get', 'type'], '|', ['get', 'mono'], '|', ['get', 'id']],
  ['concat', `${theme}|${focus}|n|`, ...TYPES.flatMap((t, i) => [['to-string', ['get', `t${i}`]], i < TYPES.length - 1 ? ',' : ''])]];
// The blue pill behind the name of the open organization. It stretches to fit the text.
export function drawPill(ratio) {
  const c = document.createElement('canvas'); c.width = 28 * ratio; c.height = 24 * ratio;
  const x = c.getContext('2d'); x.scale(ratio, ratio); x.beginPath(); x.roundRect(0, 0, 28, 24, 8); x.fillStyle = '#1F4FFF'; x.fill();
  const r = (...v) => v.map(n => n * ratio);
  return [x.getImageData(0, 0, c.width, c.height), { pixelRatio: ratio, stretchX: [r(9, 19)], stretchY: [r(9, 15)], content: r(8, 4, 20, 20) }];
}
// The logo of a tile, when it stands for one organization that has one.
const pictures = new Map();
export function logoOf(id) {
  const [, , type, , org] = id.split('|'); if (type === 'n' || (byId.get(org)?.logo ?? null) === null) return null;
  if (!pictures.has(org)) { const i = new Image(); i.src = logoUrl(org); pictures.set(org, i.decode().then(() => i, () => null)); }
  return pictures.get(org);
}
export function drawTile(id, ratio, logo) {
  const [theme, focus, type, value, org] = id.split('|'), dark = theme === 'dark', single = type !== 'n';
  const counts = single ? [] : value.split(',').map(Number), n = single ? 1 : counts.reduce((a, b) => a + b, 0);
  const s = sizeOf(n) * (focus ? 1.22 : 1), box = Math.ceil(s + 18), c = document.createElement('canvas');
  c.width = c.height = box * ratio;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.scale(ratio, ratio); x.translate(box / 2, box / 2);
  const slab = (w, r, fill, dy = 0) => { x.beginPath(); x.roundRect(-w / 2, -w / 2 + dy, w, w, r); x.fillStyle = fill; x.fill(); };
  const rim = dark ? '#0F1113' : '#fff', r = s * .29;
  x.shadowColor = dark ? 'rgb(0 0 0 / .5)' : 'rgb(11 18 32 / .22)'; x.shadowBlur = 5 * ratio; x.shadowOffsetY = 1.5 * ratio;
  if (focus) slab(s + 9, r + 4.5, '#2257FF');
  else if (!single) { slab(s - 7, r, dark ? '#39424A' : '#C9D2DA', -6); }
  slab(s + (single || focus ? 4 : 2), r + (single || focus ? 2 : 1), single || focus ? rim : dark ? '#4A545E' : '#D5DCE2');
  x.shadowColor = 'transparent';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (single) {
    const t = TYPES.find(t => t.id === type);
    slab(s, r, t.color); x.fillStyle = t.ink;
    if (logo) {
      const k = byId.get(org).logo, edge = Math.max(2, s * .07), w = s - 2 * edge, m = k.includes('f') ? 0 : w * .1;
      slab(w, r - edge, k.includes('d') ? '#0B1220' : '#fff'); x.clip();
      x.imageSmoothingQuality = 'high'; x.drawImage(logo, m - w / 2, m - w / 2, w - 2 * m, w - 2 * m);
      return x.getImageData(0, 0, c.width, c.height);
    }
    x.font = `680 ${s * .43}px "${FONT}"`; x.fillText(value, 0, s * .03);
  } else {
    slab(s, r, dark ? '#1B2025' : '#fff');
    x.fillStyle = dark ? '#EDF1F4' : '#0B1220'; x.font = `660 ${s * .4}px "${FONT}"`; x.fillText(n, 0, -s * .07);
    const w = s * .64, h = Math.max(4.5, s * .125), used = counts.filter(Boolean).length, gap = 1, span = w - gap * (used - 1);
    let at = -w / 2; x.save(); x.beginPath(); x.roundRect(-w / 2, s * .24, w, h, h / 2); x.clip();
    counts.forEach((k, i) => { if (!k) return; const l = span * k / n; x.fillStyle = TYPES[i].color; x.fillRect(at, s * .24, l, h); at += l + gap; });
    x.restore();
  }
  return x.getImageData(0, 0, c.width, c.height);
}
