'use strict';
// Smith chart (Gamma plane) beside the same chart lifted onto the Riemann sphere.

const RESISTANCES = [0.2, 0.5, 1, 2, 5];
const REACTANCES = [0.2, 0.5, 1, 2, 5];
const ACTIVE_RESISTANCES = [-0.2, -0.5, -2, -5];
const CIRCLE_POINTS = 360;
const COLOURS = { grid: '#8aa0c4', gridBack: 'rgba(138,160,196,0.25)', rim: '#1b2740', resistance: '#c8641e', reactance: '#2a8a5a', point: '#c0262d' };

// ---------- complex numbers as [re, im] ----------
const cAdd = (p, q) => [p[0] + q[0], p[1] + q[1]];
const cSub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const cMul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
const cDiv = (p, q) => { const d = q[0] * q[0] + q[1] * q[1]; return [(p[0] * q[0] + p[1] * q[1]) / d, (p[1] * q[0] - p[0] * q[1]) / d]; };
const cAbs = (p) => Math.hypot(p[0], p[1]);

const gammaFromZ = (z) => cDiv(cSub(z, [1, 0]), cAdd(z, [1, 0]));
const zFromGamma = (g) => cDiv(cAdd([1, 0], g), cSub([1, 0], g));

// stereographic projection from the south pole (0, 0, -1) of the unit sphere
function toSphere(g) {
  const rho2 = g[0] * g[0] + g[1] * g[1];
  const d = 1 + rho2;
  return [2 * g[0] / d, 2 * g[1] / d, (1 - rho2) / d];
}

// ---------- the grid, as lists of Gamma-plane points ----------
function resistanceCircle(r) {
  const centre = r / (1 + r), radius = 1 / Math.abs(1 + r);
  return Array.from({ length: CIRCLE_POINTS + 1 }, (_, k) => {
    const t = 2 * Math.PI * k / CIRCLE_POINTS;
    return [centre + radius * Math.cos(t), radius * Math.sin(t)];
  });
}
function reactanceCircle(x) {
  const radius = 1 / Math.abs(x), cy = 1 / x;
  return Array.from({ length: CIRCLE_POINTS + 1 }, (_, k) => {
    const t = 2 * Math.PI * k / CIRCLE_POINTS;
    return [1 + radius * Math.cos(t), cy + radius * Math.sin(t)];
  });
}
function realAxis() {                       // the line x = 0, sampled out to the south pole
  return Array.from({ length: 241 }, (_, k) => [6 * Math.tan(-1.5 + 3 * k / 240), 0]);
}
function unitCircle() {
  return Array.from({ length: CIRCLE_POINTS + 1 }, (_, k) => [Math.cos(2 * Math.PI * k / CIRCLE_POINTS), Math.sin(2 * Math.PI * k / CIRCLE_POINTS)]);
}

function gridLines(whole) {
  const lines = [{ pts: unitCircle(), colour: COLOURS.rim, width: 2 }, { pts: realAxis(), colour: COLOURS.grid, width: 1 }];
  const rs = whole ? RESISTANCES.concat(ACTIVE_RESISTANCES) : RESISTANCES;
  for (const r of rs) lines.push({ pts: resistanceCircle(r), colour: COLOURS.grid, width: 1 });
  for (const x of REACTANCES) for (const s of [1, -1]) lines.push({ pts: reactanceCircle(s * x), colour: COLOURS.grid, width: 1 });
  return lines;
}

// ---------- state ----------
const state = { r: 1, x: 1, yaw: 0.95, pitch: 0.8, whole: false, ray: true };
const chartCanvas = document.getElementById('chart');
const sphereCanvas = document.getElementById('sphere');
const rSlider = document.getElementById('rSlider'), xSlider = document.getElementById('xSlider');

const currentGamma = () => gammaFromZ([state.r, state.x]);

// Without "whole circles" only the passive part, |Gamma| <= 1, is drawn: cut each line where it leaves the disc.
function visibleParts(pts) {
  if (state.whole) return [pts];
  const parts = [];
  let run = [];
  for (const p of pts) {
    if (p[0] * p[0] + p[1] * p[1] <= 1 + 1e-9) run.push(p);
    else if (run.length) { parts.push(run); run = []; }
  }
  if (run.length) parts.push(run);
  return parts;
}

// ---------- the chart ----------
function drawChart() {
  const c = chartCanvas.getContext('2d');
  const w = chartCanvas.width, h = chartCanvas.height;
  const half = state.whole ? 2.4 : 1.15;
  const scale = w / 2 / half;
  const px = (g) => [w / 2 + g[0] * scale, h / 2 - g[1] * scale];
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#f6f8fc'; c.beginPath(); c.arc(w / 2, h / 2, scale, 0, 2 * Math.PI); c.fill();
  const stroke = (pts, colour, width) => {
    c.strokeStyle = colour; c.lineWidth = width;
    for (const part of visibleParts(pts)) {
      c.beginPath();
      part.forEach((p, k) => { const q = px(p); k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); });
      c.stroke();
    }
  };
  for (const line of gridLines(state.whole)) stroke(line.pts, line.colour, line.width);
  const g = currentGamma();
  if (state.r > 0) stroke(resistanceCircle(state.r), COLOURS.resistance, 2.5);
  if (Math.abs(state.x) > 1e-3) stroke(reactanceCircle(state.x), COLOURS.reactance, 2.5);
  const q = px(g);
  c.fillStyle = COLOURS.point; c.beginPath(); c.arc(q[0], q[1], 6, 0, 2 * Math.PI); c.fill();
  c.fillStyle = '#5a6783'; c.font = '12px system-ui';
  c.fillText('short', w / 2 - scale - 2 > 0 ? w / 2 - scale + 4 : 4, h / 2 - 6);
  c.fillText('open', w / 2 + scale - 34, h / 2 - 6);
  c.fillText('match', w / 2 + 6, h / 2 + 16);
}

// ---------- the sphere ----------
function rotate(p) {
  const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw), cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
  const x1 = cy * p[0] - sy * p[1], y1 = sy * p[0] + cy * p[1], z1 = p[2];
  return [x1, y1 * cp - z1 * sp, y1 * sp + z1 * cp];     // [screen x, depth (negative is nearer), screen up]
}
function drawSphere() {
  const c = sphereCanvas.getContext('2d');
  const w = sphereCanvas.width, h = sphereCanvas.height, R = 0.42 * w;
  const project = (p) => { const q = rotate(p); return { x: w / 2 + R * q[0], y: h / 2 - R * q[2], front: q[1] < 0 }; };
  c.clearRect(0, 0, w, h);
  const shade = c.createRadialGradient(w / 2 - R * 0.3, h / 2 - R * 0.3, R * 0.1, w / 2, h / 2, R);
  shade.addColorStop(0, '#fbfcff'); shade.addColorStop(1, '#dfe7f5');
  c.fillStyle = shade; c.beginPath(); c.arc(w / 2, h / 2, R, 0, 2 * Math.PI); c.fill();
  c.strokeStyle = COLOURS.rim; c.lineWidth = 1.5; c.stroke();

  const strokeSplit = (gammaPts, colour, width, backColour) => {
    for (const part of visibleParts(gammaPts)) strokeSplitPart(part.map(toSphere), colour, width, backColour);
  };
  const strokeSplitPart = (pts3, colour, width, backColour) => {
    const pr = pts3.map(project);
    for (const pass of [false, true]) {
      c.strokeStyle = pass ? colour : backColour; c.lineWidth = pass ? width : Math.max(0.8, width * 0.6); c.beginPath();
      let pen = false;
      for (let k = 0; k < pr.length; k++) {
        const seg = pr[k].front === pass;
        if (seg) { if (!pen) { c.moveTo(pr[k].x, pr[k].y); pen = true; } else c.lineTo(pr[k].x, pr[k].y); }
        else if (pen) { c.lineTo(pr[k].x, pr[k].y); pen = false; }
      }
      c.stroke();
    }
  };
  for (const line of gridLines(state.whole)) strokeSplit(line.pts, line.colour, line.width * 1.2, COLOURS.gridBack);

  const g = currentGamma();
  if (state.r > 0) strokeSplit(resistanceCircle(state.r), COLOURS.resistance, 2.6, 'rgba(200,100,30,0.3)');
  if (Math.abs(state.x) > 1e-3) strokeSplit(reactanceCircle(state.x), COLOURS.reactance, 2.6, 'rgba(42,138,90,0.3)');

  const P = toSphere(g), pp = project(P);
  if (state.ray) {
    const S = project([0, 0, -1]), G = project([g[0], g[1], 0]);
    c.setLineDash([5, 4]); c.strokeStyle = '#5a6783'; c.lineWidth = 1.2; c.beginPath();
    c.moveTo(S.x, S.y); c.lineTo(pp.x, pp.y); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#5a6783'; c.fillRect(G.x - 3.5, G.y - 3.5, 7, 7);
    c.beginPath(); c.arc(S.x, S.y, 3, 0, 2 * Math.PI); c.fill();
    c.font = '12px system-ui'; c.fillText('south pole', S.x + 6, S.y + 14); c.fillText('on the chart plane', G.x + 8, G.y + 4);
  }
  c.fillStyle = pp.front ? COLOURS.point : 'rgba(192,38,45,0.4)'; c.beginPath(); c.arc(pp.x, pp.y, 6.5, 0, 2 * Math.PI); c.fill();
  const N = project([0, 0, 1]);
  c.fillStyle = '#5a6783'; c.font = '12px system-ui'; c.fillText('match (north pole)', N.x + 6, N.y - 6);
}

// ---------- the plane check: do the lifted points of a circle lie in one plane? ----------
function planeResidual(pts) {
  const s = pts.map(toSphere), n = s.length - 1;
  const a = s[0], b = s[Math.floor(n / 3)], c = s[Math.floor(2 * n / 3)];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const nrm = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(nrm[0], nrm[1], nrm[2]);
  let worst = 0;
  for (const p of s) worst = Math.max(worst, Math.abs((nrm[0] * (p[0] - a[0]) + nrm[1] * (p[1] - a[1]) + nrm[2] * (p[2] - a[2])) / len));
  return worst;
}

// ---------- readout ----------
function updateReadout() {
  const g = currentGamma(), mag = cAbs(g), ang = Math.atan2(g[1], g[0]) * 180 / Math.PI;
  const P = toSphere(g);
  const vswr = mag < 1 ? (1 + mag) / (1 - mag) : Infinity;
  const polar = 2 * Math.atan(mag) * 180 / Math.PI;
  const f = (v, d = 3) => (v >= 0 ? '' : '\u2212') + Math.abs(v).toFixed(d);
  const rows = [
    ['normalised impedance z', `${f(state.r)} ${state.x >= 0 ? '+' : '\u2212'} j${Math.abs(state.x).toFixed(3)}`],
    ['reflection coefficient \u0393', `${f(g[0])} ${g[1] >= 0 ? '+' : '\u2212'} j${Math.abs(g[1]).toFixed(3)}   (|\u0393| = ${mag.toFixed(3)}, \u2220 ${ang.toFixed(1)}\u00b0)`],
    ['VSWR', Number.isFinite(vswr) ? vswr.toFixed(3) : '\u221e'],
    ['point on the sphere', `(${f(P[0])}, ${f(P[1])}, ${f(P[2])})`],
    ['polar angle from the north pole', `${polar.toFixed(2)}\u00b0   (= 2 arctan |\u0393|)`],
  ];
  const checks = [];
  if (state.r > 0) checks.push(['plane check, r circle', `${planeResidual(resistanceCircle(state.r)).toExponential(1)}  (max distance from a flat plane)`]);
  if (Math.abs(state.x) > 1e-3) checks.push(['plane check, x circle', `${planeResidual(reactanceCircle(state.x)).toExponential(1)}`]);
  document.getElementById('readout').innerHTML = rows.concat(checks).map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  document.getElementById('rText').textContent = state.r.toFixed(3);
  document.getElementById('xText').textContent = state.x.toFixed(2);
}

function redraw() { drawChart(); drawSphere(); updateReadout(); }

// ---------- interaction ----------
function setFromGamma(g) {
  let mag = cAbs(g);
  if (mag > 0.995 && !state.whole) g = [g[0] * 0.995 / mag, g[1] * 0.995 / mag];
  if (Math.abs(1 - g[0]) < 1e-3 && Math.abs(g[1]) < 1e-3) return;
  const z = zFromGamma(g);
  if (!Number.isFinite(z[0]) || !Number.isFinite(z[1])) return;
  state.r = Math.min(Math.max(z[0], 0.02), 30); state.x = Math.max(-6, Math.min(6, z[1]));
  if (state.whole) { state.r = z[0]; }
  rSlider.value = Math.log10(Math.abs(state.r) || 0.02); xSlider.value = state.x;
  redraw();
}
function chartEvent(ev) {
  const rect = chartCanvas.getBoundingClientRect();
  const w = chartCanvas.width, half = state.whole ? 2.4 : 1.15, scale = w / 2 / half;
  const px = (ev.clientX - rect.left) * w / rect.width, py = (ev.clientY - rect.top) * w / rect.height;
  setFromGamma([(px - w / 2) / scale, -(py - w / 2) / scale]);
}
let dragging = null, last = null;
chartCanvas.addEventListener('pointerdown', (e) => { dragging = 'chart'; chartCanvas.setPointerCapture(e.pointerId); chartEvent(e); });
sphereCanvas.addEventListener('pointerdown', (e) => { dragging = 'sphere'; last = [e.clientX, e.clientY]; sphereCanvas.setPointerCapture(e.pointerId); });
window.addEventListener('pointermove', (e) => {
  if (dragging === 'chart') chartEvent(e);
  else if (dragging === 'sphere') {
    state.yaw += (e.clientX - last[0]) * 0.01; state.pitch = Math.max(-1.5, Math.min(1.5, state.pitch + (e.clientY - last[1]) * 0.01));
    last = [e.clientX, e.clientY]; drawSphere();
  }
});
window.addEventListener('pointerup', () => { dragging = null; });
rSlider.addEventListener('input', () => { state.r = Math.pow(10, parseFloat(rSlider.value)); redraw(); });
xSlider.addEventListener('input', () => { state.x = parseFloat(xSlider.value); redraw(); });
document.getElementById('whole').addEventListener('change', (e) => { state.whole = e.target.checked; redraw(); });
document.getElementById('ray').addEventListener('change', (e) => { state.ray = e.target.checked; drawSphere(); });

// ---------- a self-test that runs on load, so a broken page shows up ----------
function selfTest() {
  const results = [];
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  const g = gammaFromZ([2, 3]), z = zFromGamma(g);
  results.push(['z -> Gamma -> z round trip', close(z[0], 2) && close(z[1], 3)]);
  results.push(['match is the north pole', toSphere([0, 0]).every((v, k) => close(v, [0, 0, 1][k]))]);
  results.push(['unit circle is the equator', close(toSphere([0.6, 0.8])[2], 0)]);
  const onSphere = [[0.3, -0.4], [1.7, 0.2], [0, 0]].every((p) => { const s = toSphere(p); return close(Math.hypot(s[0], s[1], s[2]), 1); });
  results.push(['lifted points are on the unit sphere', onSphere]);
  const worst = Math.max(...[0.2, 1, 5].map((r) => planeResidual(resistanceCircle(r))), ...[0.5, -2, 3].map((x) => planeResidual(reactanceCircle(x))));
  results.push([`circles stay circles (worst plane residual ${worst.toExponential(1)})`, worst < 1e-12]);
  const ok = results.every((r) => r[1]);
  document.getElementById('selfTest').textContent = (ok ? 'self-test passed:' : 'SELF-TEST FAILED:') + '\n' + results.map((r) => `  ${r[1] ? 'ok  ' : 'FAIL'} ${r[0]}`).join('\n');
}

selfTest();
setFromGamma(currentGamma());
