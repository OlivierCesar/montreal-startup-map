import { GROUND, RAMPS } from './looks.js';
import { density, ISLES, MONTREAL, SHORE } from './veil.js';
import { lnglat, world } from './home.js';
import { TYPES } from './data.js';
// Seven clear sheets, one per type, over the map. The camera has no perspective, so a sheet is always a sheared rectangle and one drawImage draws it.
// Picking a sheet lays it flat exactly where the map is, then the map takes over.
const D = Math.PI / 180, NORTH = -56 * D, PITCH = .44, GAP = 58;
const turn = ([x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + y * s, y * c - x * s]; };
const mix = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function createStack(host, { map, free, onPick }) {
  const root = document.createElement('div'); root.id = 'stack'; const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  const labels = document.createElement('div'); labels.id = 'sheets'; labels.setAttribute('role', 'group'); labels.setAttribute('aria-label', 'Layers'); root.append(cv, labels); host.append(root);
  const x = cv.getContext('2d'), sheets = TYPES.map((t, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = t.label; b.style.setProperty('--c', RAMPS[t.id][1]); labels.append(b);
    const s = { t, i, b, n: 0, lift: 0, dim: 0, pic: document.createElement('canvas') };
    b.onclick = () => onPick(t.id); b.onpointerenter = b.onfocus = () => { hot = i; wake(); }; b.onpointerleave = b.onblur = () => { hot = -1; wake(); }; return s;
  });
  let box, hot = -1, yaw = -.42, spin = 0, drag = null, flat = 0, goal = 0, from = 0, began = 0, chosen = null, dim = new Set(), raf = 0, last = 0, born = performance.now(), over = false, key = '';
  const W = () => host.clientWidth, H = () => host.clientHeight;
  function draw(all, types, greater) {
    dim = types; const k = [greater, all.length, all[0]?.id, all.at(-1)?.id].join(); if (k === key) return wake(); key = k;
    const pts = (greater ? all.filter(o => o.place).map(o => [o.lng, o.lat]).concat(SHORE) : SHORE).map(p => turn(world(p), NORTH)), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, m = h * .13; box = { x: x0 - m, y: y0 - m, w: w + 2 * m, h: h + 2 * m };
    const pw = 1500, ph = Math.round(pw * box.h / box.w), to = p => { const q = turn(world(p), NORTH); return [(q[0] - box.x) / box.w * pw, (q[1] - box.y) / box.h * ph]; };
    const path = rings => { const p = new Path2D(); for (const r of rings) { r.forEach((c, i) => p[i ? 'lineTo' : 'moveTo'](...to(c))); p.closePath(); } return p; }, land = path(greater ? ISLES : MONTREAL);
    for (const s of sheets) {
      const list = all.filter(o => o.type === s.t.id), r = RAMPS[s.t.id], g = s.pic.getContext('2d'); s.n = list.length; s.b.lastChild.textContent = s.n; s.b.disabled = !s.n;
      s.pic.width = pw; s.pic.height = ph; g.globalAlpha = .3; g.fillStyle = r[0]; g.fillRect(0, 0, pw, ph); g.globalAlpha = .62; g.fill(land);
      g.save(); if (!greater) g.clip(land); g.globalAlpha = .92;
      for (const f of density(list, s.t.id, greater)) { g.fillStyle = f.properties.c; g.fill(path([f.geometry.coordinates[0]])); } g.restore();
      g.globalAlpha = .75; g.strokeStyle = r[1]; g.lineWidth = 3; g.strokeRect(1.5, 1.5, pw - 3, ph - 3);
    }
    wake();
  }
  // Where a sheet sits: its middle, and the vectors along its width and its height.
  function pose(s, now, size) {
    const f = room(), intro = still.matches ? 1 : ease(clamp((now - born) / 1100)), twist = (.055 + clamp(spin * 2.2, -.16, .16)) * intro, a = yaw + (still.matches ? 0 : Math.sin(now / 3800) * .05) + (s.i - 3) * twist, c = Math.cos(a), n = Math.sin(a);
    const mid = [(f.left + f.right) / 2, (f.top + f.bottom) / 2 - (s.i - 3) * size.gap * intro - s.lift * 12];
    return { c: mid, u: [c * size.w, n * size.w * PITCH], v: [-n * size.h, c * size.h * PITCH] };
  }
  // As large as fits the room that is left, at any turn.
  const tag = () => W() < 760 ? 118 : 250, room = () => { const f = free(); return { ...f, right: f.right - tag() }; };
  function sizes() {
    const f = room(), r = box.h / box.w, gap = Math.min(GAP, (f.bottom - f.top) * .098), tall0 = f.bottom - f.top - gap * 6; let w = Math.min((f.right - f.left) * .92, 900);
    const tall = a => (Math.abs(Math.sin(a)) + r * Math.abs(Math.cos(a))) * PITCH; w = Math.min(w, tall0 / tall(.62)); return { w, h: w * r, gap };
  }
  function lying() {
    const p = q => map.project(lnglat(turn(q, -NORTH))), a = p([box.x, box.y]), b = p([box.x + box.w, box.y]), c = p([box.x, box.y + box.h]);
    return { c: [(b.x + c.x) / 2, (b.y + c.y) / 2], u: [b.x - a.x, b.y - a.y], v: [c.x - a.x, c.y - a.y] };
  }
  const blend = (a, b, t) => ({ c: [mix(a.c[0], b.c[0], t), mix(a.c[1], b.c[1], t)], u: [mix(a.u[0], b.u[0], t), mix(a.u[1], b.u[1], t)], v: [mix(a.v[0], b.v[0], t), mix(a.v[1], b.v[1], t)] });
  let shown = [];
  function frame(now) {
    raf = 0; if (!box) return; const dt = Math.min(50, now - last || 16); last = now;
    const p = clamp((now - began) / (still.matches ? 1 : 950)); flat = mix(from, goal, p); const e = ease(flat), size = sizes(), low = 1 - e, ratio = Math.min(2, devicePixelRatio || 1), w = W(), h = H();
    if (cv.width !== Math.round(w * ratio) || cv.height !== Math.round(h * ratio)) { cv.width = Math.round(w * ratio); cv.height = Math.round(h * ratio); }
    if (!drag) { yaw += spin * dt * .06; spin *= Math.exp(-dt / 260); yaw += (Math.round((yaw + .42) / Math.PI) * Math.PI - .42 - yaw) * (Math.abs(spin) < .01 ? 1 - Math.exp(-dt / 700) : 0); }
    x.setTransform(ratio, 0, 0, ratio, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = GROUND; x.fillRect(0, 0, w, h);
    const f = room(), floor = (f.top + f.bottom) / 2 + 3.4 * size.gap;
    x.save(); x.translate((f.left + f.right) / 2 - size.w * .16, floor + 18); x.scale(1, .26); const g = x.createRadialGradient(0, 0, 0, 0, 0, size.w * .56); g.addColorStop(0, `rgb(90 98 116 / ${.26 * low})`); g.addColorStop(1, 'rgb(90 98 116 / 0)'); x.fillStyle = g; x.fillRect(-w, -w, 2 * w, 2 * w); x.restore();
    x.globalCompositeOperation = 'multiply'; const down = lying(); shown = [];
    for (const s of sheets) {
      const off = dim.size && !dim.has(s.t.id) || !s.n, k = 1 - Math.exp(-dt / 90); s.lift += ((hot === s.i && !goal ? 1 : 0) - s.lift) * k; s.dim += ((off ? .85 : hot >= 0 && hot !== s.i && !goal ? .62 : 0) - s.dim) * k;
      const up = pose(s, now, size), mine = !chosen || chosen === s.t.id, q = mine ? blend(up, down, e) : up; if (!mine) q.c[1] += (s.i < sheets.findIndex(o => o.t.id === chosen) ? 1 : -1) * e * h * .5;
      x.globalAlpha = (1 - s.dim) * (mine ? 1 : clamp(1 - e * 1.6)); s.q = up; if (x.globalAlpha < .01) continue;
      x.save(); x.transform(q.u[0] / s.pic.width, q.u[1] / s.pic.width, q.v[0] / s.pic.height, q.v[1] / s.pic.height, q.c[0] - (q.u[0] + q.v[0]) / 2, q.c[1] - (q.u[1] + q.v[1]) / 2); x.drawImage(s.pic, 0, 0); x.restore();
    }
    // The names stand on the right, each tied to the corner of its sheet.
    x.globalCompositeOperation = 'source-over'; const right = Math.min(free().right - (w < 760 ? 106 : 150), (f.left + f.right) / 2 + size.w * .5 + (w < 760 ? 24 : 130));
    for (const s of sheets) {
      const q = s.q, corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [q.c[0] + (a * q.u[0] + b * q.v[0]) / 2, q.c[1] + (a * q.u[1] + b * q.v[1]) / 2]), c = corners.reduce((m, o) => o[0] > m[0] ? o : m), y = (f.top + f.bottom) / 2 - (s.i - 3) * Math.max(size.gap, 30);
      s.b.style.transform = `translate(${right}px, ${y - 16}px)`; s.b.style.opacity = low ** 3 * (s.dim > .7 ? .35 : 1); s.b.classList.toggle('hot', hot === s.i);
      if (low < .02) continue; x.globalAlpha = low ** 3 * (s.dim > .7 ? .2 : 1); x.strokeStyle = RAMPS[s.t.id][1]; x.lineWidth = 1; x.beginPath(); x.moveTo(c[0], c[1]); x.lineTo(Math.max(c[0] + 4, right - (w < 760 ? 14 : 34)), y); x.lineTo(right - 6, y); x.stroke(); x.fillStyle = RAMPS[s.t.id][1]; x.beginPath(); x.arc(c[0], c[1], 2.5, 0, 7); x.fill();
    }
    const gone = goal === 1 && p === 1; root.classList.toggle('gone', gone); labels.inert = goal === 1;
    if (!gone && !(still.matches && p === 1 && !drag && sheets.every(s => Math.abs(s.lift - (hot === s.i ? 1 : 0)) < .01))) wake();
  }
  const wake = () => { raf ||= requestAnimationFrame(frame); };
  const inside = (e, s) => { const q = s.q, dx = e.offsetX - q.c[0], dy = e.offsetY - q.c[1], d = q.u[0] * q.v[1] - q.u[1] * q.v[0]; return Math.abs((dx * q.v[1] - dy * q.v[0]) / d) < .5 && Math.abs((dy * q.u[0] - dx * q.u[1]) / d) < .5; };
  const at = e => sheets.findLastIndex(s => s.n && s.q && inside(e, s));
  cv.addEventListener('pointerdown', e => { if (!e.isPrimary || goal) return; drag = { x: e.clientX, t: e.timeStamp, moved: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (drag) { const d = e.clientX - drag.x; drag.moved += Math.abs(d); drag.x = e.clientX; yaw -= d * .0045; spin = mix(spin, clamp(-d / Math.max(8, e.timeStamp - drag.t) * .07, -.09, .09), .4); drag.t = e.timeStamp; if (drag.moved > 5) { hot = -1; cv.style.cursor = 'grabbing'; } }
    else if (e.pointerType === 'mouse') { hot = at(e); cv.style.cursor = hot < 0 ? 'grab' : 'pointer'; } wake();
  });
  const up = e => { const d = drag; drag = null; cv.style.cursor = ''; if (d && d.moved <= 5 && e.type === 'pointerup') { const i = at(e); if (i >= 0) onPick(sheets[i].t.id); } wake(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { hot = -1; wake(); }); addEventListener('resize', () => wake());
  return {
    draw, get open() { return goal === 1; },
    // One sheet, or all of them, down onto the map; or back up into the stack.
    lay(id) { if (goal && id === chosen) return; if (!goal) chosen = id; else { chosen = id; return; } from = flat; goal = 1; began = performance.now(); hot = -1; wake(); },
    lift() { if (!goal) return; from = flat; goal = 0; began = performance.now(); root.classList.remove('gone'); wake(); },
  };
}
