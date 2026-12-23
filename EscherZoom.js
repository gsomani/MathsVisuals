'use strict';
// Escher-style tiling with bent edges, and its infinite (Droste) zoom through w = exp(z).
// The maths is the same as EscherTiling.py / EscherZoom.py; only the random numbers differ.

const SAMPLES = 40;                 // points along each bent edge
const TEXTURE_CELLS = 2;            // the two-colour tiling repeats every 2 cells
const PIXELS_PER_CELL = 512;
const VIEW_SIZE = 420;
const RENDER_SIZE = 280;            // the zoom is rendered at this size and shown at VIEW_SIZE
const RAISED = [0x35, 0x56, 0x8a];
const BASE = [0xe9, 0xed, 0xf3];
const OUTLINE = '#1b2740';

// ---------- random numbers ----------
function makeRng(seed) {            // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussian(rng) { return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()); }

// ---------- building the tile ----------
function edgeCurve(rng, amplitude, odd) {
  const harmonics = odd ? [2, 4, 6] : [1, 2, 3, 4];
  const gains = harmonics.map(() => gaussian(rng));
  const d = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES;
    return harmonics.reduce((sum, k, n) => sum + gains[n] / k * Math.sin(k * Math.PI * t), 0);
  });
  const peak = Math.max(...d.map(Math.abs));
  return d.map((v) => (peak > 1e-9 ? amplitude * v / peak : v));
}

function buildTile(kind, seed, amplitude) {
  const rng = makeRng(seed);
  const t = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);
  let a, b, c, d;
  if (kind === 'TTTT') { a = edgeCurve(rng, amplitude, false); b = edgeCurve(rng, amplitude, false); c = a; d = b; }
  else { [a, b, c, d] = [0, 1, 2, 3].map(() => edgeCurve(rng, amplitude, true)); }
  const bottom = t.map((s, i) => [s, a[i]]);
  const right = t.map((s, i) => [1 + b[i], s]);
  const top = t.map((s, i) => [s, 1 + c[i]]).reverse();
  const left = t.map((s, i) => [d[i], s]).reverse();
  return [bottom, right, top, left].flatMap((e) => e.slice(0, -1));
}

function polygonArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; s += p[0] * q[1] - q[0] * p[1]; }
  return s / 2;
}
function isSimple(poly) {
  const n = poly.length;
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const r = poly[j], s = poly[(j + 1) % n];
      if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) return false;
    }
  }
  return true;
}
function isGood(kind, seed, amplitude) {
  const tile = buildTile(kind, seed, amplitude);
  return isSimple(tile) && Math.abs(polygonArea(tile) - 1) < 1e-6;
}
function findSeed(kind, from, step, amplitude) {
  let seed = from;
  for (let tries = 0; tries < 400; tries++) { seed += step; if (seed >= 0 && isGood(kind, seed, amplitude)) return seed; }
  return from;
}

function placedTile(kind, tile, i, j) {
  if (kind === 'CCCC' && (((i + j) % 2) + 2) % 2 === 1) return tile.map((p) => [1 - p[0] + i, 1 - p[1] + j]);
  return tile.map((p) => [p[0] + i, p[1] + j]);
}

// ---------- the texture and its mip chain ----------
function buildTexture(kind, tile) {
  const size = TEXTURE_CELLS * PIXELS_PER_CELL;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = `rgb(${BASE})`; c.fillRect(0, 0, size, size);
  const polys = [];
  for (let i = -1; i <= TEXTURE_CELLS; i++) for (let j = -1; j <= TEXTURE_CELLS; j++) polys.push([(((i + j) % 2) + 2) % 2, placedTile(kind, tile, i, j)]);
  const path = (poly) => { c.beginPath(); poly.forEach((p, k) => (k ? c.lineTo(p[0] * PIXELS_PER_CELL, p[1] * PIXELS_PER_CELL) : c.moveTo(p[0] * PIXELS_PER_CELL, p[1] * PIXELS_PER_CELL))); c.closePath(); };
  for (const [parity, poly] of polys) { path(poly); c.fillStyle = parity === 0 ? `rgb(${RAISED})` : `rgb(${BASE})`; c.fill(); }
  c.strokeStyle = OUTLINE; c.lineWidth = 3; c.lineJoin = 'round';
  for (const [, poly] of polys) { path(poly); c.stroke(); }
  const base = c.getImageData(0, 0, size, size);
  const chain = [{ size, data: base.data }];
  while (chain[chain.length - 1].size > 4) {
    const prev = chain[chain.length - 1], s = prev.size / 2, data = new Uint8ClampedArray(s * s * 4);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let k = 0; k < 3; k++) {
      const i0 = ((2 * y) * prev.size + 2 * x) * 4 + k, i1 = i0 + 4, i2 = i0 + prev.size * 4, i3 = i2 + 4;
      data[(y * s + x) * 4 + k] = (prev.data[i0] + prev.data[i1] + prev.data[i2] + prev.data[i3] + 2) >> 2;
    }
    chain.push({ size: s, data });
  }
  return chain;
}

// bilinear periodic sample of one mip level at level-0 texel coordinates (u, v); adds weight * colour to out
function sampleLevel(level, u, v, weight, out) {
  const s = level.size, scale = 2 ** Math.round(Math.log2(PIXELS_PER_CELL * TEXTURE_CELLS / s));
  const fx = u / scale - 0.5, fy = v / scale - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const xa = ((x0 % s) + s) % s, xb = (xa + 1) % s, ya = ((y0 % s) + s) % s, yb = (ya + 1) % s;
  const d = level.data;
  for (let k = 0; k < 3; k++) {
    const top = d[(ya * s + xa) * 4 + k] * (1 - tx) + d[(ya * s + xb) * 4 + k] * tx;
    const bottom = d[(yb * s + xa) * 4 + k] * (1 - tx) + d[(yb * s + xb) * 4 + k] * tx;
    out[k] += weight * (top * (1 - ty) + bottom * ty);
  }
}

// ---------- rendering ----------
const view = document.getElementById('view'), viewCtx = view.getContext('2d');
const renderCanvas = document.createElement('canvas'); renderCanvas.width = renderCanvas.height = RENDER_SIZE;
const renderCtx = renderCanvas.getContext('2d');
const image = renderCtx.createImageData(RENDER_SIZE, RENDER_SIZE);

const state = { kind: 'CCCC', seed: 7, amplitude: 0.2, mode: 'zoom', around: 4, speed: 0.2, playing: true, phase: 0, chain: null, tile: null, geo: null };

// Per-pixel quantities that do not depend on the zoom phase: ln r, theta, and the texel footprint.
function buildGeometry() {
  const n = RENDER_SIZE, count = n * n;
  const lnr = new Float32Array(count), theta = new Float32Array(count), texels = new Float32Array(count);
  const extent = 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const wx = ((x + 0.5) / n * 2 - 1) * extent, wy = -((y + 0.5) / n * 2 - 1) * extent, r = Math.max(Math.hypot(wx, wy), 1e-9), i = y * n + x;
    lnr[i] = Math.log(r); theta[i] = Math.atan2(wy, wx); texels[i] = 1 / r;
  }
  state.geo = { lnr, theta, texels };
}

function lookup(cx, cy, footprint, out) {
  const period = TEXTURE_CELLS * PIXELS_PER_CELL;
  const u = (((cx * PIXELS_PER_CELL) % period) + period) % period, v = (((cy * PIXELS_PER_CELL) % period) + period) % period;
  const lod = Math.min(Math.max(Math.log2(Math.max(footprint, 1)), 0), state.chain.length - 1.001);
  const lo = Math.floor(lod), frac = lod - lo;
  out[0] = out[1] = out[2] = 0;
  sampleLevel(state.chain[lo], u, v, 1 - frac, out);
  if (frac > 0) sampleLevel(state.chain[lo + 1], u, v, frac, out);
}

function renderFrame() {
  const n = RENDER_SIZE, data = image.data, out = [0, 0, 0];
  const { lnr, theta, texels } = state.geo;
  if (state.mode === 'zoom') {
    const k = state.around / (2 * Math.PI), shift = state.phase * 2 * Math.PI / state.around;
    const scalePx = Math.SQRT2 * k * (2 / n) * PIXELS_PER_CELL;
    for (let i = 0; i < n * n; i++) {
      const L = lnr[i] - shift;
      lookup(k * (L + theta[i]), k * (theta[i] - L), scalePx * texels[i], out);
      data[i * 4] = out[0]; data[i * 4 + 1] = out[1]; data[i * 4 + 2] = out[2]; data[i * 4 + 3] = 255;
    }
  } else {
    const cells = 3, drift = state.phase * 2;
    const footprint = cells / n * PIXELS_PER_CELL;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      lookup((x + 0.5) / n * cells + drift * 0.5, (y + 0.5) / n * cells + drift * 0.5, footprint, out);
      data[i * 4] = out[0]; data[i * 4 + 1] = out[1]; data[i * 4 + 2] = out[2]; data[i * 4 + 3] = 255;
    }
  }
  renderCtx.putImageData(image, 0, 0);
  viewCtx.imageSmoothingQuality = 'high';
  viewCtx.drawImage(renderCanvas, 0, 0, VIEW_SIZE, VIEW_SIZE);
}

// ---------- the single tile ----------
function drawTile() {
  const canvas = document.getElementById('tileCanvas'), c = canvas.getContext('2d'), w = canvas.width;
  const s = w * 0.5, ox = w * 0.25, oy = w * 0.25;
  const px = (p) => [ox + p[0] * s, oy + (1 - p[1]) * s];
  c.clearRect(0, 0, w, w);
  c.setLineDash([4, 4]); c.strokeStyle = '#8aa0c4'; c.strokeRect(ox, oy, s, s); c.setLineDash([]);
  const edgeColours = ['#c8641e', '#2a8a5a', '#c8641e', '#2a8a5a'];
  const per = SAMPLES;
  c.fillStyle = `rgb(${RAISED})`; c.beginPath();
  state.tile.forEach((p, k) => { const q = px(p); k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); });
  c.closePath(); c.fill();
  c.lineWidth = 2.5;
  for (let e = 0; e < 4; e++) {
    c.strokeStyle = edgeColours[e]; c.beginPath();
    for (let k = 0; k <= per; k++) { const q = px(state.tile[(e * per + k) % state.tile.length]); k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }
    c.stroke();
  }
}

// ---------- checks ----------
function pointInPolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}
function coverage(kind, tile, samples = 4000) {
  const rng = makeRng(99);
  let exact = 0;
  for (let n = 0; n < samples; n++) {
    const x = rng() * 3, y = rng() * 3;
    let count = 0;
    for (let i = -1; i <= 3; i++) for (let j = -1; j <= 3; j++) if (pointInPolygon(placedTile(kind, tile, i, j), x, y)) count++;
    if (count === 1) exact++;
  }
  return exact / samples;
}

// ---------- updating ----------
function rebuild() {
  const status = document.getElementById('status');
  state.tile = buildTile(state.kind, state.seed, state.amplitude);
  const simple = isSimple(state.tile), area = polygonArea(state.tile);
  state.chain = buildTexture(state.kind, state.tile);
  drawTile();
  const cov = coverage(state.kind, state.tile);
  status.textContent = `tile: ${simple ? 'a simple closed curve' : 'SELF-CROSSING, press "next valid"'}; area ${area.toFixed(6)}; ` +
    `exact coverage of a 3\u00d73 window: ${(100 * cov).toFixed(2)}% of sample points lie in exactly one tile`;
  document.getElementById('ampText').textContent = state.amplitude.toFixed(2);
  document.getElementById('aroundText').textContent = state.around;
  document.getElementById('loopText').textContent = '\u00d7' + Math.exp(2 * Math.PI / state.around).toFixed(2);
  document.getElementById('speedText').textContent = state.speed.toFixed(2);
  document.getElementById('viewCaption').textContent = state.mode === 'zoom'
    ? `${state.around} tiles around the centre; one loop zooms by \u00d7${Math.exp(2 * Math.PI / state.around).toFixed(2)}`
    : 'the plain tiling, drifting slowly';
  renderFrame();
  return { simple, area, cov };
}

let lastTime = null, frames = 0, fpsStart = performance.now();
function tick(now) {
  if (lastTime !== null && state.playing) { state.phase = (state.phase + state.speed * (now - lastTime) / 1000) % 1; renderFrame(); }
  lastTime = now;
  frames++;
  if (now - fpsStart > 1000) { document.getElementById('fps').textContent = `${Math.round(frames * 1000 / (now - fpsStart))} frames/s`; frames = 0; fpsStart = now; }
  requestAnimationFrame(tick);
}

const el = (id) => document.getElementById(id);
function setSeed(seed) { state.seed = seed; el('seed').value = seed; rebuild(); }
el('mode').addEventListener('change', (e) => { state.mode = e.target.value; rebuild(); });
el('kind').addEventListener('change', (e) => { state.kind = e.target.value; setSeed(isGood(state.kind, state.seed, state.amplitude) ? state.seed : findSeed(state.kind, state.seed, 1, state.amplitude)); });
el('seed').addEventListener('change', (e) => setSeed(Math.max(0, parseInt(e.target.value, 10) || 0)));
el('nextSeed').addEventListener('click', () => setSeed(findSeed(state.kind, state.seed, 1, state.amplitude)));
el('randomSeed').addEventListener('click', () => setSeed(findSeed(state.kind, Math.floor(Math.random() * 100000), 1, state.amplitude)));
el('amp').addEventListener('input', (e) => { state.amplitude = parseFloat(e.target.value); rebuild(); });
el('around').addEventListener('input', (e) => { state.around = parseInt(e.target.value, 10); rebuild(); });
el('speed').addEventListener('input', (e) => { state.speed = parseFloat(e.target.value); el('speedText').textContent = state.speed.toFixed(2); });
el('play').addEventListener('click', () => { state.playing = !state.playing; el('play').textContent = state.playing ? 'pause' : 'play'; });

// ---------- self-test, shown on the page ----------
function selfTest(info) {
  const results = [];
  results.push(['the tile is a simple polygon of area 1', info.simple && Math.abs(info.area - 1) < 1e-6]);
  results.push([`neighbouring tiles leave no gaps or overlaps (${(100 * info.cov).toFixed(1)}%)`, info.cov > 0.999]);
  for (const kind of ['CCCC', 'TTTT']) {
    const seed = findSeed(kind, 1, 1, 0.2), cov = coverage(kind, buildTile(kind, seed, 0.2), 2000);
    results.push([`${kind} seed ${seed} tiles exactly (${(100 * cov).toFixed(1)}%)`, cov > 0.999]);
  }
  // the zoom loop: phase 1 must equal phase 0, i.e. the cell shift is a symmetry of the checkerboard
  const around = 4, shift = 2 * Math.PI / around, k = around / (2 * Math.PI);
  const dx = -k * shift, dy = k * shift;
  results.push(['one zoom loop moves by (\u22121, 1) cells, a checkerboard symmetry', Math.abs(dx + 1) < 1e-12 && Math.abs(dy - 1) < 1e-12 && (Math.abs(dx) + Math.abs(dy)) % 2 === 0]);
  const ok = results.every((r) => r[1]);
  el('selfTest').textContent = (ok ? 'self-test passed:' : 'SELF-TEST FAILED:') + '\n' + results.map((r) => `  ${r[1] ? 'ok  ' : 'FAIL'} ${r[0]}`).join('\n');
}

buildGeometry();
state.seed = findSeed('CCCC', 6, 1, state.amplitude);   // the first valid seed from 7 up
el('seed').value = state.seed;
const info = rebuild();
selfTest(info);
requestAnimationFrame(tick);
