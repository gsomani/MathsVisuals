'use strict';
// Radiation-pattern sculpture: an element pattern times the array factor of a planar array, turned into a
// dome whose radius follows the gain. The same steps as ArrayPattern.py and PatternSculpture.py.

const N_THETA = 48, N_PHI = 128;                 // mesh rings pole to horizon, points around
const BASE_Z = 2.8, BASE_MARGIN = 6;             // dome bottom (mm) and base margin, as in the generator
const MIN_RADIUS_FRAC = 0.15;                    // dB scale: radius at the floor
const VIEW = 480;
const el = (id) => document.getElementById(id);
const DEG = Math.PI / 180;

const state = { element: 'patch', q: 1.2, nx: 8, ny: 6, spacing: 0.55, scale: 'db', floorDb: -40, dome: 90, minWall: 0, smooth: 0, cut: 0, yaw: 0.7, pitch: 0.55 };

// ---------- the pattern ----------
function elementField(theta, s) {
  if (s.element === 'isotropic') return 1;
  if (s.element === 'dipole') { const st = Math.max(Math.sin(theta), 1e-9); return Math.abs(Math.cos(Math.PI / 2 * Math.cos(theta)) / st); }
  return Math.pow(Math.max(Math.cos(theta), 0), s.q);                      // a patch-like cos^q
}
function arrayFactor1(n, psi) {                  // |sin(n psi / 2) / sin(psi / 2)|
  const h = Math.sin(psi / 2);
  return Math.abs(h) < 1e-9 ? n : Math.abs(Math.sin(n * psi / 2) / h);
}
function fieldAt(theta, phi, s) {                // unnormalised field of the planar array, broadside
  const st = Math.sin(theta), ux = st * Math.cos(phi), uy = st * Math.sin(phi), k = 2 * Math.PI * s.spacing;
  return elementField(theta, s) * arrayFactor1(s.nx, k * ux) * arrayFactor1(s.ny, k * uy);
}
function peakField(s) {
  let peak = 0;
  for (let i = 0; i <= 180; i++) for (let j = 0; j < 180; j++) peak = Math.max(peak, fieldAt(i * 0.5 * DEG, j * 2 * DEG, s));
  return peak;
}
const toDb = (f, peak) => 20 * Math.log10(Math.max(f / peak, 1e-6));

// ---------- from gain to radius ----------
function radiusFraction(gainDb, scale, floorDb, minFrac) {
  const g = Math.max(gainDb, floorDb);
  if (scale === 'power') return Math.pow(10, g / 10);
  if (scale === 'db') return minFrac + (1 - minFrac) * (g - floorDb) / (0 - floorDb);
  return Math.pow(10, g / 20);
}

function dilateRadii(rad, thetasDeg, phisDeg, halfWall) {
  const nT = rad.length, nP = rad[0].length, th = thetasDeg.map((v) => v * DEG), ph = phisDeg.map((v) => v * DEG);
  const dirs = th.map((t) => ph.map((p) => [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)]));
  const dTh = th[1] - th[0], dPh = ph[1] - ph[0];
  let rMin = Infinity;
  for (const row of rad) for (const v of row) rMin = Math.min(rMin, v);
  const alphaMax = Math.asin(Math.min(1, halfWall / Math.max(rMin, 1e-9)));
  const out = rad.map((row) => row.slice());
  for (let i0 = 0; i0 < nT; i0++) {
    const s = Math.sin(th[i0]), di = Math.ceil(alphaMax / dTh) + 1, dj = Math.min(Math.floor(nP / 2), Math.ceil(alphaMax / (dPh * Math.max(s, 1e-6))) + 1);
    for (let j0 = 0; j0 < nP; j0++) {
      const r0 = rad[i0][j0];
      if (r0 <= rMin * (1 + 1e-9)) continue;                                  // floor points cannot raise anything
      const u = dirs[i0][j0];
      for (let i = Math.max(0, i0 - di); i <= Math.min(nT - 1, i0 + di); i++) for (let jj = -dj; jj <= dj; jj++) {
        const j = ((j0 + jj) % nP + nP) % nP, d = dirs[i][j];
        const alpha = Math.acos(Math.min(1, Math.max(-1, d[0] * u[0] + d[1] * u[1] + d[2] * u[2])));
        if (alpha > alphaMax) continue;
        const profile = Math.min(r0, halfWall / Math.max(Math.sin(Math.min(alpha, Math.PI / 2)), 1e-9));
        if (profile > out[i][j]) out[i][j] = profile;
      }
    }
  }
  return out;
}
function smoothRadii(rad, sigma) {               // Gaussian blur: nearest at the pole and horizon, wrapping around
  const radius = Math.ceil(4 * sigma), w = [];
  let sum = 0;
  for (let k = -radius; k <= radius; k++) { const v = Math.exp(-k * k / (2 * sigma * sigma)); w.push(v); sum += v; }
  const nT = rad.length, nP = rad[0].length, tmp = rad.map((row) => row.slice()), out = rad.map((row) => row.slice());
  for (let i = 0; i < nT; i++) for (let j = 0; j < nP; j++) {
    let a = 0; for (let k = -radius; k <= radius; k++) a += w[k + radius] * rad[i][((j + k) % nP + nP) % nP];
    tmp[i][j] = a / sum;
  }
  for (let i = 0; i < nT; i++) for (let j = 0; j < nP; j++) {
    let a = 0; for (let k = -radius; k <= radius; k++) a += w[k + radius] * tmp[Math.min(nT - 1, Math.max(0, i + k))][j];
    out[i][j] = a / sum;
  }
  return out;
}

function buildSculpture(s) {
  const peak = peakField(s);
  const thetas = Array.from({ length: N_THETA + 1 }, (_, i) => 90 * i / N_THETA), phis = Array.from({ length: N_PHI }, (_, j) => 360 * j / N_PHI);
  const gain = thetas.map((t) => phis.map((p) => toDb(fieldAt(t * DEG, p * DEG, s), peak)));
  const raw = gain.map((row) => row.map((g) => s.dome * radiusFraction(g, s.scale, s.floorDb, MIN_RADIUS_FRAC)));
  let rad = raw;
  if (s.minWall > 0) rad = dilateRadii(rad, thetas, phis, s.minWall / 2);
  if (s.smooth > 0) rad = smoothRadii(rad, s.smooth);
  rad = rad.map((row, i) => (i === 0 ? row.map(() => row.reduce((a, b) => a + b, 0) / row.length) : row));       // one pole point
  const verts = rad.map((row, i) => row.map((r, j) => { const t = thetas[i] * DEG, p = phis[j] * DEG; return [r * Math.sin(t) * Math.cos(p), r * Math.sin(t) * Math.sin(p), r * Math.cos(t) + BASE_Z]; }));
  let maxR = 0, maxZ = 0;
  for (const row of verts) for (const v of row) { maxR = Math.max(maxR, Math.hypot(v[0], v[1])); maxZ = Math.max(maxZ, v[2]); }
  return { peak, thetas, phis, gain, raw, rad, verts, maxR, baseR: maxR + BASE_MARGIN, height: maxZ };
}

// ---------- measurements on the pattern ----------
function cutGain(s, peak, phiDeg, n = 3601) {                // signed theta from -90 to 90 in the plane at phi (and phi + 180)
  return Array.from({ length: n }, (_, k) => {
    const t = -90 + 180 * k / (n - 1), th = Math.abs(t) * DEG, ph = (t < 0 ? phiDeg + 180 : phiDeg) * DEG;
    return { t, g: toDb(fieldAt(th, ph, s), peak) };
  });
}
function halfPowerWidth(cut) {                              // width of the lobe around the maximum, at -3 dB (degrees)
  let k0 = 0; cut.forEach((c, k) => { if (c.g > cut[k0].g) k0 = k; });
  const level = cut[k0].g - 3;
  let a = k0, b = k0;
  while (a > 0 && cut[a].g > level) a--;
  while (b < cut.length - 1 && cut[b].g > level) b++;
  const lerp = (p, q) => p.t + (q.t - p.t) * (level - p.g) / (q.g - p.g);
  return (a === 0 && cut[0].g > level) || (b === cut.length - 1 && cut[b].g > level) ? null : lerp(cut[b - 1], cut[b]) - lerp(cut[a], cut[a + 1]);
}
function sidelobeLevel(cut) {                               // highest lobe outside the main one, relative to the peak (dB), or null
  let k0 = 0; cut.forEach((c, k) => { if (c.g > cut[k0].g) k0 = k; });
  let a = k0, b = k0;
  while (a > 0 && cut[a - 1].g <= cut[a].g) a--;
  while (b < cut.length - 1 && cut[b + 1].g <= cut[b].g) b++;
  let best = null;
  for (let k = 1; k < cut.length - 1; k++) {
    if ((k >= a && k <= b) || !(cut[k].g > cut[k - 1].g && cut[k].g >= cut[k + 1].g)) continue;
    if (best === null || cut[k].g > best) best = cut[k].g;
  }
  return best === null ? null : best - cut[k0].g;
}
function directivityUpper(s) {                               // 4 pi Fmax^2 / integral over the upper hemisphere, in dBi
  const peak = peakField(s);
  let integral = 0;
  const nT = 180, nP = 180;
  for (let i = 0; i < nT; i++) { const t = (i + 0.5) * 90 / nT * DEG; for (let j = 0; j < nP; j++) { const f = fieldAt(t, (j + 0.5) * 2 * Math.PI / nP, s) / peak; integral += f * f * Math.sin(t); } }
  integral *= (Math.PI / 2 / nT) * (2 * Math.PI / nP);
  return 10 * Math.log10(4 * Math.PI / integral);
}

// ---------- 3D view ----------
const view = el('sculpture'), vctx = view.getContext('2d');
let model = null;
function rotateP(p) {
  const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw), cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
  const x1 = cy * p[0] - sy * p[1], y1 = sy * p[0] + cy * p[1];
  return [x1, y1 * cp - p[2] * sp, y1 * sp + p[2] * cp];            // x, depth (negative is nearer), up
}
function drawSculpture() {
  const c = vctx, scale = 0.46 * VIEW / Math.max(model.baseR, model.height, 30), cx = VIEW / 2, cy = VIEW * 0.58;
  const sx = (q) => cx + scale * q[0], sy = (q) => cy - scale * (q[2] - model.height / 2);
  c.clearRect(0, 0, VIEW, VIEW);
  // base disc
  c.beginPath();
  for (let k = 0; k <= 96; k++) { const a = 2 * Math.PI * k / 96, q = rotateP([model.baseR * Math.cos(a), model.baseR * Math.sin(a), 3]); k ? c.lineTo(sx(q), sy(q)) : c.moveTo(sx(q), sy(q)); }
  c.fillStyle = '#c4c9d2'; c.fill(); c.strokeStyle = '#8f97a6'; c.lineWidth = 2; c.stroke();
  // dome: back-face culled, painter's order
  const quads = [], light = [-0.4, -0.75, 0.55], ln = Math.hypot(...light);
  const rv = model.verts.map((row) => row.map(rotateP));
  for (let i = 0; i < N_THETA; i++) for (let j = 0; j < N_PHI; j++) {
    const a = rv[i][j], b = rv[i][(j + 1) % N_PHI], cc = rv[i + 1][(j + 1) % N_PHI], d = rv[i + 1][j];
    const e1 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], e2 = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...n);
    if (nl < 1e-9 || n[1] > 0) continue;                              // facing away
    const shade = 0.35 + 0.65 * Math.max(0, (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / (nl * ln));
    const r = model.rad[i + 1][j] / state.dome, mix = Math.min(1, Math.max(0, (r - 0.1) / 0.9));
    quads.push({ depth: (a[1] + b[1] + cc[1] + d[1]) / 4, pts: [a, b, cc, d], shade, mix });
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) {
    const col = [43 + (194 - 43) * q.mix, 74 + (59 - 74) * q.mix, 154 + (90 - 154) * q.mix].map((v) => Math.round(v * q.shade));
    c.fillStyle = c.strokeStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.lineWidth = 0.6;
    c.beginPath(); q.pts.forEach((p, k) => (k ? c.lineTo(sx(p), sy(p)) : c.moveTo(sx(p), sy(p)))); c.closePath(); c.fill(); c.stroke();
  }
}

// ---------- polar cut ----------
const polar = el('polar'), pctx = polar.getContext('2d');
function drawPolar() {
  const c = pctx, W = polar.width, H = polar.height, cx = W / 2, cy = H * 0.9, R = W * 0.45, s = state;
  c.clearRect(0, 0, W, H);
  const pt = (r, thetaDeg) => [cx + R * r / s.dome * Math.sin(thetaDeg * DEG), cy - R * r / s.dome * Math.cos(thetaDeg * DEG)];
  c.strokeStyle = '#e1e7f2'; c.fillStyle = '#5a6783'; c.font = '12px system-ui'; c.lineWidth = 1;
  for (const db of [-3, -6, -10, -20, -30, -40, -50]) {
    if (db < s.floorDb) continue;
    const f = radiusFraction(db, s.scale, s.floorDb, MIN_RADIUS_FRAC);
    c.beginPath(); c.arc(cx, cy, R * f, Math.PI, 2 * Math.PI); c.stroke(); c.fillText(db + ' dB', cx + R * f * 0.71 + 3, cy - R * f * 0.71 - 3);
  }
  c.strokeStyle = '#c3cde0'; c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy); c.lineTo(cx, cy - R); c.stroke();
  const cols = [state.cut === 0 ? [0, N_PHI / 2] : [N_PHI / 4, 3 * N_PHI / 4]][0];
  const outline = (grid, colour, width, fill) => {
    c.beginPath(); c.moveTo(cx - R * grid[N_THETA][cols[1]] / s.dome, cy);
    for (let i = N_THETA; i >= 0; i--) { const p = pt(grid[i][cols[1]], -thetaAt(i)); c.lineTo(p[0], p[1]); }
    for (let i = 1; i <= N_THETA; i++) { const p = pt(grid[i][cols[0]], thetaAt(i)); c.lineTo(p[0], p[1]); }
    c.lineTo(cx + R * grid[N_THETA][cols[0]] / s.dome, cy);
    if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); }
    c.strokeStyle = colour; c.lineWidth = width; c.stroke();
  };
  outline(model.rad, '#35568a', 2.5, 'rgba(53,86,138,0.15)');
  if (s.minWall > 0 || s.smooth > 0) outline(model.raw, '#c0262d', 1, null);
  c.fillStyle = '#1b2740'; c.fillText('boresight', cx + 6, cy - R - 2);
}
const thetaAt = (i) => 90 * i / N_THETA;

// ---------- readout ----------
function updateReadout() {
  const s = state, cut0 = cutGain(s, model.peak, 0), cut1 = cutGain(s, model.peak, 90);
  const fmt = (v, d = 1) => (v === null ? 'none' : v.toFixed(d));
  const hp0 = halfPowerWidth(cut0), hp1 = halfPowerWidth(cut1), sl0 = sidelobeLevel(cut0), sl1 = sidelobeLevel(cut1);
  const d = directivityUpper(s), d1 = directivityUpper({ ...s, nx: 1, ny: 1 });
  const grating = s.spacing > 1 + 1e-9;
  const rows = [
    ['elements', `${s.nx} \u00d7 ${s.ny} = ${s.nx * s.ny}`],
    ['beamwidth at \u22123 dB, plane \u03c6 = 0 (x\u2013z)', hp0 === null ? 'wider than the hemisphere' : fmt(hp0) + '\u00b0'],
    ['beamwidth at \u22123 dB, plane \u03c6 = 90\u00b0 (y\u2013z)', hp1 === null ? 'wider than the hemisphere' : fmt(hp1) + '\u00b0'],
    ['highest sidelobe, \u03c6 = 0 / 90\u00b0 planes', `${sl0 === null ? 'none' : fmt(sl0) + ' dB'}  /  ${sl1 === null ? 'none' : fmt(sl1) + ' dB'}`],
    ['directivity if all power goes into the upper hemisphere', `${fmt(d)} dBi  (${fmt(d - d1)} dB above one element; 10 log\u2081\u2080 N = ${fmt(10 * Math.log10(s.nx * s.ny))} dB)`],
    ['grating lobes', grating ? `<b>yes</b>: the spacing is over 1 \u03bb, so extra beams appear at sin\u03b8 = ${(1 / s.spacing).toFixed(3)}` : 'none (spacing 1 \u03bb or less)'],
    ['sculpture size', `${(2 * model.baseR).toFixed(1)} \u00d7 ${(2 * model.baseR).toFixed(1)} \u00d7 ${model.height.toFixed(1)} mm  ${2 * model.baseR > 180 ? '<b>(too big for the A1 mini)</b>' : '(fits the A1 mini)'}`],
    ['radius at \u22123 dB / \u22126 dB / \u221220 dB', [-3, -6, -20].map((db) => (s.dome * radiusFraction(db, s.scale, s.floorDb, MIN_RADIUS_FRAC)).toFixed(1) + ' mm').join(' / ')],
  ];
  el('readout').innerHTML = rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  for (const [id, v] of [['qText', state.q.toFixed(1)], ['nxText', state.nx], ['nyText', state.ny], ['spacingText', state.spacing.toFixed(2)], ['floorText', state.floorDb], ['domeText', state.dome], ['wallText', state.minWall.toFixed(1)], ['smoothText', state.smooth.toFixed(1)]]) el(id).textContent = v;
  el('qBox').style.display = state.element === 'patch' ? '' : 'none';
}

let pending = false;
function rebuild() {
  model = buildSculpture(state);
  drawSculpture(); drawPolar(); updateReadout();
}
function schedule() { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; rebuild(); }); } }

// ---------- controls ----------
for (const [id, key, parse] of [['q', 'q', parseFloat], ['nx', 'nx', (v) => parseInt(v, 10)], ['ny', 'ny', (v) => parseInt(v, 10)], ['spacing', 'spacing', parseFloat], ['floor', 'floorDb', parseFloat], ['dome', 'dome', parseFloat], ['wall', 'minWall', parseFloat], ['smooth', 'smooth', parseFloat]]) {
  el(id).addEventListener('input', (e) => { state[key] = parse(e.target.value); schedule(); });
}
el('element').addEventListener('change', (e) => { state.element = e.target.value; schedule(); });
el('scale').addEventListener('change', (e) => { state.scale = e.target.value; schedule(); });
el('cut').addEventListener('change', (e) => { state.cut = parseInt(e.target.value, 10); drawPolar(); });
function applyPreset(p) {
  Object.assign(state, p);
  for (const [id, key] of [['q', 'q'], ['nx', 'nx'], ['ny', 'ny'], ['spacing', 'spacing'], ['floor', 'floorDb'], ['dome', 'dome'], ['wall', 'minWall'], ['smooth', 'smooth']]) el(id).value = state[key];
  el('element').value = state.element; el('scale').value = state.scale; rebuild();
}
const PRESETS = {
  printed: { element: 'patch', q: 1.2, nx: 8, ny: 6, spacing: 0.55, scale: 'db', floorDb: -40, dome: 90, minWall: 1.2, smooth: 1 },
  single: { element: 'patch', q: 1.2, nx: 1, ny: 1, spacing: 0.55, scale: 'field', floorDb: -12, dome: 60, minWall: 0, smooth: 0 },
  line: { element: 'patch', q: 1.2, nx: 8, ny: 1, spacing: 0.55, scale: 'field', floorDb: -25, dome: 60, minWall: 0, smooth: 0 },
  grating: { element: 'isotropic', q: 1.2, nx: 6, ny: 1, spacing: 1.4, scale: 'db', floorDb: -30, dome: 60, minWall: 0, smooth: 0 },
  dipole: { element: 'dipole', q: 1.2, nx: 1, ny: 1, spacing: 0.55, scale: 'field', floorDb: -25, dome: 60, minWall: 0, smooth: 0 },
};
document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => applyPreset(PRESETS[b.dataset.preset])));
let drag = null;
view.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; view.setPointerCapture(e.pointerId); });
view.addEventListener('pointermove', (e) => {
  if (!drag) return;
  state.yaw += (e.clientX - drag[0]) * 0.01; state.pitch = Math.max(-0.2, Math.min(1.5, state.pitch + (e.clientY - drag[1]) * 0.01));
  drag = [e.clientX, e.clientY]; drawSculpture();
});
window.addEventListener('pointerup', () => { drag = null; });

// ---------- self-test ----------
function selfTest() {
  const results = [], close = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
  const iso = (nx, ny, d) => ({ ...state, element: 'isotropic', nx, ny, spacing: d });
  // array factor
  const s8 = iso(8, 1, 0.5);
  results.push(['8-element array: the field at broadside is 8 times one element', close(fieldAt(0, 0, s8), 8)]);
  const nullTheta = Math.asin(1 / (8 * 0.5));
  results.push(['8-element array, spacing 0.5 \u03bb: first null at sin\u03b8 = \u03bb/(N d) = 0.25', fieldAt(nullTheta, 0, s8) < 1e-9]);
  const hp = halfPowerWidth(cutGain(s8, peakField(s8), 0));
  results.push([`8-element array: beamwidth ${hp === null ? 'n/a' : hp.toFixed(2)}\u00b0 against the textbook 0.886\u00b7\u03bb/(N d) = ${(0.886 / 4 / DEG).toFixed(2)}\u00b0 (within 0.5\u00b0)`, hp !== null && Math.abs(hp - 0.886 / 4 / DEG) < 0.5]);
  const sg = iso(6, 1, 1.4);
  results.push(['spacing 1.4 \u03bb: a full-strength grating lobe at sin\u03b8 = \u03bb/d', close(fieldAt(Math.asin(1 / 1.4), 0, sg), 6, 1e-6)]);
  const s32 = iso(4, 3, 0.6), th = 0.4, ph = 0.9;
  results.push(['planar array: the field is element \u00d7 (row factor) \u00d7 (column factor)', close(fieldAt(th, ph, s32), arrayFactor1(4, 2 * Math.PI * 0.6 * Math.sin(th) * Math.cos(ph)) * arrayFactor1(3, 2 * Math.PI * 0.6 * Math.sin(th) * Math.sin(ph)))]);
  const dip = { ...state, element: 'dipole' };
  results.push(['half-wave dipole: peak 1 at the horizon, null on the axis', close(elementField(Math.PI / 2, dip), 1) && elementField(1e-4, dip) < 1e-3]);
  // radius mapping
  results.push(['field scale: \u22126 dB is half the radius', close(radiusFraction(-6.0206, 'field', -40, 0.15), 0.5, 1e-4)]);
  results.push(['power scale: \u22123 dB is half the radius', close(radiusFraction(-3.0103, 'power', -40, 0.15), 0.5, 1e-4)]);
  results.push(['dB scale: 0 dB is the full radius, the floor is 15% of it', close(radiusFraction(0, 'db', -40, 0.15), 1) && close(radiusFraction(-40, 'db', -40, 0.15), 0.15) && close(radiusFraction(-60, 'db', -40, 0.15), 0.15)]);
  // minimum wall: around a thin lobe, every direction within asin(h / rho) of the lobe axis reaches out to rho
  const thetas = Array.from({ length: 91 }, (_, i) => i), phis = Array.from({ length: 180 }, (_, j) => 2 * j);
  const base = thetas.map(() => phis.map(() => 10));
  base[40][90] = 60;                                          // a one-cell spike: 60 mm out, on a 10 mm floor
  const h = 1.5, wide = dilateRadii(base, thetas, phis, h);
  const dirOf = (t, p) => [Math.sin(t * DEG) * Math.cos(p * DEG), Math.sin(t * DEG) * Math.sin(p * DEG), Math.cos(t * DEG)];
  const u = dirOf(40, 180);
  let wallOk = true;
  for (const rho of [15, 25, 40, 58]) {
    const reach = Math.asin(h / rho) - 0.02;                 // a little inside the exact limit, for the grid
    for (let i = 0; i <= 90; i++) for (let j = 0; j < 180; j++) {
      const d = dirOf(i, 2 * j), a = Math.acos(Math.min(1, Math.max(-1, d[0] * u[0] + d[1] * u[1] + d[2] * u[2])));
      if (a <= reach && wide[i][j] < rho - 1e-9) wallOk = false;
    }
  }
  results.push(['minimum wall: at every radius the spike is at least 2h wide, and its length is unchanged', wallOk && close(wide[40][90], 60)]);
  const ok = results.every((r) => r[1]);
  el('selfTest').textContent = (ok ? 'self-test passed:' : 'SELF-TEST FAILED:') + '\n' + results.map((r) => `  ${r[1] ? 'ok  ' : 'FAIL'} ${r[0]}`).join('\n');
}

applyPreset(PRESETS.printed);
selfTest();
