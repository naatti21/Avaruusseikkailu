import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as G from '../v04/game.mjs';
import * as T from '../v04/terrain.mjs';
import * as B from '../v04/bases.mjs';
import {RENDER} from '../v04/audio.mjs';
import * as F from '../v04/flight.mjs';
import * as X from '../v04/look.mjs';
import * as Y from '../v04/missions.mjs';

test('terrain: deterministic, land and sea both present, biomes have their character', () => {
  assert.equal(T.height(1234.5, -987.25), T.height(1234.5, -987.25));
  assert.ok(T.height(0, 0) > 0, 'continent centre is land');
  assert.ok(T.height(0, 90000) < 0, 'far south is sea');
  const v = T.sample(...T.BIOME.volcano), ice = T.sample(...T.BIOME.ice);
  assert.ok(v.h > 800 && v.lava > .9, 'volcano crater is high and holds lava');
  assert.ok(ice.lake > .9 && ice.h > 0, 'ice biome centre is a frozen lake above sea level');
  assert.ok(T.height(...T.TOWER) > 50, 'the tower stands on an island');
  assert.equal(T.ground(0, 90000), 0, 'water is a surface for the ship');
});
test('terrain: GLSL twin uses the same constants and functions', () => {
  for (const s of ['B_ICE', 'B_VOL', 'TOWERP', 'float terrain(', 'float hash(', 'vec3 curve(', 'float haze(', 'float cloudD(']) assert.ok(T.GLSL.includes(s), s);
  assert.ok(T.GLSL.includes(String(T.R)), 'planet radius');
  assert.ok(T.GLSL.includes('.006,.02,ln') && readFileSync(new URL('../v04/terrain.mjs', import.meta.url), 'utf8').includes('.006, .02, ln'), 'lava width matches');
});
test('curve: camera point stays put, far points drop below the horizon', () => {
  const [x, y, z] = T.curve(0, 0, 100); assert.equal(x, 0); assert.equal(z, 0); assert.equal(y, 100);
  const far = T.curve(100000, 0, 0); assert.ok(far[1] < -16000 && far[0] < 100000);
});
test('every landmark sits on land or in orbit and is reachable', () => {
  assert.equal(G.landmarksOf(0).length, 8); assert.equal(G.landmarksOf(1).length, 4);
  for (const l of G.LANDMARKS) {
    T.setPlanet(l.planet || 0);
    if (l.alt) assert.ok(l.alt > 50000, l.id); else assert.ok(T.height(l.x, l.z) > 0, l.id + ' on land');
    assert.ok(Math.hypot(l.x, l.z) < 70000, l.id + ' within reach');
    assert.ok(l.log.length > 40 && l.where.length > 5);
  }
  T.setPlanet(0);
});
test('discover, target and completion', () => {
  let s = G.initialState();
  assert.equal(G.nextTarget(s, 0, 0).id, 'geyser');
  s = G.setTarget(s, 'tower'); assert.equal(G.nextTarget(s, 0, 0).id, 'tower');
  s = G.discover(s, 'tower'); assert.equal(s.target, null); assert.equal(G.discover(s, 'tower'), s);
  assert.equal(G.setTarget(s, 'tower'), s, 'found landmark cannot be targeted');
  for (const l of G.LANDMARKS) s = G.discover(s, l.id);
  assert.ok(G.complete(s)); assert.equal(G.nextTarget(s, 0, 0), null);
});
test('scanning fills in three seconds and drains slowly outside', () => {
  let p = 0; for (let i = 0; i < 30; i++) p = G.scanStep(p, true, .1);
  assert.ok(Math.abs(p - 1) < 1e-9);
  p = G.scanStep(.5, false, 1); assert.ok(p > .3 && p < .5);
  const l = G.landmark('geyser'); assert.ok(G.inScanRange(l, l.x, 100, l.z, 40)); assert.ok(!G.inScanRange(l, l.x + 5000, 100, l.z, 40));
  const b = G.landmark('beacon'); assert.ok(G.inScanRange(b, b.x, b.alt + 500, b.z, 0)); assert.ok(!G.inScanRange(b, b.x, 1000, b.z, 0), 'orbital beacon not from the ground');
});
test('feats and low flight timer', () => {
  let s = G.earn(G.initialState(), 'land'); assert.ok(G.hasFeat(s, 'land')); assert.equal(G.earn(s, 'land'), s); assert.equal(G.earn(s, 'nope'), s);
  let t = 0; for (let i = 0; i < 6; i++) t = G.lowFlight(t, 30, 300, 1); assert.equal(t, 6);
  assert.equal(G.lowFlight(4, 60, 300, 1), 0);
});
test('speed limit grows from the surface to orbit', () => {
  assert.equal(G.maxSpeed(0, false), 420); assert.ok(G.maxSpeed(90000, false) > 4000); assert.ok(G.maxSpeed(0, true) > 900);
});
test('save round trip and corrupted saves', () => {
  let s = G.discover(G.initialState(), 'ice'); s = G.earn(s, 'clouds'); s = {...s, pos: {x: 10, y: 200, z: -30, yaw: 1, pitch: .2}, target: 'tower'};
  const r = G.restore(G.save(s));
  assert.deepEqual(r.found, ['ice']); assert.deepEqual(r.feats, ['clouds']); assert.equal(r.pos.y, 200); assert.equal(r.target, 'tower');
  assert.deepEqual(G.restore('{bad').found, []);
  assert.deepEqual(G.restore(JSON.stringify({schema: 1, found: ['ice', 'ice', 'x'], pos: {y: 1e9, x: NaN}})).found, ['ice']);
  assert.equal(G.restore(JSON.stringify({schema: 1, pos: {y: 1e9}})).pos.y, 150000);
  assert.equal(G.restore(JSON.stringify({schema: 99, found: ['ice']})).found.length, 0);
});
test('v04 page is self-contained and uses its own save key', () => {
  const html = readFileSync(new URL('../v04/index.html', import.meta.url), 'utf8');
  assert.ok(!/https?:\/\//.test(html.replace(/<meta[^>]*>/g, '')), 'no external URLs');
  for (const id of ['gl', 'stick', 'thr', 'boost', 'log', 'card', 'map']) assert.ok(html.includes('id="' + id + '"'), id);
  assert.equal(G.STORE, 'avaruus-v04');
  const app = readFileSync(new URL('../v04/app.mjs', import.meta.url), 'utf8');
  assert.ok(!/localStorage\.(setItem|getItem)\('avaruus-v0[123]/.test(app), 'does not touch older saves');
});
test('hash rounds like float32 and wraps cells at 1024 (CPU twin of the GPU hash)', () => {
  for (let i = 0; i < 500; i++) { const h = T.hash(i * 37 - 9000, i * 11 + 4000); assert.ok(h >= 0 && h < 1); assert.equal(h, Math.fround(h)); }
  assert.equal(T.hash(5, 7), T.hash(5 + 1024, 7 - 2048), 'cells wrap at 1024');
  assert.ok(T.GLSL.includes('p=mod(p,1024.)'));
});
test('flight area: the same limit in flight and when loading, no teleport inside it', () => {
  assert.deepEqual(G.inWorld(1000, -2000), [1000, -2000]);
  const [x, z] = G.inWorld(250000, -250000); assert.ok(Math.abs(Math.hypot(x, z) - G.WORLD) < 1e-6);
  const r = G.restore(JSON.stringify({schema: 1, pos: {x: 150000, z: -90000, y: 100}}));
  assert.equal(r.pos.x, 150000); assert.equal(r.pos.z, -90000);
  const far = G.restore(JSON.stringify({schema: 1, pos: {x: 250000, z: -250000, y: 100}}));
  assert.ok(Math.abs(Math.hypot(far.pos.x, far.pos.z) - G.WORLD) < 1e-6);
});
test('re-entry heat only when diving fast, never when climbing', () => {
  assert.ok(G.heating(30000, 4000, -.6, false) > .9);
  assert.equal(G.heating(30000, 4000, .4, false), 0, 'climbing');
  assert.equal(G.heating(30000, 4000, .4, true), 0, 'climbing with boost');
  assert.equal(G.heating(30000, G.maxSpeed(30000, true), -.5, true), 0, 'boost within its own limit');
  assert.equal(G.heating(5000, 4000, -.6, false), 0, 'low air');
});
test('finale: remembered once shown, shown again after loading if it was never seen', () => {
  let s = G.initialState(); for (const l of G.LANDMARKS) s = G.discover(s, l.id);
  assert.equal(G.restore(G.save(s)).finaleShown, false, 'all found but finale not seen yet');
  assert.equal(G.restore(G.save({...s, finaleShown: true})).finaleShown, true);
  assert.equal(G.restore(JSON.stringify({schema: 1, found: ['ice'], finaleShown: true})).finaleShown, false);
});

const rich = () => { const e = B.fresh(); for (const k of B.KINDS) e.stock[k] = 1e5; return e; };
const listOf = p => { T.setPlanet(p); const l = B.sites(p, G.landmarksOf(p).filter(x => x.alt == null)); T.setPlanet(0); return l; };
test('deposits: 16 per planet, on dry flat ground, apart from each other and from landmarks', () => {
  for (const p of [0, 1]) {
    const l = listOf(p); assert.equal(l.length, 16); T.setPlanet(p);
    for (const s of l) { assert.ok(T.sample(s.x, s.z).lava < .02 && s.h > 10 && s.rough < 6, s.id); for (const o of l) if (o !== s) assert.ok(Math.hypot(o.x - s.x, o.z - s.z) > 2500); for (const m of G.landmarksOf(p)) if (m.alt == null) assert.ok(Math.hypot(m.x - s.x, m.z - s.z) >= 1500); }
    T.setPlanet(0); for (const k of B.KINDS) assert.equal(l.filter(s => s.kind === k).length, 4);
  }
});
test('building: order, price, levels and the mast plans', () => {
  const l = listOf(0), e = B.fresh(); B.reveal(e, l, l[0].x, l[0].z, 10); assert.deepEqual(Object.keys(e.sites), ['0:0']);
  assert.ok(!B.build(e, '0:0', 'radar'), 'needs a mine first'); assert.ok(!B.build(e, '0:1', 'mine'), 'unknown deposit');
  assert.ok(B.build(e, '0:0', 'mine')); assert.equal(e.stock.metalli, 30); assert.ok(!B.build(e, '0:0', 'mine'), 'second level needs water');
  const r = rich(); B.reveal(r, l, 0, 0, 1e6); for (let i = 0; i < 3; i++) assert.ok(B.build(r, '0:0', 'mine')); assert.ok(!B.build(r, '0:0', 'mine'), 'three levels');
  assert.ok(!B.build(r, '0:0', 'mast', {plans: false})); assert.ok(B.build(r, '0:0', 'mast', {plans: true}));
  B.build(r, '0:1', 'mine'); assert.ok(!B.build(r, '0:1', 'mast', {plans: true}), 'one mast per planet');
  assert.ok(!B.reachable(r, 1)); assert.ok(B.upgrade(r, 'shield')); assert.ok(!B.upgrade(r, 'shield')); assert.ok(B.reachable(r, 1));
});
test('production: silo cap, pick-up, drones and time away', () => {
  const l = listOf(0), e = rich(); B.reveal(e, l, 0, 0, 1e6); B.build(e, '0:0', 'mine'); B.build(e, '0:3', 'mine'); const none = new Set();
  B.tick(e, 60, none); assert.ok(Math.abs(e.sites['0:0'].s - 20) < 1e-9); B.tick(e, 3600, none); assert.equal(e.sites['0:0'].s, 100);
  const m = e.stock.metalli; assert.equal(B.collect(e, '0:0'), 100); assert.equal(e.stock.metalli, m + 100); assert.equal(B.collect(e, '0:0'), 0);
  B.build(e, '0:0', 'pad'); const k = B.links(e, [l]); assert.ok(k.has('0:0') && k.has('0:3')); const en = e.stock.energia; B.tick(e, 60, k); assert.ok(e.stock.energia >= en + 20);
  e.at = 1000; assert.equal(B.offline(e, 1000 + 3600e3 * 50, k), B.OFFLINE); e.at = 5000; assert.equal(B.offline(e, 1000, k), 0, 'clock moved back');
});
test('the first deposit is always affordable, and digging by hand prevents a dead end', () => {
  assert.ok(B.canPay(B.fresh(), B.MODULES.mine.cost[0])); assert.ok(B.HAND > 0);
  const l = listOf(0); assert.ok(l.some(s => s.kind === 'metalli' && Math.hypot(s.x - 1500, s.z - 9000) < 5000), 'metal on the way in');
});
test('objective walks from the first scan to the next planet', () => {
  const l = listOf(0), e = rich(), c = {planet: 0, plans: false, last: false}, ids = [], step = () => ids.push(B.objective(e, c).id);
  step(); B.reveal(e, l, 0, 0, 1e6); step(); B.build(e, '0:0', 'mine'); step(); for (const i of [1, 2, 3]) B.build(e, '0:' + i, 'mine'); step(); B.build(e, '0:0', 'lab'); step(); B.build(e, '0:0', 'pad'); step(); c.plans = true; step(); B.build(e, '0:0', 'mast', c); step(); B.upgrade(e, 'shield'); step();
  assert.deepEqual(ids, ['scan', 'mine', 'kinds', 'lab', 'pad', 'tower', 'mast', 'shield', 'travel']);
});
test('save: bases survive, old saves get defaults, broken values are bounded', () => {
  const l = listOf(0), s = G.initialState(); B.reveal(s.eco, l, l[0].x, l[0].z, 10); B.build(s.eco, '0:0', 'mine'); s.eco.sites['0:0'].s = 12.5; s.site = '0:0';
  const r = G.restore(G.save(s, 777)); assert.deepEqual(r.eco.sites['0:0'], s.eco.sites['0:0']); assert.equal(r.eco.stock.metalli, 30); assert.equal(r.eco.at, 777); assert.equal(r.site, '0:0');
  const old = G.restore(JSON.stringify({schema: 1, found: ['ice'], feats: ['land'], pos: {x: 1, y: 2, z: 3}})); assert.deepEqual(old.found, ['ice']); assert.equal(old.planet, 0); assert.deepEqual(old.eco.stock, B.fresh().stock);
  const bad = G.restore(JSON.stringify({schema: 1, planet: 1, eco: {stock: {metalli: -5, vesi: 'x'}, up: {scan: 99}, sites: {'0:0': {mine: 9, s: 1e9}, '0:1': {radar: 1}, '9:9': {mine: 1}}}}));
  assert.equal(bad.planet, 0, 'planet 1 not reachable'); assert.equal(bad.eco.stock.metalli, 0); assert.equal(bad.eco.up.scan, 7); assert.equal(bad.eco.sites['0:0'].mine, 5); assert.equal(bad.eco.sites['0:0'].s, 1800); assert.equal(bad.eco.sites['0:1'].radar, 0); assert.ok(!bad.eco.sites['9:9']);
});
test('sound buffers: finite, no clipping, no direct offset, loops close without a click', () => {
  const sr = 8000; for (const k in RENDER) { const d = RENDER[k](sr); let sum = 0, pk = 0; for (const v of d) { assert.ok(Number.isFinite(v), k); sum += v; pk = Math.max(pk, Math.abs(v)); } assert.ok(pk > .3 && pk <= 1, k + ' peak ' + pk); assert.ok(Math.abs(sum / d.length) < .02, k + ' offset'); }
});
test('drones keep working on the planet left behind, also right after loading a save', () => {
  const lists = G.allSites(), s = G.initialState(); assert.equal(lists.length, 3); assert.equal(T.UNI.uOff.value[0], 0, 'terrain is back on planet 0');
  s.eco = rich(); B.reveal(s.eco, lists[1], 0, 0, 1e6); B.build(s.eco, '1:0', 'mine'); B.build(s.eco, '1:0', 'pad');
  const r = G.restore(G.save(s, 1000)), m = r.eco.stock.metalli; assert.equal(r.planet, 0);
  B.offline(r.eco, 1000 + 3600e3, B.links(r.eco, G.allSites())); assert.equal(Math.round(r.eco.stock.metalli - m), 1200); assert.equal(r.eco.sites['1:0'].s, 0);
});
test('site id gives the same kind as its index', () => { for (let i = 0; i < B.SITES; i++) assert.equal(B.idKind('1:' + i), B.siteKind(i)); });

const craft = (x, y, z, yaw, pitch) => { const o = {...F.newAxes(), x, y, z, speed: 300}; F.orient(o, yaw, pitch); return o; };
test('a full loop can be flown and ends level on the old heading', () => {
  const o = craft(0, 2000, 0, .7, 0); let done = false, low = 1, t = 0;
  for (; t < 8 && !done; t += 1 / 60) { F.steer(o, 0, 1, 1 / 60); low = Math.min(low, o.u[1]); done = F.loopStep(o, 1, 1 / 60); }
  assert.ok(done && low < -.95, 'went over the top'); assert.ok(o.u[1] > .6 && Math.abs(o.yaw - .7) < .05);
  const p = craft(0, 2000, 0, .7, 0); for (let i = 0; i < 150; i++) F.steer(p, 0, 1, 1 / 60); assert.ok(p.u[1] < -.8); for (let i = 0; i < 200; i++) F.steer(p, 0, 0, 1 / 60);
  assert.ok(p.u[1] > .95, 'letting go on top rolls upright');
  const q = craft(0, 0, 0, 0, 0); for (let i = 0; i < 60; i++) F.steer(q, 1, 0, 1 / 60); assert.ok(q.yaw < -.9 && q.u[1] > .97, 'a plain turn stays level');
});
test('automatic landing reaches the spot softly from any direction', () => {
  for (const [x, y, z, yaw] of [[1433, 900, 13000, 0], [1433, 900, 13000, 3], [3000, 4000, 9500, 1], [1433, 200, 8620, 0], [-3000, 700, 5000, -2]]) for (const dt of [1 / 60, 1 / 20]) {
    const o = craft(x, y, z, yaw, -.3), a = {x: 1433, z: 8618, floor: 2.75, yaw: 0, vx: o.f[0] * 300, vy: 0, vz: o.f[2] * 300}; let t = 0, ok = false, min = 1e9;
    for (; t < 40 && !ok; t += dt) { ok = F.landStep(o, a, T.ground, dt); min = Math.min(min, o.y - T.ground(o.x, o.z)); }
    assert.ok(ok, 'lands from ' + [x, y, z, yaw]); assert.ok(min > 2.7 && Math.abs(a.vy) < 2.5, 'never through the ground, soft touch'); assert.ok(Math.hypot(o.x - a.x, o.z - a.z) < 1);
  }
  const o = craft(1433, 800, 8618, 0, 0); o.speed = 0; let t = 0; while (t < 40 && !F.sinkStep(o, 2.1, T.ground, 1 / 60)) t += 1 / 60; assert.ok(t < 25, 'closed throttle sets the ship down');
});
test('rocket sound: loud, dense and broken up by pressure fronts', () => {
  const d = RENDER.rocket(12000); let e = 0, jumps = 0; for (let i = 1; i < d.length; i++) { assert.ok(Number.isFinite(d[i])); e += d[i] * d[i]; if (d[i] - d[i - 1] > .45) jumps++; }
  assert.ok(Math.sqrt(e / d.length) > .25); assert.ok(jumps > 200, 'steep fronts: ' + jumps);
});

const env = {sample: (x, z) => T.sample(x, z), ground: T.ground, free: () => true, bases: [{x: 1433, z: 8556}]};
const offerOf = (p, type, e = env) => { for (let s = 1; s < 30; s++) { p.seed = s; const o = Y.offers(p, e, 1433, 9000, s).find(q => q.type === type); if (o) return {...o, mod: ''}; } };
test('take-off rises straight up to the given height', () => {
  const o = craft(5, 100, 7, .4, 0); let t = 0; while (t < 20 && !F.riseStep(o, 250, 0, 1 / 60)) t += 1 / 60; assert.ok(t < 8 && o.y >= 250 && o.x === 5 && o.z === 7 && Math.abs(o.yaw - .4) < 1e-6);
});
test('missions: three different offers, all on dry land; no rescue without a base', () => {
  for (let s = 1; s < 25; s++) { const p = {...Y.fresh(), seed: s}, l = Y.offers(p, env, 1433, 9000, s); assert.equal(l.length, 3); assert.equal(new Set(l.map(o => o.type)).size, 3); for (const o of l) assert.ok(T.height(o.x, o.z) > 5); assert.ok(!Y.offers(p, {...env, bases: []}, 1433, 9000, s).some(o => o.type === 'rescue')); }
});
test('gate run: flying through every gate wins, missing them all fails', () => {
  const p = Y.fresh(), o = offerOf(p, 'gates'), S = {...craft(1433, 600, 9000, 0, 0), landed: false};
  for (const off of [0, 200]) { const m = Y.start(o, p, env, S); let ev = ''; for (const g of m.gates) { const sx = g.nz * off, sz = -g.nx * off; ev = Y.step(m, {x: g.x + g.nx * 5 + sx, y: g.y + g.ny * 5, z: g.z + g.nz * 5 + sz}, g.x - g.nx * 5 + sx, g.y - g.ny * 5, g.z - g.nz * 5 + sz, T.ground, 1); if (off && !m.n) m.n = 1; if (m.over) break; } assert.equal(ev, off ? 'fail' : 'done'); assert.equal(m.stars, off ? 0 : 3); }
});
test('precision drop: the reticle tells where the crate lands', () => {
  const p = Y.fresh(), o = offerOf(p, 'drop'), S = {...craft(1433, 600, 9000, 0, 0), landed: false}, m = Y.start(o, p, env, S), g = m.spots[0];
  Object.assign(S, {x: g.x, z: g.z + 500, y: g.y + 250, speed: 200}); const i = Y.impact(S, T.ground, [0, 0]); assert.ok(Y.release(m, S)); assert.ok(!Y.release(m, S), 'one crate at a time'); let t = 0; while (m.crate.on && t < 30) { Y.step(m, S, 0, 0, 0, T.ground, 1 / 60); t += 1 / 60; } assert.ok(Math.hypot(m.crate.x - i[0], m.crate.z - i[1]) < 12);
  // Also over broken ground, where the first ridge stops the crate (the first case was off by 2.4 km).
  // Fast and steeply upwards the crate flies for about two minutes.
  for (const [x, y, z, yaw, sp, pitch] of [[20820, 592.8, -16056, 4, 420, 0], [20000, 2000, -22000, 0, 1600, 1], [20000, 2000, -22000, 2, 2400, 1.4], [5000, 9000, 3000, 1, 1600, .5], ...Array.from({length: 60}, (_, k) => [20000 + k * 331, 0, -16000 + k * 217, k, 150 + k * 9, (k % 5 - 2) * .12])]) {
    const c = craft(x, y || T.ground(x, z) + 60 + (yaw * 53) % 700, z, yaw, pitch); c.speed = sp; const q = Object.assign(Y.start(o, p, env, S), {limit: 1e9}), a = Y.impact(c, T.ground, [0, 0]); Y.release(q, c); let t = 0; while (q.crate.on && t < 400) { Y.step(q, c, 0, 0, 0, T.ground, 1 / 60); t += 1 / 60; }
    assert.ok(Math.hypot(q.crate.x - a[0], q.crate.z - a[1]) < 45, [x, z, yaw, Math.hypot(q.crate.x - a[0], q.crate.z - a[1])].join(' '));
  }
});
test('rescue brings crew, stars raise the rank, and progress survives a save', () => {
  const p = Y.fresh(), o = offerOf(p, 'rescue'), S = {...craft(1433, 600, 9000, 0, 0), landed: true}, m = Y.start(o, p, env, S); S.x = m.site.x; S.z = m.site.z; let ev = ''; for (let i = 0; i < 200 && !m.phase; i++) ev = Y.step(m, S, 0, 0, 0, T.ground, 1 / 60); assert.equal(ev, 'board');
  S.x = m.base.x; S.z = m.base.z; assert.equal(Y.step(m, S, 0, 0, 0, T.ground, 1 / 60), 'done'); p.xp = 3; const r = Y.reward(p, m, B.KINDS); assert.ok(r.crew && r.rankUp && r.n > 0); assert.equal(p.crew, 1); assert.ok(Y.boost(p) > 1);
  const back = G.restore(G.save({...G.initialState(), mis: p})); assert.deepEqual(back.mis, p);
  assert.deepEqual(G.restore(JSON.stringify({schema: 1, mis: {xp: -5, crew: 'x', paint: 4}})).mis, Y.fresh()); assert.deepEqual(G.restore(JSON.stringify({schema: 1})).mis, Y.fresh());
});

// ---------- Sky whale and picture ----------
const whaleRun = () => {
  const env = {sample: (x, z) => T.sample(x, z), ground: T.ground, free: () => true, bases: []}, S = {x: 1433, y: 600, z: 9000, landed: false};
  for (let seed = 1; seed < 80; seed++) { const p = {...Y.fresh(), seed}, o = Y.offers(p, env, S.x, S.z, seed).find(q => q.type === 'whale'); if (o) return {S, m: Y.start(o, p, env, S)}; }
  assert.fail('no whale offer');
};
test('whale: a transmitter goes on by flying past the glowing spot, and all of them finish the mission quickly', () => {
  const {S, m} = whaleRun(); let tags = 0, t = 0; assert.equal(m.total, 3);
  for (; t < 60 && !m.over; t += 1 / 30) { S.x = m.tx ?? m.whale.x; S.y = m.ty ?? m.whale.y; S.z = m.tz ?? m.whale.z; if (Y.step(m, S, S.x, S.y, S.z, T.ground, 1 / 30) === 'tag') tags++; }
  assert.ok(m.over && m.stars === 3, `over ${m.over}, stars ${m.stars}`); assert.equal(tags, 2); assert.ok(t > 5 && t < 25, `${t}`);
});
test('whale: the shock wave warns first, hits a ship that stays near and misses one that gets away', () => {
  for (const away of [false, true]) {
    const {S, m} = whaleRun(); let charge = -1, burst = -1, hits = 0;
    for (let t = 0; t < 30 && !m.over && !(burst >= 0 && t > burst + 1.2); t += 1 / 30) {
      const far = away && charge >= 0 ? Y.R_PULSE + 60 : 130; S.x = m.whale.x; S.y = m.whale.y + far; S.z = m.whale.z;
      const e = Y.step(m, S, S.x, S.y, S.z, T.ground, 1 / 30); if (e === 'charge' && charge < 0) charge = t; if (e === 'burst') burst = t; if (e === 'shock') hits++;
    }
    assert.ok(charge >= 0 && burst - charge >= Y.WHALE_CHARGE - .1, `${charge} ${burst}`); assert.equal(hits, away ? 0 : 1);
  }
});
test('detail texture: every channel is centred, has contrast and repeats without a seam', () => {
  const S = 256, d = X.detail(S);
  for (let k = 0; k < 4; k++) {
    let mean = 0, inner = 0, seam = 0; for (let i = k; i < d.length; i += 4) mean += d[i]; mean /= S * S; assert.ok(Math.abs(mean - 127.5) < 6, `channel ${k} mean ${mean}`);
    for (let y = 0; y < S; y++) { const r = y * S * 4 + k; seam += Math.abs(d[r] - d[r + (S - 1) * 4]); inner += Math.abs(d[r + 400] - d[r + 404]); }
    assert.ok(seam < inner * 1.6 + S, `channel ${k} seam ${seam} inner ${inner}`);
  }
});

// ---------- Bases, deposits and animals: built without a browser ----------
import {createRequire} from 'node:module';
import {copyFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const loadThree = () => { const d = mkdtempSync(join(tmpdir(), 'three-')), f = join(d, 'three.cjs'); copyFileSync(new URL('../v04/vendor/three.min.js', import.meta.url), f); const m = createRequire(import.meta.url)(f); rmSync(d, {recursive: true}); return m; };
test('bases and deposits: every model builds with sane geometry, stays within budget and reuses cached parts', async () => {
  const THREE = loadThree(), P = await import('../v04/props.mjs'), v = x => ({value: x}); P.init(THREE, {uSun: v(new THREE.Vector3(.5, .6, .5)), uDay: v(.4), uTime: v(0)});
  for (const kind of ['metalli', 'vesi', 'kide', 'energia']) for (const name in P.MODULE) for (const level of name === 'mine' ? [1, 3, 5] : ['radar', 'lab', 'pad'].includes(name) && kind === 'vesi' ? [1, 2, 3] : [1]) {
    const m = P.MODULE[name]({level, kind, glowT: null, slope: [0, 0], H: () => 0}); let tris = 0;
    m.g.traverse(o => { if (!o.geometry) return; const p = o.geometry.attributes.position; assert.ok(p.array.every(Number.isFinite), name + ' has bad positions'); if (o.isMesh) tris += (o.geometry.index || p).count / 3; }); assert.ok(tris > 100 && tris < 60000, `${name} ${tris}`);
    if (m.tick) for (const t of [0, 7.3, 999]) { m.tick(t); m.g.traverse(o => assert.ok(Number.isFinite(o.position.x + o.position.y + o.rotation.y), name + ' moves to a bad place')); }
  }
  const n = P.stats().length; P.MODULE.lab({level: 1, kind: 'kide', glowT: null, H: () => 0}); assert.equal(P.stats().length, n);
});
test('animals: a herd grazes together, runs from a low ship, and rays come to fly beside a calm one', async () => {
  const THREE = loadThree(), C = await import('../v04/fauna.mjs'), v = x => ({value: x}); C.create(THREE, {uSun: v(new THREE.Vector3(.5, .6, .5)), uDay: v(1)}, new THREE.Scene(), false); C.setPlanet(0);
  const S = {x: 1433, y: 5000, z: 9500, yaw: .6, speed: 0, landed: false}, solid = () => false, {herd, rays} = C.animals(), step = (n, sx) => { for (let i = 0; i < n; i++) { if (sx) { S.x -= Math.sin(S.yaw) * S.speed / 30; S.z -= Math.cos(S.yaw) * S.speed / 30; } C.update(S, S.x, S.z, 300, 1 / 30, solid); } };
  step(900); assert.ok(herd.on); const spread = Math.max(...[...herd.x].map((x, i) => Math.hypot(x - herd.cx, herd.z[i] - herd.cz))); assert.ok(spread < 140, `${spread}`);
  for (let i = 0; i < herd.n; i++) assert.ok(Math.abs(herd.y[i] - T.ground(herd.x[i], herd.z[i])) < .01 && herd.y[i] > 0);
  S.x = herd.cx; S.z = herd.cz; S.y = herd.y[0] + 40; const x0 = [...herd.x], z0 = [...herd.z]; step(150); const ran = x0.map((x, i) => Math.hypot(herd.x[i] - x, herd.z[i] - z0[i])); assert.ok(ran.filter(d => d > 25).length > herd.n / 2, ran.map(Math.round).join());
  C.setPlanet(0); S.y = 700; S.speed = 200; step(900, true); assert.ok(Math.hypot(rays.x[0] - S.x, rays.z[0] - S.z) < 260 && Math.abs(rays.y[0] - S.y) < 60, 'rays fly along');
});

// ---------- Random missions ----------
// A plain pilot: turns towards the marker at a limited rate and flies at one speed.
const fly = (m, S, speed, secs, hook) => { const evs = {}; for (let t = 0; t < secs && !m.over; t += 1 / 30) { const px = S.x, py = S.y, pz = S.z, dx = m.tx - S.x, dz = m.tz - S.z; let e = Math.atan2(-dx, -dz) - S.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); S.yaw += Math.max(-1.1 / 30, Math.min(1.1 / 30, e)); S.x -= Math.sin(S.yaw) * speed / 30; S.z -= Math.cos(S.yaw) * speed / 30; const want = m.type === 'low' || m.type === 'photo' ? T.ground(S.x, S.z) + 90 : m.ty; S.y = Math.max(T.ground(S.x, S.z) + 20, S.y + Math.max(-speed / 45, Math.min(speed / 45, want - S.y))); if (hook) hook(m, S); const ev = Y.step(m, S, px, py, pz, T.ground, 1 / 30); if (ev) evs[ev] = (evs[ev] || 0) + 1; } return evs; };
const begin = (type, seed, over = {}) => { const p = {...Y.fresh(), seed}, S = {...craft(1433, 600, 9000, 0, 0), landed: false}; for (let s = seed; s < seed + 60; s++) { p.seed = s; const o = Y.offers(p, env, S.x, S.z, s).find(q => q.type === type); if (o) return {S, m: Y.start({...o, mod: '', ...over}, p, env, S), o}; } };
test('missions: the kinds do not repeat, and two pilots get different evenings', () => {
  const p = Y.fresh(), seen = new Set(), names = new Set(); let prev = '';
  for (let i = 0; i < 40; i++) { const l = Y.offers(p, env, 1433, 9000, i); assert.equal(l.length, 3); for (const o of l) { assert.ok(!p.last.includes(o.type), 'flown lately'); names.add(o.name + o.mod + o.brief); } assert.notEqual(l[0].type, prev); prev = l[0].type; seen.add(prev); Y.remember(p, prev); }
  assert.ok(seen.size >= 11, [...seen].join()); assert.ok(names.size > 90, `${names.size} different offers`); assert.equal(Y.ORDER.length, 12); for (const t of Y.ORDER) assert.ok(Y.TYPES[t].what.length > 20);
  const a = Y.fresh(), b = Y.fresh(); Y.shuffle(a, .11); Y.shuffle(b, .77); assert.notDeepEqual(Y.offers(a, env, 1433, 9000, 0), Y.offers(b, env, 1433, 9000, 0));
  assert.deepEqual(Y.unpack({last: ['race', 'x', 'low', 5]}).last, ['race', 'low']);
});
test('missions: every new kind can be flown to the end, and doing nothing fails', () => {
  const speed = {race: 520, chase: 480, trail: 380, search: 420, low: 330, photo: 380}; const got = {};
  for (const type of Object.keys(speed)) { got[type] = []; for (const seed of [3, 200, 900, 4000]) {
    const {S, m} = begin(type, seed), hook = type === 'search' ? null : null; fly(m, S, speed[type], 400, hook); assert.ok(m.over, type + ' never ends'); got[type].push(m.stars);
    const idle = begin(type, seed), T0 = {...idle.S}; for (let t = 0; t < 400 && !idle.m.over; t += .1) Y.step(idle.m, T0, T0.x, T0.y, T0.z, T.ground, .1); assert.ok(!idle.m.over || idle.m.stars === 0, type + ' won by standing still'); } }
  for (const t in got) assert.ok(got[t].filter(s => s > 0).length >= 3, JSON.stringify(got)); if (process.env.SHOW) console.log(JSON.stringify(got));
});
test('missions: moving gates, fragile cargo and the low flight alarm', () => {
  const a = begin('gates', 5, {mod: 'moving'}), g = a.m.gates[0], x0 = g.x, z0 = g.z; let far = 0; for (let i = 0; i < 300; i++) { Y.step(a.m, a.S, a.S.x, a.S.y, a.S.z, T.ground, 1 / 30); far = Math.max(far, Math.hypot(g.x - g.bx, g.z - g.bz)); assert.ok(a.m.tx === g.x && a.m.tz === g.z, 'the marker follows the gate'); } assert.ok(far > 50 && far < 80 && (g.x !== x0 || g.z !== z0));
  const c = begin('courier', 9); assert.equal(Y.knock(c.m), '', 'nothing on board yet'); c.S.landed = true; c.S.x = c.m.site.x; c.S.z = c.m.site.z; for (let i = 0; i < 90 && !c.m.phase; i++) Y.step(c.m, c.S, 0, 0, 0, T.ground, 1 / 30); assert.equal(c.m.phase, 1); assert.ok(Math.hypot(c.m.base.x - c.m.site.x, c.m.base.z - c.m.site.z) > 300);
  assert.equal(Y.knock(c.m), 'dent'); c.S.x = c.m.base.x; c.S.z = c.m.base.z; assert.equal(Y.step(c.m, c.S, 0, 0, 0, T.ground, 1 / 30), 'done'); assert.equal(c.m.stars, 2);
  const l = begin('low', 7), s = l.m.spots[0]; Object.assign(l.S, {x: s.x + 600, z: s.z, y: T.ground(s.x + 600, s.z) + 700}); let ev = '', t = 0; while (!l.m.over && t < 20) { ev = Y.step(l.m, l.S, 0, 0, 0, T.ground, .1) || ev; t += .1; } assert.equal(ev, 'fail'); assert.ok(t < 4);
  const w = begin('photo', 7, {mod: 'wind'}).m; assert.ok(Math.hypot(w.wx, w.wz) > 25 && w.mul > 1); for (let i = 0; i < 90; i++) { w.clock = i; assert.ok(Y.gust(w) > .3 && Y.gust(w) < 1.7); }
});

// ---------- Growth after the first planet ----------
const grown = (over = {}) => { const e = B.fresh(); for (const k of B.KINDS) e.stock[k] = 1e5; e.sites['0:0'] = {mine: 3, radar: 1, lab: 1, pad: 1, mast: 1, focus: '', s: 0, ...over}; return e; };
test('growth: new levels, specialities and ship branches open only after the first signal mast', () => {
  const e = grown({mast: 0}); assert.ok(!B.advanced(e)); assert.match(B.blocked(e, '0:0', 'mine'), /signaalimaston/); assert.match(B.blockedFocus(e, '0:0', 'refinery'), /signaalimaston/); assert.match(B.blockedPerk(e, 'fast', 1), /signaalimaston/); assert.ok(!B.setFocus(e, '0:0', 'refinery') && !B.buyPerk(e, 'fast', 1) && !B.build(e, '0:0', 'mine'));
  const a = grown(); assert.ok(B.build(a, '0:0', 'mine')); assert.match(B.blocked(a, '0:0', 'mine'), /Louhella/); a.sites['1:0'] = {...a.sites['0:0'], mine: 1, radar: 0, lab: 0, pad: 0, mast: 0}; assert.ok(B.build(a, '0:0', 'mine')); assert.equal(a.sites['0:0'].mine, 5); assert.equal(B.blocked(a, '0:0', 'mine'), 'Valmis'); assert.match(B.blockedPerk(a, 'fast', 1), /tason 2/); a.up.engine = 3; assert.match(B.blockedUp(a, 'engine'), /tason 2/);
  assert.ok(B.build(a, '0:0', 'lab')); assert.ok(B.upgrade(a, 'engine')); assert.ok(!B.upgrade(a, 'engine')); assert.match(B.blockedPerk(a, 'fast', 2), /askel/); assert.ok(B.buyPerk(a, 'fast', 1) && B.buyPerk(a, 'fast', 2) && !B.buyPerk(a, 'fast', 3)); assert.ok(B.build(a, '0:0', 'lab') && B.buyPerk(a, 'fast', 3)); assert.ok(B.engine(a) > B.upVal(a, 'engine'));
  assert.ok(!B.buyPerk(a, 'haul', 3)); B.buyPerk(a, 'haul', 1); B.buyPerk(a, 'haul', 2); assert.ok(B.buyPerk(a, 'haul', 3)); assert.equal(a.master, 'haul'); assert.ok(!B.perk(a, 'fast', 3) && B.perk(a, 'fast', 2), 'one mastery at a time, earlier steps stay');
});
test('growth: each speciality does what it says', () => {
  const e = grown(), q = e.sites['0:0'], r0 = B.rate(e, q), c0 = B.upCost(e, 'crane'); assert.ok(B.setFocus(e, '0:0', 'refinery') && !B.setFocus(e, '0:0', 'refinery')); assert.ok(Math.abs(B.rate(e, q) / r0 - 1.6) < 1e-9); const s0 = e.stock.metalli; B.tick(e, 60, new Set(['0:0'])); assert.ok(Math.abs(e.stock.metalli - s0 - B.rate(e, q)) < 1e-6);
  assert.ok(!B.trade(e, 'metalli', 'kide')); B.setFocus(e, '0:0', 'market'); const m = e.stock.metalli, k = e.stock.kide; assert.ok(B.trade(e, 'metalli', 'kide') && !B.trade(e, 'kide', 'kide')); assert.equal(e.stock.metalli, m - 100); assert.equal(e.stock.kide, k + 60); e.stock.vesi = 99; assert.ok(!B.trade(e, 'vesi', 'kide')); e.stock.vesi = 1e5;
  B.setFocus(e, '0:0', 'hangar'); assert.equal(B.upCost(e, 'crane').metalli, Math.round(c0.metalli * .75)); const p0 = B.missionPay(e); B.setFocus(e, '0:0', 'school'); assert.ok(B.missionPay(e) > p0);
  const near = [{id: '0:0', x: 0, z: 0}, {id: '0:1', x: 40000, z: 0}]; e.sites['0:1'] = {mine: 1, radar: 0, lab: 0, pad: 0, mast: 0, focus: '', s: 0}; assert.ok(!B.links(e, [near]).has('0:1')); B.build(e, '0:0', 'pad'); assert.ok(B.links(e, [near]).has('0:1'));
});
test('growth: saves keep it, old saves load, broken values are dropped', () => {
  const e = grown({focus: 'hangar', lab: 3}); B.buyPerk(e, 'scout', 1); B.buyPerk(e, 'scout', 2); B.buyPerk(e, 'scout', 3); const b = B.unpack(JSON.parse(JSON.stringify(B.pack(e, 5)))); assert.deepEqual(b.perks, e.perks); assert.equal(b.master, 'scout'); assert.equal(b.sites['0:0'].focus, 'hangar');
  const old = B.unpack({stock: {metalli: 5}, up: {engine: 3}, sites: {'0:0': {mine: 2, s: 9}}}); assert.deepEqual(old.perks, {fast: 0, haul: 0, scout: 0}); assert.equal(old.sites['0:0'].focus, ''); assert.equal(old.up.engine, 3);
  const bad = B.unpack({perks: {fast: 99, haul: 'x'}, master: 'haul', sites: {'0:0': {mine: 1, focus: 'toString'}, '0:1': {mine: 0, focus: 'school'}}}); assert.equal(bad.perks.fast, 2); assert.equal(bad.master, ''); assert.equal(bad.sites['0:0'].focus, ''); assert.equal(bad.sites['0:1'].focus, '');
});
test('missions: near the edge of the flying area every target stays inside it', () => {
  const flat = {sample: () => ({h: 50, lava: 0}), ground: () => 50, free: () => true, bases: [{x: 0, z: 0}]}, p = {...Y.fresh(), xp: 100}; let n = 0, far = 0;
  for (let s = 1; s < 400; s++) { p.seed = s; const a = s * 2.4, S = {...craft(Math.sin(a) * 163000, 600, Math.cos(a) * 163000, a + Math.PI, 0), landed: false}; for (const o of Y.offers(p, flat, S.x, S.z, a + Math.PI)) { const m = Y.start(o, p, flat, S); for (const q of [...(m.gates || []), ...(m.spots || []), ...(m.orbs || []), ...(m.caps || []), m.site, m.base, m.lost].filter(Boolean)) { far = Math.max(far, Math.hypot(q.x, q.z)); n++; } } }
  assert.ok(n > 1000, `${n}`); assert.ok(far > 160000 && far < G.WORLD - 200, `${far}`);
});

// ---------- The story and the new ship ----------
const Z = await import('../v04/story.mjs');
const site = (o = {}) => ({mine: 1, radar: 0, lab: 0, pad: 0, mast: 0, focus: '', s: 0, ...o});
const full = () => { const e = B.fresh(); for (const k in e.stock) e.stock[k] = 1e6; return e; };
test('story: the whole tale can be played to the end, and every step has a goal', () => {
  const e = full(), ids = []; let planet = 0; e.sites['0:0'] = site({lab: 1, pad: 1, mine: 3});
  for (let n = 0; n < 80; n++) {
    const ctx = {planet, plans: true, last: planet === 2}, g = Z.goal(e, ctx); assert.ok(g.text && g.id, JSON.stringify(g)); ids.push(g.id); if (g.ch === Z.LAST) break;
    if (g.id === 'scan' || g.id === 'mine') e.sites[planet + ':0'] = site();
    else if (g.id === 'kinds') for (let i = 0; i < 4; i++) e.sites[planet + ':' + i] ||= site();
    else if (g.id === 'pad' || g.id === 'lab' || g.id === 'mast') { assert.equal(B.blocked(e, planet + ':0', g.id, ctx), ''); B.build(e, planet + ':0', g.id, ctx); }
    else if (g.id === 'lab2') B.build(e, '0:0', 'lab'); else if (g.id === 'shield') B.upgrade(e, 'shield');
    else if (g.id === 'hangar') assert.ok(B.setFocus(e, '0:0', 'hangar'));
    else if (g.id === 'part') assert.ok(Z.buildPart(e, g.part), g.part);
    else if (g.id === 'crew') { assert.equal(Z.seek(e, planet).id, g.who); Z.advance(e, g.who); }
    else if (g.id === 'travel') { const to = g.ch === 2 ? 0 : g.ch === 3 ? 1 : 2; assert.notEqual(to, planet); assert.ok(B.reachable(e, to)); planet = to; if (to === 2) Z.choose(e, 'sampo'); }
    else if (g.id === 'home') assert.ok(Z.finish(e)); else assert.fail('no way on from ' + g.id);
  }
  assert.equal(Z.chapter(e), Z.LAST); assert.equal(Z.safeCount(e), 6); assert.ok(ids.includes('home'));
});
test('story: parts come only from missions, and each needs its blueprint and the hull', () => {
  const e = full(); e.sites['0:0'] = site({mast: 1, focus: 'hangar'}); assert.match(Z.blockedPart(e, 'hull'), /Veikko/); assert.ok(!Z.buildPart(e, 'hull')); e.story.crew.veikko = 2; e.stock.osa = 3; assert.match(Z.blockedPart(e, 'hull'), /Osia puuttuu 5/); assert.equal(Z.goal(e, {planet: 0}).id, 'osa');
  e.stock.osa = 8; assert.ok(Z.buildPart(e, 'hull')); assert.equal(e.stock.osa, 0); assert.ok(!Z.choose(e, 'sampo')); assert.ok(!B.reachable(e, 2));
  const p = Y.fresh(), m = {type: 'drop', stars: 2, mod: 'wind', mul: 1.4}; assert.equal(Y.reward(p, m, B.KINDS).parts, 3); assert.equal(Y.reward(p, {type: 'drop', stars: 0}, B.KINDS).parts, 0); const c = p.crew; Y.reward(p, {type: 'rescue', stars: 3, mod: '', mul: 1, story: 'veikko'}, B.KINDS); assert.equal(p.crew, c, 'a story rescue does not add a hired hand');
});
test('story: every flight starts on dry land inside the flying area and can be flown', () => {
  for (const c of Z.CREW) { T.setPlanet(c.planet); const e = full(); e.sites['0:0'] = site({mast: 1}); e.sites['1:0'] = site({mast: 1}); e.sites['2:0'] = site({mast: 1}); for (const o of Z.CREW) { if (o === c) break; e.story.crew[o.id] = 9; }
    for (let i = 0; i < c.legs.length; i++) { const env = {sample: (x, z) => T.sample(x, z), ground: T.ground, free: () => true, bases: [{x: 0, z: 0}]}, o = Z.offer(e, c.id, env), S = {...craft(o.x + 3000, 600, o.z + 3000, 0, 0), landed: false}; assert.equal(o.story, c.id); assert.ok(T.height(o.x, o.z) > 5, c.id + i); assert.ok(Math.hypot(o.x, o.z) < Y.START_MAX); const m = Y.start(o, Y.fresh(), env, S); assert.equal(m.story, c.id); assert.ok(m.limit > 40, c.id + i + " " + m.limit); Z.advance(e, c.id); }
    assert.ok(Z.isSafe(e, c.id)); assert.equal(Z.offer(e, c.id, null), null); }
  T.setPlanet(0);
});
test('story: saves keep it, older saves get their stars as first parts and lose nothing', () => {
  const s = G.initialState(); s.eco = full(); for (let p = 0; p < 3; p++) s.eco.sites[p + ':0'] = site({mast: 1}); s.eco.up.shield = 1; for (const k of B.SHIP_PARTS) s.eco.story.parts[k] = 1; for (const c of Z.CREW) s.eco.story.crew[c.id] = c.legs.length; Z.choose(s.eco, 'sampo'); s.eco.story.seen = 6; s.planet = 2;
  const r = G.restore(G.save(s, 5)); assert.equal(r.planet, 2); assert.deepEqual(r.eco.story, s.eco.story); assert.equal(Z.chapter(r.eco), 6);
  const d = JSON.parse(G.save(s, 5)); delete d.eco.story; delete d.eco.stock.osa; d.eco.up = {scan: 5, engine: 5, crane: 5, shield: 1}; d.mis.xp = 30; d.planet = 1; const o = G.restore(JSON.stringify(d)); assert.equal(o.planet, 1); assert.equal(o.eco.up.engine, 5); assert.equal(o.eco.stock.osa, 8); assert.equal(Z.chapter(o.eco), 2); assert.equal(o.eco.story.seen, 1);
  const bad = B.unpack({story: {crew: {veikko: 'x', '<b>': 3}, parts: {hull: 1}, sampo: true, end: true, seen: 99}}); assert.deepEqual(bad.story.crew, {veikko: 0}); assert.ok(!bad.story.sampo && !bad.story.end); assert.equal(bad.story.seen, 9);
});
test('Sampo: grows part by part, flies on its own terms and stays light enough', async () => {
  const THREE = loadThree(), M2 = await import('../v04/models.mjs'); M2.init(THREE, null); const U = {uTime: {value: 0}}, count = g => { let n = 0; g.traverse(o => { if (o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return n; }; let last = 0; const have = {};
  for (const k of B.SHIP_PARTS) { have[k] = 1; const g = M2.sampo(null, U, {...have}), n = count(g); assert.ok(n > last, k); last = n; for (let i = 0; i < 5; i++) g.userData.step(.016, 1, 1, .5, .5, 1, 0, false); g.traverse(o => { if (o.geometry) for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v)); }); }
  assert.ok(last < 45000, `${last}`); const e = full(), v = B.engine(e); for (const k of B.SHIP_PARTS) e.story.parts[k] = 1; assert.ok(Z.choose(e, 'sampo')); assert.ok(B.engine(e) > v); assert.ok(Z.choose(e, 'kiuru') && B.engine(e) === v);
});

// ---------- The asteroid belt ----------
const V = await import('../v04/belt.mjs'), FL = await import('../v04/flight.mjs');
// A simple pilot: 'straight' holds its line, 'weave' keeps turning; in a mission it flies at the marker.
function beltRun(planet, level, type, pilot, seed) {
  const dt = 1 / 60, out = [0, 0, 0], f = V.create(planet), S = {...FL.newAxes(), x: V.AT.x, y: V.AT.y + 200 + seed * 40, z: V.AT.z + 5000, speed: 300}, r = {hits: 0, loot: 0, parts: 0, t: 0, end: ''};
  FL.orient(S, seed * .9, 0); f.t = seed * 3.3; V.step(f, S, level, 8, dt, true); const m = type ? V.start(f, V.offer(f, level, 0, type), S, level) : null; if (!m) V.raid(f, S, Math.min(V.DRONES, 2 + level), level);
  while (r.t < 150 && !r.end) {
    r.t += dt; let sx = 0, up = 0, v = 300; if (pilot === 'weave' && (!m || type === 'hunt')) { sx = Math.sin(r.t * .7) > 0 ? .8 : -.8; up = .25 * Math.sin(r.t * 1.1); }
    if (m && type !== 'hunt') { const x = m.tx - S.x, y = m.ty - S.y, z = m.tz - S.z, d = Math.hypot(x, y, z), a = S.f[0] * x + S.f[1] * y + S.f[2] * z, c = n => Math.max(-1, Math.min(1, n * 2.5)); sx = c(Math.atan2(S.r[0] * x + S.r[1] * y + S.r[2] * z, a)); up = c(Math.atan2(S.u[0] * x + S.u[1] * y + S.u[2] * z, Math.abs(a))); v = type === 'wreck' ? 120 : d < 380 ? 115 : 280; }
    S.speed += (v - S.speed) * dt * 2; FL.steer(S, sx, up, dt, .75); S.x += S.f[0] * S.speed * dt; S.y += S.f[1] * S.speed * dt; S.z += S.f[2] * S.speed * dt; if (V.collide(f, S, 8, out)) [S.x, S.y, S.z] = out;
    V.step(f, S, level, 8, dt, !!m); for (let i = 0; i < f.evN; i++) { const e = f.ev[i]; if (e.id === 'hit') r.hits++; if (e.id === 'loot') { if (e.a < 4) r.loot += e.b; else r.parts += e.b; } if (!m && ['won', 'left', 'lost', 'leave'].includes(e.id)) r.end = e.id; }
    if (m) { const q = V.mission(f, m, S, dt); if (q === 'done' || q === 'fail') { r.end = q; r.stars = m.stars; } }
  }
  r.f = f; return r;
}
test('belt: the same rocks every time, none inside another or in a wreck', () => {
  for (const p of [0, 1, 2]) {
    const a = V.create(p), b = V.create(p); assert.deepEqual(a.rocks, b.rocks); assert.equal(a.rocks.length, V.ROCKS); assert.equal(a.rocks.filter(r => r.ore).length, V.ORES); assert.equal(new Set(a.rocks.filter(r => r.ore).map(r => r.ore)).size, 4);
    for (const r of a.rocks) { assert.ok(Math.hypot(r.x, r.y, r.z) < V.EDGE); for (const w of a.wrecks) assert.ok(Math.hypot(r.x - w.x, r.y - w.y, r.z - w.z) > 400); }
  }
});
test('belt: raids are short, a turning pilot wins and nobody loses the ship', () => {
  for (const level of [1, 2, 3]) for (const seed of [1, 2, 3, 4]) {
    const w = beltRun(0, level, '', 'weave', seed), s = beltRun(0, level, '', 'straight', seed); assert.equal(w.end, 'won', 'level ' + level); assert.ok(w.t > 8 && w.t < 25, 'length ' + w.t); assert.ok(w.hits < V.SHIELD);
    assert.ok(s.end && s.t <= V.RAID_TIME + 1); assert.equal(s.f.raid, 0); if (s.end !== 'leave') assert.ok(s.f.next > 100, 'a long calm after a raid');   // flying out of the belt also ends a raid
  }
});
test('belt: every space mission can be won, and leaving one does not lock the belt', () => {
  for (const type of V.ORDER) { const runs = [1, 2, 3, 4].map(s => beltRun(s % 3, 1, type, 'weave', s)); assert.ok(runs.filter(r => r.end === 'done').length >= 3, type + ' ' + runs.map(r => r.end + Math.round(r.t))); }
  const f = V.create(0), S = {...FL.newAxes(), x: V.AT.x, y: V.AT.y, z: V.AT.z, speed: 0}; V.step(f, S, 1, 8, .02, true); V.start(f, V.offer(f, 1, 0, 'escort'), S, 1); assert.ok(f.guard); V.abort(f); assert.equal(f.guard, null); assert.equal(f.raid, 0);
  for (let i = 0; i < 20; i++) assert.equal(V.offer(f, 0, i / 20).type, 'wreck');
});
test('belt: no guns, no raids; a wreck pays once in twenty minutes', () => {
  const f = V.create(0), w = f.wrecks[0], S = {...FL.newAxes(), x: V.AT.x + w.x, y: V.AT.y + w.y + 120, z: V.AT.z + w.z, speed: 0}; let found = 0; for (let i = 0; i < 60 * 300; i++) { V.step(f, S, 0, 8, 1 / 60, false); for (let j = 0; j < f.evN; j++) { assert.ok(!['raid', 'fire', 'hit'].includes(f.ev[j].id)); if (f.ev[j].id === 'wreck') found++; } } assert.equal(found, 1);
  const book = {'0:0': 1e12}; V.wreckState(f, book, 1e12 + 60e3); assert.deepEqual(f.wrecks.map(q => q.done), [true, false]); V.wreckState(f, book, 1e12 + V.REFILL); assert.equal(f.wrecks[0].done, false);
});
test('belt: ships brake in time on the way in and can fly out', () => {
  for (const vmax of [3000, 9000]) { let d = 60000, v = vmax; const dt = 1 / 20; while (d > V.EDGE) { const lim = d < 45000 ? V.limit(d, vmax, 1) : vmax; if (v > lim) v = Math.max(lim, v - Math.max(200, v * .4) * dt); d -= v * dt; } assert.ok(v < V.CRUISE * 1.6, 'enters at ' + v); }
  assert.ok(V.limit(V.EDGE + 20000, 9000, 1) > 3000);
});
test('turrets: open with the first mast, the last level with a mine on Louhi, and saves keep them', () => {
  const e = B.fresh(); for (const k in e.stock) e.stock[k] = 1e5; assert.ok(B.blockedUp(e, 'turret')); assert.equal(B.upgrade(e, 'turret'), false);
  e.sites['0:0'] = {...e.sites['0:0'], mine: 1, radar: 0, lab: 1, pad: 0, mast: 1, focus: '', s: 0}; assert.ok(B.upgrade(e, 'turret')); assert.ok(B.upgrade(e, 'turret')); assert.equal(B.upgrade(e, 'turret'), false); e.sites['1:0'] = {...e.sites['0:0'], mast: 0}; assert.ok(B.upgrade(e, 'turret')); assert.equal(B.upgrade(e, 'turret'), false);
  e.belt['0:1'] = 5e11; const u = B.unpack(JSON.parse(JSON.stringify(B.pack(e, 1)))); assert.equal(u.up.turret, 3); assert.deepEqual(u.belt, {'0:1': 5e11}); const old = B.pack(e, 1); delete old.belt; delete old.up.turret; const o = B.unpack(JSON.parse(JSON.stringify(old))); assert.equal(o.up.turret, 0); assert.deepEqual(o.belt, {});
  assert.deepEqual(B.unpack({belt: {'__proto__x': 1, '0:7': 2, '0:0': 'x'}}).belt, {'0:0': 0});
});
test('belt: results of space missions survive a save and do not push planet missions out of memory', () => {
  assert.deepEqual([...Y.SPACE].sort(), [...V.ORDER].sort()); let s = G.initialState(); Y.remember(s.mis, 'race');
  for (const type of V.ORDER) Y.reward(s.mis, {type, stars: 3, mul: 1, mod: '', story: ''}, B.KINDS); assert.deepEqual(s.mis.last, ['race']);
  const q = G.restore(G.save(s)); for (const type of V.ORDER) { assert.equal(q.mis.best[type], 3); assert.equal(q.mis.done[type], 1); } assert.equal(q.mis.xp, 12);
});
