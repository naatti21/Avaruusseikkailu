// Ship, sky whale and mission objects, built from code. Every model is merged into one solid and one glowing mesh.
import * as L from './life.mjs';

const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(v => Math.pow(v, 1.6));
const C = {white: hex(0xe9edf0), grey: hex(0x9aa3aa), dark: hex(0x3a4148), black: hex(0x1b1f24), orange: hex(0xf27a1e), glass: hex(0x1b4a5e), sand: hex(0xb9a88c)};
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

// Ship material: panel seams, uneven plates and soot are computed from the position, so no texture is loaded.
function hullMat(env, o, paint) {
  const m = new THREE.MeshStandardMaterial({vertexColors: true, metalness: .42, roughness: .36, envMap: env, side: THREE.DoubleSide, ...o});
  m.onBeforeCompile = sh => {
    if (paint) Object.assign(sh.uniforms, paint);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO;uniform vec3 uPm,uPa,uPs;float ph(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}`).replace('#include <color_fragment>', `#include <color_fragment>
 if(vColor.r>.6&&vColor.b<.1)diffuseColor.rgb=uPa;else if(vColor.b>.2&&vColor.r<.05)diffuseColor.rgb=uPs;else if(vColor.r>.6&&uPm.r>=0.)diffuseColor.rgb=uPm;
 {vec3 g=vO*vec3(1.15,.0,.62)+vec3(.5,0.,.13);float row=floor(g.z);g.x+=ph(vec3(row,3.,1.))*.7;vec3 c=floor(g);vec2 e=abs(fract(g.xz)-.5);float aw=max((fwidth(g.x)+fwidth(g.z))*.45,.008);
 float seam=smoothstep(.5-.022-aw,.5-.006,max(e.x,e.y))*smoothstep(.3,.05,aw);float tone=ph(c);diffuseColor.rgb*=.86+.26*tone;diffuseColor.rgb*=1.-.62*seam;
 float soot=smoothstep(1.5,6.2,vO.z)*(.5+.5*ph(floor(vO*vec3(7.,1.,1.4))));diffuseColor.rgb*=1.-.42*soot;}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(ph(floor(vec3(vO.x*1.15,3.,vO.z*.62)))-.5)*.22,.12,1.);');
  };
  m.extensions = {derivatives: true}; return m;
}
// Exhaust: length and colour follow the thrust, with standing shock diamonds. Geometry runs along +z from the nozzle.
export function flame(U, r) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 16, 14, true); g.rotateX(Math.PI / 2); g.translate(0, 0, .5);
  const m = new THREE.ShaderMaterial({uniforms: {uTime: U.uTime, uT: {value: 0}, uB: {value: 0}, uR: {value: r}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float uT,uB,uR,uTime;varying float vZ;varying vec3 vN,vV;void main(){vZ=position.z;float fl=.93+.07*sin(uTime*61.+uR*40.)*sin(uTime*37.);float L=(1.2+uT*6.5+uB*9.)*fl*(uR/.5);
 float w=uR*(1.-.75*pow(vZ,1.3))*(.92+.13*sin(vZ*(20.+uB*8.)-uTime*3.)*(1.-vZ));vec3 p=vec3(position.xy*w,position.z*L);vN=normalize(normalMatrix*vec3(position.xy,.12));vec4 q=modelViewMatrix*vec4(p,1.);vV=normalize(-q.xyz);gl_Position=projectionMatrix*q;}`,
    fragmentShader: `precision highp float;uniform float uT,uB,uTime;varying float vZ;varying vec3 vN,vV;void main(){float core=pow(abs(dot(normalize(vN),vV)),1.6);float d=pow(.5+.5*cos(vZ*(26.+uB*8.)-1.),5.)*(1.-vZ);float a=(1.-vZ)*(1.-vZ)*(.25+core);
 vec3 c=mix(vec3(.25,.55,1.),mix(vec3(.55,.8,1.),vec3(1.,.62,.25),uB*.8+vZ*.35*uT),core);c+=vec3(1.,.95,.85)*pow(1.-vZ,7.)*core*1.4;c+=mix(vec3(.6,.85,1.),vec3(1.,.8,.5),uB)*d*core*1.5;gl_FragColor=vec4(c*a*(.32+uT*.75+uB*.15),1.);}`});
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 40; return o;
}
export function ship(env, U) {
  const paint = {uPm: {value: [-1, 0, 0]}, uPa: {value: [1, .245, .014]}, uPs: {value: [.011, .2, .283]}}, solid = hullMat(env, null, paint), root = new THREE.Group(), kit = () => new Kit(), done = k => { const g = k.done(); g.children.forEach(c => { if (c.material === mats.solid) c.material = solid; }); return g; };
  const W = hex(0xc9d2d8), G = hex(0x59666f), D = hex(0x262d34), B = hex(0x14181d), O = hex(0xff6a12), T2 = hex(0x0f5e74), k = kit(), sx = [1, -1];
  // Fuselage: needle nose, shoulders over the intakes, broad engine deck.
  k.add(loft([oval(-10.6, .03, .03, .03, -.32), oval(-9.6, .24, .15, .16, -.29), oval(-7.8, .56, .38, .32, -.2), oval(-5.6, .92, .72, .5, -.08, 2.4), oval(-3.4, 1.2, .95, .62, 0, 2.6), oval(-1.2, 1.5, .92, .7, 0, 3), oval(1.4, 1.85, .84, .72, 0, 3.6), oval(3.6, 1.95, .74, .68, 0, 4), oval(5.0, 1.7, .6, .55, 0, 4), oval(5.1, .4, .3, .3, 0, 4)]), W);
  k.add(loft([oval(-10.62, .032, .032, .032, -.32), oval(-9.6, .25, .16, .17, -.29), oval(-8.5, .455, .285, .265, -.243)]), O);
  k.add(loft([oval(-6.9, .05, .05, .3, .32), oval(-6.1, .40, .38, .3, .42), oval(-4.8, .60, .66, .3, .5), oval(-3.4, .55, .62, .3, .6), oval(-1.8, .24, .4, .3, .66), oval(-1.4, .03, .2, .2, .7)]), hex(0x0d2a38));
  for (const z of [-5.6, -4.4, -3.2]) k.add(new THREE.TorusGeometry(.60, .035, 5, 16, Math.PI), D, 0, .52, z, 0, 0, 0, 1, 1.05, 1);
  // Spine with vents, and radiator slats that glow with power (glow colour is animated by the material).
  k.add(loft([oval(-1.8, .1, .3, .2, .62), oval(-.4, .34, .52, .2, .66), oval(2.4, .32, .5, .2, .6), oval(4.6, .16, .3, .2, .5)]), T2);
  for (let i = 0; i < 5; i++) for (const s of sx) k.box(.62, .05, .16, B, .92 * s, .845 - i * .02, .9 + i * .52, 0, 0, -.05 * s);
  k.box(.12, .5, .12, D, 0, 1.3, .2).box(.5, .06, .12, D, 0, 1.5, .2);
  for (const s of sx) {
    // Intake boxes and engine pods.
    k.add(loft([oval(-3.0, .46, .5, .46, 0, 5), oval(-1.6, .6, .6, .54, 0, 5), oval(1.6, .72, .68, .62, 0, 3.6), oval(4.2, .7, .66, .64, 0, 2.4), oval(5.3, .56, .56, .56, 0, 2)]), G, 2.35 * s, -.06, .2);
    k.add(loft([oval(-3.03, .38, .42, .38, 0, 5), oval(-2.2, .1, .1, .1, 0, 5)]), B, 2.35 * s, -.06, .2); k.box(.9, .06, 1.1, O, 2.35 * s, .5, -2.1, .06, 0, 0);
    for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(.72 - i * .02, .05, 6, 20), D, 2.35 * s, -.06, 2.2 + i * .9);
    // Fixed inner wing with a leading-edge root.
    k.add(loft([foil(.9 * s, .02, -4.4, 4.0, .30), foil(1.9 * s, .02, -2.6, 4.2, .30), foil(3.5 * s, -.02, .1, 4.3, .22)]), W);
    k.add(loft([foil(1.9 * s, .035, -2.62, -1.7, .24), foil(3.5 * s, -.005, .06, .75, .18)]), T2);
    // Canted tail fins with rudder panels.
    k.add(loft([foil(0, 0, 0, 3.0, .11), foil(0, 0, 1.0, 3.1, .09), foil(0, 0, 2.2, 3.5, .05)].map((q, i) => q.map(([, y, z]) => [y + i * .42, i * 1.25, z]))), G, 2.3 * s, .5, 2.4, 0, 0, 0, s, 1, 1);
    k.add(loft([foil(0, 0, 1.62, 3.31, .085), foil(0, 0, 2.2, 3.52, .06)].map((q, i) => q.map(([, y, z]) => [y + (1.5 + i * .5) * .336, 1.875 + i * .635, z]))), O, 2.3 * s, .5, 2.4, 0, 0, 0, s, 1, 1);
    k.lit(new THREE.SphereGeometry(.07, 6, 5), [1, .3, .2], 3.15 * s, 3.05, 5.6);
    k.lit(new THREE.BoxGeometry(.05, .05, 1.5), [.3, .9, 1], 1.72 * s, .42, -.4);
  }
  // Belly: heat tiles and vertical thrusters.
  k.add(loft([oval(-9.4, .2, .01, .02, -.46), oval(-5.6, .8, .01, .06, -.56), oval(1.4, 1.7, .01, .08, -.70), oval(4.6, 1.5, .01, .05, -.56)]), B);
  k.lit(new THREE.BoxGeometry(.4, .05, .06), [1, .95, .8], 0, -.2, -8.9);
  root.add(done(k));
  // Moving parts.
  const part = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }, A = {wings: [], flaps: [], petals: [], flames: [], glows: [], tips: []};
  for (const s of sx) {
    const w = part(root, 3.1 * s, -.02, 2.2), o = kit();   // the outer wing swings back with speed
    o.add(loft([foil(-.1 * s, 0, -1.6, 2.1, .19), foil(2.2 * s, -.07, -.5, 2.0, .13), foil(4.4 * s, -.16, .9, 2.0, .06)]), W); o.add(loft([foil(3.3 * s, -.115, .22, 1.99, .115), foil(4.45 * s, -.16, .9, 2.02, .075)]), O);
    o.add(loft([foil(-.1 * s, .012, -1.63, -.75, .15), foil(3.3 * s, -.10, .17, .62, .09)]), T2);
    o.box(.12, .16, 2.4, D, 4.45 * s, -.16, 1.3); o.lit(new THREE.SphereGeometry(.1, 6, 5), s > 0 ? [.3, 1, .5] : [1, .2, .15], 4.5 * s, -.16, .2);
    w.add(done(o)); const f = part(w, 1.4 * s, -.03, 2.02), fk = kit(); fk.box(2.5, .07, .62, G, 0, 0, .3); f.add(done(fk)); A.wings.push([w, s]); A.flaps.push([f, s]);
    const tip = part(w, 4.45 * s, -.16, 2.4); A.tips.push(tip);
  }
  for (const [x, y, z, R] of [[2.35, -.06, 5.5, .56], [-2.35, -.06, 5.5, .56], [0, .02, 5.1, .86]]) {
    const e = part(root, x, y, z), ek = kit(); ek.add(new THREE.CylinderGeometry(R * .72, R * .95, .35, 22, 1, true), D, 0, 0, .1, Math.PI / 2, 0, 0); ek.lit(new THREE.CircleGeometry(R * .7, 20), [.6, .85, 1], 0, 0, .06); e.add(done(ek));
    // Nozzle petals: one mesh, narrowed and opened by scaling.
    const nz = part(e, 0, 0, .2), pk = kit(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, g = new THREE.BoxGeometry(R * .5, .05, R * 1.15); g.rotateX(.2); g.translate(0, R * .82, R * .55); g.rotateZ(a); pk.add(g, i % 2 ? G : D); } nz.add(done(pk)); A.petals.push(nz);
    const fl = flame(U, R * .82); fl.position.set(0, 0, .25); e.add(fl); A.flames.push(fl);
  }
  // Small downward jets, seen when hovering and landing.
  A.lift = []; for (const [x, z] of [[1.3, -3.6], [-1.3, -3.6], [2.4, 3], [-2.4, 3]]) { const f = flame(U, .26); f.position.set(x, -.6, z); f.rotation.x = Math.PI / 2; f.visible = false; root.add(f); A.lift.push(f); }
  const gear = kit(); for (const [x, z] of [[0, -5], [2.2, 2.6], [-2.2, 2.6]]) gear.cyl(.1, .14, 1.6, D, x, -1.1, z, 0, 0, x * .06).cyl(.09, .09, 1.1, G, x, -.9, z + .5, .7, 0, 0).cyl(.44, .52, .14, G, x * 1.05, -1.95, z);
  A.gear = done(gear); root.add(A.gear);
  // dt, thrust 0..1, boost 0..1, stick right/up, speed share 0..1 of wing sweep, hover 0..1, time
  let sweep = 0, bo = 0, th = 0, el = 0, ai = 0, ho = 0;
  root.userData.step = (dt, thrust, boost, right, up, fast, hover, gearDown) => {
    // Runs every frame: plain numbers and index loops only.
    const k5 = Math.min(1, dt * 5), k9 = Math.min(1, dt * 9); sweep += (fast - sweep) * Math.min(1, dt * 1.4); bo += (boost - bo) * Math.min(1, dt * 6); th += (thrust - th) * k5; el += (up - el) * k9; ai += (right - ai) * k9; ho += (hover - ho) * k5;
    for (let i = 0; i < 2; i++) { const s = A.wings[i][1]; A.wings[i][0].rotation.y = -s * (sweep * .62 - .08); A.flaps[i][0].rotation.x = -el * .5 + ai * s * .45 - ho * .5; }
    for (const p of A.petals) p.scale.x = p.scale.y = .9 + th * .06 + bo * .16; for (const f of A.flames) { f.material.uniforms.uT.value = th; f.material.uniforms.uB.value = bo; f.visible = th > .02 || bo > .02; }
    for (const f of A.lift) { f.visible = ho > .05; f.material.uniforms.uT.value = ho * .28; } A.gear.visible = gearDown;
  };
  root.userData.tips = A.tips; root.userData.mats = [solid]; root.userData.paint = p => { paint.uPm.value = p.main || [-1, 0, 0]; paint.uPa.value = p.acc; paint.uPs.value = p.sec; }; return root;
}

// Sampo, the ship that brings the crew home: two hulls, a cabin between them and a turning jump ring behind it.
// have: which parts are built (hull, engines, wings, cabin, drive); the dock shows it half finished. Same axes and gear height as the small ship.
export function sampo(env, U, have) {
  const paint = {uPm: {value: [-1, 0, 0]}, uPa: {value: [1, .245, .014]}, uPs: {value: [.011, .2, .283]}}, solid = hullMat(env, null, paint), root = new THREE.Group(), kit = () => new Kit(), done = k => { const g = k.done(); g.children.forEach(c => { if (c.material === mats.solid) c.material = solid; }); return g; };
  const W = hex(0xc9d2d8), G = hex(0x59666f), D = hex(0x262d34), B = hex(0x14181d), O = hex(0xff6a12), T2 = hex(0x0f5e74), P = Math.PI / 2, sx = [1, -1], A = {flaps: [], flames: [], petals: [], tips: [], lift: []};
  const part = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  if (have.hull) {
    const k = kit();
    for (const s of sx) {
      const x = 4.3 * s;
      // Side hull: long, narrow, with a blade nose and a dark keel.
      k.add(loft([oval(-13.2, .04, .05, .05, -.2), oval(-12.2, .30, .26, .24, -.18), oval(-10, .74, .62, .50, -.1, 2.6), oval(-7, 1.12, .98, .72, 0, 3), oval(-3, 1.38, 1.16, .84, 0, 3.4), oval(2, 1.5, 1.22, .88, 0, 3.8), oval(6.5, 1.46, 1.12, .86, 0, 3.6), oval(8.6, 1.22, .98, .8, 0, 3), oval(8.7, .5, .4, .4, 0, 3)]), W, x, 0, 0);
      k.add(loft([oval(-13.22, .045, .055, .055, -.2), oval(-12.2, .31, .27, .25, -.18), oval(-10.7, .62, .52, .43, -.125, 2.5)]), O, x, 0, 0);
      k.add(loft([oval(-9.6, .3, .02, .10, -.5), oval(-6, .92, .02, .12, -.72), oval(3, 1.2, .02, .16, -.86), oval(8.2, .95, .02, .1, -.8)]), B, x, 0, 0);
      k.add(loft([oval(-8, .1, .16, .1, .86), oval(-6, .5, .34, .1, .96), oval(1, .62, .42, .1, 1.18), oval(7, .3, .3, .1, 1.06)]), T2, x, 0, 0);
      for (let i = 0; i < 6; i++) k.box(.10, .34, .9, B, x + 1.42 * s, .25, -2.6 + i * 1.35, 0, 0, 0);
      for (let i = 0; i < 5; i++) k.add(new THREE.TorusGeometry(1, .05, 6, 28), D, x, .16, -4 + i * 2.6, 0, 0, 0, 1.44, 1.12, 1);
      k.box(.5, .08, 3.4, O, x + .95 * s, 1.0, 3.6, 0, 0, -.42 * s);
      k.lit(new THREE.BoxGeometry(.05, .09, 5.4), [.35, .95, 1], x - 1.47 * s, .30, .8).lit(new THREE.BoxGeometry(.05, .09, 2.2), [.35, .95, 1], x + 1.2 * s, .30, -7);
      k.lit(new THREE.BoxGeometry(.4, .07, .08), [1, .95, .8], x, -.18, -12.35);
    }
    // Bridge between the hulls: two spars under a low deck.
    k.add(loft([foil(-3.4, .15, -2.6, 6.4, .42), foil(0, .30, -3.4, 6.6, .55), foil(3.4, .15, -2.6, 6.4, .42)]), G);
    k.add(loft([foil(-3.3, .19, -2.7, -1.5, .3), foil(0, .34, -3.5, -2.2, .36), foil(3.3, .19, -2.7, -1.5, .3)]), T2); for (const z of [-.4, 1.6, 3.6]) k.box(5.4, .12, .22, D, 0, .74 - Math.abs(z - 1) * .03, z);
    for (const s of sx) for (let i = 0; i < 4; i++) k.box(1.1, .06, .5, B, 1.75 * s, .72, -.9 + i * 1.1, 0, 0, -.05 * s);
    root.add(done(k));
    for (const [x, z] of [[4.3, -7], [-4.3, -7], [4.3, 5.5], [-4.3, 5.5]]) { const f = flame(U, .36); f.position.set(x, -.75, z); f.rotation.x = P; f.visible = false; root.add(f); A.lift.push(f); }
    const gear = kit(); for (const [x, z] of [[4.3, -6.4], [-4.3, -6.4], [4.3, 5], [-4.3, 5]]) gear.cyl(.14, .18, 1.3, D, x, -1.3, z).cyl(.1, .1, 1.3, G, x, -1.05, z + .6, .7, 0, 0).cyl(.55, .66, .16, G, x, -1.95, z); A.gear = done(gear); root.add(A.gear);
  }
  if (have.cabin) {
    const k = kit(); k.add(loft([oval(-10.4, .05, .05, .05, .30), oval(-9.6, .5, .30, .30, .34), oval(-8, 1.12, .66, .60, .45, 2.4), oval(-5.4, 1.62, 1.05, .80, .62, 2.8), oval(-2, 1.72, 1.20, .84, .72, 3.2), oval(1.6, 1.5, 1.05, .8, .74, 3.4), oval(3.4, .8, .6, .5, .74, 3)]), W);
    k.add(loft([oval(-9.1, .1, .1, .1, .82), oval(-8.2, .74, .50, .2, .9, 2.4), oval(-6.4, 1.24, .84, .2, 1.02, 2.6), oval(-4.4, 1.34, .80, .2, 1.2, 2.8), oval(-3.4, 1.1, .5, .2, 1.36, 3)]), hex(0x0d2a38));
    for (const z of [-7.4, -5.9, -4.5]) k.add(new THREE.TorusGeometry(1, .05, 5, 18, Math.PI), D, 0, 1.04, z, 0, 0, 0, z < -7 ? 1.0 : 1.3, z < -7 ? .68 : .88, 1);
    k.add(loft([oval(-10.42, .055, .055, .055, .3), oval(-9.6, .51, .31, .31, .34), oval(-9, .74, .43, .41, .38, 2.2)]), O);
    // A window for every seat, three to a side.
    for (const s of sx) for (let i = 0; i < 3; i++) k.box(.08, .52, .78, D, 1.70 * s, 1.02, -2.6 + i * 1.25, 0, 0, .12 * s).lit(new THREE.BoxGeometry(.06, .36, .6), [1, .80, .46], 1.735 * s, 1.02, -2.6 + i * 1.25, 0, 0, .12 * s);
    k.box(.9, .1, 1.3, O, 0, 1.93, -1.2).cyl(.04, .06, 1.1, D, .55, 2.4, .6).cyl(.04, .06, .7, D, -.55, 2.2, .9); k.lit(new THREE.SphereGeometry(.09, 8, 6), [1, .3, .2], .55, 2.98, .6); root.add(done(k));
  }
  for (const s of sx) if (have.wings) {
    const w = part(root, 5.5 * s, .1, 0), k = kit(); w.rotation.z = .10 * s;
    k.add(loft([foil(-.4 * s, 0, -2.4, 6.6, .40), foil(2.2 * s, .02, .2, 6.8, .28), foil(5.6 * s, .06, 3.4, 7.2, .13)]), W).add(loft([foil(-.4 * s, .02, -2.45, -.9, .30), foil(2.2 * s, .035, .15, 1.2, .21), foil(5.6 * s, .066, 3.36, 4.0, .10)]), T2).add(loft([foil(3.9 * s, .055, 1.9, 7.0, .205), foil(4.7 * s, .065, 2.62, 7.1, .17)]), O);
    k.add(loft([foil(0, 0, 0, 3.9, .12), foil(0, 0, 1.5, 4.1, .09), foil(0, 0, 2.7, 4.4, .05)].map((q, i) => q.map(([, y, z]) => [y + i * .22 * s, i * 1.1 - .7, z]))), T2, 5.6 * s, .1, 3.2).lit(new THREE.SphereGeometry(.12, 8, 6), s > 0 ? [.3, 1, .5] : [1, .2, .15], 6.05 * s, 1.7, 7.2);
    w.add(done(k)); const f = part(w, 2.4 * s, .0, 6.72), fk = kit(); fk.box(3.4, .10, .8, G, 0, 0, .35); f.add(done(fk)); A.flaps.push([f, s]); A.tips.push(part(w, 5.7 * s, .1, 7.3));
  }
  if (have.engines) for (const [x, y, z, R] of [[4.3, .08, 8.6, 1.02], [-4.3, .08, 8.6, 1.02], [0, .2, 6.4, .74]]) {
    const e = part(root, x, y, z), k = kit(); k.cyl(R * 1.22, R * 1.16, 1.5, G, 0, 0, -.5, P, 0, 0).add(new THREE.TorusGeometry(R * 1.2, .08, 8, 30), O, 0, 0, -.9).add(new THREE.TorusGeometry(R * 1.18, .06, 8, 30), D, 0, 0, -.2).add(new THREE.CylinderGeometry(R * .74, R * .98, .4, 26, 1, true), D, 0, 0, .25, P, 0, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(.12, .12, 1.4, D, Math.cos(a) * R * 1.2, Math.sin(a) * R * 1.2, -.5, 0, 0, a); }
    k.lit(new THREE.CircleGeometry(R * .72, 24), [.6, .85, 1], 0, 0, .2); e.add(done(k));
    const nz = part(e, 0, 0, .3), pk = kit(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, g = new THREE.BoxGeometry(R * .43, .06, R * 1.1); g.rotateX(.18); g.translate(0, R * .85, R * .5); g.rotateZ(a); pk.add(g, i % 2 ? G : D); } nz.add(done(pk)); A.petals.push(nz);
    const fl = flame(U, R * .84); fl.position.set(0, 0, .35); e.add(fl); A.flames.push(fl);
  }
  if (have.drive) {
    const k = kit(); for (const s of sx) k.add(loft([foil(0, 0, -1.6, 2.4, .26), foil(0, 0, -.6, 1.7, .18)].map((q, i) => q.map(([, y, z]) => [y + (i ? 3.05 : 3.9) * s, i ? 3.2 : .7, z]))), T2, 0, 0, 5.2); k.box(1.1, .7, 1.8, D, 0, .75, 5.2); root.add(done(k));
    const r = A.ring = part(root, 0, 3.7, 5.4), rk = kit(); rk.add(new THREE.TorusGeometry(3.15, .30, 12, 60), W).add(new THREE.TorusGeometry(2.78, .13, 8, 60), D);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a); rk.box(.5, .86, .92, i % 3 ? G : O, c * 3.15, n * 3.15, 0, 0, 0, a + P); rk.lit(new THREE.BoxGeometry(1.05, .12, .5), [.45, .95, 1], Math.cos(a + .262) * 2.66, Math.sin(a + .262) * 2.66, 0, 0, 0, a + .262 + P); } r.add(done(rk));
    const film = new THREE.Mesh(new THREE.CircleGeometry(2.62, 40), new THREE.ShaderMaterial({uniforms: {uTime: U.uTime, uB: {value: 0}}, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vP;void main(){vP=position.xy/2.62;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision mediump float;varying vec2 vP;uniform float uTime,uB;void main(){float r=length(vP),a=atan(vP.y,vP.x);float s=.5+.5*sin(a*3.+r*9.-uTime*4.);float e=smoothstep(.35,1.,r);gl_FragColor=vec4(mix(vec3(.10,.55,.75),vec3(.45,.95,1.),s)*(e*(.22+.30*s)+uB*(.35+.5*s)*(1.-r*.4)),1.);}'})); film.position.copy(r.position); film.renderOrder = 41; root.add(film); A.film = film;
  }
  let bo = 0, th = 0, el = 0, ai = 0, ho = 0;
  root.userData.step = (dt, thrust, boost, right, up, fast, hover, gearDown) => {
    // Runs every frame: plain numbers and index loops only.
    const k5 = Math.min(1, dt * 5), k9 = Math.min(1, dt * 9); bo += (boost - bo) * Math.min(1, dt * 6); th += (thrust - th) * k5; el += (up - el) * k9; ai += (right - ai) * k9; ho += (hover - ho) * k5;
    for (let i = 0; i < A.flaps.length; i++) A.flaps[i][0].rotation.x = -el * .4 + ai * A.flaps[i][1] * .4 - ho * .45;
    for (let i = 0; i < A.petals.length; i++) A.petals[i].scale.x = A.petals[i].scale.y = .92 + th * .06 + bo * .14;
    for (let i = 0; i < A.flames.length; i++) { const u = A.flames[i].material.uniforms; u.uT.value = th; u.uB.value = bo; A.flames[i].visible = th > .02 || bo > .02; }
    for (let i = 0; i < A.lift.length; i++) { A.lift[i].visible = ho > .05; A.lift[i].material.uniforms.uT.value = ho * .28; }
    if (A.gear) A.gear.visible = gearDown; if (A.ring) { A.ring.rotation.z += dt * (.35 + th * 1.1 + bo * 5); A.film.material.uniforms.uB.value = bo; }
  };
  root.userData.tips = A.tips; root.userData.mats = [solid]; root.userData.paint = p => { paint.uPm.value = p.main || [-1, 0, 0]; paint.uPa.value = p.acc; paint.uPs.value = p.sec; }; return root;
}

// Sky whale: a slow giant with a beating tail. Skin, throat grooves and light veins are computed from the position.
// uGlow swells before a shock wave. Nose towards -z, about 190 m long.
export function whale(U, glow, spots) {
  const uG = {value: 0}, skin = new THREE.MeshStandardMaterial({color: 0xffffff, metalness: .05, roughness: .55, side: THREE.DoubleSide});
  skin.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uGlow = uG;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aZ;varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=vec3(position.xy,position.z+aZ);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO;uniform float uTime,uGlow;float hw(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}
float nw(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hw(i),hw(i+vec3(1,0,0)),f.x),mix(hw(i+vec3(0,1,0)),hw(i+vec3(1,1,0)),f.x),f.y),mix(mix(hw(i+vec3(0,0,1)),hw(i+vec3(1,0,1)),f.x),mix(hw(i+vec3(0,1,1)),hw(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 float n1=nw(vO*.09),n2=nw(vO*.5),n3=nw(vO*1.7);float side=smoothstep(-6.,3.,vO.y+n1*7.-3.5);vec3 top=mix(vec3(.035,.085,.16),vec3(.09,.21,.30),n1);
 top=mix(top,vec3(.42,.62,.68),smoothstep(.70,.80,n2)*.7);vec3 bel=mix(vec3(.62,.68,.70),vec3(.80,.80,.74),n2);bel*=1.-.45*smoothstep(.6,.95,abs(sin(vO.x*.85)))*step(vO.z,10.)*step(abs(vO.x),30.)*smoothstep(-90.,-70.,vO.z);
 diffuseColor.rgb=mix(bel,top,side)*(.82+.36*n3);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 float vein=smoothstep(.07,.0,abs(nw(vO*vec3(.07,.07,.045)+3.)-.5))*side;float run=.35+.65*pow(.5+.5*sin(vO.z*.09-uTime*2.4),3.);
 totalEmissiveRadiance+=mix(vec3(.10,.75,1.),vec3(1.,.55,.16),min(uGlow*1.4,1.))*vein*(run*.9+uGlow*1.1)+vec3(1.,.45,.15)*uGlow*uGlow*.10;`);
  };
  const seg = (parent, z, abs, rings) => { const g = new THREE.Group(); g.position.z = z; parent.add(g); const m = loft(rings); m.setAttribute('aZ', new THREE.Float32BufferAttribute(new Float32Array(m.attributes.position.count).fill(abs), 1)); g.add(new THREE.Mesh(m, skin)); return g; };
  const O = (z, w, t, b, y = 0) => oval(z, w, t, b, y, 2.2, 36), root = new THREE.Group();
  const body = seg(root, 0, 0, [O(-94, .6, .5, .5, -6), O(-92, 8, 4.5, 5, -6), O(-86, 15, 9, 11, -5), O(-74, 22, 15, 20, -3), O(-58, 27, 20, 25, -1), O(-40, 29.5, 23, 25), O(-15, 28, 23, 21), O(8, 23.5, 19, 17), O(30, 18, 14, 13)]);
  const t1 = seg(body, 28, 28, [O(0, 18.3, 14.3, 13.3), O(12, 15, 12, 11), O(24, 11, 9.8, 8.6), O(38, 7.6, 7, 6)]), t2 = seg(t1, 36, 64, [O(0, 8.1, 7.4, 6.4), O(14, 5, 5, 4.4), O(30, 2, 2.2, 2)]);
  const fl = new THREE.Group(); fl.position.z = 27; t2.add(fl); for (const s of [1, -1]) fl.add(seg(fl, 0, 91, [foil(0, 0, -5, 9, 1.8), foil(9 * s, 0, -1, 14, 1.6), foil(20 * s, .4, 5, 20, 1.2), foil(33 * s, 1.4, 15, 25, .6), foil(40 * s, 2.2, 24, 28, .2)]));
  const fins = []; for (const s of [1, -1]) { const f = seg(body, -48, -48, [foil(0, 0, -10, 12, 3), foil(14 * s, -2, -7, 14, 2.6), foil(30 * s, -4, 0, 19, 2), foil(47 * s, -6, 12, 28, 1.3), foil(62 * s, -7, 27, 34, .4)]); f.position.set(25 * s, -8, -48); fins.push(f); }
  seg(body, 0, 0, [foil(-1.6, 0, 2, 22, 0).map(([x, y, z]) => [x, 17, z]), foil(-.8, 0, 9, 24, 0).map(([x, y, z]) => [x, 25, z]), foil(0, 0, 19, 27, 0).map(([x, y, z]) => [x, 33, z])]);
  const ek = new Kit(); for (const s of [1, -1]) { ek.lit(new THREE.SphereGeometry(1.5, 12, 8), [1, .85, .5], 21.5 * s, -2, -73); } body.add(ek.done());
  // The places to tag: the current one burns bright, tagged ones carry a green beacon.
  const marks = spots.map(p => { const g = new THREE.Group(), a = new THREE.Sprite(new THREE.SpriteMaterial({map: glow, color: 0xffd27a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); g.position.set(p[0] * .93, p[1], p[2]); g.add(a); body.add(g); return a; });
  return {g: root, tick(t, v, charge, n) {
    const w = t * (1.1 + v * .003), a = .16; uG.value += ((charge > 0 ? charge : 0) - uG.value) * .25; body.rotation.x = Math.sin(w) * .035; t1.rotation.x = Math.sin(w - .7) * a; t2.rotation.x = Math.sin(w - 1.4) * a * 1.6; fl.rotation.x = Math.sin(w - 2.1) * a * 2.3; fins[0].rotation.z = Math.sin(w * .5) * .28 - .1; fins[1].rotation.z = -fins[0].rotation.z;
    for (let i = 0; i < marks.length; i++) { const m = marks[i], cur = i === n; m.visible = n >= 0 && i <= n; const k = cur ? 26 + 9 * Math.sin(t * 7) : 11 + 5 * Math.sin(t * 4 + i); m.scale.set(k, k, 1); m.material.color.setHex(cur ? 0xffc04a : 0x5affa0); }
  }};
}
// Wreck of an escape pod, a supply crate and a falling capsule for the missions.
export function pod() { const k = new Kit(); k.add(new THREE.CylinderGeometry(3.2, 5.4, 7, 12), C.white, 0, 3, 0, .3, 0, .25).add(new THREE.CylinderGeometry(5.5, 5.5, 1.4, 12), C.orange, .8, .2, -.8, .3, 0, .25).box(7, .2, 5, C.grey, 9, 1.4, 3, .2, .5, .1).box(2, 1.6, 2, C.sand, -7, .8, 4).box(1.5, 1.2, 1.5, C.orange, -8.5, .6, 1.5, 0, .6, 0); return k.done(); }
export function crate() { const k = new Kit(); k.box(4, 4, 4, C.sand).box(4.2, .6, 4.2, C.orange).box(.6, 4.2, 4.2, C.orange); k.lit(new THREE.SphereGeometry(.5, 6, 5), [.6, 1, .5], 0, 2.4, 0); return k.done(); }
export function capsule() { const k = new Kit(); k.add(new THREE.CylinderGeometry(4, 6, 9, 12), C.white).add(new THREE.SphereGeometry(6, 12, 6, 0, 6.2832, 1.57, 1.57), C.orange, 0, -4.4, 0).add(new THREE.CylinderGeometry(4.6, 4.6, 1, 12), C.dark, 0, 3, 0); for (let i = 0; i < 6; i++) k.lit(new THREE.SphereGeometry(.6, 6, 5), [1, .85, .4], Math.cos(i * 1.047) * 5.3, 0, Math.sin(i * 1.047) * 5.3); return k.done(); }
// The runaway probe: a round body with two panel wings, an antenna dish and a glowing eye. Nose towards -z.
export function probe() {
  const k = new Kit(); k.add(new THREE.SphereGeometry(4.2, 22, 14), C.white).add(new THREE.TorusGeometry(4.3, .45, 8, 30), C.orange).add(new THREE.CylinderGeometry(1.9, 2.5, 3, 18), C.dark, 0, 0, -3.6, Math.PI / 2, 0, 0).add(new THREE.CylinderGeometry(1.6, 2.2, 3.4, 16), C.grey, 0, 0, 4.4, Math.PI / 2, 0, 0);
  for (const s of [1, -1]) { k.box(5, .4, .4, C.grey, s * 6, 0, 0); for (let i = 0; i < 3; i++) k.box(4.2, .16, 5.6, C.dark, s * (10 + i * 4.5), 0, 0).box(4.4, .1, .3, C.white, s * (10 + i * 4.5), .1, 0).box(.2, .24, 5.8, C.white, s * (12.2 + i * 4.5), 0, 0); }
  k.add(new THREE.CylinderGeometry(2.6, .4, 1.1, 18, 1, true), C.white, 0, 5.4, 0, .4, 0, 0).cyl(.1, .1, 3, C.grey, 0, 5.6, 0); k.lit(new THREE.SphereGeometry(1.5, 14, 10), [.4, 1, .8], 0, 0, -4.8); k.lit(new THREE.CircleGeometry(1.4, 16), [.6, .85, 1], 0, 0, 6.2); return k.done();
}
// Parts that a ship speciality adds to the hull. Same axes as the ship: nose towards -z, about 16 m long.
export function addon(branch, step) {
  const k = new Kit(), W = hex(0xc9d2d8), G = hex(0x59666f), D = hex(0x262d34), O = hex(0xff6a12), Y = hex(0xf0b62a), T2 = hex(0x0f5e74), P = Math.PI / 2;
  for (const s of [1, -1]) {
    if (branch === 'fast' && step === 1) k.add(loft([foil(.6 * s, 0, -7.6, -5.8, .12), foil(2.3 * s, .12, -6.6, -5.5, .07), foil(3.1 * s, .2, -5.9, -5.3, .03)]), O).box(.08, .12, .9, D, 3.1 * s, .2, -5.6);
    if (branch === 'fast' && step === 2) { k.cyl(.42, .5, 3.4, W, 1.25 * s, 1.35, 3.6, P, 0, 0).cyl(.5, .5, .3, O, 1.25 * s, 1.35, 2.6, P, 0, 0).cyl(.5, .36, .6, D, 1.25 * s, 1.35, 5.5, P, 0, 0).add(new THREE.SphereGeometry(.42, 14, 8), O, 1.25 * s, 1.35, 1.9); k.lit(new THREE.CircleGeometry(.34, 16), [.7, .9, 1], 1.25 * s, 1.35, 5.82); }
    if (branch === 'fast' && step === 3) { k.add(loft([oval(-2.6, .06, .06, .06), oval(-1.6, .5, .5, .5), oval(2.6, .62, .62, .62), oval(3.4, .5, .5, .5)]), W, 4.3 * s, -.5, 2.6).box(.3, .7, 2.6, G, 4.3 * s, -.1, 3).cyl(.52, .66, .7, D, 4.3 * s, -.5, 6.2, P, 0, 0).box(.12, 1.1, 1.8, O, 4.3 * s, -1.2, 4.6); k.lit(new THREE.CircleGeometry(.36, 18), [1, .62, .28], 4.3 * s, -.5, 6.57); k.lit(new THREE.BoxGeometry(.06, .06, 3), [1, .5, .15], 4.95 * s, -.5, 3); }
    if (branch === 'haul' && step === 1) { k.box(1.5, .95, 4.6, Y, 1.0 * s, -1.05, .6).box(1.56, .2, 4.2, D, 1.0 * s, -.62, .6); for (let i = 0; i < 5; i++) k.box(.1, .85, .12, D, 1.78 * s, -1.05, -1.2 + i * .9); }
    if (branch === 'haul' && step === 2) { k.box(.28, .28, 2.2, Y, .9 * s, -.85, -4.2, .25, 0, 0).add(new THREE.TorusGeometry(.6, .16, 8, 18, 4.2), D, .9 * s, -1.35, -5.4, 0, P, .5); k.lit(new THREE.SphereGeometry(.2, 10, 8), [.4, .8, 1], .9 * s, -1.35, -5.4); }
    if (branch === 'haul' && step === 3) { k.box(1.9, 1.7, 5.4, T2, 3.9 * s, .85, 2.4).box(2.0, .24, 5.5, Y, 3.9 * s, 1.5, 2.4).box(2.0, .24, 5.5, Y, 3.9 * s, .2, 2.4); for (let i = 0; i < 6; i++) k.box(2.02, 1.3, .12, D, 3.9 * s, .85, .1 + i * .92); k.lit(new THREE.BoxGeometry(.9, .14, .05), [1, .7, .2], 3.9 * s, .85, 5.13); }
    if (branch === 'scout' && step === 2) { k.add(new THREE.TorusGeometry(.62, .09, 8, 26), Y, 2.35 * s, 1.0, -.6, 0, .5 * s, 0).add(new THREE.SphereGeometry(.36, 14, 10), D, 2.35 * s, 1.0, -.6).box(.2, .4, .3, G, 2.35 * s, .55, -.6); k.lit(new THREE.SphereGeometry(.16, 8, 6), [.5, 1, .8], 2.35 * s, 1.0, -.95); }
  }
  if (branch === 'scout' && step === 1) { k.cyl(.05, .09, 3.6, D, 0, -.3, -12, P, 0, 0).add(new THREE.SphereGeometry(.5, 18, 10), T2, 0, -.75, -7.2).add(new THREE.TorusGeometry(.52, .07, 6, 22), O, 0, -.75, -7.2, P, 0, 0); k.lit(new THREE.SphereGeometry(.16, 8, 6), [.4, 1, .85], 0, -.3, -13.8).lit(new THREE.SphereGeometry(.2, 8, 6), [.4, 1, .85], 0, -1.15, -7.5); }
  if (branch === 'scout' && step === 3) { const pr = []; for (let i = 0; i <= 8; i++) pr.push(new THREE.Vector2(i * .15, i * i * .011)); k.cyl(.12, .22, 1.3, G, 0, 1.6, 2.6).box(.5, .3, .7, D, 0, 2.2, 2.6).add(new THREE.LatheGeometry(pr, 26), W, 0, 2.35, 2.6, .45, 0, 0).add(new THREE.TorusGeometry(1.2, .07, 6, 30), O, 0, 2.984, 2.906, P + .45, 0, 0); for (const a of [0, 2.094, 4.189]) k.cyl(.025, .025, 1.45, D, Math.cos(a) * .5, 3.35 + .22 * Math.sin(a) * -.9, 3.0 + Math.sin(a) * .45, .45 - Math.sin(a) * .7, 0, Math.cos(a) * .7); k.lit(new THREE.SphereGeometry(.16, 10, 8), [.4, 1, .85], 0, 3.85, 3.3); }
  return k.done();
}

// ---------- Space ----------
// Turret on the hull: base ring, turning body and two barrels. Returns {g, body, guns}: body turns, guns pitch. Barrels point to -z.
export function turret(level) {
  const D = hex(0x262d34), G = hex(0x59666f), O = hex(0xff6a12), g = new THREE.Group(), body = new THREE.Group(), guns = new THREE.Group(); let k = new Kit(); k.cyl(.62, .74, .22, D).add(new THREE.TorusGeometry(.62, .05, 6, 24), O, 0, .1, 0, Math.PI / 2); g.add(k.done(), body);
  k = new Kit(); k.add(new THREE.SphereGeometry(.52, 18, 9, 0, 6.2832, 0, 1.5708), C.white, 0, .1, 0, 0, 0, 0, 1, .85, 1.1).box(.18, .42, .7, G, .5, .34, 0).box(.18, .42, .7, G, -.5, .34, 0); k.lit(new THREE.SphereGeometry(.08, 8, 6), [.4, 1, .9], 0, .52, -.34); body.add(k.done(), guns); guns.position.y = .38;
  k = new Kit(); const R = .055 + level * .015, L = 1.3 + level * .28; for (const s of level > 2 ? [.62, .30, -.30, -.62] : [.38, -.38]) { k.cyl(R, R * 1.25, L, D, s, 0, -L / 2, Math.PI / 2, 0, 0).cyl(R * 1.7, R * 1.7, .22, O, s, 0, -L, Math.PI / 2, 0, 0); } k.box(level > 2 ? 1.5 : .95, .2, .5, G, 0, 0, .05); guns.add(k.done()); return {g, body, guns};
}
// Guard of the old builders: a dark ring of blades round a red eye, about 26 m across.
export function guard() {
  const k = new Kit(), D = hex(0x20262c), G = hex(0x3d4852), T2 = hex(0x0f5e74); k.add(new THREE.OctahedronGeometry(4.2, 1), D, 0, 0, 0, 0, 0, 0, 1, .8, 1.5).add(new THREE.TorusGeometry(6.6, .5, 8, 30), G);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .52, c = Math.cos(a), s = Math.sin(a); k.add(loft([foil(0, 0, -7, 6, 1.0), foil(4, .4, -5, 6.5, .8), foil(9, 1.2, 1, 8.5, .25)]), i % 2 ? T2 : D, c * 4.5, s * 4.5, 0, 0, 0, a).add(new THREE.CylinderGeometry(.35, .5, 7, 8), G, c * 6.6, s * 6.6, -4, Math.PI / 2, 0, 0); k.lit(new THREE.SphereGeometry(.7, 8, 6), [1, .35, .15], c * 6.6, s * 6.6, -7.6); }
  k.lit(new THREE.SphereGeometry(1.9, 14, 10), [1, .28, .12], 0, 0, -5.2); k.lit(new THREE.CircleGeometry(1.7, 14), [1, .5, .2], 0, 0, 6.6); return k.done();
}
// Freighter for the escort: a long truss with containers, about 110 m.
export function freighter() {
  const k = new Kit(), Y = hex(0xf0b62a), cols = [C.orange, hex(0x0f5e74), C.white, Y]; k.add(loft([oval(-58, 1, 1, 1), oval(-54, 5, 4, 4), oval(-44, 8, 7, 6), oval(-36, 8, 7, 6), oval(-34, 5, 5, 4)]), C.white).box(12, 2, 4, C.glass, 0, 5, -48, .25); k.box(3, 3, 78, C.dark, 0, 0, 4);
  for (let i = 0; i < 6; i++) for (const [x, y] of [[5.5, 4], [-5.5, 4], [5.5, -4], [-5.5, -4]]) { const c = cols[(i * 3 + (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)) % 4], z = -27 + i * 11; k.box(8, 7, 9.6, c, x, y, z); for (let j = -1; j < 2; j++) k.box(8.2, 7.2, .4, C.dark, x, y, z + j * 3); }
  k.box(20, 12, 8, C.grey, 0, 0, 43); for (const x of [-6, 0, 6]) { k.cyl(2.6, 3.4, 7, C.dark, x, 0, 50, Math.PI / 2, 0, 0); k.lit(new THREE.CircleGeometry(2.5, 16), [.6, .85, 1], x, 0, 53.6); } for (let i = 0; i < 5; i++) k.win(1.2, .8, .1, -5 + i * 2.5, 6.2, -50.2); k.lit(new THREE.SphereGeometry(.7, 8, 6), [1, .3, .2], 0, 9, 43).lit(new THREE.SphereGeometry(.7, 8, 6), [.3, 1, .5], 0, 8, -38); return k.done();
}
// An ancient wreck, about 230 m long: a broken ribbed hull with a torn open side and a faint light still burning.
export function hulk(i) {
  const k = new Kit(), D = hex(0x4a4f52), R = hex(0x7a5a44), T2 = hex(0x2a5560), gap = i ? 14 : -8;
  k.add(loft([oval(-118, 1, 1, 1), oval(-104, 9, 8, 7), oval(-78, 17, 14, 12), oval(-40, 21, 17, 14), oval(gap - 14, 21, 17, 14)]), D).add(loft([oval(gap + 14, 20, 16, 14), oval(62, 18, 15, 13), oval(92, 12, 12, 11), oval(104, 11, 11, 10)]), D, 0, i ? 5 : -4, 6, 0, i ? .07 : -.06, .12);
  for (let j = 0; j < 9; j++) k.add(new THREE.TorusGeometry(1, .045, 5, 30, j % 3 === 1 ? 4.4 : 6.283), j % 2 ? R : C.dark, 0, 0, -96 + j * 24, 0, 0, j * 1.3, j ? 20.5 : 12, j ? 16.5 : 10, 14);
  for (let j = 0; j < 7; j++) k.box(1.2, 1.2, 30 + j * 2, R, Math.cos(j * .9) * 13, Math.sin(j * .9) * 10, gap, .05 * j, .06 * (j % 3)); for (let j = 0; j < 12; j++) k.box(4 + j % 4 * 2, .5, 5 + j % 3 * 2, j % 2 ? D : R, Math.cos(j * 2.4) * (26 + j * 2), Math.sin(j * 2.4) * (22 + j), gap + (j - 6) * 5, j, j * .7, j * 1.3);
  k.add(loft([foil(0, 0, -30, 22, 5), foil(0, 18, -8, 24, 3), foil(0, 34, 12, 27, 1)].map((q, n) => q.map(([, y, z]) => [y - [0, 18, 34][n], [12, 30, 46][n], z]))), T2, 0, 0, i ? 70 : -52).add(new THREE.TorusGeometry(17, 2.2, 10, 40, 4.9), R, 0, 0, 112, 0, 0, .8);
  // Armour plates, some lifted, some missing; hatches and pipes between the ribs.
  for (let j = 0; j < 150; j++) { const z = -84 + (j * 37 % 176), a = j * 2.399, e = Math.abs(z - gap); if (e < 17) continue; const r = z < gap ? 1 : .91, w = 3 + j % 5 * 1.3, up = j % 11 === 0 ? 1.8 : .15; k.box(w, .7, 5 + j % 4 * 2.2, j % 7 === 0 ? R : j % 5 === 0 ? hex(0x6d757a) : j % 3 ? hex(0x3b4144) : D, Math.cos(a) * (20.6 + up) * r, Math.sin(a) * (16.4 + up) * r + (z > gap ? (i ? 5 : -4) : 0), z, 0, j % 11 ? 0 : .3, a - 1.5708); }
  for (let j = 0; j < 8; j++) k.lit(new THREE.BoxGeometry(.4, 1.4, 2.6), j % 3 ? [.25, .9, .8] : [1, .55, .2], (j % 2 ? 1 : -1) * 20.4, 3, -66 + j * 6.5); k.lit(new THREE.SphereGeometry(3, 14, 10), [.3, 1, .8], 0, 0, gap); return k.done();
}
