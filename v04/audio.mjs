// Avaruusseikkailu 0.4: all sound is computed here from simple physical models, no samples and no bare oscillators.
// The loops are rendered once into buffers while the start screen is open and then only mixed, so flying costs almost no CPU.
//   turbine: blade-passing partials of two shafts with wandering speed; rumble: brown noise with combustion surges;
//   jet: turbulent exhaust noise with skewed pressure spikes; rocket: N-wave shock trains ("crackle"), overdriven; wind: slow gusts.
const SEED = {v: 12345};
const rnd = () => { SEED.v = (SEED.v * 1664525 + 1013904223) >>> 0; return SEED.v / 4294967296; };
const nse = () => rnd() * 2 - 1;

// Fold the tail over the head so the loop has no click.
function loopFold(d, n, fade) { for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k); } return d.subarray(0, n); }
function norm(d, peak) { let m = 1e-9, a = 0; for (const v of d) a += v; a /= d.length; for (let i = 0; i < d.length; i++) { d[i] -= a; m = Math.max(m, Math.abs(d[i])); } for (let i = 0; i < d.length; i++) d[i] *= peak / m; return d; }

export const RENDER = {
  turbine(sr) {
    const n = sr * 4, f = sr >> 1, d = new Float32Array(n + f), P = [];
    // Blade-passing tones of a low and a high pressure shaft, each split into slightly different blades.
    for (const [base, g] of [[310, 1], [523, .7], [842, .5], [1377, .32], [2210, .16]]) for (let k = 0; k < 7; k++) P.push({w: base * (1 + nse() * .012), p: rnd() * 6.28, a: g * (.4 + rnd() * .6), r: .1 + rnd() * .5, q: rnd() * 6.28});
    let hiss = 0, wob = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr; wob += nse() * .0006 - wob * .0004; let s = 0;
      for (const o of P) { o.p += 6.2831853 * o.w * (1 + wob * .02) / sr + nse() * .05; s += Math.sin(o.p) * o.a * (.65 + .35 * Math.sin(6.28 * o.r * t + o.q)); }
      hiss += (nse() - hiss) * .35; d[i] = s * .1 * (1 + hiss * .8) + hiss * .5;
    }
    return norm(loopFold(d, n, f), .8);
  },
  rumble(sr) {
    const n = sr * 5, f = sr, d = new Float32Array(n + f); let b = 0, l = 0, surge = 0, sg = 0;
    for (let i = 0; i < d.length; i++) {
      if (rnd() < 14 / sr) sg = .5 + rnd(); sg *= 1 - 9 / sr; surge += (sg - surge) * .002;
      b += nse() * .06 - b * .006; l += (b - l) * .06; d[i] = l * (.7 + surge * .8) + (b - l) * .12;
    }
    return norm(loopFold(d, n, f), .9);
  },
  jet(sr) {
    const n = sr * 5, f = sr, d = new Float32Array(n + f); const p = [0, 0, 0]; let e = 0, hp = 0;
    for (let i = 0; i < d.length; i++) {
      const w = nse(); p[0] = .985 * p[0] + w * .10; p[1] = .93 * p[1] + w * .22; p[2] = .6 * p[2] + w * .25;
      if (rnd() < 90 / sr) e = .5 + rnd() * rnd() * 2.5;           // shock front: fast rise, slower release
      e *= 1 - 700 / sr; const s = p[0] + p[1] + p[2] * .5; hp += (s - hp) * .004;
      d[i] = Math.tanh((s - hp) * .9 + e * .5);
    }
    return norm(loopFold(d, n, f), .85);
  },
  wind(sr) {
    const n = sr * 6, f = sr, d = new Float32Array(n + f); let a = 0, b = 0, g = 0, gt = .5;
    for (let i = 0; i < d.length; i++) { if (rnd() < 1.5 / sr) gt = .3 + rnd() * .7; g += (gt - g) * .00006; a += (nse() - a) * .12; b += (a - b) * .02; d[i] = (a - b) * (.35 + g); }
    return norm(loopFold(d, n, f), .8);
  },
  // Rocket: a train of steep pressure fronts over torn low noise, overdriven. This is the ripping sound:
  // each front is an N-wave (jump up, straight fall below zero, jump back), and they come in uneven bursts.
  rocket(sr) {
    const n = sr * 6, f = sr, d = new Float32Array(n + f); let a = 0, b = 0, c = 0, burst = .6, bt = .6, hp = 0;
    for (let i = 0; i < d.length; i++) { const w = nse(); a += (w - a) * .03; b += (a - b) * .03; c += (w - c) * .22; if (rnd() < 11 / sr) bt = .25 + rnd() * 1.1; burst += (bt - burst) * .0009; d[i] = (b * 13 + a * 2.6) * (.6 + burst * .5) + c * .32 * burst; }
    for (let t = 0; t < d.length;) { const amp = .35 + rnd() * rnd() * 2.6, len = (sr * (.0012 + rnd() * .0062)) | 0; for (let i = 0; i < len && t + i < d.length; i++) d[t + i] += amp * (1 - 2 * i / len); t += len + (sr * rnd() * rnd() * .016) | 0; }
    for (let i = 0; i < d.length; i++) { hp += (d[i] - hp) * .006; d[i] = Math.tanh((d[i] - hp) * 1.5); }
    return norm(loopFold(d, n, f), .92);
  },
  // Afterburner lighting: a cough of unburnt fuel, the blast, then tearing air that settles.
  ignite(sr) {
    const n = sr * 2.4 | 0, d = new Float32Array(n); let a = 0, b = 0, p = 0, e = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, u = t - .07, w = nse(); a += (w - a) * (.05 + .4 * Math.exp(-Math.max(0, u) * 5)); b += (w - b) * .03; if (u > 0 && rnd() < (420 * Math.exp(-u * 2) + 20) / sr) e = .6 + rnd() * 1.6; e *= 1 - 900 / sr;
      p += 6.2832 * (34 + 70 * Math.exp(-Math.max(0, u) * 11)) / sr; d[i] = u < 0 ? a * .8 * t / .07 : Math.tanh((Math.sin(p) * 1.8 * Math.exp(-u * 3.4) + a * 3.2 * Math.exp(-u * 2.2) + b * 7 * Math.exp(-u * 1.7) + e * 1.1 * Math.exp(-u * 1.6)) * 1.5) * Math.min(1, (n - i) / sr * 3); }
    return norm(d, .95);
  },
  // Sonic boom: the two fronts of the ship's pressure wave and the rumble rolling away.
  boom(sr) {
    const n = sr * 3 | 0, d = new Float32Array(n); let l = 0, m = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = nse(); l += (w - l) * .02; m += (w - m) * .2; let s = 0; for (const t0 of [.02, .115]) { const u = t - t0; if (u > 0) s += (1 - u * 22) * Math.exp(-u * 26) * 1.7 + m * Math.exp(-u * 45) * 1.6; } d[i] = Math.tanh(s * 1.4) + l * 5 * Math.exp(-t * 1.5) * Math.min(1, t * 9); }
    return norm(d, .95);
  },
  // Steering thruster: a short hard hiss with a valve click.
  puff(sr) {
    const n = sr * .38 | 0, d = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = nse(); a += (w - a) * .45; d[i] = (w - a * .6) * Math.min(1, t * 260) * Math.exp(-t * 13) + (t < .004 ? w : 0); }
    return norm(d, .5);
  },
  // Call of the drifting bells: breathy, sliding, far away.
  call(sr) {
    const n = sr * 3.4 | 0, d = new Float32Array(n); let p = 0, q = 0, l = 0; for (let i = 0; i < n; i++) { const t = i / n, w = nse(); const f = 190 + 120 * Math.sin(t * 3.14) + 34 * Math.sin(t * 9) + l * 60; l += (w - l) * .002; p += 6.2832 * f / sr; q += 6.2832 * f * 1.503 / sr; const e = Math.sin(t * 3.1416) ** 2; d[i] = (Math.sin(p + .7 * Math.sin(p)) + .5 * Math.sin(q) + l * 20) * e; }
    return norm(d, .4);
  },
  // Struck metal: inharmonic plate modes with an impact burst.
  clang(sr) {
    const d = new Float32Array(sr * 1.6 | 0), M = [];
    for (const [r, a, t] of [[1, 1, .5], [1.58, .7, .4], [2.24, .8, .3], [2.92, .5, .24], [3.65, .4, .16], [4.9, .3, .1], [6.3, .25, .06]]) M.push([172 * r * (1 + nse() * .01), a, t, rnd() * 6]);
    let l = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; let s = 0; for (const [f, a, q, p] of M) s += Math.sin(6.2832 * f * t + p) * a * Math.exp(-t / q); l += (nse() - l) * .3; d[i] = s * .3 * Math.min(1, t * 900) + l * Math.exp(-t * 70) * 1.4; }
    return norm(d, .8);
  },
  thud(sr) {
    const d = new Float32Array(sr * .9 | 0); let l = 0, p = 0;
    for (let i = 0; i < d.length; i++) { const t = i / sr; p += 6.2832 * (42 + 60 * Math.exp(-t * 26)) / sr; l += (nse() - l) * .07; d[i] = Math.sin(p) * Math.exp(-t * 8) + l * 2.2 * Math.exp(-t * 16) + l * .8 * Math.exp(-t * 4); }
    return norm(d, .9);
  },
  // Hydraulics and hatch: filtered noise with a moving resonance.
  servo(sr) {
    const n = sr * 1.3 | 0, d = new Float32Array(n); let x = 0, v = 0;
    for (let i = 0; i < n; i++) { const t = i / n, f = 240 + 520 * Math.sin(t * 3.14) + 40 * Math.sin(i / sr * 60), k = 2 * Math.sin(3.1416 * f / sr); const w = nse(); v += k * (w * .5 - x - v * .12); x += k * v; d[i] = x * Math.min(1, t * 12) * Math.min(1, (1 - t) * 8); }
    return norm(d, .5);
  },
  // Radar pulse: a soft low swell with a bright mineral shimmer that answers after it.
  scan(sr) {
    const n = sr * 2.6 | 0, d = new Float32Array(n), G = []; for (let k = 0; k < 26; k++) G.push([700 + rnd() * 2600, .25 + rnd() * 1.1, rnd() * 6.28, .3 + rnd() * .7]);
    let p = 0, l = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += 6.2832 * (62 + 46 * Math.exp(-t * 3)) / sr; l += (nse() - l) * (.01 + .12 * Math.exp(-t * 2)); let s = (Math.sin(p) + .4 * Math.sin(2.01 * p)) * Math.min(1, t * 25) * Math.exp(-t * 2.4) * .9 + l * 1.4 * Math.exp(-t * 3);
      for (const [f, t0, q, a] of G) if (t > t0) s += Math.sin(6.2832 * f * (t - t0) + q) * a * .05 * Math.min(1, (t - t0) * 200) * Math.exp(-(t - t0) * 7); d[i] = s; }
    return norm(d, .75);
  },
  // Cargo sliding into the hold: a run of small mineral knocks.
  cargo(sr) {
    const n = sr * 1.1 | 0, d = new Float32Array(n), H = []; for (let k = 0; k < 22; k++) H.push([rnd() * rnd() * .8, 380 + rnd() * 1500, .2 + rnd() * .8]);
    for (const [t0, f, a] of H) { let l = 0; for (let i = t0 * sr | 0; i < n; i++) { const t = i / sr - t0; if (t > .16) break; l += (nse() - l) * .5; d[i] += a * (Math.sin(6.2832 * f * t) * Math.exp(-t * 60) + Math.sin(6.2832 * f * 2.73 * t) * .4 * Math.exp(-t * 90) + l * Math.exp(-t * 150)); } }
    return norm(d, .6);
  },
  // Discovery: bowed-glass chord, slow attack, many detuned partials.
  find(sr) {
    const n = sr * 4 | 0, d = new Float32Array(n), P = []; for (const [f, t0] of [[146.8, 0], [220, .15], [293.7, .35], [440, .6], [554.4, .9]]) for (let h = 1; h < 5; h++) for (let k = 0; k < 3; k++) P.push([f * h * (1 + nse() * .003), t0, rnd() * 6.28, 1 / (h * h) / (1 + f / 300)]);
    for (let i = 0; i < n; i++) { const t = i / sr; let s = 0; for (const [f, t0, q, a] of P) if (t > t0) { const u = t - t0; s += Math.sin(6.2832 * f * t + q) * a * (1 - Math.exp(-u * 5)) * Math.exp(-u * 1.1); } d[i] = s * Math.min(1, (n - i) / sr * 3); }
    return norm(d, .55);
  },
  // Turret: a short heavy thump with a crack on top.
  gun(sr) {
    const n = sr * .34 | 0, d = new Float32Array(n); let l = 0, m = 0, p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += 6.2832 * (58 + 190 * Math.exp(-t * 42)) / sr; l += (nse() - l) * (.08 + .5 * Math.exp(-t * 60)); m += (l - m) * .25; d[i] = Math.tanh(2.4 * (Math.sin(p) * Math.exp(-t * 16) + l * 2.2 * Math.exp(-t * 26) + m * .9 * Math.exp(-t * 9))) * Math.min(1, t * 2500) * Math.min(1, (n - i) / 400); }
    return norm(d, .7);
  },
  // Machinery of a base, heard when close: a slow drill with load knocks.
  drill(sr) {
    const n = sr * 4, f = sr >> 1, d = new Float32Array(n + f); let l = 0, m = 0, k = 0;
    for (let i = 0; i < d.length; i++) { const t = i / sr, ph = (t * 1.5) % 1; if (rnd() < 26 / sr) k = rnd(); k *= 1 - 60 / sr; l += (nse() - l) * .05; m += (nse() - m) * .3; d[i] = l * 1.6 * (.6 + .4 * Math.sin(ph * 6.28)) + m * k * .5 + (ph < .04 ? l * 4 : 0); }
    return norm(loopFold(d, n, f), .7);
  },
};
const ONCE = ['ignite', 'boom', 'puff', 'call', 'clang', 'thud', 'servo', 'scan', 'cargo', 'find', 'gun'];

let AC = null, master = null, rev = null, on = false, ready = false; const buf = {}, node = {}; let boostG = 0, spool = 0, drive = null, wasBoost = false, wasFast = false, puffT = 0, callT = 12;
export function init() {
  if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .2;
  master = AC.createGain(); master.gain.value = 0; master.connect(comp); comp.connect(AC.destination);
  // Engines share one overdriven bus. The curve adds the upper harmonics that a phone speaker can actually play.
  drive = AC.createGain(); const ws = AC.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(2.6 * x + .35 * x * x) / Math.tanh(2.6); } ws.curve = cv; ws.oversample = '2x';
  const body = AC.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 420; body.Q.value = .7; body.gain.value = 5; const edge = AC.createBiquadFilter(); edge.type = 'peaking'; edge.frequency.value = 1900; edge.Q.value = .6; edge.gain.value = 4; const dc = AC.createBiquadFilter(); dc.type = 'highpass'; dc.frequency.value = 28;
  drive.connect(ws); ws.connect(dc); dc.connect(body); body.connect(edge); edge.connect(master);
  // Open-air reverb: decaying noise, darker with time, different in each ear.
  const sr = AC.sampleRate, ir = AC.createBuffer(2, sr * 2.4 | 0, sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; l += (nse() - l) * (.5 * Math.exp(-t * 2) + .03); d[i] = l * Math.exp(-t * 2.6); } }
  const conv = AC.createConvolver(); conv.buffer = ir; rev = AC.createGain(); rev.gain.value = .5; rev.connect(conv); conv.connect(master);
  prepare(() => { for (const k in raw) { const b = AC.createBuffer(1, raw[k].length, SR); b.getChannelData(0).set(raw[k]); buf[k] = b; delete raw[k]; } start(); });
}
// Renders the buffers one per time slice. Call at page load; needs no tap.
const SR = 32000, raw = {}, names = Object.keys(RENDER); let running = false, done = null;
export function prepare(cb) {
  if (cb) done = cb; if (running) return; if (!names.length) { if (done) { done(); done = null; } return; }
  running = true; const next = () => { const k = names.shift(); if (k) { raw[k] = RENDER[k](SR); setTimeout(next, 16); } else { running = false; if (done) { done(); done = null; } } };
  setTimeout(next, 60);
}
function loop(name, type, freq, q, pan, offset, out = master) {
  const s = AC.createBufferSource(); s.buffer = buf[name]; s.loop = true; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = AC.createGain(); g.gain.value = 0;
  s.connect(f); f.connect(g); if (AC.createStereoPanner && pan) { const p = AC.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
  s.start(0, offset || 0); return {s, f, g};
}
function start() {
  // Left and right engine are the same buffer at different points and speeds, which gives real width.
  node.turL = loop('turbine', 'lowpass', 1800, .5, -.45, 0); node.turR = loop('turbine', 'lowpass', 1800, .5, .45, 1.7);
  node.jetL = loop('jet', 'lowpass', 600, .4, -.5, 0, drive); node.jetR = loop('jet', 'lowpass', 600, .4, .5, 2.3, drive);
  node.rkL = loop('rocket', 'lowpass', 900, .5, -.35, 0, drive); node.rkR = loop('rocket', 'lowpass', 900, .5, .35, 3.1, drive); node.lift = loop('rocket', 'bandpass', 700, .5, 0, 1.3);
  node.rum = loop('rumble', 'lowpass', 190, .6, 0, 0, drive); node.burn = loop('rocket', 'lowpass', 2600, .5, 0, 4.4, drive);
  node.wind = loop('wind', 'bandpass', 500, .5, 0, 0); node.heat = loop('rumble', 'lowpass', 420, .4, 0, 2); node.drill = loop('drill', 'lowpass', 1100, .5, 0, 0);
  node.jetL.g.connect(rev); node.jetR.g.connect(rev); ready = true;
}
export function setOn(v) { on = v; if (!AC) return; if (AC.state === 'suspended' && v) AC.resume(); master.gain.setTargetAtTime(v ? .85 : 0, AC.currentTime, .08); }
export const isOn = () => on;
export function suspend(v) { if (AC) { if (v) AC.suspend(); else if (on) AC.resume(); } }
export function play(name, gain = 1, rate = 1, delay = 0) {
  if (!ready || !on || !ONCE.includes(name)) return; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); g.connect(master); g.connect(rev); s.start(AC.currentTime + delay);
}
const set = (p, v, tc) => p.setTargetAtTime(v, AC.currentTime, tc);
let acc = 0;
// Called every frame, applied 20 times a second. e: {thr, boost, speed, air (0 space .. 1 sea level), agl, heat, landed, drill, hover, steer}
export function step(dt, e) {
  if (!ready || !on) return; const {thr, boost, speed, air, agl, heat, landed, drill, hover} = e, burn = boost && !landed;
  spool += ((landed ? .1 : .2 + thr * .8) - spool) * Math.min(1, dt * (thr > spool ? 1.7 : 1));       // turbines have inertia
  boostG += ((burn ? 1 : 0) - boostG) * Math.min(1, dt * (burn ? 7 : 2.4));
  if (burn && !wasBoost) play('ignite', .55 + .35 * air); wasBoost = burn;
  const fast = speed > 345 && air > .3; if (fast && !wasFast) play('boom', .8 * air); if (fast || speed < 300) wasFast = fast;
  puffT -= dt; if (e.steer > .55 && puffT < 0 && (air < .5 || hover > .3 || speed < 120)) { puffT = .22 + rnd() * .25; play('puff', .22, .8 + rnd() * .5); }
  callT -= dt; if (callT < 0) { callT = 14 + rnd() * 22; if (air > .5 && agl < 900) play('call', .16, .7 + rnd() * .7); }
  acc += dt; if (acc < .05) return; acc = 0;
  const near = agl < 80 ? 1 - agl / 80 : 0, inside = .6 + .4 * air, p = spool, full = Math.max(0, p - .25) / .75;                 // in vacuum only the hull carries sound
  const pitch = .5 + p * .62 + boostG * .12, tg = (.05 + p * .06) * inside * (1 - boostG * .4), open = .35 + .65 * air;
  set(node.turL.s.playbackRate, pitch * .994, .12); set(node.turR.s.playbackRate, pitch * 1.007, .12);
  set(node.turL.g.gain, tg, .1); set(node.turR.g.gain, tg, .1); const tf = 700 + p * 2600 * open; set(node.turL.f.frequency, tf, .15); set(node.turR.f.frequency, tf, .15);
  const jg = p * p * .22 * inside * (1 + near * .5), jf = (300 + p * 1700) * open + near * 500; set(node.jetL.g.gain, jg, .12); set(node.jetR.g.gain, jg, .12); set(node.jetL.f.frequency, jf, .12); set(node.jetR.f.frequency, jf * 1.06, .12);
  // The tear grows with thrust and takes over with the burner.
  const rg = (full * full * .55 + boostG * .5) * inside, rf = (500 + full * 2200 + boostG * 3200) * open; set(node.rkL.g.gain, rg, .08); set(node.rkR.g.gain, rg, .08); set(node.rkL.f.frequency, rf, .1); set(node.rkR.f.frequency, rf * 1.1, .1);
  set(node.rkL.s.playbackRate, .72 + full * .22 + boostG * .1, .15); set(node.rkR.s.playbackRate, .69 + full * .22 + boostG * .1, .15);
  set(node.rum.g.gain, .14 + p * .34 + boostG * .3, .12); set(node.rum.s.playbackRate, .7 + p * .5, .2);
  set(node.burn.g.gain, boostG * .8 * inside, .05); set(node.burn.f.frequency, 900 + 4200 * air, .1); set(node.burn.s.playbackRate, .5, .1);
  set(node.lift.g.gain, hover * .34 * (.6 + near * .7), .08); set(node.lift.s.playbackRate, 1.1, .1);
  const w = Math.min(1, speed / 900) * air; set(node.wind.g.gain, w * .4 + (landed ? .07 * air : 0), .2); set(node.wind.f.frequency, 260 + Math.min(1600, speed * 1.5), .25);
  set(node.heat.g.gain, heat * 1.0, .15); set(node.heat.s.playbackRate, 1.3 + heat * .5, .2);
  set(node.drill.g.gain, drill * .35, .2);
}
