import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as G from '../v04/game.mjs';
import * as T from '../v04/terrain.mjs';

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
  assert.equal(G.LANDMARKS.length, 8);
  for (const l of G.LANDMARKS) {
    if (l.alt) assert.ok(l.alt > 50000, l.id); else assert.ok(T.height(l.x, l.z) > 0, l.id + ' on land');
    assert.ok(Math.hypot(l.x, l.z) < 70000, l.id + ' within reach');
    assert.ok(l.log.length > 40 && l.where.length > 5);
  }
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
