'use strict';
// Fractals (Sierpinski triangle and carpet, Koch snowflake, Hilbert curve) and spirals (Archimedean,
// logarithmic, sunflower), the same shapes as FractalPlaque.scad and SpiralPlaque.scad.

const VIEW = 640;
const MEASURE_SIZE = 1024;
const INK = '#35568a', PAPER = '#ffffff';
const GOLDEN_ANGLE_DEG = 180 * (3 - Math.sqrt(5));            // 137.5077640500378

// ---------- fractals: geometry ----------
const FRACTALS = {
  sierpinskiTriangle: { name: 'Sierpinski triangle', pieces: 3, ratio: 1 / 2, maxDepth: 8, depth: 6, feature: (L, n) => L / 2 ** n },
  sierpinskiCarpet: { name: 'Sierpinski carpet', pieces: 8, ratio: 1 / 3, maxDepth: 5, depth: 4, feature: (L, n) => L / 3 ** n },
  kochSnowflake: { name: 'Koch snowflake', pieces: 4, ratio: 1 / 3, maxDepth: 6, depth: 4, feature: (L, n) => L / 3 ** n },
  hilbert: { name: 'Hilbert curve', pieces: 4, ratio: 1 / 2, maxDepth: 7, depth: 5, feature: (L, n) => L / (2 ** n - 1) },
};

function kochPoints(depth) {                                   // counter-clockwise start triangle, y up
  const A = [0, 0], B = [1, 0], C = [0.5, Math.sqrt(3) / 2], pts = [];
  const edge = (p, q, d) => {
    if (d === 0) { pts.push(p); return; }
    const dx = (q[0] - p[0]) / 3, dy = (q[1] - p[1]) / 3;
    const a = [p[0] + dx, p[1] + dy], b = [p[0] + 2 * dx, p[1] + 2 * dy];
    const c = 0.5, s = Math.sqrt(3) / 2;                         // the peak: rotate (b - a) by -60 degrees, outward
    const peak = [a[0] + dx * c + dy * s, a[1] - dx * s + dy * c];
    edge(p, a, d - 1); edge(a, peak, d - 1); edge(peak, b, d - 1); edge(b, q, d - 1);
  };
  edge(A, B, depth); edge(B, C, depth); edge(C, A, depth);
  return pts;
}
function polygonArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; }
  return s / 2;
}
function hilbertPoints(order) {                                // grid coordinates 0 .. 2^order - 1, 4^order points
  const n = 2 ** order, pts = [];
  for (let d = 0; d < n * n; d++) {
    let x = 0, y = 0, t = d;
    for (let s = 1; s < n; s *= 2) {
      const rx = (t >> 1) & 1, ry = (t ^ rx) & 1;
      if (ry === 0) { if (rx === 1) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; }
      x += s * rx; y += s * ry; t >>= 2;
    }
    pts.push([x, y]);
  }
  return pts;
}
function hilbertLength(order) {                                // in the unit square
  const pts = hilbertPoints(order), cell = 1 / (2 ** order - 1);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * cell;
  return len;
}

// ---------- fractals: drawing (mode 'display' or 'measure': the shape alone, black on white) ----------
function drawFractal(ctx, size, kind, depth, mode) {
  const margin = 0.05 * size, L = size - 2 * margin, ink = mode === 'measure' ? '#000' : INK;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = ink; ctx.strokeStyle = ink;
  if (kind === 'sierpinskiTriangle') {
    const h = L * Math.sqrt(3) / 2, y0 = (size - h) / 2, path = new Path2D();
    const tri = (a, b, c, d) => {
      if (d === 0) { path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]); path.lineTo(c[0], c[1]); path.closePath(); return; }
      const ab = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bc = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], ca = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2];
      tri(a, ab, ca, d - 1); tri(ab, b, bc, d - 1); tri(ca, bc, c, d - 1);
    };
    tri([margin, y0 + h], [margin + L, y0 + h], [margin + L / 2, y0], depth);
    ctx.fill(path);
  } else if (kind === 'sierpinskiCarpet') {
    ctx.fillRect(margin, margin, L, L);
    ctx.fillStyle = PAPER;
    const holes = new Path2D();
    const recurse = (x, y, s, d) => {
      if (d === 0) return;
      holes.rect(x + s / 3, y + s / 3, s / 3, s / 3);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) recurse(x + i * s / 3, y + j * s / 3, s / 3, d - 1);
    };
    recurse(margin, margin, L, depth);
    ctx.fill(holes);
  } else if (kind === 'kochSnowflake') {
    const pts = kochPoints(depth), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = L / Math.max(x1 - x0, y1 - y0);
    const px = (p) => [margin + (p[0] - x0) * k + (L - (x1 - x0) * k) / 2, size - margin - (p[1] - y0) * k - (L - (y1 - y0) * k) / 2];
    const path = new Path2D();
    pts.forEach((p, i) => { const q = px(p); i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1]); });
    path.closePath();
    if (mode !== 'measure') { ctx.fillStyle = 'rgba(53,86,138,0.18)'; ctx.fill(path); }
    ctx.lineWidth = mode === 'measure' ? 1.5 : 1.6; ctx.lineJoin = 'round'; ctx.stroke(path);
  } else {
    const pts = hilbertPoints(depth), cell = L / (2 ** depth - 1);
    ctx.lineWidth = Math.max(1.2, Math.min(4, cell * 0.35)); ctx.lineJoin = 'round'; ctx.beginPath();
    pts.forEach((p, i) => { const x = margin + p[0] * cell, y = size - margin - p[1] * cell; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
  }
}

// ---------- box-counting dimension, measured on the drawing itself ----------
function boxCountingDimension(kind, depth) {
  const c = document.createElement('canvas'); c.width = c.height = MEASURE_SIZE;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  drawFractal(ctx, MEASURE_SIZE, kind, depth, 'measure');
  const data = ctx.getImageData(0, 0, MEASURE_SIZE, MEASURE_SIZE).data;
  const L = MEASURE_SIZE * 0.9, smallest = 2 * FRACTALS[kind].feature(L, depth);
  const sizes = [];
  for (let j = 2; MEASURE_SIZE / 2 ** j >= Math.max(smallest, 4); j++) sizes.push(MEASURE_SIZE / 2 ** j);
  if (sizes.length < 3) return null;                              // too shallow to measure
  const grids = sizes.map((s) => new Uint8Array(Math.ceil(MEASURE_SIZE / s) ** 2));
  for (let y = 0; y < MEASURE_SIZE; y++) for (let x = 0; x < MEASURE_SIZE; x++) {
    if (data[(y * MEASURE_SIZE + x) * 4] < 140) sizes.forEach((s, i) => { grids[i][Math.floor(y / s) * Math.ceil(MEASURE_SIZE / s) + Math.floor(x / s)] = 1; });
  }
  const pts = sizes.map((s, i) => [Math.log(1 / s), Math.log(grids[i].reduce((a, b) => a + b, 0))]);
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  const slope = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  return { dimension: slope, scales: n };
}

// ---------- fractals: page ----------
const fstate = { kind: 'sierpinskiTriangle', depth: 6 };
const el = (id) => document.getElementById(id);
const fcanvas = el('fractal'), fctx = fcanvas.getContext('2d');
function fractalFacts(kind, n) {
  const f = FRACTALS[kind], D = Math.log(f.pieces) / Math.log(1 / f.ratio), pct = (v) => (100 * v).toFixed(2) + '%';
  const rows = [['similarity dimension', `ln ${f.pieces} / ln ${Math.round(1 / f.ratio)} = ${D.toFixed(5)}`]];
  if (kind === 'sierpinskiTriangle') rows.push(['triangles kept', (3 ** n).toLocaleString()], ['area left', `(3/4)^${n} = ${pct(0.75 ** n)}  (tends to 0)`]);
  if (kind === 'sierpinskiCarpet') rows.push(['squares kept', (8 ** n).toLocaleString()], ['area left', `(8/9)^${n} = ${pct((8 / 9) ** n)}  (tends to 0)`]);
  if (kind === 'kochSnowflake') rows.push(['edges', (3 * 4 ** n).toLocaleString()], ['perimeter', `(4/3)^${n} \u00d7 the start = ${((4 / 3) ** n).toFixed(3)} \u00d7  (tends to \u221e)`], ['area', `${(8 / 5 - 3 / 5 * (4 / 9) ** n).toFixed(5)} \u00d7 the start triangle  (tends to 8/5)`]);
  if (kind === 'hilbert') rows.push(['points on the curve', (4 ** n).toLocaleString()], ['length in a unit square', `2^${n} + 1 = ${(2 ** n + 1).toLocaleString()}  (tends to \u221e)`], ['limit', 'passes through every point of the square: dimension 2']);
  return rows;
}
function redrawFractal() {
  drawFractal(fctx, VIEW, fstate.kind, fstate.depth, 'display');
  el('fdepthText').textContent = fstate.depth;
  el('fractalFacts').innerHTML = fractalFacts(fstate.kind, fstate.depth).concat([['box-counting dimension (measured on this picture)', '<span id="measured">press "measure"</span>']]).map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
}
function setKind(kind) {
  fstate.kind = kind; fstate.depth = Math.min(fstate.depth, FRACTALS[kind].maxDepth);
  const s = el('fdepth'); s.max = FRACTALS[kind].maxDepth; s.min = kind === 'hilbert' ? 1 : 0; fstate.depth = FRACTALS[kind].depth; s.value = fstate.depth;
  redrawFractal();
}
el('fkind').addEventListener('change', (e) => setKind(e.target.value));
el('fdepth').addEventListener('input', (e) => { fstate.depth = parseInt(e.target.value, 10); redrawFractal(); });
el('measure').addEventListener('click', () => {
  const r = boxCountingDimension(fstate.kind, fstate.depth), f = FRACTALS[fstate.kind], D = Math.log(f.pieces) / Math.log(1 / f.ratio);
  const target = fstate.kind === 'hilbert' ? 2 : D;
  el('measured').textContent = r ? `${r.dimension.toFixed(3)} from ${r.scales} box sizes  (theory ${target.toFixed(3)}; a little low is normal, as only a few box sizes fit)` : 'too few steps to measure: raise the number of steps';
});

// ---------- spirals ----------
const SPIRALS = ['archimedean', 'logSpiral', 'sunflower'];
const sstate = { kind: 'archimedean', arms: 2, turns: 4, growth: 0.18, count: 233, angle: GOLDEN_ANGLE_DEG, tangents: true };
const scanvas = el('spiral'), sctx = scanvas.getContext('2d');
const R_OUT = 290, CX = VIEW / 2, CY = VIEW / 2;

function archimedeanR(theta, turns) { return R_OUT * theta / (2 * Math.PI * turns); }
function logR(theta, b) { return R_OUT * Math.exp(b * theta); }              // theta <= 0 spirals in towards the centre
function logTangentAngle(b) { return Math.atan(1 / b); }                     // between the radius and the curve, constant
function sunflowerPoint(i, c, angleDeg) { const r = c * Math.sqrt(i), t = i * angleDeg * Math.PI / 180; return [r * Math.cos(t), r * Math.sin(t)]; }

function redrawSpiral() {
  const c = sctx, s = sstate;
  c.fillStyle = PAPER; c.fillRect(0, 0, VIEW, VIEW);
  c.strokeStyle = '#e1e7f2'; c.lineWidth = 1; c.beginPath(); c.arc(CX, CY, R_OUT, 0, 2 * Math.PI); c.stroke();
  const facts = [];
  if (s.kind === 'archimedean') {
    const T = 2 * Math.PI * s.turns;
    c.strokeStyle = INK; c.lineWidth = 3;
    for (let k = 0; k < s.arms; k++) {
      c.beginPath();
      for (let i = 0; i <= 800; i++) { const th = T * i / 800, r = archimedeanR(th, s.turns), a = th + 2 * Math.PI * k / s.arms; i ? c.lineTo(CX + r * Math.cos(a), CY - r * Math.sin(a)) : c.moveTo(CX + r * Math.cos(a), CY - r * Math.sin(a)); }
      c.stroke();
    }
    facts.push(['formula', 'r = b\u03b8'], ['gap between neighbouring turns', `2\u03c0b = 1/${s.turns} of the outer radius, the same at every angle`]);
  } else if (s.kind === 'logSpiral') {
    const b = s.growth, span = Math.log(R_OUT / 2) / b;
    c.strokeStyle = INK; c.lineWidth = 3;
    for (let k = 0; k < s.arms; k++) {
      c.beginPath();
      for (let i = 0; i <= 1200; i++) { const th = -span + span * i / 1200, r = logR(th, b), a = th + 2 * Math.PI * k / s.arms; i ? c.lineTo(CX + r * Math.cos(a), CY - r * Math.sin(a)) : c.moveTo(CX + r * Math.cos(a), CY - r * Math.sin(a)); }
      c.stroke();
    }
    if (s.tangents) {
      for (let th = -0.4; th > -span; th -= 2 * Math.PI / 3) {
        const r = logR(th, b);
        if (r < 24) break;                                           // near the centre the marks would pile up
        const x = CX + r * Math.cos(th), y = CY - r * Math.sin(th);
        const dr = b * r, tx = dr * Math.cos(th) - r * Math.sin(th), ty = dr * Math.sin(th) + r * Math.cos(th), n = Math.hypot(tx, ty);
        c.strokeStyle = '#9aa7c2'; c.lineWidth = 1; c.beginPath(); c.moveTo(CX, CY); c.lineTo(x, y); c.stroke();
        c.strokeStyle = '#c0262d'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 28 * tx / n, y + 28 * ty / n); c.lineTo(x + 28 * tx / n, y - 28 * ty / n); c.stroke();
      }
    }
    facts.push(['formula', 'r = a e^{b\u03b8}'], ['angle between radius and curve (the same everywhere)', `arctan(1/b) = ${(logTangentAngle(b) * 180 / Math.PI).toFixed(2)}\u00b0`],
      ['growth per full turn', `e^{2\u03c0b} = \u00d7${Math.exp(2 * Math.PI * b).toFixed(3)}`], ['turning by an angle \u03b1 equals zooming by', `e^{b\u03b1}`]);
  } else {
    const N = s.count, cc = R_OUT / Math.sqrt(N), dot = 0.42 * cc;
    for (let i = 1; i <= N; i++) {
      const p = sunflowerPoint(i, cc, s.angle);
      c.fillStyle = `hsl(${215 + 120 * i / N}, 55%, ${34 + 22 * i / N}%)`;
      c.beginPath(); c.arc(CX + p[0], CY - p[1], dot, 0, 2 * Math.PI); c.fill();
    }
    const near = Math.abs(s.angle - GOLDEN_ANGLE_DEG) < 0.02;
    facts.push(['seed i sits at', 'r = c\u221ai, angle = i \u00d7 divergence'], ['divergence angle', `${s.angle.toFixed(3)}\u00b0${near ? '  (the golden angle, 360\u00b0/\u03a6\u00b2)' : ''}`],
      ['seeds in radius r', 'proportional to r\u00b2: every seed gets the same area']);
  }
  el('spiralFacts').innerHTML = facts.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  el('armsBox').style.display = s.kind === 'sunflower' ? 'none' : '';
  el('turnsBox').style.display = s.kind === 'archimedean' ? '' : 'none';
  el('growthBox').style.display = s.kind === 'logSpiral' ? '' : 'none';
  el('countBox').style.display = el('angleBox').style.display = el('presets').style.display = s.kind === 'sunflower' ? '' : 'none';
  el('tangentBox').style.display = s.kind === 'logSpiral' ? '' : 'none';
  el('armsText').textContent = s.arms; el('turnsText').textContent = s.turns; el('growthText').textContent = s.growth.toFixed(2);
  el('countText').textContent = s.count; el('angleText').textContent = s.angle.toFixed(3);
}
el('skind').addEventListener('change', (e) => { sstate.kind = e.target.value; redrawSpiral(); });
el('arms').addEventListener('input', (e) => { sstate.arms = parseInt(e.target.value, 10); redrawSpiral(); });
el('turns').addEventListener('input', (e) => { sstate.turns = parseInt(e.target.value, 10); redrawSpiral(); });
el('growth').addEventListener('input', (e) => { sstate.growth = parseFloat(e.target.value); redrawSpiral(); });
el('count').addEventListener('input', (e) => { sstate.count = parseInt(e.target.value, 10); redrawSpiral(); });
el('angle').addEventListener('input', (e) => { sstate.angle = parseFloat(e.target.value); redrawSpiral(); });
el('tangents').addEventListener('change', (e) => { sstate.tangents = e.target.checked; redrawSpiral(); });
document.querySelectorAll('[data-angle]').forEach((b) => b.addEventListener('click', () => {
  sstate.angle = b.dataset.angle === 'golden' ? GOLDEN_ANGLE_DEG : parseFloat(b.dataset.angle); el('angle').value = sstate.angle; redrawSpiral();
}));

// ---------- self-test, shown on the page ----------
function selfTest() {
  const results = [], close = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
  // exact facts about the constructions
  const A0 = polygonArea(kochPoints(0));
  const kochOk = [0, 1, 2, 3, 4, 5].every((n) => close(polygonArea(kochPoints(n)) / A0, 8 / 5 - 3 / 5 * (4 / 9) ** n));
  results.push(['Koch snowflake: the area after n steps is (8/5 - (3/5)(4/9)^n) of the start, for n = 0 to 5', kochOk]);
  results.push(['Koch snowflake: 3\u00b74^n edges', [0, 1, 2, 3].every((n) => kochPoints(n).length === 3 * 4 ** n)]);
  results.push(['Hilbert curve: length 2^n + 1 in the unit square, for n = 1 to 7', [1, 2, 3, 4, 5, 6, 7].every((n) => close(hilbertLength(n), 2 ** n + 1))]);
  const hp = hilbertPoints(5);
  results.push(['Hilbert curve: visits every cell of the 32 \u00d7 32 grid once', new Set(hp.map((p) => p[0] + ',' + p[1])).size === 1024 && hp.every((p, i) => i === 0 || Math.abs(p[0] - hp[i - 1][0]) + Math.abs(p[1] - hp[i - 1][1]) === 1)]);
  // dimensions measured on the pictures
  for (const [kind, depth, target] of [['sierpinskiTriangle', 7, Math.log(3) / Math.log(2)], ['sierpinskiCarpet', 5, Math.log(8) / Math.log(3)], ['kochSnowflake', 5, Math.log(4) / Math.log(3)], ['hilbert', 6, 2]]) {
    const r = boxCountingDimension(kind, depth);
    results.push([`${FRACTALS[kind].name}: box-counting dimension measured ${r ? r.dimension.toFixed(3) : 'n/a'}, theory ${target.toFixed(3)}`, !!r && Math.abs(r.dimension - target) < 0.1]);
  }
  // spirals
  const b = 0.18, h = 1e-6;
  const angleAt = (th) => { const r = logR(th, b), dr = (logR(th + h, b) - logR(th - h, b)) / (2 * h); return Math.atan2(r, dr); };
  results.push(['log spiral: the angle between radius and curve is arctan(1/b) at every point', [-6, -3, -1, -0.2].every((th) => close(angleAt(th), logTangentAngle(b), 1e-6))]);
  results.push(['log spiral: one turn multiplies the radius by e^{2\u03c0b}', close(logR(2 * Math.PI, b) / logR(0, b), Math.exp(2 * Math.PI * b))]);
  results.push(['Archimedean spiral: the gap between turns is the same at every angle', [0.5, 3, 11].every((th) => close(archimedeanR(th + 2 * Math.PI, 4) - archimedeanR(th, 4), R_OUT / 4))]);
  let f1 = 1, f2 = 1;
  for (let i = 0; i < 40; i++) [f1, f2] = [f2, f1 + f2];
  const phi = (1 + Math.sqrt(5)) / 2;
  results.push(['Fibonacci ratios tend to the golden ratio, and 360\u00b0(1 \u2212 1/\u03a6) = 137.5077640500\u00b0', Math.abs(f2 / f1 - phi) < 1e-12 && close(360 * (1 - 1 / phi), GOLDEN_ANGLE_DEG, 1e-12)]);
  const ok = results.every((r) => r[1]);
  el('selfTest').textContent = (ok ? 'self-test passed:' : 'SELF-TEST FAILED:') + '\n' + results.map((r) => `  ${r[1] ? 'ok  ' : 'FAIL'} ${r[0]}`).join('\n');
}

setKind('sierpinskiTriangle');
redrawSpiral();
selfTest();
