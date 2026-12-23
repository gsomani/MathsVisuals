'use strict';
// Regular {p,q} tilings of the hyperbolic plane on the Poincare disc, built by reflecting tiles in geodesics.
// Drag to move through the plane: moving is a Mobius map of the disc, an isometry of the hyperbolic plane.

const VIEW = 560, CENTRE = VIEW / 2, DISC_R = 262;
const MAX_TILES = 45000;
const MAX_PAN = 0.92;               // keeps the view centre where the precomputed tiles are fine enough
const START_CUTOFF = 0.003;         // tiles smaller than this (Euclidean, in the model disc) are not subdivided further
const COLOURS = { dark: '#35568a', light: '#e9edf3', ink: '#1b2740', fog: '#c2cde2' };

const state = { p: 7, q: 3, mode: 'triangles', edges: true, tiles: null, consts: null, alpha: [1, 0], beta: [0, 0], slide: false, slideT: 0, drawn: 0 };

// ---------- the numbers of a {p,q} tiling (curvature -1) ----------
function constantsFor(p, q) {
  const cotP = 1 / Math.tan(Math.PI / p), cotQ = 1 / Math.tan(Math.PI / q);
  const vertexDist = Math.acosh(cotP * cotQ);                                    // centre to vertex: cosh = cot(pi/p) cot(pi/q)
  const apothem = Math.acosh(Math.cos(Math.PI / q) / Math.sin(Math.PI / p));     // centre to edge midpoint
  const edge = 2 * Math.acosh(Math.cos(Math.PI / p) / Math.sin(Math.PI / q));
  const triArea = Math.PI * (0.5 - 1 / p - 1 / q);                               // the (2,p,q) triangle: area = pi - sum of angles
  return { vertexDist, apothem, edge, triArea, polyArea: 2 * p * triArea, vertexR: Math.tanh(vertexDist / 2), apothemR: Math.tanh(apothem / 2) };
}
const isHyperbolic = (p, q) => (p - 2) * (q - 2) > 4;

// ---------- geodesics and reflections in the model disc ----------
// A geodesic through z1, z2 is the circle orthogonal to the unit circle: |z|^2 - 2 Re(z conj(C)) + 1 = 0.
function geodesicCircle(x1, y1, x2, y2) {
  const det = 4 * (x1 * y2 - x2 * y1);
  if (Math.abs(det) < 1e-12) return null;                                         // a diameter
  const r1 = x1 * x1 + y1 * y1 + 1, r2 = x2 * x2 + y2 * y2 + 1;
  const cx = (2 * y2 * r1 - 2 * y1 * r2) / det, cy = (2 * x1 * r2 - 2 * x2 * r1) / det;
  return { cx, cy, r2: cx * cx + cy * cy - 1 };
}
function reflectPoints(pts, x1, y1, x2, y2) {
  const out = new Float64Array(pts.length), g = geodesicCircle(x1, y1, x2, y2);
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i], y = pts[i + 1];
    if (g) {
      const dx = x - g.cx, dy = y - g.cy, d2 = dx * dx + dy * dy;
      out[i] = g.cx + g.r2 * dx / d2; out[i + 1] = g.cy + g.r2 * dy / d2;       // inversion in the circle
    } else {
      const n = Math.hypot(x1, y1), ux = x1 / n, uy = y1 / n, dot = x * ux + y * uy;
      out[i] = 2 * dot * ux - x; out[i + 1] = 2 * dot * uy - y;                 // mirror in the diameter
    }
  }
  return out;
}

// A tile is 1 + 2p points: the centre, then vertex_0, midpoint_0, vertex_1, midpoint_1, ...
function baseTile(p, consts) {
  const pts = new Float64Array((1 + 2 * p) * 2);
  for (let i = 0; i < p; i++) {
    const av = 2 * Math.PI * i / p, am = 2 * Math.PI * (i + 0.5) / p;
    pts[2 + 4 * i] = consts.vertexR * Math.cos(av); pts[3 + 4 * i] = consts.vertexR * Math.sin(av);
    pts[4 + 4 * i] = consts.apothemR * Math.cos(am); pts[5 + 4 * i] = consts.apothemR * Math.sin(am);
  }
  return pts;
}
function tileSize(pts) {
  let s = 0;
  for (let i = 2; i < pts.length; i += 2) s = Math.max(s, Math.hypot(pts[i] - pts[0], pts[i + 1] - pts[1]));
  return s;
}

function generate(p, consts, cutoff) {
  const first = { pts: baseTile(p, consts), o: 0, layer: 0 };
  first.size = tileSize(first.pts);
  const tiles = [first], seen = new Set(['0,0']);
  for (let head = 0; head < tiles.length; head++) {
    const t = tiles[head];
    if (t.size < cutoff) continue;
    for (let i = 0; i < p; i++) {
      const a = 2 + 4 * i, b = 2 + 4 * ((i + 1) % p);
      const pts = reflectPoints(t.pts, t.pts[a], t.pts[a + 1], t.pts[b], t.pts[b + 1]);
      const key = Math.round(pts[0] * 1e8) + ',' + Math.round(pts[1] * 1e8);
      if (seen.has(key)) continue;
      seen.add(key);
      tiles.push({ pts, o: 1 - t.o, layer: t.layer + 1, size: tileSize(pts) });
      if (tiles.length > MAX_TILES) return null;
    }
  }
  return tiles;
}
function buildTiling(p, q) {
  state.consts = constantsFor(p, q);
  let cutoff = START_CUTOFF, tiles = null;
  while (!(tiles = generate(p, state.consts, cutoff))) cutoff *= 1.5;
  state.tiles = tiles; state.cutoff = cutoff;
}

// ---------- Mobius maps of the disc: z -> (a z + b) / (conj(b) z + conj(a)), |a|^2 - |b|^2 = 1 ----------
const cmul = (u, v) => [u[0] * v[0] - u[1] * v[1], u[0] * v[1] + u[1] * v[0]];
const cconj = (u) => [u[0], -u[1]];
const cadd = (u, v) => [u[0] + v[0], u[1] + v[1]];
function compose(m1, m2) {          // m1 after m2
  return { alpha: cadd(cmul(m1.alpha, m2.alpha), cmul(m1.beta, cconj(m2.beta))), beta: cadd(cmul(m1.alpha, m2.beta), cmul(m1.beta, cconj(m2.alpha))) };
}
function translation(a) {           // the isometry taking 0 to a
  const k = 1 / Math.sqrt(1 - a[0] * a[0] - a[1] * a[1]);
  return { alpha: [k, 0], beta: [k * a[0], k * a[1]] };
}
function normalised(m) {
  const k = 1 / Math.sqrt(m.alpha[0] ** 2 + m.alpha[1] ** 2 - m.beta[0] ** 2 - m.beta[1] ** 2);
  return { alpha: [m.alpha[0] * k, m.alpha[1] * k], beta: [m.beta[0] * k, m.beta[1] * k] };
}
function viewCentreInModel(m) {     // the model point that the view maps to 0: -beta / alpha
  const d = m.alpha[0] ** 2 + m.alpha[1] ** 2, q = cmul(m.beta, cconj(m.alpha));
  return [-q[0] / d, -q[1] / d];
}
function applyView(m, x, y) {
  const nx = m.alpha[0] * x - m.alpha[1] * y + m.beta[0], ny = m.alpha[0] * y + m.alpha[1] * x + m.beta[1];
  const dx = m.beta[0] * x + m.beta[1] * y + m.alpha[0], dy = m.beta[0] * y - m.beta[1] * x - m.alpha[1];   // conj(b) z + conj(a)
  const d2 = dx * dx + dy * dy;
  return [(nx * dx + ny * dy) / d2, (ny * dx - nx * dy) / d2];
}
const currentView = () => ({ alpha: state.alpha, beta: state.beta });
function setView(m) { m = normalised(m); state.alpha = m.alpha; state.beta = m.beta; }

// ---------- drawing ----------
const canvas = document.getElementById('hyp'), ctx = canvas.getContext('2d');
const toPx = (x, y) => [CENTRE + DISC_R * x, CENTRE - DISC_R * y];

function addGeodesic(path, ax, ay, bx, by) {            // from A to B (disc coordinates), assumes the pen is at A
  const g = geodesicCircle(ax, ay, bx, by);
  const [bpx, bpy] = toPx(bx, by);
  if (!g) { path.lineTo(bpx, bpy); return; }
  const [cx, cy] = toPx(g.cx, g.cy), r = DISC_R * Math.sqrt(g.r2);
  if (r > 5e4) { path.lineTo(bpx, bpy); return; }
  const [apx, apy] = toPx(ax, ay);
  const a1 = Math.atan2(apy - cy, apx - cx), a2 = Math.atan2(bpy - cy, bpx - cx);
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  path.arc(cx, cy, r, a1, a2, d < 0);
}

function draw() {
  const { p, tiles } = state;
  ctx.clearRect(0, 0, VIEW, VIEW);
  ctx.fillStyle = COLOURS.fog; ctx.beginPath(); ctx.arc(CENTRE, CENTRE, DISC_R, 0, 2 * Math.PI); ctx.fill();
  if (!tiles) return;
  const m = currentView(), minPx = state.mode === 'triangles' ? 3 : 2;
  const fills = [new Path2D(), new Path2D()], layerPaths = Array.from({ length: 6 }, () => new Path2D()), edgePath = new Path2D();
  const n = 1 + 2 * p, view = new Float64Array(n * 2);
  let drawn = 0;
  ctx.save(); ctx.beginPath(); ctx.arc(CENTRE, CENTRE, DISC_R, 0, 2 * Math.PI); ctx.clip();
  for (const t of tiles) {
    const cx = t.pts[0], cy = t.pts[1];
    const dx = m.beta[0] * cx + m.beta[1] * cy + m.alpha[0], dy = m.beta[0] * cy - m.beta[1] * cx - m.alpha[1];
    const stretch = 1 / (dx * dx + dy * dy);            // |V'(z)|: how much the map enlarges lengths here
    if (t.size * stretch * DISC_R < minPx) continue;
    for (let k = 0; k < n; k++) { const w = applyView(m, t.pts[2 * k], t.pts[2 * k + 1]); view[2 * k] = w[0]; view[2 * k + 1] = w[1]; }
    if (Math.hypot(view[0], view[1]) > 1.2) continue;
    drawn++;
    if (state.mode === 'triangles') {
      for (let k = 0; k < 2 * p; k++) {
        const a = 2 + 2 * k, b = 2 + 2 * ((k + 1) % (2 * p));
        const path = fills[(k + t.o) & 1], c = toPx(view[0], view[1]);
        path.moveTo(c[0], c[1]);
        addGeodesic(path, view[0], view[1], view[a], view[a + 1]);
        addGeodesic(path, view[a], view[a + 1], view[b], view[b + 1]);
        addGeodesic(path, view[b], view[b + 1], view[0], view[1]);
        path.closePath();
      }
    } else {
      const path = layerPaths[t.layer % 6], s = toPx(view[2], view[3]);
      path.moveTo(s[0], s[1]);
      for (let i = 0; i < p; i++) { const a = 2 + 4 * i, b = 2 + 4 * ((i + 1) % p); addGeodesic(path, view[a], view[a + 1], view[b], view[b + 1]); }
      path.closePath();
    }
    if (state.edges && state.mode === 'triangles') {
      const s = toPx(view[2], view[3]);
      edgePath.moveTo(s[0], s[1]);
      for (let i = 0; i < p; i++) { const a = 2 + 4 * i, b = 2 + 4 * ((i + 1) % p); addGeodesic(edgePath, view[a], view[a + 1], view[b], view[b + 1]); }
    }
  }
  if (state.mode === 'triangles') {
    ctx.fillStyle = COLOURS.dark; ctx.fill(fills[0]);
    ctx.fillStyle = COLOURS.light; ctx.fill(fills[1]);
    if (state.edges) { ctx.strokeStyle = 'rgba(27,39,64,0.55)'; ctx.lineWidth = 0.8; ctx.stroke(edgePath); }
  } else {
    layerPaths.forEach((path, i) => { ctx.fillStyle = `hsl(${216 + 3 * i}, ${34 + 3 * i}%, ${30 + 9 * i}%)`; ctx.fill(path); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.9; ctx.stroke(path); });
  }
  ctx.restore();
  ctx.strokeStyle = COLOURS.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(CENTRE, CENTRE, DISC_R, 0, 2 * Math.PI); ctx.stroke();
  state.drawn = drawn;
}

// ---------- readout ----------
function updateReadout() {
  const el = document.getElementById('readout'), { p, q, consts: c } = state;
  const f = (v, d = 4) => v.toFixed(d);
  if (!isHyperbolic(p, q)) {
    const kind = (p - 2) * (q - 2) === 4 ? 'Euclidean (the flat plane)' : 'spherical (a Platonic solid)';
    el.innerHTML = `<tr><td colspan="2"><b>{${p},${q}} is ${kind}</b>: (p\u22122)(q\u22122) = ${(p - 2) * (q - 2)}, and a hyperbolic tiling needs it greater than 4. Try {7,3}, {5,4}, {4,5} or {3,7}.</td></tr>`;
    return;
  }
  const rows = [
    ['triangle (2,p,q) angles', `\u03c0/2, \u03c0/${p}, \u03c0/${q}`],
    ['triangle area = \u03c0 \u2212 angle sum', `${f(c.triArea)}  (${f(c.triArea / Math.PI)} \u03c0)`],
    ['polygon area = 2p triangles', f(c.polyArea)],
    ['centre to vertex (hyperbolic)', `${f(c.vertexDist)}   \u2192 on the disc at radius tanh(d/2) = ${f(c.vertexR)}`],
    ['centre to edge midpoint', `${f(c.apothem)}   \u2192 on the disc at radius ${f(c.apothemR)}`],
    ['edge length', f(c.edge)],
    ['tiles generated / drawn', `${state.tiles.length.toLocaleString()} / ${state.drawn.toLocaleString()}   (smallest kept: ${state.cutoff.toFixed(4)} on the disc)`],
  ];
  el.innerHTML = rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
}

// ---------- the model: p, q, interaction ----------
function rebuild() {
  document.getElementById('pText').textContent = state.p;
  document.getElementById('qText').textContent = state.q;
  document.getElementById('title').textContent = `{${state.p},${state.q}}`;
  if (isHyperbolic(state.p, state.q)) buildTiling(state.p, state.q); else { state.tiles = null; state.consts = null; }
  setView({ alpha: [1, 0], beta: [0, 0] });
  draw(); updateReadout();
}

let dragFrom = null;
function eventToDisc(ev) {
  const r = canvas.getBoundingClientRect(), s = VIEW / r.width;
  return [((ev.clientX - r.left) * s - CENTRE) / DISC_R, -((ev.clientY - r.top) * s - CENTRE) / DISC_R];
}
function dragTo(p0, p1) {           // move the plane so that the point under p0 is now under p1
  if (Math.hypot(p1[0], p1[1]) > 0.985 || Math.hypot(p0[0], p0[1]) > 0.985) return false;
  const next = normalised(compose(compose(translation(p1), translation([-p0[0], -p0[1]])), currentView()));
  const c = viewCentreInModel(next);
  if (Math.hypot(c[0], c[1]) > MAX_PAN) return false;
  setView(next);
  return true;
}
canvas.addEventListener('pointerdown', (e) => { dragFrom = eventToDisc(e); state.slide = false; document.getElementById('slide').textContent = 'slide'; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!dragFrom) return;
  const to = eventToDisc(e);
  if (dragTo(dragFrom, to)) dragFrom = to;
  draw(); updateReadout();
});
window.addEventListener('pointerup', () => { dragFrom = null; });

const el = (id) => document.getElementById(id);
el('p').addEventListener('input', (e) => { state.p = parseInt(e.target.value, 10); rebuild(); });
el('q').addEventListener('input', (e) => { state.q = parseInt(e.target.value, 10); rebuild(); });
el('mode').addEventListener('change', (e) => { state.mode = e.target.value; draw(); });
el('edges').addEventListener('change', (e) => { state.edges = e.target.checked; draw(); });
el('recentre').addEventListener('click', () => { setView({ alpha: [1, 0], beta: [0, 0] }); state.slide = false; el('slide').textContent = 'slide'; draw(); updateReadout(); });
el('slide').addEventListener('click', () => { state.slide = !state.slide; el('slide').textContent = state.slide ? 'stop' : 'slide'; });
document.querySelectorAll('[data-pq]').forEach((b) => b.addEventListener('click', () => {
  const [p, q] = b.dataset.pq.split(',').map(Number);
  state.p = p; state.q = q; el('p').value = p; el('q').value = q; rebuild();
}));

let last = null;
function tick(now) {
  if (state.slide && state.tiles) {
    state.slideT += last === null ? 0 : (now - last) / 1000;
    const a = 0.86 * Math.sin(state.slideT / 2.2), phi = 0.5 * Math.sin(state.slideT / 5.1);
    const t = translation([a * Math.cos(phi), a * Math.sin(phi)]);
    setView({ alpha: t.alpha, beta: [-t.beta[0], -t.beta[1]] });
    draw(); updateReadout();
  }
  last = now;
  requestAnimationFrame(tick);
}

// ---------- self-test, shown on the page ----------
function insideTile(t, p, x, y) {
  const cx = t.pts[0], cy = t.pts[1];
  for (let i = 0; i < p; i++) {
    const a = 2 + 4 * i, b = 2 + 4 * ((i + 1) % p), g = geodesicCircle(t.pts[a], t.pts[a + 1], t.pts[b], t.pts[b + 1]);
    if (!g) {                                            // a diameter: compare the side of the line
      const nx = -t.pts[a + 1], ny = t.pts[a];
      if (((x * nx + y * ny) > 0) !== ((cx * nx + cy * ny) > 0)) return false;
    } else if ((((x - g.cx) ** 2 + (y - g.cy) ** 2 - g.r2) > 0) !== (((cx - g.cx) ** 2 + (cy - g.cy) ** 2 - g.r2) > 0)) return false;
  }
  return true;
}
function selfTest() {
  const results = [], close = (a, b, e = 1e-9) => Math.abs(a - b) < e;
  for (const [p, q] of [[7, 3], [5, 4], [3, 7]]) {
    const c = constantsFor(p, q);
    // hyperbolic right triangle (angles pi/p, pi/q, pi/2): cosh(hypotenuse) = cot A cot B  and  the angle sum is below pi
    results.push([`{${p},${q}}: the triangle (2,${p},${q}) has positive area ${c.triArea.toFixed(4)}`, c.triArea > 0]);
    results.push([`{${p},${q}}: the polygon area is 2p triangle areas and equals pi(p(1-2/q) - 2)`, close(c.polyArea, Math.PI * (p * (1 - 2 / q) - 2))]);
  }
  // the tiling really covers the disc exactly once
  const savedP = state.p, savedQ = state.q;
  for (const [p, q] of [[7, 3], [5, 4]]) {
    state.p = p; state.q = q; buildTiling(p, q);
    let exact = 0, total = 1500, seed = 12345;
    const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let n = 0; n < total; n++) {
      const rr = 0.8 * Math.sqrt(rand()), th = 2 * Math.PI * rand(), x = rr * Math.cos(th), y = rr * Math.sin(th);
      let count = 0;
      for (const t of state.tiles) { const ddx = x - t.pts[0], ddy = y - t.pts[1], lim = t.size * 1.05; if (ddx * ddx + ddy * ddy <= lim * lim && insideTile(t, p, x, y)) count++; }
      if (count === 1) exact++;
    }
    results.push([`{${p},${q}}: ${state.tiles.length} tiles; ${(100 * exact / total).toFixed(1)}% of random points lie in exactly one tile`, exact / total > 0.995]);
  }
  state.p = savedP; state.q = savedQ; buildTiling(savedP, savedQ);
  // moving is an isometry: round trip through two drags
  const a = [0.3, -0.2], b = [-0.1, 0.4];
  const m = normalised(compose(translation(b), translation([-a[0], -a[1]])));
  const w = applyView(m, a[0], a[1]);
  results.push(['a drag takes the point under the pointer to the new pointer position', close(w[0], b[0]) && close(w[1], b[1])]);
  results.push(['the map keeps the disc: |alpha|^2 - |beta|^2 = 1', close(m.alpha[0] ** 2 + m.alpha[1] ** 2 - m.beta[0] ** 2 - m.beta[1] ** 2, 1)]);
  const ok = results.every((r) => r[1]);
  el('selfTest').textContent = (ok ? 'self-test passed:' : 'SELF-TEST FAILED:') + '\n' + results.map((r) => `  ${r[1] ? 'ok  ' : 'FAIL'} ${r[0]}`).join('\n');
}

rebuild();
selfTest();
rebuild();
requestAnimationFrame(tick);
