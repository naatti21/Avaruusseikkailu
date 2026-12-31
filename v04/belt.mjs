// Avaruusseikkailu 0.4: the asteroid belt above every planet. Pure rules (no DOM, no three.js).
// Ore rocks, wrecks, short raids by the old builders' guard drones and four kinds of space missions.
// The player flies; the turrets aim and fire by themselves. Everything lives in fixed pools: step() allocates nothing.
import {hash} from './terrain.mjs';

export const AT = {x: 30000, y: 101000, z: 38000};      // centre of the belt
export const R = 8000;               // rocks lie within this distance (m)
export const THICK = 1100;           // and this far above or below the plane
export const EDGE = 9500;            // inside this the belt is "on"
export const CRUISE = 460;           // top speed among the rocks (m/s)
export const ROCKS = 230;
export const ORES = 46;
export const DRONES = 6;
export const SHOTS = 28;
export const BOLTS = 14;
export const LOOT = 36;
export const RANGE = [0, 750, 850, 1000];      // turret reach by level
export const POWER = [0, 5, 8, 12];            // damage per second
export const SHIELD = 5;             // hits the ship can take in one raid
export const POINTS = 10;            // measuring points round a wreck
export const HULL = 12;              // hits the escorted freighter can take
export const RAID_TIME = 32;         // the guards give up after this
export const KINDS = ['metalli', 'vesi', 'kide', 'energia'];

export const TYPES = {
  dig: {name: 'Louhintaurakka', what: 'Hajota viisi malmikiveä. Lennä lähelle, tykit hoitavat ampumisen.', col: '#ffb45a', say: 'Tilaaja odottaa malmia, ja laiva lähtee pian.'},
  escort: {name: 'Rahtilaivan saatto', what: 'Pysy rahtilaivan lähellä vyön läpi. Tykkisi torjuvat vartijat, kunhan olet kantaman sisällä.', col: '#7ad4ff', say: 'Vartijat hyökkäävät kaiken kimppuun, mikä liikkuu hitaasti.'},
  wreck: {name: 'Hylyn tutkinta', what: 'Lennä hylyn ympäri: kymmenen mittauspistettä, ensin toista kylkeä ja sitten takaisin.', col: '#c9a4ff', say: 'Hylky on vanhempi kuin Kuura. Kukaan ei tiedä, kenen se oli.'},
  hunt: {name: 'Vartijaparvi', what: 'Kaksi lyhyttä aaltoa. Väistele hehkuvia ammuksia, tykit ampuvat itse.', col: '#ff8a7a', say: 'Parvi on asettunut reitille. Raivaa se pois.'},
};
export const ORDER = Object.keys(TYPES);

const wreckAt = [[-3900, 260, -2600, .5], [4300, -340, 2900, 2.2]];
// The same rocks every time on a planet; the ore comes back when the field is made again.
export function create(planet) {
  const f = {planet, on: false, t: 0, rocks: [], drones: [], shots: [], bolts: [], loot: [], wrecks: [], ev: [], evN: 0, next: 70, raid: 0, alive: 0, wave: 0, shield: SHIELD, cool: 0, aim: -1, aimRock: -1, aimT: 0, ax: 0, ay: 0, az: -1, firing: 0, broken: 0, killed: 0, guard: null, dirty: true, hitT: 0, side: 0, volley: 0};
  for (let i = 0; f.rocks.length < ROCKS; i++) {
    const h = k => hash(i * 3.7 + k * 17 + 5, planet * 31 + k * 5 + 2), ore = f.rocks.length < ORES, a = h(1) * 6.283, d = Math.sqrt(h(2)) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, y = (h(3) + h(4) - 1) * THICK * (ore ? .8 : 1);
    const big = !ore && f.rocks.length < ORES + 26, s = ore ? 24 + h(5) * 26 : big ? 130 + h(5) * 170 : 16 + h(5) * h(6) * 90;
    if (wreckAt.some(w => Math.hypot(w[0] - x, w[1] - y, w[2] - z) < 430 + s) || f.rocks.some(q => (q.s > 100 || big) && Math.hypot(q.x - x, q.y - y, q.z - z) < (q.s + s) * 1.15)) continue;
    f.rocks.push({x, y, z, s, ore: ore ? 1 + Math.floor(h(7) * 4) : 0, hp: ore ? 12 + s * .22 : 0, full: ore ? 12 + s * .22 : 0, flash: 0, gone: false, a: h(8) * 6.283, w: (h(9) - .5) * (big ? .03 : .22), ex: .7 + h(10) * .6, ey: .7 + h(11) * .5});
  }
  for (const [x, y, z, h] of wreckAt) f.wrecks.push({x, y, z, h, scan: 0, done: false});
  for (let i = 0; i < DRONES; i++) f.drones.push({on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hp: 0, full: 1, a: 0, w: 1, r: 300, fire: 0, flash: 0, flee: false});
  for (let i = 0; i < SHOTS; i++) f.shots.push({on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0});
  for (let i = 0; i < BOLTS; i++) f.bolts.push({on: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, t: 0, side: 0});
  for (let i = 0; i < LOOT; i++) f.loot.push({on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, k: 0, n: 0, t: 0});
  return f;
}
// A searched wreck is empty for twenty minutes. book: {'planet:wreck': time}, kept in the save.
export const REFILL = 20 * 60e3;
export function wreckState(f, book, now) { for (let i = 0; i < f.wrecks.length; i++) { const t = book[f.planet + ':' + i] || 0; f.wrecks[i].done = now >= t && now - t < REFILL; } }
export const dist = S => Math.hypot(S.x - AT.x, S.y - AT.y, S.z - AT.z);
// Speed limit near the belt: brakes a ship that arrives from orbit, and lets it leave again.
export const limit = (d, vmax, engine) => Math.min(vmax, CRUISE * (.6 + .4 * engine) + Math.max(0, d - EDGE) * .16);
const emit = (f, id, a = 0, b = 0) => { let e = f.ev[f.evN]; if (!e) e = f.ev[f.evN] = {id: '', a: 0, b: 0}; e.id = id; e.a = a; e.b = b; f.evN++; };

function drop(f, x, y, z, k, n, cnt) {
  for (let i = 0, c = 0; i < LOOT && c < cnt; i++) { const l = f.loot[i]; if (l.on) continue; c++; const a = f.t * 7 + c * 2.4; l.on = true; l.x = x; l.y = y; l.z = z; l.vx = Math.cos(a) * 46; l.vy = Math.sin(a * 1.7) * 30; l.vz = Math.sin(a) * 46; l.k = k; l.n = n; l.t = 0; }
}
// Guards appear in a ring round what they attack.
export function raid(f, S, count, level) {
  const g = f.guard || S, gx = f.guard ? g.x : S.x - AT.x, gy = f.guard ? g.y : S.y - AT.y, gz = f.guard ? g.z : S.z - AT.z; let n = 0;
  for (let i = 0; i < DRONES && n < count; i++) { const d = f.drones[i]; if (d.on) continue; const a = f.t * 3 + n * 6.283 / count; d.on = true; d.flee = false; d.x = gx + Math.cos(a) * 1500; d.y = gy + 300 - n * 120; d.z = gz + Math.sin(a) * 1500; d.vx = d.vy = d.vz = 0; d.hp = d.full = 15 + 6 * level; d.a = a; d.w = (n % 2 ? 1 : -1) * (.55 + .1 * n); d.r = 230 + n * 45; d.fire = 2.4 + n * .6; d.flash = 0; n++; }
  f.raid = 1e-3; f.wave = n; f.alive = n; f.shield = SHIELD; emit(f, 'raid', n);
}
function endRaid(f, id) { f.raid = 0; f.next = 150 + (f.t * 37 % 80); emit(f, id, f.wave); for (let i = 0; i < DRONES; i++) f.drones[i].flee = true; }

function damage(f, kind, i, amount) {
  if (kind === 1) { const d = f.drones[i]; if (!d.on) return; d.hp -= amount; d.flash = 1; if (d.hp <= 0) { d.on = false; f.killed++; f.alive--; emit(f, 'boom', i, 1); drop(f, d.x, d.y, d.z, f.killed % 2 ? 3 : 2, 12, 3); if (f.raid && f.alive <= 0) { drop(f, d.x, d.y, d.z, 4, 1, 2); endRaid(f, 'won'); } } return; }
  const r = f.rocks[i]; if (r.gone) return; r.hp -= amount; r.flash = 1; f.dirty = true;
  if (r.hp <= 0) { r.gone = true; f.broken++; emit(f, 'boom', i, 0); drop(f, r.x, r.y, r.z, r.ore - 1, Math.round(8 + r.s * .22), 5); if (f.broken % 6 === 0) drop(f, r.x, r.y, r.z, 4, 1, 1); }
}
// One frame of the belt around ship S. level: turret level 0..3. wide: half width of the ship. Events are left in f.ev[0..evN).
export function step(f, S, level, wide, dt, calm) {
  f.evN = 0; const sx = S.x - AT.x, sy = S.y - AT.y, sz = S.z - AT.z, here = sx * sx + sy * sy + sz * sz < EDGE * EDGE; if (here !== f.on) { f.on = here; emit(f, here ? 'enter' : 'leave'); if (!here) { for (let i = 0; i < DRONES; i++) f.drones[i].on = false; for (let i = 0; i < SHOTS; i++) f.shots[i].on = false; for (let i = 0; i < LOOT; i++) f.loot[i].on = false; for (let i = 0; i < BOLTS; i++) f.bolts[i].on = false; f.raid = 0; f.alive = 0; f.next = Math.max(f.next, 40); f.aim = f.aimRock = -1; } }
  if (!here) return; f.t += dt; f.hitT = Math.max(0, f.hitT - dt);
  const vx = S.f[0] * S.speed, vy = S.f[1] * S.speed, vz = S.f[2] * S.speed;
  // Raids only come to a ship that can defend itself, and never during another task.
  if (!f.raid && level > 0 && !calm && (f.next -= dt) < 0) raid(f, S, Math.min(DRONES, 2 + level), level);
  if (f.raid) { f.raid += dt; if (f.raid > RAID_TIME) endRaid(f, 'left'); }
  // Guards circle a point a little ahead of the ship, so that the pilot sees most of them, and shoot where it will be; a ship that keeps turning is not there.
  const g = f.guard, gx = g ? g.x : sx, gy = g ? g.y : sy, gz = g ? g.z : sz, gvx = g ? g.vx : vx, gvy = g ? 0 : vy, gvz = g ? g.vz : vz;
  for (let i = 0; i < DRONES; i++) {
    const d = f.drones[i]; if (!d.on) continue; d.flash = Math.max(0, d.flash - dt * 6); d.a += d.w * dt;
    let wx, wy, wz; if (d.flee) { wx = d.x * 2; wy = d.y + 4000; wz = d.z * 2; } else { const a = g ? 0 : 210; wx = gx + S.f[0] * a + Math.cos(d.a) * d.r + gvx * .6; wy = gy + S.f[1] * a + 70 + Math.sin(d.a * 1.6 + i) * 110; wz = gz + S.f[2] * a + Math.sin(d.a) * d.r + gvz * .6; }
    const ex = wx - d.x, ey = wy - d.y, ez = wz - d.z, e = Math.hypot(ex, ey, ez) || 1, sp = d.flee ? 700 : Math.min(760, e * 1.5), k = Math.min(1, dt * 2.6); d.vx += (ex / e * sp + (d.flee ? 0 : gvx) - d.vx) * k; d.vy += (ey / e * sp + (d.flee ? 0 : gvy) - d.vy) * k; d.vz += (ez / e * sp + (d.flee ? 0 : gvz) - d.vz) * k; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    if (d.flee) { if (e > 9e3 || (d.x - sx) ** 2 + (d.y - sy) ** 2 + (d.z - sz) ** 2 > 3500 ** 2) d.on = false; continue; }
    const qx = gx - d.x, qy = gy - d.y, qz = gz - d.z, q = Math.hypot(qx, qy, qz);
    if ((d.fire -= dt) < 0 && q < 900) {
      d.fire = 2.9 + (i % 3) * .4; f.volley++; const o = f.volley % 5 < 2 ? 0 : g ? 80 : 30, oa = f.volley * 2.4, ox = Math.cos(oa) * o, oy = Math.sin(oa) * o; for (let j = 0; j < SHOTS; j++) { const s = f.shots[j]; if (s.on) continue; const t = q / 420; s.on = true; s.t = 0; s.x = d.x; s.y = d.y; s.z = d.z; s.vx = (qx + ox) / t + gvx; s.vy = (qy + oy) / t + gvy; s.vz = (qz - ox) / t + gvz; emit(f, 'shot', q); break; }
    }
  }
  for (let j = 0; j < SHOTS; j++) {
    const s = f.shots[j]; if (!s.on) continue; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.t > 3.2) { s.on = false; continue; }
    // Relative path within the frame, so a fast shot cannot jump over the hull.
    const rx = s.x - sx, ry = s.y - sy, rz = s.z - sz, wx = (s.vx - vx) * dt, wy = (s.vy - vy) * dt, wz = (s.vz - vz) * dt, w2 = wx * wx + wy * wy + wz * wz || 1, u = Math.max(0, Math.min(1, (rx * wx + ry * wy + rz * wz) / w2)), hx = rx - wx * u, hy = ry - wy * u, hz = rz - wz * u;
    if (hx * hx + hy * hy + hz * hz < (wide + 5) ** 2) { s.on = false; if (f.hitT > 0) continue; f.hitT = .5; f.shield--; emit(f, 'hit', f.shield); if (f.shield <= 0 && f.raid) endRaid(f, 'lost'); continue; }
    if (g && (s.x - g.x) ** 2 + (s.y - g.y) ** 2 + (s.z - g.z) ** 2 < 38 * 38) { s.on = false; g.hp--; emit(f, 'cargo', g.hp); }
  }
  // Turrets: guards first, then the nearest ore. The target is kept until it is gone or out of reach.
  if (level > 0) {
    const reach = RANGE[level], r2 = reach * reach; f.aimT -= dt;
    if (f.aim >= 0) { const d = f.drones[f.aim]; if (!d.on || d.flee || (d.x - sx) ** 2 + (d.y - sy) ** 2 + (d.z - sz) ** 2 > r2) f.aim = -1; }
    if (f.aimRock >= 0) { const d = f.rocks[f.aimRock]; if (d.gone || f.aim >= 0 || Math.hypot(d.x - sx, d.y - sy, d.z - sz) - d.s > reach * .75) f.aimRock = -1; }
    if (f.aimT < 0 && f.aim < 0) { f.aimT = .15; let b = r2; for (let i = 0; i < DRONES; i++) { const d = f.drones[i]; if (!d.on || d.flee) continue; const q = (d.x - sx) ** 2 + (d.y - sy) ** 2 + (d.z - sz) ** 2; if (q < b) { b = q; f.aim = i; } }
      if (f.aim < 0 && f.aimRock < 0) { b = reach * .7; for (let i = 0; i < ORES; i++) { const d = f.rocks[i]; if (d.gone) continue; const q = Math.hypot(d.x - sx, d.y - sy, d.z - sz) - d.s; if (q < b) { b = q; f.aimRock = i; } } } }
    const T = f.aim >= 0 ? f.drones[f.aim] : f.aimRock >= 0 ? f.rocks[f.aimRock] : null; f.firing = Math.max(0, f.firing - dt * 4);
    if (T) {
      const dx = T.x - sx, dy = T.y - sy, dz = T.z - sz, d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * 12); f.ax += (dx / d - f.ax) * k; f.ay += (dy / d - f.ay) * k; f.az += (dz / d - f.az) * k; f.cool -= dt;
      if (f.cool < 0 && f.ax * dx + f.ay * dy + f.az * dz > d * .9) { f.cool = level > 2 ? .12 : .17; f.firing = 1; damage(f, f.aim >= 0 ? 1 : 0, f.aim >= 0 ? f.aim : f.aimRock, POWER[level] * (level > 2 ? .12 : .17)); emit(f, 'fire', d);
        for (let i = 0; i < BOLTS; i++) { const b = f.bolts[i]; if (b.on) continue; b.on = true; b.t = 0; b.x = sx; b.y = sy; b.z = sz; b.tx = T.x; b.ty = T.y; b.tz = T.z; b.side = f.side = f.side ? 0 : 1; break; } }
    }
  }
  for (let i = 0; i < BOLTS; i++) { const b = f.bolts[i]; if (b.on && (b.t += dt * 7) > 1) b.on = false; }
  for (let i = 0; i < ORES; i++) { const r = f.rocks[i]; if (r.flash > 0) { r.flash = Math.max(0, r.flash - dt * 5); f.dirty = true; } }
  // Loot drifts for a moment and then flies to the ship.
  for (let i = 0; i < LOOT; i++) {
    const l = f.loot[i]; if (!l.on) continue; l.t += dt; const dx = sx - l.x, dy = sy - l.y, dz = sz - l.z, d = Math.hypot(dx, dy, dz) || 1;
    if (l.t > .7 && d < 1400) { const v = 260 + l.t * 260, k = Math.min(1, dt * 5); l.vx += (dx / d * v + vx - l.vx) * k; l.vy += (dy / d * v + vy - l.vy) * k; l.vz += (dz / d * v + vz - l.vz) * k; }
    l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; if (l.t > .7 && d < 30 + (S.speed + 500) * dt) { l.on = false; emit(f, 'loot', l.k, l.n); } else if (l.t > 25) l.on = false;
  }
  // A wreck gives its parts when the ship stays close for a few seconds, outside missions.
  for (let i = 0; i < f.wrecks.length; i++) { const w = f.wrecks[i]; if (w.done || calm) continue; const near = (w.x - sx) ** 2 + (w.y - sy) ** 2 + (w.z - sz) ** 2 < 330 * 330; w.scan = Math.max(0, Math.min(1, w.scan + (near ? dt / 4 : -dt / 8))); if (w.scan >= 1) { w.done = true; emit(f, 'wreck', i); } }
}
// Pushes the ship out of rocks and wrecks. Writes [x, y, z] to out and returns true on contact.
export function collide(f, S, wide, out) {
  const x = S.x - AT.x, y = S.y - AT.y, z = S.z - AT.z;
  for (let i = 0; i < f.rocks.length; i++) { const r = f.rocks[i]; if (r.gone) continue; const dx = x - r.x, dy = y - r.y, dz = z - r.z, m = r.s * .86 + wide * .6, q = dx * dx + dy * dy + dz * dz; if (q < m * m) { const d = Math.sqrt(q) || 1; out[0] = AT.x + r.x + dx / d * m; out[1] = AT.y + r.y + dy / d * m; out[2] = AT.z + r.z + dz / d * m; return true; } }
  for (let i = 0; i < f.wrecks.length; i++) {      // a capsule along the hull
    const w = f.wrecks[i], a = -Math.sin(w.h), b = -Math.cos(w.h), dx = x - w.x, dy = y - w.y, dz = z - w.z, l = Math.max(-105, Math.min(105, dx * a + dz * b)), px = dx - a * l, pz = dz - b * l, d = Math.hypot(px, dy, pz) || 1, m = 24 + wide * .6;
    if (d < m) { out[0] = AT.x + w.x + a * l + px / d * m; out[1] = AT.y + w.y + dy / d * m; out[2] = AT.z + w.z + b * l + pz / d * m; return true; }
  }
  return false;
}

// ---------- Space missions: the same shape as in missions.mjs, so the result, the stars and the bar are shared ----------
let turn = 0;
export function offer(f, level, r, want) { const list = level > 0 ? ORDER : ['wreck'], type = want || list[(turn += 1 + Math.floor(r * 2)) % list.length], t = TYPES[type]; return {space: true, type, name: t.name, col: t.col, brief: t.say, mod: '', x: AT.x, z: AT.z}; }
export function start(f, o, S, level) {
  const m = {space: true, type: o.type, name: o.name, col: o.col, t: 0, limit: 100, phase: 0, n: 0, total: 1, ok: 0, stars: 0, over: false, tx: AT.x, ty: AT.y, tz: AT.z, label: o.name, score: 0, pen: 0, mod: '', cap: 3, clock: 0, wx: 0, wz: 0, dents: 0, mul: 1.5, story: '', level, from: 0};
  f.guard = null; if (f.raid) { f.raid = 0; for (const d of f.drones) d.flee = true; }
  if (o.type === 'dig') { m.total = 5; m.from = f.broken; m.limit = 110; let left = 0; for (let i = 0; i < ORES; i++) if (!f.rocks[i].gone) left++; if (left < 8) restock(f); }
  else if (o.type === 'escort') { const x = S.x - AT.x, z = S.z - AT.z, h = Math.atan2(x, z), q = f.guard = {x: x - Math.sin(h) * 420, y: Math.max(-700, Math.min(700, S.y - AT.y)), z: z - Math.cos(h) * 420, vx: -Math.sin(h) * 95, vz: -Math.cos(h) * 95, h, hp: HULL}; m.ship = q; m.limit = 58; m.next = 9; clearPath(f, q, 58 * 95); }
  else if (o.type === 'wreck') { const w = f.wrecks[Math.hypot(f.wrecks[0].x - S.x + AT.x, f.wrecks[0].z - S.z + AT.z) < Math.hypot(f.wrecks[1].x - S.x + AT.x, f.wrecks[1].z - S.z + AT.z) ? 0 : 1]; m.pts = []; for (let i = 0; i < POINTS; i++) { const l = i < 5 ? -200 + i * 100 : 200 - (i - 5) * 100, a = i < 5 ? .3 + i * .55 : 3.3 + (i - 5) * .55, c = Math.cos(w.h), s = Math.sin(w.h), u = Math.cos(a) * 95, v = Math.sin(a) * 90; m.pts.push({x: AT.x + w.x - s * l + c * u, y: AT.y + w.y + v, z: AT.z + w.z - c * l - s * u}); } m.total = POINTS; m.limit = 120; }
  else { m.total = 2; m.limit = 80; m.next = 1.5; }
  aim(f, m); return m;
}
export const restock = f => { for (let i = 0; i < ORES; i++) { const r = f.rocks[i]; r.gone = false; r.hp = r.full; } f.dirty = true; };
// The freighter holds its line, so rocks on the way are moved up or down.
function clearPath(f, q, len) { for (const r of f.rocks) { const dx = r.x - q.x, dz = r.z - q.z, l = Math.max(0, Math.min(len, (dx * q.vx + dz * q.vz) / 95)), px = dx - q.vx / 95 * l, pz = dz - q.vz / 95 * l, m = r.s + 90; if (px * px + pz * pz < m * m && Math.abs(r.y - q.y) < m) { r.y = q.y + (r.y < q.y ? -m : m); f.dirty = true; } } }
function aim(f, m) {
  if (m.type === 'wreck') { const p = m.pts[Math.min(m.n, POINTS - 1)]; m.tx = p.x; m.ty = p.y; m.tz = p.z; m.label = 'Mittauspiste ' + (m.n + 1) + '/' + POINTS; }
  else if (m.type === 'dig') m.label = 'Malmikiviä ' + m.n + '/' + m.total;
  else if (m.type === 'escort') m.label = 'Rahtilaiva ' + Math.round(Math.max(0, m.ship.hp) / HULL * 100) + ' %';
  else m.label = 'Aalto ' + Math.min(2, m.n + 1) + '/2';
}
const finish = (f, m, stars) => { m.over = true; m.stars = stars; f.guard = null; f.next = Math.max(f.next, 90); if (f.raid) { f.raid = 0; for (let i = 0; i < DRONES; i++) f.drones[i].flee = true; } return stars ? 'done' : 'fail'; };
export function abort(f) { finish(f, {}, 0); }
// Runs after step(), on the same frame, and reads what happened from the field.
export function mission(f, m, S, dt) {
  if (m.over) return ''; m.t += dt; m.clock += dt; const sx = S.x - AT.x, sy = S.y - AT.y, sz = S.z - AT.z; if (!f.on) return finish(f, m, 0);
  let won = false, lost = false; for (let i = 0; i < f.evN; i++) { const id = f.ev[i].id; if (id === 'won' || id === 'left') won = true; if (id === 'lost') lost = true; if (id === 'cargo') aim(f, m); }
  if (m.type === 'dig') {
    let b = 1e18; for (let i = 0; i < ORES; i++) { const r = f.rocks[i]; if (r.gone) continue; const d = (r.x - sx) ** 2 + (r.y - sy) ** 2 + (r.z - sz) ** 2; if (d < b) { b = d; m.tx = AT.x + r.x; m.ty = AT.y + r.y; m.tz = AT.z + r.z; } }
    const n = f.broken - m.from; if (n !== m.n) { m.n = m.ok = n; if (n >= m.total) return finish(f, m, m.t < 50 ? 3 : m.t < 75 ? 2 : 1); aim(f, m); }
  } else if (m.type === 'escort') {
    const q = m.ship; q.x += q.vx * dt; q.z += q.vz * dt; m.tx = AT.x + q.x; m.ty = AT.y + q.y + 40; m.tz = AT.z + q.z; if (m.next > 0 && (m.next -= dt) <= 0) raid(f, S, Math.min(DRONES, 2 + m.level), m.level);
    if (q.hp <= 0 || lost) return finish(f, m, 0); if (won && m.t < 40) m.t = Math.max(m.t, m.limit - 7); if (m.t > m.limit - .1) return finish(f, m, q.hp >= 9 ? 3 : q.hp >= 5 ? 2 : 1); return '';
  } else if (m.type === 'wreck') {
    const p = m.pts[m.n]; if ((S.x - p.x) ** 2 + (S.y - p.y) ** 2 + (S.z - p.z) ** 2 < 60 * 60) { m.n++; m.ok++; if (m.n >= POINTS) return finish(f, m, m.t < 40 ? 3 : m.t < 70 ? 2 : 1); aim(f, m); return 'mark'; }
  } else {
    if (lost) return finish(f, m, 0); if (won) { m.n++; m.score += f.shield; if (m.n >= 2) return finish(f, m, m.score >= 8 ? 3 : m.score >= 5 ? 2 : 1); m.next = 3; aim(f, m); }
    if (m.next > 0 && (m.next -= dt) <= 0) raid(f, S, Math.min(DRONES, 2 + m.level + m.n), m.level);
    let b = 1e18; for (let i = 0; i < DRONES; i++) { const d = f.drones[i]; if (!d.on || d.flee) continue; const q = (d.x - sx) ** 2 + (d.y - sy) ** 2 + (d.z - sz) ** 2; if (q < b) { b = q; m.tx = AT.x + d.x; m.ty = AT.y + d.y; m.tz = AT.z + d.z; } }
  }
  return m.t > m.limit ? finish(f, m, 0) : '';
}

// What the wrecks tell, two for each planet.
export const LOGS = [
  ['Lokikirja on vieraalla kielellä, mutta kartta on tuttu: kolme tornia, kolme maailmaa ja yksi reitti.', 'Rahtihuone on täynnä tyhjiä kapseleita. Jokaisessa on sama merkki kuin tornin juuressa.'],
  ['Komentosillalla on seitsemän tuolia. Yksi on tehty ihmiselle, ja siinä lukee Kuura.', 'Vartijat rakennettiin suojaamaan tätä laivaa. Ne eivät tiedä, että se on ollut tyhjä tuhat vuotta.'],
  ['Hypyn sydän on yhä lämmin. Sampon kehä on samaa muotoa: Veikko kopioi sen täältä.', 'Viimeinen merkintä on piirros: monta pientä alusta matkalla kotiin. Joku on lisännyt perään uuden viivan.'],
];
