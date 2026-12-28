// Ship and base buildings, built from code. Every model is merged into one solid and one glowing mesh.
import * as L from './life.mjs';

const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(v => Math.pow(v, 1.6));
const C = {white: hex(0xe9edf0), grey: hex(0x9aa3aa), dark: hex(0x3a4148), black: hex(0x1b1f24), orange: hex(0xf27a1e), glass: hex(0x1b4a5e), sand: hex(0xb9a88c)};
const KC = {metalli: hex(0xff8a3a), vesi: hex(0x42b8ff), kide: hex(0xb98cff), energia: hex(0xffdc4a)};
let THREE, mats;
export function init(three, env) {
  THREE = three; mats = {solid: new THREE.MeshStandardMaterial({vertexColors: true, metalness: .28, roughness: .5, envMap: env, side: THREE.DoubleSide}), glow: new THREE.MeshBasicMaterial({vertexColors: true, fog: false})};
  return mats;
}
class Kit {
  constructor() { this.s = []; this.g = []; }
  add(geo, col, ...m) { this.s.push({g: geo, c: col, m: L.mat4(THREE, ...m)}); return this; }
  lit(geo, col, ...m) { this.g.push({g: geo, c: col, m: L.mat4(THREE, ...m)}); return this; }
  box(w, h, d, col, ...m) { return this.add(new THREE.BoxGeometry(w, h, d), col, ...m); }
  cyl(a, b, h, col, ...m) { return this.add(new THREE.CylinderGeometry(a, b, h, 18), col, ...m); }
  win(w, h, d, ...m) { return this.lit(new THREE.BoxGeometry(w, h, d), [1, .78, .42], ...m); }
  done() { const o = new THREE.Group(); if (this.s.length) o.add(new THREE.Mesh(L.kitGeo(THREE, this.s), mats.solid)); if (this.g.length) o.add(new THREE.Mesh(L.kitGeo(THREE, this.g), mats.glow)); return o; }
}
// Skin over a row of closed rings (arrays of [x, y, z]), smooth normals.
function loft(rings) {
  const n = rings[0].length, pos = [], idx = []; for (const r of rings) for (const p of r) pos.push(...p);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const oval = (z, w, t, b, y = 0, e = 2.4, n = 22) => Array.from({length: n}, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = v => Math.sign(v) * Math.pow(Math.abs(v), 2 / e); return [q(c) * w, y + q(s) * (s > 0 ? t : b), z]; });
const foil = (x, y, z0, z1, th) => [[0, 0], [.12, .75], [.35, 1], [.7, .6], [1, .08], [1, -.05], [.7, -.35], [.35, -.5], [.12, -.4]].map(([u, v]) => [x, y + v * th, z0 + (z1 - z0) * u]);

export function ship() {
  const k = new Kit(), sx = [1, -1];
  k.add(loft([oval(-9.2, .04, .03, .03, -.25), oval(-8.4, .28, .16, .16, -.22), oval(-6.8, .62, .42, .32, -.14), oval(-4.6, .98, .78, .5, -.04), oval(-2, 1.34, .98, .62, 0, 2.8), oval(1, 1.62, .92, .66, 0, 3.2), oval(3.6, 1.5, .72, .6, .02, 3.4), oval(4.7, 1.15, .5, .45, .04, 3.4), oval(4.8, .1, .1, .1, .04)]), C.white);
  k.add(loft([oval(-5.7, .05, .05, .3, .5), oval(-5.0, .42, .34, .3, .52), oval(-3.8, .60, .62, .3, .55), oval(-2.5, .55, .58, .3, .62), oval(-1.0, .2, .36, .3, .66), oval(-.7, .03, .2, .2, .7)]), C.glass);
  k.add(loft([oval(-1.0, .24, .42, .2, .66), oval(1, .26, .52, .2, .66), oval(3.6, .16, .4, .2, .5), oval(4.4, .04, .1, .1, .5)]), C.orange);
  for (const s of sx) {
    k.add(loft([foil(1.1 * s, 0, -3.6, 3.9, .34), foil(2.6 * s, -.02, -1.0, 4.0, .22), foil(5.2 * s, -.18, 2.2, 4.5, .10), foil(6.0 * s, -.2, 3.3, 4.7, .05)]), C.white);
    k.add(loft([foil(5.2 * s, -.165, 2.3, 4.55, .13), foil(6.05 * s, -.19, 3.3, 4.75, .07)]), C.orange);
    k.add(loft([foil(0, 0, 0, 2.6, .10), foil(0, 0, 1.4, 2.8, .06)].map((r, i) => r.map(([, y, z]) => [y + (i ? .55 : 0), i ? 2.0 : 0, z]))), C.grey, 2.05 * s, .35, 2.2, 0, 0, 0, s, 1, 1);
    k.add(loft([oval(-1.6, .42, .4, .4, 0, 3), oval(-.6, .58, .52, .5, 0, 3), oval(2, .64, .58, .55, 0, 2.6), oval(3.8, .58, .54, .54, 0, 2), oval(4.6, .46, .46, .46, 0, 2)]), C.grey, 2.05 * s, -.02, .4);
    k.add(loft([oval(-1.62, .34, .31, .31, 0, 3), oval(-1.0, .1, .1, .1, 0, 3)]), C.black, 2.05 * s, -.02, .4);
    k.add(new THREE.CylinderGeometry(.50, .60, .7, 18, 1, true), C.dark, 2.05 * s, -.02, 5.1, Math.PI / 2, 0, 0);
    k.box(.05, .03, 2.6, C.dark, 1.0 * s, .80, 1.2, 0, .04 * s, .22 * s); k.box(1.6, .03, .05, C.dark, 3.0 * s, .14, 2.3, 0, -.55 * s, -.07 * s);
    k.lit(new THREE.SphereGeometry(.09, 6, 5), s > 0 ? [.3, 1, .5] : [1, .2, .15], 6.05 * s, -.18, 4.2);
  }
  k.lit(new THREE.BoxGeometry(.5, .05, .06), [1, .95, .8], 0, -.2, -8.0);
  const g = k.done(), gear = new Kit();
  for (const [x, z] of [[0, -4.4], [1.9, 2.6], [-1.9, 2.6]]) gear.cyl(.09, .12, 1.7, C.dark, x, -1.1, z, 0, 0, x * .06).cyl(.42, .5, .14, C.grey, x * 1.05, -1.95, z);
  g.userData.gear = gear.done(); g.add(g.userData.gear); return g;
}

const DEEP = 14;  // foundations reach below ground so slopes never show a gap
// Each returns {g, tick?(t)}: a group whose origin is at ground level.
export const MODULE = {
  mine(level, kind) {
    const k = new Kit(), kc = KC[kind], H = 20 + level * 5;
    k.box(26, DEEP + 2, 26, C.dark, 0, 1 - DEEP / 2, 0);
    for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) k.add(new THREE.CylinderGeometry(.55, .8, H, 6), C.orange, x * .62, 2 + H / 2, z * .62, z > 0 ? -.17 : .17, 0, x > 0 ? .17 : -.17);
    for (let i = 1; i < 4; i++) { const y = 2 + H * i / 4, r = 7.0 - i * 1.35; for (const a of [0, 1, 2, 3]) k.box(r * 2, .4, .4, C.grey, a % 2 ? 0 : 0, y, 0, 0, a * Math.PI / 2, 0, 1).box(r * 2, .3, .3, C.grey, Math.sin(a * Math.PI / 2) * r, y, Math.cos(a * Math.PI / 2) * r, 0, a * Math.PI / 2, 0); }
    k.box(7, 2.4, 7, C.white, 0, H + 1, 0); k.win(7.1, .5, 3, 0, H + 1, 0);
    for (let i = 0; i < level; i++) { const x = 19 + i * 0, z = -10 + i * 10; k.cyl(3.9, 3.9, 12 + DEEP, C.white, x, 6 - DEEP / 2, z).add(new THREE.SphereGeometry(3.9, 18, 6, 0, 6.2832, 0, 1.57), C.white, x, 12, z, 0, 0, 0, 1, .5, 1); k.lit(new THREE.CylinderGeometry(3.95, 3.95, 1.3, 18, 1, true), kc, x, 8.2, z); k.cyl(.45, .45, 8, C.grey, x - 6.5, 3.5, z, 0, 0, Math.PI / 2); }
    k.box(11, 6 + DEEP, 9, C.white, -19, 3 - DEEP / 2, 4).box(11.4, .8, 9.4, C.orange, -19, 6.2, 4).win(11.1, 1.1, 6, -19, 3.8, 4).win(6, 1.1, 9.1, -19, 3.8, 4);
    k.lit(new THREE.SphereGeometry(.7, 8, 6), [1, .25, .12], 0, H + 5.5, 0).cyl(.12, .12, 3, C.grey, 0, H + 3.7, 0);
    const g = k.done(), d = new Kit(); d.cyl(1.0, 1.0, H, C.grey, 0, H / 2, 0); for (let i = 0; i < 9; i++) d.box(5.2, .35, 1.1, C.dark, 0, 1 + i * H / 9, 0, .3, i * .75, 0); const drill = d.done(); drill.position.y = -1; g.add(drill);
    return {g, tick(t) { drill.rotation.y = t * 2.4; drill.position.y = -1 + Math.sin(t * .8) * 1.4; }};
  },
  radar() {
    const k = new Kit(); k.cyl(8, 9, 5 + DEEP, C.white, 0, 2.5 - DEEP / 2, 0).cyl(8.2, 8.2, .8, C.orange, 0, 5.2, 0).cyl(2.0, 3.0, 13, C.grey, 0, 11, 0).lit(new THREE.CylinderGeometry(8.4, 8.6, .8, 18, 1, true), [1, .78, .42], 0, 3, 0);
    const g = k.done(), d = new Kit(), pr = []; for (let i = 0; i <= 8; i++) pr.push(new THREE.Vector2(i * 1.15, i * i * .075));
    d.add(new THREE.LatheGeometry(pr, 28), C.white, 0, 0, 0, Math.PI / 2 - .5, 0, 0); for (const a of [0, 2.09, 4.19]) d.cyl(.13, .13, 7.4, C.dark, Math.cos(a) * 3.2, Math.sin(a) * 3 + 2.4, 5, Math.PI / 2 - .5 + Math.sin(a) * .5, 0, Math.cos(a) * -.5); d.lit(new THREE.SphereGeometry(.7, 8, 6), [.4, 1, .85], 0, 3.6, 6.4).box(3, 3, 3, C.dark, 0, -.6, -1);
    const dish = d.done(); dish.position.y = 19; g.add(dish); return {g, tick(t) { dish.rotation.y = t * .45; }};
  },
  lab() {
    const k = new Kit(); k.cyl(13.5, 14.5, 3 + DEEP, C.white, 0, 1.5 - DEEP / 2, 0).add(new THREE.TorusGeometry(12.6, .5, 8, 36), C.orange, 0, 3.1, 0, Math.PI / 2, 0, 0);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 2 + i * .95, h = 2.6 + (i * 7 % 4); k.cyl(.18, .3, h, C.sand, Math.cos(a) * r, 3 + h / 2, Math.sin(a) * r).add(new THREE.SphereGeometry(1.5 + (i % 3) * .5, 8, 6), [.10, .38, .12], Math.cos(a) * r, 3.4 + h, Math.sin(a) * r, 0, 0, 0, 1, .7, 1); }
    k.lit(new THREE.CylinderGeometry(.5, .5, 1.2, 10), [.7, 1, .8], 0, 3.6, 0);
    for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(12, .22, 5, 20, Math.PI), C.grey, 0, 3, 0, 0, i * Math.PI / 6, 0);
    k.add(new THREE.TorusGeometry(8.5, .2, 5, 30), C.grey, 0, 11.4, 0, Math.PI / 2, 0, 0);
    for (const s of [1, -1]) k.add(new THREE.CylinderGeometry(3.4, 3.4, 16, 14), C.white, s * 20, 3.2, 0, Math.PI / 2, 0, 0).win(6.9, .8, 11, s * 20, 4, 0).box(8, 3, 3, C.grey, s * 14.5, 3, 0).box(4, DEEP, 14, C.dark, s * 20, 1 - DEEP / 2, 0);
    const g = k.done(), dome = new THREE.Mesh(new THREE.SphereGeometry(12, 28, 12, 0, 6.2832, 0, 1.57), new THREE.MeshStandardMaterial({color: 0x9fe0d0, transparent: true, opacity: .24, metalness: .1, roughness: .05, envMap: mats.solid.envMap, depthWrite: false, emissive: 0x3a8a60, emissiveIntensity: .35})); dome.position.y = 3; dome.renderOrder = 30; g.add(dome); return {g};
  },
  pad() {
    const k = new Kit(); k.cyl(17, 17.5, 2 + DEEP, C.dark, 0, 1 - DEEP / 2, 0).add(new THREE.RingGeometry(12, 13, 40), C.orange, 0, 2.06, 0, -Math.PI / 2, 0, 0).add(new THREE.RingGeometry(3, 3.7, 30), C.white, 0, 2.06, 0, -Math.PI / 2, 0, 0);
    for (let i = 0; i < 12; i++) k.lit(new THREE.SphereGeometry(.45, 6, 5), i % 2 ? [.4, 1, .85] : [1, .8, .4], Math.cos(i * .5236) * 16, 2.4, Math.sin(i * .5236) * 16);
    const cols = [C.orange, C.grey, hex(0x2d7fa8), C.white]; for (let i = 0; i < 7; i++) k.box(6, 2.8, 2.8, cols[i % 4], -7 + (i % 3) * 6.6, 3.4 + (i > 2 ? i > 5 ? 5.7 : 2.85 : 0), 21 + (i % 2) * .4); k.box(22, DEEP + 2, 6, C.dark, 0, 1 - DEEP / 2, 21);
    const g = k.done(), drones = [];
    for (let i = 0; i < 4; i++) { const d = new Kit(); d.box(3, 1.1, 3.6, C.white).box(2.2, 1.8, 2.4, cols[i % 4], 0, -1.5, 0); for (const [x, z] of [[2.4, 2], [-2.4, 2], [2.4, -2], [-2.4, -2]]) d.cyl(1.0, 1.0, .35, C.dark, x, .4, z).lit(new THREE.CylinderGeometry(.5, .3, .2, 8), [.4, .85, 1], x, .1, z); d.lit(new THREE.SphereGeometry(.3, 6, 5), [1, .3, .2], 0, .8, 0); const m = d.done(); g.add(m); drones.push(m); }
    // Drones leave, vanish into the distance and come back; each has its own heading and period.
    return {g, tick(t) { for (let i = 0; i < 4; i++) { const u = ((t / 26 + i * .25) % 1), o = u < .5 ? u * 2 : 2 - u * 2, e = o * o * (3 - 2 * o), a = i * 1.7 + .6, r = e * 620, m = drones[i]; m.position.set(Math.cos(a) * r, 5 + Math.sin(Math.min(1, o * 3) * 1.57) * 42 + Math.sin(t * 2 + i) * .5, Math.sin(a) * r); m.rotation.y = -a + (u < .5 ? -Math.PI / 2 : Math.PI / 2); } }};
  },
  mast(level, kind, glowT) {
    const k = new Kit(); k.cyl(7, 9, 4 + DEEP, C.dark, 0, 2 - DEEP / 2, 0); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.add(new THREE.CylinderGeometry(.5, 1.0, 92, 6), C.white, Math.cos(a) * 3, 48, Math.sin(a) * 3, Math.sin(a) * -.045, 0, Math.cos(a) * .045); }
    for (let i = 0; i < 9; i++) k.add(new THREE.TorusGeometry(4.3 - i * .36, .22, 5, 18), i % 3 ? C.grey : C.orange, 0, 10 + i * 9.6, 0, Math.PI / 2, 0, 0); k.lit(new THREE.OctahedronGeometry(2.6), [.45, 1, .85], 0, 97, 0);
    const g = k.done(), rings = []; for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(6 + i * 3, .25, 6, 40), new THREE.MeshBasicMaterial({color: 0x7affd0, fog: false})); r.position.y = 97; g.add(r); rings.push(r); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 5000, 8, 1, true), new THREE.MeshBasicMaterial({color: 0x7affd0, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); beam.position.y = 2600; g.add(beam);
    return {g, tick(t) { rings.forEach((r, i) => { r.rotation.set(t * (.4 + i * .2), t * (.3 - i * .15), 0); }); beam.material.opacity = .3 + .15 * Math.sin(t * 2); }};
  },
  // The plate the ship lands on, with corner lights.
  plate() { const k = new Kit(); k.cyl(11, 11.5, 1 + DEEP, C.dark, 0, .15 - DEEP / 2, 0).add(new THREE.RingGeometry(8.2, 8.9, 36), C.orange, 0, .68, 0, -Math.PI / 2, 0, 0); for (let i = 0; i < 8; i++) k.lit(new THREE.SphereGeometry(.3, 6, 5), [.5, 1, .85], Math.cos(i * .7854) * 10.4, .9, Math.sin(i * .7854) * 10.4); return {g: k.done()}; },
  // Untouched deposit: ore breaking the surface.
  ore(level, kind) { const k = new Kit(), c = KC[kind]; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = Math.sqrt(i) * 5, h = 3 + (i * 5 % 7); k.add(new THREE.DodecahedronGeometry(2.2 + (i % 3)), C.dark.map((v, j) => v * .6 + c[j] * .22), Math.cos(a) * r, 0, Math.sin(a) * r, i, i, 0); k.lit(new THREE.ConeGeometry(.7 + (i % 3) * .3, h, 5), c, Math.cos(a) * r + 1.5, h * .35, Math.sin(a) * r, Math.sin(i) * .4, 0, Math.cos(i) * .4); } return {g: k.done()}; },
};
// Where the modules stand around the deposit; the landing plate is in front (+z).
export const SPOT = {mine: [0, 0], radar: [-52, -22], lab: [58, -26], pad: [-62, 34], mast: [12, -66], plate: [0, 62]};
