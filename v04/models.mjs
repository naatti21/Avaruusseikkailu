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
    return {g, tick(t) { for (let i = 0; i < rings.length; i++) rings[i].rotation.set(t * (.4 + i * .2), t * (.3 - i * .15), 0); beam.material.opacity = .3 + .15 * Math.sin(t * 2); }};
  },
  // The plate the ship lands on, with corner lights.
  plate() { const k = new Kit(); k.cyl(11, 11.5, 1 + DEEP, C.dark, 0, .15 - DEEP / 2, 0).add(new THREE.RingGeometry(8.2, 8.9, 36), C.orange, 0, .68, 0, -Math.PI / 2, 0, 0); for (let i = 0; i < 8; i++) k.lit(new THREE.SphereGeometry(.3, 6, 5), [.5, 1, .85], Math.cos(i * .7854) * 10.4, .9, Math.sin(i * .7854) * 10.4); return {g: k.done()}; },
  // Untouched deposit: ore breaking the surface.
  ore(level, kind) { const k = new Kit(), c = KC[kind]; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = Math.sqrt(i) * 5, h = 3 + (i * 5 % 7); k.add(new THREE.DodecahedronGeometry(2.2 + (i % 3)), C.dark.map((v, j) => v * .6 + c[j] * .22), Math.cos(a) * r, 0, Math.sin(a) * r, i, i, 0); k.lit(new THREE.ConeGeometry(.7 + (i % 3) * .3, h, 5), c, Math.cos(a) * r + 1.5, h * .35, Math.sin(a) * r, Math.sin(i) * .4, 0, Math.cos(i) * .4); } return {g: k.done()}; },
};
// Where the modules stand around the deposit; the landing plate is in front (+z).
export const SPOT = {mine: [0, 0], radar: [-52, -22], lab: [58, -26], pad: [-62, 34], mast: [12, -66], plate: [0, 62]};
