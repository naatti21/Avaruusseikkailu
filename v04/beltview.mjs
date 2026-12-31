// Drawing of the asteroid belt (rules in belt.mjs): rocks in two instanced meshes, guards, shots, tracers, loot and bursts.
// Everything sits in one group at the centre of the belt; all pools are made once and update() allocates nothing.
import {SKY} from './sky.mjs';
import * as V from './belt.mjs';
import * as M from './models.mjs';

const COL = [[1, .42, .12], [.16, .58, 1], [.62, .30, 1], [1, .74, .16], [.35, 1, .78]], BITS = 220, GRAVEL = 420;
let marks = [], THREE, group, inst = [], drones = [], bolts = [], flash = [], hulks = [], shots, loot, bits, freight, bi = 0, fi = 0, LOWQ = false, field = null;
const B = {x: new Float32Array(BITS), y: new Float32Array(BITS), z: new Float32Array(BITS), vx: new Float32Array(BITS), vy: new Float32Array(BITS), vz: new Float32Array(BITS), t: new Float32Array(BITS)};

const VS = `attribute vec4 iP,iR;attribute vec4 iC;varying vec3 vN,vV,vO;varying vec4 vC;uniform float uTime;uniform float uCamY;
void main(){float a=iR.x+uTime*iR.y,c=cos(a),s=sin(a);vec3 p=position*vec3(iR.z,iR.w,1.),n=normalize(normal/vec3(iR.z,iR.w,1.));vO=position*(3.+iP.w*.025)+iR.x;vC=iC;
p.xz=mat2(c,-s,s,c)*p.xz;n.xz=mat2(c,-s,s,c)*n.xz;p.xy=mat2(.8,.6,-.6,.8)*p.xy;n.xy=mat2(.8,.6,-.6,.8)*n.xy;
vec4 w=modelMatrix*vec4(p*iP.w+iP.xyz,1.);vN=n;vV=w.xyz-vec3(0.,uCamY,0.);gl_Position=projectionMatrix*viewMatrix*w;}`;
const FS = `precision highp float;varying vec3 vN,vV,vO;varying vec4 vC;` + SKY + `
void main(){vec3 N=normalize(vN);float L=length(vV);vec3 vd=vV/L;vec4 a=texture2D(uDet,vO.xy*.31),b=texture2D(uDet,vO.zy*.23+.4),g=texture2D(uDet,vO.xz*1.3);
N=normalize(N+((vec3(a.g,b.b,a.b)-.5)*1.3+(vec3(g.g,g.b,g.r)-.5)*.6));float nl=max(dot(N,uSun),0.);vec3 al=mix(vec3(.17,.15,.14),vec3(.34,.29,.25),a.a)*(.55+.8*b.b);
float vein=vC.a>0.?smoothstep(.47,.33,a.g)*smoothstep(.36,.56,b.a):0.;vec3 c=al*(vec3(1.,.93,.82)*3.3*nl+mix(u_hor,vec3(.5,.7,.95),.5)*.34*(.5-.5*N.y)+vec3(.09,.10,.14)+vec3(.34,.40,.58)*.22*max(dot(N,GIANT),0.));
c+=vC.rgb*vein*(1.5+.4*sin(uTime*2.+vO.x))+vC.rgb*pow(1.-max(dot(-vd,N),0.),3.)*.35*step(.01,vC.a)+vec3(1.,.8,.5)*max(vC.a-1.,0.)*.8;c=mix(c,fogCol(vd,uCamY),haze(uCamY,uCamY+vV.y,L));gl_FragColor=vec4(tm(c),1.);}`;

function rockGeo(detail, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), cr = []; let s = seed; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 15; i++) cr.push([new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), .22 + r() * .42, .10 + r() * .18]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let h = 1 + .16 * Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + 1) + .10 * Math.sin(v.z * 6.3 + v.x * 4.1) + .05 * Math.sin(v.y * 13 + v.z * 9);
    for (const [c, w, d] of cr) { const q = v.distanceTo(c) / w; if (q < 1.25) h += q < 1 ? -d * (1 - q * q) : d * .35 * (1 - Math.abs(q - 1.1) / .15); } v.multiplyScalar(h * .92); p.setXYZ(i, v.x, v.y, v.z);
  }
  // Smooth normals from shared positions, although the geometry is not indexed.
  g.computeVertexNormals(); const n = g.attributes.normal, map = new Map(); for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3), e = map.get(k) || [0, 0, 0]; e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); map.set(k, e); }
  for (let i = 0; i < p.count; i++) { const e = map.get(p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3)), l = Math.hypot(e[0], e[1], e[2]) || 1; n.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); } return g;
}
export function create(three, U, scene, glowT, LOW) {
  THREE = three; LOWQ = LOW; group = new THREE.Group(); group.visible = false; scene.add(group);
  const mat = new THREE.ShaderMaterial({uniforms: U, vertexShader: VS, fragmentShader: FS});
  for (const [detail, seed] of [[LOW ? 7 : 11, 7], [LOW ? 3 : 5, 91], [1, 33]]) {
    const src = rockGeo(detail, seed), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); const o = {}; for (const k of ['iP', 'iR', 'iC']) g.setAttribute(k, o[k] = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(V.ROCKS, GRAVEL) * 4), 4)); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m); inst.push({g, o, ix: []});
  }
  const add = (c, k = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: c, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); s.scale.setScalar(k); return s; };
  for (let i = 0; i < V.DRONES; i++) { const g = M.guard(), s = add(0xff4a2a, 26); g.add(s); g.visible = false; g.userData.eye = s; group.add(g); drones.push(g); }
  const bg = new THREE.CylinderGeometry(.55, .55, 1, 6, 1, true); bg.rotateX(Math.PI / 2); for (let i = 0; i < V.BOLTS; i++) { const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({color: 0x9af4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); m.frustumCulled = false; m.visible = false; group.add(m); bolts.push(m); }
  for (let i = 0; i < 6; i++) { const s = add(0xffc080); s.visible = false; s.userData.t = 1; group.add(s); flash.push(s); }
  const pts = (n, size, color, vc) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-1e7), 3).setUsage(THREE.DynamicDrawUsage)); if (vc) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); const p = new THREE.Points(g, new THREE.PointsMaterial({map: glowT, size, color, vertexColors: !!vc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); p.frustumCulled = false; p.renderOrder = 42; group.add(p); return p; };
  shots = [pts(V.SHOTS, 58, 0xff4a1a), pts(V.SHOTS, 22, 0xffe0a0)]; loot = [pts(V.LOOT, 34, 0xffffff, 1), pts(V.LOOT, 11, 0xffffff)]; bits = pts(BITS, 9, 0xffb070, 1);
  const ring = new THREE.TorusGeometry(46, 2, 6, 48); for (let i = 0; i < V.POINTS; i++) { const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({color: 0xc9a4ff, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending})); m.visible = false; group.add(m); marks.push(m); }
  for (let i = 0; i < 2; i++) { const h = M.hulk(i); group.add(h); hulks.push(h); } freight = M.freighter(); freight.add(add(0x9fd0ff, 34)); freight.children[freight.children.length - 1].position.set(0, 0, 58); group.add(freight);
}
export function setField(f) {
  field = f; f.dirty = true; inst[0].ix.length = inst[1].ix.length = 0; for (let i = 0; i < f.rocks.length; i++) inst[f.rocks[i].s > 60 ? 0 : 1].ix.push(i);
  for (let j = 0; j < 2; j++) { const n = inst[j]; n.g.instanceCount = n.ix.length; for (let k = 0; k < n.ix.length; k++) { const r = f.rocks[n.ix[k]]; n.o.iR.setXYZW(k, r.a, r.w, r.ex, r.ey); } n.o.iR.needsUpdate = true; }
  // Gravel between the rocks: only to be seen, it has no rules. Gives a sense of speed.
  const n = inst[2], q = k => { const s = Math.sin(k * 12.9898 + f.planet * 7.7) * 43758.5453; return s - Math.floor(s); }; n.g.instanceCount = LOWQ ? 160 : GRAVEL;
  for (let k = 0; k < GRAVEL; k++) { const a = q(k) * 6.283, d = Math.sqrt(q(k + .3)) * V.R * .9; n.o.iP.setXYZW(k, Math.cos(a) * d, (q(k + .5) + q(k + .7) - 1) * V.THICK * .8, Math.sin(a) * d, 1.5 + q(k + .9) ** 3 * 9); n.o.iR.setXYZW(k, a, (q(k + .2) - .5) * 1.4, .6 + q(k + .4) * .8, .6 + q(k + .6) * .7); n.o.iC.setXYZW(k, 0, 0, 0, 0); } n.o.iP.needsUpdate = n.o.iR.needsUpdate = n.o.iC.needsUpdate = true;
  for (let i = 0; i < 2; i++) { const w = f.wrecks[i]; hulks[i].position.set(w.x, w.y, w.z); hulks[i].rotation.set(.12, w.h, i ? .5 : -.35, 'YXZ'); }
}
export function burst(x, y, z, big) {
  const s = flash[fi = (fi + 1) % flash.length]; s.position.set(x, y, z); s.userData.t = 0; s.userData.k = big ? 1 : .7; s.visible = true;
  for (let i = 0; i < (big ? 60 : 36); i++) { const k = bi = (bi + 1) % BITS, a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), v = 30 + Math.random() * 130; B.x[k] = x; B.y[k] = y; B.z[k] = z; B.vx[k] = Math.cos(a) * q * v; B.vy[k] = u * v; B.vz[k] = Math.sin(a) * q * v; B.t[k] = .7 + Math.random() * .9; }
}
// cam: the camera in the world. guard: the freighter of an escort. mis: a mission with measuring points.
export function update(cam, dt, t, S, guard, mis) {
  const dx = V.AT.x - cam.x, dz = V.AT.z - cam.z; group.visible = !!field && S.y > 30000 && dx * dx + dz * dz < 1.2e5 * 1.2e5; if (!group.visible) return; group.position.set(dx, V.AT.y, dz); const f = field;
  if (f.dirty) { f.dirty = false; for (let j = 0; j < 2; j++) { const n = inst[j], P = n.o.iP, K = n.o.iC; for (let k = 0; k < n.ix.length; k++) { const r = f.rocks[n.ix[k]], c = r.ore ? COL[r.ore - 1] : null; P.setXYZW(k, r.x, r.y, r.z, r.gone ? 0 : r.s); K.setXYZW(k, c ? c[0] : 0, c ? c[1] : 0, c ? c[2] : 0, c ? 1 + r.flash * .8 : 0); } P.needsUpdate = K.needsUpdate = true; } }
  for (let i = 0; i < V.POINTS; i++) { const m = marks[i]; m.visible = !!mis && i >= mis.n && i < mis.n + 4; if (!m.visible) continue; const p = mis.pts[i]; m.position.set(p.x - V.AT.x, p.y - V.AT.y, p.z - V.AT.z); m.rotation.y = Math.atan2(cam.x - p.x, cam.z - p.z); m.material.opacity = i === mis.n ? .7 + .3 * Math.sin(t * 6) : .25; }
  freight.visible = !!guard; if (guard) { freight.position.set(guard.x, guard.y, guard.z); freight.rotation.y = guard.h; }
  if (!f.on) { for (let i = 0; i < drones.length; i++) drones[i].visible = false; shots[0].visible = shots[1].visible = loot[0].visible = loot[1].visible = false; } else { shots[0].visible = shots[1].visible = loot[0].visible = loot[1].visible = true;
    for (let i = 0; i < drones.length; i++) { const d = f.drones[i], g = drones[i]; g.visible = d.on; if (!d.on) continue; g.position.set(d.x, d.y, d.z); const h = Math.atan2(-d.vx, -d.vz), v = Math.hypot(d.vx, d.vz); g.rotation.set(Math.atan2(d.vy, v), h, Math.sin(t * 2 + i) * .4, 'YXZ'); const s = 22 + 60 * d.flash + 5 * Math.sin(t * 9 + i); g.userData.eye.scale.set(s, s, 1); }
    const a = shots[0].geometry.attributes.position, a2 = shots[1].geometry.attributes.position; for (let i = 0; i < V.SHOTS; i++) { const s = f.shots[i]; a.setXYZ(i, s.x, s.on ? s.y : -1e7, s.z); a2.setXYZ(i, s.x, s.on ? s.y : -1e7, s.z); } a.needsUpdate = a2.needsUpdate = true;
    const l = loot[0].geometry.attributes, l2 = loot[1].geometry.attributes.position; for (let i = 0; i < V.LOOT; i++) { const q = f.loot[i], c = COL[q.k]; l.position.setXYZ(i, q.x, q.on ? q.y : -1e7, q.z); l2.setXYZ(i, q.x, q.on ? q.y : -1e7, q.z); l.color.setXYZ(i, c[0], c[1], c[2]); } l.position.needsUpdate = l.color.needsUpdate = l2.needsUpdate = true; }
  const sx = S.x - V.AT.x, sy = S.y - V.AT.y, sz = S.z - V.AT.z;
  for (let i = 0; i < bolts.length; i++) { const b = f.bolts[i], m = bolts[i]; m.visible = b.on; if (!b.on) continue; const ox = sx + S.r[0] * (b.side ? .8 : -.8) + S.u[0] * 2.2, oy = sy + S.r[1] * (b.side ? .8 : -.8) + S.u[1] * 2.2, oz = sz + S.r[2] * (b.side ? .8 : -.8) + S.u[2] * 2.2, ex = b.tx - ox, ey = b.ty - oy, ez = b.tz - oz, d = Math.hypot(ex, ey, ez) || 1; m.position.set(ox + ex * b.t, oy + ey * b.t, oz + ez * b.t); m.rotation.set(-Math.atan2(ey, Math.hypot(ex, ez)), Math.atan2(ex, ez), 0, 'YXZ'); m.scale.set(1, 1, Math.min(90, d * .4)); }
  for (let i = 0; i < flash.length; i++) { const s = flash[i], u = s.userData; if (!s.visible) continue; u.t += dt * 2.2; if (u.t > 1) { s.visible = false; continue; } const k = (40 + 260 * Math.sqrt(u.t)) * u.k; s.scale.set(k, k, 1); s.material.opacity = (1 - u.t) * (1 - u.t); }
  const p = bits.geometry.attributes; for (let i = 0; i < BITS; i++) { if (B.t[i] <= 0) { p.position.setY(i, -1e7); continue; } B.t[i] -= dt; B.x[i] += B.vx[i] * dt; B.y[i] += B.vy[i] * dt; B.z[i] += B.vz[i] * dt; const k = Math.min(1, B.t[i]); p.position.setXYZ(i, B.x[i], B.y[i], B.z[i]); p.color.setXYZ(i, k, k * .75, k * k * .5); } p.position.needsUpdate = p.color.needsUpdate = true;
}
