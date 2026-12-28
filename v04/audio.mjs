// Avaruusseikkailu 0.4: all sound is computed here from simple physical models, no samples and no bare oscillators.
// The loops are rendered once into buffers while the start screen is open and then only mixed, so flying costs almost no CPU.
//   turbine: blade-passing partials of two shafts with wandering speed; rumble: brown noise with combustion surges;
//   jet: turbulent exhaust noise with skewed pressure spikes ("crackle"); wind: slow gusts over pink noise.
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
  // Machinery of a base, heard when close: a slow drill with load knocks.
  drill(sr) {
    const n = sr * 4, f = sr >> 1, d = new Float32Array(n + f); let l = 0, m = 0, k = 0;
    for (let i = 0; i < d.length; i++) { const t = i / sr, ph = (t * 1.5) % 1; if (rnd() < 26 / sr) k = rnd(); k *= 1 - 60 / sr; l += (nse() - l) * .05; m += (nse() - m) * .3; d[i] = l * 1.6 * (.6 + .4 * Math.sin(ph * 6.28)) + m * k * .5 + (ph < .04 ? l * 4 : 0); }
    return norm(loopFold(d, n, f), .7);
  },
};
const ONCE = ['clang', 'thud', 'servo', 'scan', 'cargo', 'find'];

let AC = null, master = null, rev = null, on = false, ready = false; const buf = {}, node = {}; let boostG = 0, spool = 0;
export function init() {
  if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .2;
  master = AC.createGain(); master.gain.value = 0; master.connect(comp); comp.connect(AC.destination);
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
function loop(name, type, freq, q, pan, offset) {
  const s = AC.createBufferSource(); s.buffer = buf[name]; s.loop = true; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = AC.createGain(); g.gain.value = 0;
  s.connect(f); f.connect(g); if (AC.createStereoPanner && pan) { const p = AC.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(master); } else g.connect(master);
  s.start(0, offset || 0); return {s, f, g};
}
function start() {
  // Left and right engine are the same buffer at different points and speeds, which gives real width.
  node.turL = loop('turbine', 'lowpass', 1800, .5, -.45, 0); node.turR = loop('turbine', 'lowpass', 1800, .5, .45, 1.7);
  node.jetL = loop('jet', 'lowpass', 600, .4, -.5, 0); node.jetR = loop('jet', 'lowpass', 600, .4, .5, 2.3);
  node.rum = loop('rumble', 'lowpass', 190, .6, 0, 0); node.burn = loop('jet', 'lowpass', 900, .5, 0, 3.1);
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
// Called every frame, applied 20 times a second. air: 0 in space, 1 at sea level.
export function step(dt, thr, boost, speed, air, agl, heat, landed, drill) {
  if (!ready || !on) return;
  spool += ((landed ? .12 : .22 + thr * .78) - spool) * Math.min(1, dt * 1.1);       // turbines have inertia
  boostG += ((boost && !landed ? 1 : 0) - boostG) * Math.min(1, dt * (boost ? 5 : 2.2));
  acc += dt; if (acc < .05) return; acc = 0;
  const near = agl < 80 ? 1 - agl / 80 : 0, inside = .55 + .45 * air;                 // in vacuum only the hull carries sound
  const pitch = .5 + spool * .62 + boostG * .12, tg = (.035 + spool * .075) * inside, jg = spool * spool * .30 * inside * (1 + near * .5);
  set(node.turL.s.playbackRate, pitch * .994, .12); set(node.turR.s.playbackRate, pitch * 1.007, .12);
  set(node.turL.g.gain, tg, .1); set(node.turR.g.gain, tg, .1); set(node.turL.f.frequency, 700 + spool * 2600 * (.35 + .65 * air), .15); set(node.turR.f.frequency, 700 + spool * 2600 * (.35 + .65 * air), .15);
  set(node.jetL.g.gain, jg, .12); set(node.jetR.g.gain, jg, .12); const jf = (260 + spool * 1500) * (.3 + .7 * air) + near * 500; set(node.jetL.f.frequency, jf, .12); set(node.jetR.f.frequency, jf * 1.06, .12);
  set(node.jetL.s.playbackRate, .75 + spool * .3, .2); set(node.jetR.s.playbackRate, .72 + spool * .3, .2);
  set(node.rum.g.gain, .16 + spool * .34 + boostG * .25, .15); set(node.rum.s.playbackRate, .7 + spool * .5, .2);
  set(node.burn.g.gain, boostG * .55 * inside, .06); set(node.burn.f.frequency, 500 + 1700 * air + boostG * 500, .1); set(node.burn.s.playbackRate, .62, .1);
  const w = Math.min(1, speed / 900) * air; set(node.wind.g.gain, w * .34 + (landed ? .07 * air : 0), .2); set(node.wind.f.frequency, 260 + Math.min(1600, speed * 1.5), .25);
  set(node.heat.g.gain, heat * .9, .15); set(node.heat.s.playbackRate, 1.3 + heat * .5, .2);
  set(node.drill.g.gain, drill * .35, .2);
}
