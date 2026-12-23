'use strict';
// The 17 wallpaper groups: one asymmetric motif repeated by each group's operations and lattice.
// Operations are the International Tables general positions in lattice coordinates:
//   x' = a x + b y + tx,  y' = c x + d y + ty   stored as [a, b, c, d, tx, ty].
// Hexagonal groups use the 120 degree basis those tables assume.

const shifted = (ops, dx, dy) => ops.map((o) => [o[0], o[1], o[2], o[3], o[4] + dx, o[5] + dy]);
const I = [1, 0, 0, 1, 0, 0];
const P1 = [I], P2 = [I, [-1, 0, 0, -1, 0, 0]], PM = [I, [-1, 0, 0, 1, 0, 0]], PG = [I, [-1, 0, 0, 1, 0, 0.5]];
const CM = PM.concat(shifted(PM, 0.5, 0.5));
const PMM = [I, [-1, 0, 0, -1, 0, 0], [-1, 0, 0, 1, 0, 0], [1, 0, 0, -1, 0, 0]];
const PMG = [I, [-1, 0, 0, -1, 0, 0], [-1, 0, 0, 1, 0.5, 0], [1, 0, 0, -1, 0.5, 0]];
const PGG = [I, [-1, 0, 0, -1, 0, 0], [-1, 0, 0, 1, 0.5, 0.5], [1, 0, 0, -1, 0.5, 0.5]];
const CMM = PMM.concat(shifted(PMM, 0.5, 0.5));
const P4 = [I, [-1, 0, 0, -1, 0, 0], [0, -1, 1, 0, 0, 0], [0, 1, -1, 0, 0, 0]];
const P4M = P4.concat([[-1, 0, 0, 1, 0, 0], [1, 0, 0, -1, 0, 0], [0, 1, 1, 0, 0, 0], [0, -1, -1, 0, 0, 0]]);
const P4G = [I, [-1, 0, 0, -1, 0, 0], [0, -1, 1, 0, 0.5, 0.5], [0, 1, -1, 0, 0.5, 0.5],
  [-1, 0, 0, 1, 0.5, 0.5], [1, 0, 0, -1, 0.5, 0.5], [0, 1, 1, 0, 0, 0], [0, -1, -1, 0, 0, 0]];
const P3 = [I, [0, -1, 1, -1, 0, 0], [-1, 1, -1, 0, 0, 0]];
const P3M1_MIRRORS = [[0, -1, -1, 0, 0, 0], [-1, 1, 0, 1, 0, 0], [1, 0, 1, -1, 0, 0]];
const P31M_MIRRORS = [[0, 1, 1, 0, 0, 0], [1, -1, 0, -1, 0, 0], [-1, 0, -1, 1, 0, 0]];
const P6 = P3.concat([[-1, 0, 0, -1, 0, 0], [0, 1, -1, 1, 0, 0], [1, -1, 1, 0, 0, 0]]);

const GROUPS = {
  p1: { lattice: 'oblique', orbifold: 'o', point: '1', ops: P1 },
  p2: { lattice: 'oblique', orbifold: '2222', point: '2', ops: P2 },
  pm: { lattice: 'rectangular', orbifold: '**', point: 'm', ops: PM },
  pg: { lattice: 'rectangular', orbifold: 'xx', point: 'm', ops: PG },
  cm: { lattice: 'centred rectangular', orbifold: '*x', point: 'm', ops: CM },
  pmm: { lattice: 'rectangular', orbifold: '*2222', point: '2mm', ops: PMM },
  pmg: { lattice: 'rectangular', orbifold: '22*', point: '2mm', ops: PMG },
  pgg: { lattice: 'rectangular', orbifold: '22x', point: '2mm', ops: PGG },
  cmm: { lattice: 'centred rectangular', orbifold: '2*22', point: '2mm', ops: CMM },
  p4: { lattice: 'square', orbifold: '442', point: '4', ops: P4 },
  p4m: { lattice: 'square', orbifold: '*442', point: '4mm', ops: P4M },
  p4g: { lattice: 'square', orbifold: '4*2', point: '4mm', ops: P4G },
  p3: { lattice: 'hexagonal', orbifold: '333', point: '3', ops: P3 },
  p3m1: { lattice: 'hexagonal', orbifold: '*333', point: '3m', ops: P3.concat(P3M1_MIRRORS) },
  p31m: { lattice: 'hexagonal', orbifold: '3*3', point: '3m', ops: P3.concat(P31M_MIRRORS) },
  p6: { lattice: 'hexagonal', orbifold: '632', point: '6', ops: P6 },
  p6m: { lattice: 'hexagonal', orbifold: '*632', point: '6mm', ops: P6.concat(P3M1_MIRRORS, P31M_MIRRORS) },
};
const GROUP_NAMES = Object.keys(GROUPS);
const LATTICE_KIND = { oblique: 'oblique', rectangular: 'rect', 'centred rectangular': 'rect', square: 'fixed', hexagonal: 'fixed' };

// ---------- lattice and operations in Cartesian coordinates ----------
function latticeVectors(group, params) {
  switch (GROUPS[group].lattice) {
    case 'oblique': { const t = params.angle * Math.PI / 180; return { a: [1, 0], b: [params.ratio * Math.cos(t), params.ratio * Math.sin(t)] }; }
    case 'rectangular': case 'centred rectangular': return { a: [1, 0], b: [0, params.ratio] };
    case 'square': return { a: [1, 0], b: [0, 1] };
    default: return { a: [1, 0], b: [-0.5, Math.sqrt(3) / 2] };           // 120 degrees
  }
}
// The operation as a Cartesian affine map p -> M p + tau, with M = L A L^-1, tau = L t, L = [a b].
function cartesianOp(op, lat) {
  const L = [[lat.a[0], lat.b[0]], [lat.a[1], lat.b[1]]], det = L[0][0] * L[1][1] - L[0][1] * L[1][0];
  const Li = [[L[1][1] / det, -L[0][1] / det], [-L[1][0] / det, L[0][0] / det]];
  const A = [[op[0], op[1]], [op[2], op[3]]];
  const mul = (X, Y) => [[X[0][0] * Y[0][0] + X[0][1] * Y[1][0], X[0][0] * Y[0][1] + X[0][1] * Y[1][1]], [X[1][0] * Y[0][0] + X[1][1] * Y[1][0], X[1][0] * Y[0][1] + X[1][1] * Y[1][1]]];
  return { M: mul(mul(L, A), Li), t: [L[0][0] * op[4] + L[0][1] * op[5], L[1][0] * op[4] + L[1][1] * op[5]] };
}
const latToWorld = (lat, x, y) => [lat.a[0] * x + lat.b[0] * y, lat.a[1] * x + lat.b[1] * y];

// ---------- the motif: a comma and a dot, no symmetry of its own ----------
function circlePoints(cx, cy, r, n) { return Array.from({ length: n }, (_, k) => [cx + r * Math.cos(2 * Math.PI * k / n), cy + r * Math.sin(2 * Math.PI * k / n)]); }
function convexHull(points) {
  const pts = points.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list) => { const h = []; for (const p of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return build(pts).concat(build(pts.slice().reverse()));
}
const MOTIF_PARTS = [convexHull(circlePoints(0, 0, 0.06, 28).concat(circlePoints(0.11, 0.085, 0.022, 18))), circlePoints(-0.085, -0.065, 0.03, 18)];

// ---------- drawing a pattern ----------
function drawPattern(ctx, width, height, group, lat, p0, view) {
  const { scale, ox, oy, size, byOp, showCell, showElements } = view;
  const px = (x, y) => [ox + scale * x, oy - scale * y];
  const wmin = [-ox / scale, -(height - oy) / scale], wmax = [(width - ox) / scale, oy / scale];
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
  const ops = GROUPS[group].ops, p0w = latToWorld(lat, p0[0], p0[1]);
  ops.forEach((op, k) => {
    const { M, t } = cartesianOp(op, lat);
    const cx = M[0][0] * p0w[0] + M[0][1] * p0w[1] + t[0], cy = M[1][0] * p0w[0] + M[1][1] * p0w[1] + t[1];
    ctx.fillStyle = byOp ? `hsl(${Math.round(360 * k / ops.length)}, 60%, 46%)` : '#35568a';
    for (let i = -13; i <= 13; i++) for (let j = -13; j <= 13; j++) {
      const s = latToWorld(lat, i, j), x = cx + s[0], y = cy + s[1];
      if (x < wmin[0] - 0.4 || x > wmax[0] + 0.4 || y < wmin[1] - 0.4 || y > wmax[1] + 0.4) continue;
      ctx.beginPath();
      for (const part of MOTIF_PARTS) {
        part.forEach((q, n) => {
          const lx = p0w[0] + size * q[0], ly = p0w[1] + size * q[1];
          const w = px(M[0][0] * lx + M[0][1] * ly + t[0] + s[0], M[1][0] * lx + M[1][1] * ly + t[1] + s[1]);
          n ? ctx.lineTo(w[0], w[1]) : ctx.moveTo(w[0], w[1]);
        });
        ctx.closePath();
      }
      ctx.fill();
    }
  });
  if (showCell) {
    ctx.strokeStyle = 'rgba(27,39,64,0.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.beginPath();
    [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].forEach((c, n) => { const w = latToWorld(lat, c[0], c[1]), q = px(w[0], w[1]); n ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (showElements) drawElements(ctx, group, lat, px, scale, wmin, wmax);
}

// ---------- symmetry elements, found from the operations ----------
function symmetryElements(group, lat, range = 17) {
  const rotations = new Map(), axes = new Map();
  for (const op of GROUPS[group].ops) {
    const { M, t } = cartesianOp(op, lat), det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
    for (let i = -range; i <= range; i++) for (let j = -range; j <= range; j++) {
      const s = latToWorld(lat, i, j), tx = t[0] + s[0], ty = t[1] + s[1];
      if (det > 0) {
        const theta = Math.abs(Math.atan2(M[1][0], M[0][0]));
        if (theta < 1e-6) continue;                                            // a translation
        const order = Math.round(2 * Math.PI / theta);
        const a = 1 - M[0][0], b = -M[0][1], c = -M[1][0], d = 1 - M[1][1], dt = a * d - b * c;
        const x = (d * tx - b * ty) / dt, y = (-c * tx + a * ty) / dt;
        const key = Math.round(x * 1e4) + ',' + Math.round(y * 1e4);
        if (!rotations.has(key) || rotations.get(key).order < order) rotations.set(key, { x, y, order });
      } else {
        let dx = Math.sqrt(Math.max(0, (1 + M[0][0]) / 2)), dy = Math.sign(M[1][0] || 1) * Math.sqrt(Math.max(0, (1 - M[0][0]) / 2));   // axis direction of the reflection
        if (dy < -1e-9 || (Math.abs(dy) < 1e-9 && dx < 0)) { dx = -dx; dy = -dy; }
        const nx = -dy, ny = dx, along = tx * dx + ty * dy, h = (tx * nx + ty * ny) / 2;
        const key = Math.round(Math.atan2(dy, dx) * 1e4) + ':' + Math.round(h * 1e4);
        const entry = axes.get(key) || { dx, dy, nx, ny, h, mirror: false };
        if (Math.abs(along) < 1e-6) entry.mirror = true;
        axes.set(key, entry);
      }
    }
  }
  return { rotations: [...rotations.values()], axes: [...axes.values()] };
}
const elementCache = new Map();
function elementsFor(group, lat) {
  const key = group + JSON.stringify(lat);
  if (!elementCache.has(key)) elementCache.set(key, symmetryElements(group, lat));
  return elementCache.get(key);
}
function drawElements(ctx, group, lat, px, scale, wmin, wmax) {
  const { rotations, axes } = elementsFor(group, lat);
  for (const ax of axes) {
    const cx = ax.nx * ax.h, cy = ax.ny * ax.h, a = px(cx - 30 * ax.dx, cy - 30 * ax.dy), b = px(cx + 30 * ax.dx, cy + 30 * ax.dy);
    ctx.strokeStyle = ax.mirror ? '#c0262d' : '#2a8a5a'; ctx.lineWidth = ax.mirror ? 2 : 1.6; ctx.setLineDash(ax.mirror ? [] : [7, 5]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
  }
  const r = Math.max(4, Math.min(9, scale * 0.045));
  for (const c of rotations) {
    if (c.x < wmin[0] - 0.1 || c.x > wmax[0] + 0.1 || c.y < wmin[1] - 0.1 || c.y > wmax[1] + 0.1) continue;
    const [x, y] = px(c.x, c.y);
    ctx.fillStyle = '#1b2740'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.beginPath();
    if (c.order === 2) ctx.ellipse(x, y, r * 1.1, r * 0.6, Math.PI / 4, 0, 2 * Math.PI);
    else for (let k = 0; k < c.order; k++) { const ang = 2 * Math.PI * k / c.order + (c.order === 4 ? Math.PI / 4 : Math.PI / 2); k ? ctx.lineTo(x + r * 1.15 * Math.cos(ang), y - r * 1.15 * Math.sin(ang)) : ctx.moveTo(x + r * 1.15 * Math.cos(ang), y - r * 1.15 * Math.sin(ang)); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
function elementSummary(group, lat) {
  const { rotations, axes } = elementsFor(group, lat);
  const orders = [...new Set(rotations.map((c) => c.order))].sort((a, b) => b - a);
  return { orders, mirrors: axes.some((a) => a.mirror), glides: axes.some((a) => !a.mirror) };
}

// ---------- a generic starting position for the motif ----------
function bestPosition(group, lat) {
  const ops = GROUPS[group].ops.map((op) => ({ op, c: cartesianOp(op, lat) })), start = ops.length, steps = 36;
  let best = [0.2, 0.2], bestD = -1;
  for (let ix = 0; ix < steps; ix++) for (let iy = 0; iy < steps; iy++) {
    const p = [ix / steps, iy / steps], pw = latToWorld(lat, p[0], p[1]);
    let minD = Infinity;
    ops.forEach(({ c }, k) => {
      const x = c.M[0][0] * pw[0] + c.M[0][1] * pw[1] + c.t[0], y = c.M[1][0] * pw[0] + c.M[1][1] * pw[1] + c.t[1];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        if (k === 0 && i === 0 && j === 0) continue;
        const s = latToWorld(lat, i, j);
        minD = Math.min(minD, Math.hypot(x + s[0] - pw[0], y + s[1] - pw[1]));
      }
    });
    // among equally generic points prefer one near the middle of the cell, away from the cell edges
    const toMiddle = Math.hypot(p[0] - 0.3, p[1] - 0.3), bestToMiddle = Math.hypot(best[0] - 0.3, best[1] - 0.3);
    if (minD > bestD + 1e-9 || (Math.abs(minD - bestD) <= 1e-9 && toMiddle < bestToMiddle)) { bestD = minD; best = p; }
  }
  return best;
}

// ---------- page ----------
const state = { group: 'p4m', angle: 75, ratio: 0.8, size: 1, byOp: false, showCell: true, showElements: true, p0: null };
const main = document.getElementById('pattern'), mctx = main.getContext('2d');
const el = (id) => document.getElementById(id);
const params = () => ({ angle: state.angle, ratio: state.ratio });
const currentLattice = () => latticeVectors(state.group, params());

function redrawMain() {
  const lat = currentLattice();
  drawPattern(mctx, main.width, main.height, state.group, lat, state.p0, { scale: 108, ox: 90, oy: main.height - 90, size: state.size, byOp: state.byOp, showCell: state.showCell, showElements: state.showElements });
  updateInfo(lat);
}
function updateInfo(lat) {
  const g = GROUPS[state.group], s = elementSummary(state.group, lat);
  const rows = [
    ['group', `<b>${state.group}</b> &nbsp; orbifold ${g.orbifold}`],
    ['lattice', g.lattice],
    ['point group', g.point],
    ['copies of the motif per cell', g.ops.length + (g.lattice === 'centred rectangular' ? ' (counting the centring)' : '')],
    ['rotation centres', s.orders.length ? s.orders.map((o) => o + '-fold').join(', ') : 'none'],
    ['mirror lines', s.mirrors ? 'yes (solid red)' : 'none'],
    ['glide lines', s.glides ? 'yes (dashed green)' : 'none'],
  ];
  el('info').innerHTML = rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  const kind = LATTICE_KIND[g.lattice];
  el('angleBox').style.display = kind === 'oblique' ? '' : 'none';
  el('ratioBox').style.display = kind === 'oblique' || kind === 'rect' ? '' : 'none';
  el('angleText').textContent = state.angle; el('ratioText').textContent = state.ratio.toFixed(2); el('sizeText').textContent = state.size.toFixed(2);
  document.querySelectorAll('.thumb').forEach((t) => t.classList.toggle('chosen', t.dataset.group === state.group));
}
function choose(group) {
  state.group = group; el('group').value = group;
  state.p0 = bestPosition(group, currentLattice());
  redrawMain();
}

// thumbnails of all 17 groups
function buildGallery() {
  const box = el('gallery');
  for (const name of GROUP_NAMES) {
    const fig = document.createElement('figure'); fig.className = 'thumb'; fig.dataset.group = name; fig.style.margin = '0'; fig.style.cursor = 'pointer';
    const c = document.createElement('canvas'); c.width = c.height = 132; c.style.width = '132px';
    const lat = latticeVectors(name, { angle: 75, ratio: 0.8 });
    drawPattern(c.getContext('2d'), 132, 132, name, lat, bestPosition(name, lat), { scale: 34, ox: 8, oy: 124, size: 1.1, byOp: false, showCell: false, showElements: false });
    const cap = document.createElement('figcaption'); cap.textContent = `${name}  ${GROUPS[name].orbifold}`;
    fig.append(c, cap); fig.addEventListener('click', () => choose(name)); box.appendChild(fig);
  }
}

// ---------- interaction ----------
function pointerToLattice(ev) {
  const r = main.getBoundingClientRect(), k = main.width / r.width, lat = currentLattice();
  const wx = ((ev.clientX - r.left) * k - 90) / 108, wy = -((ev.clientY - r.top) * k - (main.height - 90)) / 108;
  const det = lat.a[0] * lat.b[1] - lat.b[0] * lat.a[1];
  const x = (wx * lat.b[1] - wy * lat.b[0]) / det, y = (-wx * lat.a[1] + wy * lat.a[0]) / det;
  return [x - Math.floor(x), y - Math.floor(y)];
}
let dragging = false;
main.addEventListener('pointerdown', (e) => { dragging = true; main.setPointerCapture(e.pointerId); state.p0 = pointerToLattice(e); redrawMain(); });
main.addEventListener('pointermove', (e) => { if (dragging) { state.p0 = pointerToLattice(e); redrawMain(); } });
window.addEventListener('pointerup', () => { dragging = false; });
el('group').addEventListener('change', (e) => choose(e.target.value));
el('angle').addEventListener('input', (e) => { state.angle = parseInt(e.target.value, 10); redrawMain(); });
el('ratio').addEventListener('input', (e) => { state.ratio = parseFloat(e.target.value); redrawMain(); });
el('size').addEventListener('input', (e) => { state.size = parseFloat(e.target.value); redrawMain(); });
el('byOp').addEventListener('change', (e) => { state.byOp = e.target.checked; redrawMain(); });
el('showCell').addEventListener('change', (e) => { state.showCell = e.target.checked; redrawMain(); });
el('showElements').addEventListener('change', (e) => { state.showElements = e.target.checked; redrawMain(); });
el('best').addEventListener('click', () => { state.p0 = bestPosition(state.group, currentLattice()); redrawMain(); });

// ---------- self-test ----------
function selfTest() {
  const results = [], close = (a, b, e = 1e-9) => Math.abs(a - b) < e;
  const lat0 = (g) => latticeVectors(g, { angle: 75, ratio: 0.8 });
  // 1. every operation is an isometry of its own lattice: M is orthogonal. (This is what a wrong lattice angle breaks.)
  const bad = GROUP_NAMES.filter((g) => GROUPS[g].ops.some((op) => {
    const { M } = cartesianOp(op, lat0(g));
    return !(close(M[0][0] * M[0][0] + M[1][0] * M[1][0], 1) && close(M[0][1] * M[0][1] + M[1][1] * M[1][1], 1) && close(M[0][0] * M[0][1] + M[1][0] * M[1][1], 0));
  }));
  results.push(['all 17 groups: every operation is an isometry of its lattice' + (bad.length ? ' (fails: ' + bad.join(', ') + ')' : ''), bad.length === 0]);
  // 2. closure: composing two operations gives an operation of the group, up to a lattice translation
  const compose = (p, q) => [p[0] * q[0] + p[1] * q[2], p[0] * q[1] + p[1] * q[3], p[2] * q[0] + p[3] * q[2], p[2] * q[1] + p[3] * q[3],
    p[0] * q[4] + p[1] * q[5] + p[4], p[2] * q[4] + p[3] * q[5] + p[5]];
  const sameMod = (p, q) => [0, 1, 2, 3].every((k) => close(p[k], q[k])) && [4, 5].every((k) => { const d = ((p[k] - q[k]) % 1 + 1) % 1; return d < 1e-9 || d > 1 - 1e-9; });
  const notClosed = GROUP_NAMES.filter((g) => { const ops = GROUPS[g].ops; return ops.some((p) => ops.some((q) => !ops.some((r) => sameMod(compose(p, q), r)))); });
  results.push(['all 17 groups: the operations are closed under composition (mod the lattice)' + (notClosed.length ? ' (fails: ' + notClosed.join(', ') + ')' : ''), notClosed.length === 0]);
  // 3. a generic motif has |ops| distinct copies per cell
  const frac = (v) => { const f = v - Math.floor(v + 1e-9); return Math.round(f * 1e5) % 100000; };
  const dup = GROUP_NAMES.filter((g) => {
    const p = bestPosition(g, lat0(g)), seen = new Set();
    GROUPS[g].ops.forEach((op) => seen.add(frac(op[0] * p[0] + op[1] * p[1] + op[4]) + ',' + frac(op[2] * p[0] + op[3] * p[1] + op[5])));
    return seen.size !== GROUPS[g].ops.length;
  });
  results.push(['all 17 groups: a generic motif gives as many distinct copies per cell as there are operations' + (dup.length ? ' (fails: ' + dup.join(', ') + ')' : ''), dup.length === 0]);
  // 4. the symmetry elements found match what each group is known to have
  const expectOrders = { p1: [], p2: [2], pm: [], pg: [], cm: [], pmm: [2], pmg: [2], pgg: [2], cmm: [2], p4: [4, 2], p4m: [4, 2], p4g: [4, 2], p3: [3], p3m1: [3], p31m: [3], p6: [6, 3, 2], p6m: [6, 3, 2] };
  const wrongOrders = GROUP_NAMES.filter((g) => JSON.stringify(elementSummary(g, lat0(g)).orders) !== JSON.stringify(expectOrders[g]));
  results.push(['rotation orders found for each group match the known ones' + (wrongOrders.length ? ' (fails: ' + wrongOrders.join(', ') + ')' : ''), wrongOrders.length === 0]);
  const noMirror = ['p1', 'p2', 'pg', 'pgg', 'p4', 'p3', 'p6'], mirror = ['pm', 'pmm', 'pmg', 'cm', 'cmm', 'p4m', 'p4g', 'p3m1', 'p31m', 'p6m'];
  const wrongMirror = noMirror.filter((g) => elementSummary(g, lat0(g)).mirrors).concat(mirror.filter((g) => !elementSummary(g, lat0(g)).mirrors));
  results.push(['mirror lines exist exactly in the groups that have them' + (wrongMirror.length ? ' (fails: ' + wrongMirror.join(', ') + ')' : ''), wrongMirror.length === 0]);
  results.push(['pg and pgg have glide lines but no mirrors', elementSummary('pg', lat0('pg')).glides && elementSummary('pgg', lat0('pgg')).glides]);
  // 5. p3m1 and p31m differ: in p3m1 every 3-fold centre is on a mirror, in p31m not all are
  const onMirror = (g) => { const lat = lat0(g), e = elementsFor(g, lat), mirrors = e.axes.filter((a) => a.mirror); const threes = e.rotations.filter((c) => c.order === 3);
    return threes.filter((c) => mirrors.some((a) => Math.abs(c.x * a.nx + c.y * a.ny - a.h) < 1e-6)).length / threes.length; };
  results.push(['p3m1: every 3-fold centre lies on a mirror; p31m: only some do', close(onMirror('p3m1'), 1, 1e-9) && onMirror('p31m') < 1]);
  const ok = results.every((r) => r[1]);
  el('selfTest').textContent = (ok ? 'self-test passed:' : 'SELF-TEST FAILED:') + '\n' + results.map((r) => `  ${r[1] ? 'ok  ' : 'FAIL'} ${r[0]}`).join('\n');
}

GROUP_NAMES.forEach((g) => { const o = document.createElement('option'); o.value = g; o.textContent = `${g}  (${GROUPS[g].orbifold})`; el('group').appendChild(o); });
buildGallery();
choose('p4m');
selfTest();
