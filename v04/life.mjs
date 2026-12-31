// Plants, stones and animals. Instances sit on a wrapped grid of cells around the camera: moving only
// rewrites the cells that came into range (at most `budget` a frame), the rest is done in the vertex shader.
import * as T from './terrain.mjs';
import {SKY, LOOK} from './sky.mjs';
import * as C from './fauna.mjs';

const VS = (o) => `precision highp float;uniform vec3 uLand;attribute vec4 iP,iC;attribute vec3 color;varying vec3 vN,vC,vV;varying float vL,vG;varying vec3 vQ;
` + SKY + `
void main(){vec2 rel=iP.xz-uCam;float d=length(rel);float s=iP.w*(1.-smoothstep(${(o.range * .78).toFixed(1)},${o.range.toFixed(1)},d));${o.from ? `s*=smoothstep(${(o.from * .60).toFixed(1)},${(o.from * .78).toFixed(1)},d);` : ''}
 if(uLand.z>0.)s*=smoothstep(uLand.z*.6,uLand.z,distance(iP.xz,uLand.xy));
 vec3 p=position;float cr=cos(iC.w),sr=sin(iC.w);
 ${`float sw=${o.sway || '0.'}*max(p.y,0.);p.xz+=vec2(sin(uTime*1.3+iP.x*.05),cos(uTime*1.1+iP.z*.04))*sw;`}
 p=vec3(p.x*cr-p.z*sr,p.y,p.x*sr+p.z*cr)*s;vQ=p+iP.xyz*.37;vN=vec3(normal.x*cr-normal.z*sr,normal.y,normal.x*sr+normal.z*cr);
 vec3 w=vec3(rel.x,iP.y-d*d/(2.*PR),rel.y)+p;
 vV=w-vec3(0.,uCamY,0.);vL=length(vV);vG=color.g;${o.canopy ? 'vG=color.r;' : ''}vC=mix(vec3(.16,.12,.10),iC.rgb,color.r)*(color.b);
 gl_Position=s<=0.?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);}`;
const FS = (o) => `precision highp float;varying vec3 vN,vC,vV;varying float vL,vG;varying vec3 vQ;
` + SKY + `
void main(){vec3 N=normalize(vN);vec3 vd=vV/vL;float face=1.;if(dot(N,vd)>0.){N=-N;face=0.;}vec3 al=vC;float gl=vG;
 ${o.canopy ? `// Foliage: clumps of leaves with gaps at the outline, dark underneath, sun shining through.
 float bark=1.-step(.5,vG);gl=0.;vec3 w=abs(N);vec2 u=w.y>.6?vQ.xz:w.x>w.z?vQ.zy:vQ.xy;vec4 a=texture2D(uDet,u/9.),b=texture2D(uDet,u.yx/31.+.3);float lf=(a.b-.5)*1.1+(b.b-.5)*.9;
 float near=smoothstep(900.,250.,vL);if(bark<.5){float ed=abs(dot(N,vd));if(ed+lf*.75<.34*near)discard;N=normalize(N+vec3(a.r-.5,a.b-.5,b.r-.5)*1.3*near);al*=clamp(.86+lf*.95,.2,1.9);al*=mix(.55,1.2,smoothstep(-.35,.75,N.y));al=mix(al,al*vec3(1.35,1.2,.55),clamp((b.a-.5)*2.,0.,1.)*.6);}else al*=.6+a.g*.9;` : ''}
 ${o.rock ? `vec3 w=abs(N);vec2 u=w.y>.7?vQ.xz:w.x>w.z?vQ.zy:vQ.xy;vec4 a=texture2D(uDet,u/${o.rock}.),b=texture2D(uDet,u/${o.rock * 5}.),e=texture2D(uDet,vec2(vQ.y*1.4+b.a*9.,u.x*.12)/${o.rock * 4}.);al*=clamp(1.+(a.g-.5)*1.1+(b.g-.5)*1.0+(e.a-.5)*1.1,.3,2.);al=mix(al,al*vec3(1.35,1.05,.8),clamp((e.r-.5)*2.+.2,0.,1.)*.5);al=mix(al,mix(u_pl0,u_pl1,b.r)*.8,smoothstep(.62,.85,N.y+(a.a-.5)*.5)*${o.moss || '.0'});N=normalize(N+(vec3(a.g,a.b,b.g)-.5)*.75);` : ''}
 vec3 c=al*light(N,1.)${o.rock ? '+al*mix(u_hor,vec3(1.,.8,.55),.5)*uDay*(.75-.3*N.y)' : ''}+al*gl*mix(2.2,.35,uDay);
 ${o.gloss ? 'c+=fogCol(reflect(vd,N),0.)*.35*pow(1.-max(dot(-vd,N),0.),2.)+vec3(1.,.9,.7)*pow(max(dot(reflect(vd,N),uSun),0.),40.)*uDay;' : ''}
 ${o.soft ? `c+=al*pow(max(dot(vd,uSun),0.),${o.canopy ? '3.)*1.5' : '1.)*.8'}*uDay;` : ''}
  c=mix(c,fogCol(vd,uCamY),haze(uCamY,uCamY+vV.y,vL));gl_FragColor=vec4(tm(c),1.);}`;
// Soft shadows lying on the ground beside the trees. iC.xyz is the ground normal here.
const SVS = o => `precision highp float;attribute vec4 iP,iC;varying vec2 vE;varying float vA;
` + SKY + `
void main(){vec2 rel=iP.xz-uCam;float d=length(rel);float s=iP.w;vec2 sh=normalize(uSun.xz);float te=max(uSun.y/length(uSun.xz),.28);float ln=min(1./te,3.);
 vec2 q=position.xz;vE=q*2.;vec2 c=-sh*(s*.95/te);vec2 o=c+(sh*q.y*(1.+ln*.35)+vec2(-sh.y,sh.x)*q.x)*s*1.75;
 vec3 n=iC.xyz;float y=iP.y+1.5-(n.x*o.x+n.z*o.y)/max(n.y,.3)+.35+d*.0022;vec2 r2=rel+o;vA=s<=0.?0.:(1.-smoothstep(${(o.range * .6).toFixed(1)},${o.range.toFixed(1)},d))*smoothstep(.04,.2,uSun.y)*uDay;
 gl_Position=vA<=0.?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(r2.x,y-d*d/(2.*PR),r2.y,1.);}`;
const SFS = `precision highp float;varying vec2 vE;varying float vA;
` + SKY + `
void main(){vec4 t=texture2D(uDet,vE*.35+vA);float r=length(vE)+(t.b-.5)*.45;float a=1.-smoothstep(.55,1.,r);if(a<.02)discard;gl_FragColor=vec4(u_zen*.10,a*.62*vA);}`;

// Geometry builder: parts with colour (r = tint amount, g = glow, b = shade).
export function kitGeo(THREE, parts) {
  let n = 0; const gs = parts.map(p => { let g = p.g.index ? p.g.toNonIndexed() : p.g; if (p.m) g.applyMatrix4(p.m); if (p.flat) { g.deleteAttribute('normal'); g.computeVertexNormals(); } n += g.attributes.position.count; return g; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  gs.forEach((g, k) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); const c = parts[k].c; for (let i = 0; i < g.attributes.position.count; i++) { C[(o + i) * 3] = c[0]; C[(o + i) * 3 + 1] = c[1]; C[(o + i) * 3 + 2] = c[2]; } o += g.attributes.position.count; });
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3)); return out;
}
export function mat4(THREE, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)); }

const smp = {};
// Constant colours (and size) by ground type: fill() runs in the frame loop and must not allocate.
const SHARD = [[.42, .20, .86, 34], [.45, .74, .95, 17], [.05, .04, .045, 24]];
const STONE = [[.07, .06, .06], [.62, .74, .84], [.24, .18, .36], [.50, .22, .11], [.32, .29, .25]];
const BUSH = [[.72, .52, .10], [.30, .55, .75], [.40, .22, .72]];
// Share of green ground at a point; the same geyser fade as in the terrain shader.
function greenery(s, x, z) { const d = Math.hypot(x - T.BIOME.geyser[0], z - T.BIOME.geyser[1]) + T.vn(x / 2100, z / 2100) * 1900, k = Math.min(1, Math.max(0, (d - 2600) / 5000)); return 1 - s.wi - s.wc - s.wk - s.wv - s.wg * (1 - k * k * (3 - 2 * k)); }
class Field {
  // fill(x, z, r1, r2, sample, out) sets out = [scale, r, g, b, yOffset]; scale 0 leaves the cell empty.
  constructor(THREE, U, scene, geo, o) {
    this.o = o; this.n = o.n; this.cell = o.cell; const N = o.n * o.n; this.cx = new Int32Array(N).fill(-1e9); this.cz = new Int32Array(N).fill(-1e9);
    const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, geo.attributes[k]); g.instanceCount = N;
    this.P = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.C = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.P.setUsage(THREE.DynamicDrawUsage); this.C.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', this.P); g.setAttribute('iC', this.C);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: U, vertexShader: o.vs || (o.shade ? SVS(o) : VS(o)), fragmentShader: o.fs || (o.shade ? SFS : FS(o)), side: THREE.DoubleSide, transparent: !!(o.float || o.shade), depthWrite: !(o.float || o.shade)}));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = o.float ? 60 : o.shade ? 14 : 15; scene.add(this.mesh); this.scan = 0; this.dirty = false; this.tick = 0; this.out = [0, 0, 0, 0, 0];
  }
  reset() { this.cx.fill(-1e9); this.P.array.fill(0); this.P.needsUpdate = true; }
  update(x, z, agl, budget) {
    const o = this.o; this.mesh.visible = agl < o.alt; if (!this.mesh.visible) return;
    const n = this.n, N = n * n, bx = Math.floor(x / this.cell) - (n >> 1), bz = Math.floor(z / this.cell) - (n >> 1); let left = budget; const most = Math.min(N, 1600);
    for (let k = 0; k < most && left > 0; k++) {
      const i = this.scan; this.scan = (i + 1) % N; const a = i % n, b = (i / n) | 0;
      const gx = bx + (((a - bx) % n) + n) % n, gz = bz + (((b - bz) % n) + n) % n;
      if (this.cx[i] === gx && this.cz[i] === gz) continue;
      this.cx[i] = gx; this.cz[i] = gz; left--; this.dirty = true;
      const r1 = T.hash(gx * 1.7 + o.seed, gz * 2.3), r2 = T.hash(gx + 9.1, gz - 3.3 + o.seed), px = (gx + r1) * this.cell, pz = (gz + r2) * this.cell, s = T.sample(px, pz, smp), q = this.out;
      q[0] = q[4] = 0; if ((s.h > 6 && s.lava < .05 || o.float) && !near(px, pz, o.wide || 0)) o.fill(px, pz, r1, r2, s, q);
      const j = i * 4, p = this.P.array, c = this.C.array; p[j] = px; p[j + 1] = Math.max(s.h, 0) + q[4]; p[j + 2] = pz; p[j + 3] = q[0]; c[j] = q[1]; c[j + 1] = q[2]; c[j + 2] = q[3]; c[j + 3] = r1 * 40;
    }
    // Big fields are sent to the GPU less often.
    this.tick++; if (this.dirty && (N < 3000 || this.tick % 6 === 0)) { this.dirty = false; this.P.needsUpdate = true; this.C.needsUpdate = true; }
  }
}
// Keep plants off the base sites and landmarks.
let clear = []; const near = (x, z, w) => { for (let i = 0; i < clear.length; i++) { const c = clear[i], dx = c.x - x, dz = c.z - z; if (dx * dx + dz * dz < (c.r + w) * (c.r + w)) return true; } return false; };
let look = LOOK[0];
export function setPlanet(i, spots) { look = LOOK[i]; clear = spots; for (const f of fields) f.reset(); if (flocks) flocks.anchor.fill(1e9); C.setPlanet(i); }

const fields = []; let flocks = null, slim = false, rocks = null;
// Rock towers near a point. rockTop: height above the ground there (for the autopilot); rockHit: pushes a point out of a tower.
export function rockTop(x, z) { const p = rocks.P.array; let t = 0; for (let i = 0; i < p.length; i += 4) { const s = p[i + 3]; if (!s) continue; const dx = p[i] - x, dz = p[i + 2] - z, r = s * .3 + 25; if (dx * dx + dz * dz < r * r) t = Math.max(t, s + 15); } return t; }
// The towers nearest to the camera, for their shadows: [x, z, ground height, tower height].
export function nearRocks(x, z, out) { const p = rocks.P.array; let n = 0; for (let k = 0; k < out.length; k++) out[k].w = 0; if (!rocks.mesh.visible) return;
  for (let i = 0; i < p.length; i += 4) { const s = p[i + 3]; if (!s) continue; const dx = p[i] - x, dz = p[i + 2] - z, d = dx * dx + dz * dz; if (d > 1.7e7) continue; let k = n < out.length ? n++ : -1; if (k < 0) { let w = d; for (let j = 0; j < out.length; j++) { const v = out[j], e = (v.x - x) ** 2 + (v.y - z) ** 2; if (e > w) { w = e; k = j; } } if (k < 0) continue; } out[k].set(p[i], p[i + 2], p[i + 1] + s * .06, s * .98); } }
export function rockHit(x, y, z, out) {
  const p = rocks.P.array; for (let i = 0; i < p.length; i += 4) { const s = p[i + 3]; if (!s) continue; const dx = x - p[i], dz = z - p[i + 2], h = (y - p[i + 1]) / s; if (h > 1 || h < 0) continue; const r = s * (.2 - .11 * h) + 4, d = Math.hypot(dx, dz); if (d < r) { out[0] = p[i] + dx / (d || 1) * r; out[1] = p[i + 2] + dz / (d || 1) * r; return true; } }
  return false;
}
// Called when the phone cannot keep up even at the lowest resolution: drop the grass and the stones.
export function trim() { slim = true; }
export function create(THREE, U, scene, LOW) {
  const M = (...a) => mat4(THREE, ...a), up = [1, 0, 1], cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s, 1);
  // Umbrella tree: bent trunk and three tilted caps with a paler underside.
  const cap = (r, h) => { const g = new THREE.SphereGeometry(r, 11, 5, 0, Math.PI * 2, 0, Math.PI * .62), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .84 + .34 * T.hash(Math.round(x * 14) + 61, Math.round(z * 14) + Math.round(y * 14) * 5 + 90); p.setXYZ(i, x * k, y * k, z * k); } g.scale(1, h, 1); g.computeVertexNormals(); return g; };
  const tree = kitGeo(THREE, [{g: cyl(.05, .13, 1.0, 5), m: M(.02, .4, 0, 0, 0, -.06), c: [0, 0, 1.2]}, {g: cyl(.03, .05, .5, 5), m: M(.2, .85, .04, 0, 0, -.6), c: [0, 0, 1.2]},
    {g: cap(.62, .42), m: M(.0, .92, 0, .08, 0, .06), c: [1, 0, 1]}, {g: cap(.40, .45), m: M(.42, .98, .06, 0, 0, -.2), c: [1, 0, 1.25]}, {g: cap(.36, .5), m: M(-.16, 1.16, -.1, 0, 0, .1), c: [1, .12, 1.45]}]);
  const treeFill = (x, z, a, b, s, q) => {
    const green = greenery(s, x, z), w = T.vn(x / 700 + 3, z / 700) + T.vn(x / 190, z / 190) * .5;
    if (green < .3 && s.wk < .5 || w < (s.wk > .5 ? .35 : -.18) || s.h > 700 || s.lake > .1) return;
    const c = T.vn(x / 420 + 20, z / 420) + b * .6 - .3 > .22 ? look.tree2 : look.tree, k = .75 + b * .6; q[0] = 9 + b * b * 22; q[1] = c[0] * k; q[2] = c[1] * k; q[3] = c[2] * k; q[4] = -1.5;
  };
  const NT = LOW ? 560 : 840; fields.push(new Field(THREE, U, scene, tree, {n: LOW ? 20 : 30, cell: 58, range: NT, alt: 2600, seed: 3, sway: '.02', soft: 1, canopy: 1, fill: treeFill}));
  // The same trees far away, with a dozen triangles each. Same cells and seed, so a tree keeps its place, size and colour.
  const crown = (r, h) => { const g = new THREE.ConeGeometry(r, h, 5, 1, true); return g; };
  const far = kitGeo(THREE, [{g: crown(.66, .42), m: M(0, 1.06, 0), c: [1, 0, 1.05]}, {g: crown(.44, .4), m: M(.34, 1.2, .05), c: [1, 0, 1.3]}, {g: new THREE.CylinderGeometry(.05, .1, 1, 3, 1, true), m: M(0, .45, 0), c: [0, 0, 1.2]}]);
  fields.push(new Field(THREE, U, scene, far, {n: LOW ? 50 : 92, cell: 58, range: LOW ? 1400 : 2640, from: NT, alt: 4200, seed: 3, soft: 1, canopy: 1, fill: treeFill}));
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2); flat.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 3));
  fields.push(new Field(THREE, U, scene, flat, {n: LOW ? 20 : 34, cell: 58, range: LOW ? 560 : 960, alt: 2600, seed: 3, shade: 1, fill(x, z, a, b, s, q) {
    treeFill(x, z, a, b, s, q); if (!q[0]) return; const h = s.h, k = q[0] * .7, nx = h - T.height(x + k, z), nz = h - T.height(x, z + k), l = Math.hypot(nx, k, nz); q[1] = nx / l; q[2] = k / l; q[3] = nz / l;
  }}));
  // Rock towers: landmarks to fly around, solid (see rockHit). Unit height 1, radius .2.
  const rock = [], RN = 7, RH = [[0, .235], [.12, .20], [.3, .155], [.42, .175], [.62, .13], [.78, .15], [.93, .10], [1, .03]];
  { const g = new THREE.LatheGeometry(RH.map(([h, r]) => new THREE.Vector2(r, h)), RN), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .8 + .42 * T.hash(Math.round(x * 90) + 31, Math.round(z * 90) + Math.round(y * 50) * 3 + 77); p.setXYZ(i, x * k, y * (y > .98 ? 1 : .97 + .05 * k), z * k); } rock.push({g, c: up, flat: 1}, {g: g.clone(), m: M(.17, -.05, .06, .1, 1.2, -.12, .75, .55, .75), c: [1, 0, .85], flat: 1}, {g: g.clone(), m: M(-.12, -.05, -.14, -.12, 2.6, .1, .7, .36, .7), c: [1, 0, 1.12], flat: 1}); }
  rocks = new Field(THREE, U, scene, kitGeo(THREE, rock), {n: LOW ? 9 : 14, cell: 520, range: LOW ? 2300 : 3600, alt: 9000, seed: 67, rock: 14, moss: '.85', wide: 330, fill(x, z, a, b, s, q) {
    const w = T.vn(x / 2600 + 5, z / 2600) + b * .55; if (s.h < 12 || s.lake > .2 || w < (s.wk > .4 ? .12 : .42)) return; const c = STONE[s.wv > .4 ? 0 : s.wi > .4 ? 1 : s.wc > .4 ? 2 : s.wk > .4 ? 3 : 4]; q[0] = 70 + a * b * 230; q[1] = c[0]; q[2] = c[1]; q[3] = c[2]; q[4] = -q[0] * .06;
  }}); fields.push(rocks);
  // Mineral shards: crystals, ice and basalt spikes.
  const shard = (h, r, m) => ({g: new THREE.CylinderGeometry(r * .12, r, h, 5, 1), m, flat: 1});
  const spikes = kitGeo(THREE, [{...shard(1, .16, M(0, .45, 0)), c: [1, .55, 1]}, {...shard(.7, .12, M(.17, .28, .05, .1, 0, -.5)), c: [1, .4, .85]}, {...shard(.55, .11, M(-.15, .2, .08, .3, 0, .55)), c: [1, .4, 1.1]}, {...shard(.45, .1, M(.02, .17, -.17, -.6, 0, .1)), c: [1, .3, .8]}]);
  fields.push(new Field(THREE, U, scene, spikes, {n: LOW ? 18 : 26, cell: 74, range: LOW ? 640 : 940, alt: 2600, seed: 17, gloss: 1, fill(x, z, a, b, s, q) {
    const w = T.vn(x / 500 + 8, z / 500) + b * .7; const c = s.wc > .45 ? SHARD[0] : s.wi > .45 && s.lake < .3 ? SHARD[1] : s.wv > .5 ? SHARD[2] : null;
    if (!c || w < .25) return; q[0] = c[3] * (.35 + b * b * 1.3); q[1] = c[0]; q[2] = c[1]; q[3] = c[2]; q[4] = -1;
  }}));
  const stone = new THREE.DodecahedronGeometry(1, 1); { const p = stone.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .8 + .35 * T.hash(Math.round(x * 9) + 40, Math.round(y * 9) + Math.round(z * 9) * 7 + 90); p.setXYZ(i, x * k * 1.15, y * k * .7, z * k); } }
  fields.push(new Field(THREE, U, scene, kitGeo(THREE, [{g: stone, c: up, flat: 1}]), {n: LOW ? 16 : 24, cell: 46, range: LOW ? 360 : 540, alt: 1200, seed: 29, rock: 3, moss: '.6', fill(x, z, a, b, s, q) {
    if (a < .35 || s.lake > .3) return; const c = STONE[s.wv > .4 ? 0 : s.wi > .4 ? 1 : s.wc > .4 ? 2 : s.wk > .4 ? 3 : 4]; q[0] = .8 + b * b * b * 9; q[1] = c[0]; q[2] = c[1]; q[3] = c[2]; q[4] = q[0] * .1;
  }}));
  const blade = (r, l) => { const g = new THREE.BufferGeometry(), c = Math.cos(r), s = Math.sin(r); g.setAttribute('position', new THREE.Float32BufferAttribute([-.09 * c, 0, -.09 * s, .09 * c, 0, .09 * s, .3 * s + l, 1, -.3 * c], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return g; };
  if (!LOW) fields.push(new Field(THREE, U, scene, kitGeo(THREE, [0, 1.1, 2.1, 3.2, 4.3, 5.3].map((r, i) => ({g: blade(r, .1), m: M(Math.cos(r) * .3, 0, Math.sin(r) * .3, 0, 0, 0, 1, .7 + (i % 3) * .3, 1), c: [1, 0, .8 + (i % 3) * .25]}))), {n: 54, cell: 5, range: 132, alt: 130, seed: 41, sway: '.12', soft: 1, fill(x, z, a, b, s, q) {
    const green = greenery(s, x, z); if (green < .3 || s.lake > .1 || T.vn(x / 60, z / 60) < -.35) return; const c = look.pl1, k = .8 + b * .6; q[0] = 1.1 + b * 1.4; q[1] = c[0] * k; q[2] = c[1] * k; q[3] = c[2] * k; q[4] = -.1;
  }}));
  // Undergrowth: ferny bushes, some in flower.
  const leaf = (a, t) => { const g = new THREE.BufferGeometry(), c = Math.cos(a), s = Math.sin(a), p = [[0, 0, 0], [c * .45 - s * .16, .5 + t, s * .45 + c * .16], [c * .45 + s * .16, .5 + t, s * .45 - c * .16], [c, .42 + t, s]].map(v => v); g.setAttribute('position', new THREE.Float32BufferAttribute([...p[0], ...p[1], ...p[2], ...p[1], ...p[3], ...p[2]], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3)); return g; };
  const bush = [0, 1, 2, 3, 4, 5, 6].map(i => ({g: leaf(i * .9, (i % 3) * .16), c: [1, 0, .75 + (i % 3) * .3]})); bush.push({g: new THREE.OctahedronGeometry(.13), m: M(.1, .85, 0), c: [1, .9, 2.4]}, {g: new THREE.OctahedronGeometry(.10), m: M(-.35, .68, .2), c: [1, .9, 2.2]});
  if (!LOW) fields.push(new Field(THREE, U, scene, kitGeo(THREE, bush), {n: 36, cell: 15, range: 262, alt: 420, seed: 83, sway: '.05', soft: 1, fill(x, z, a, b, s, q) {
    const green = greenery(s, x, z); if (green < .3 && s.wc < .5 || s.lake > .1 || T.vn(x / 85, z / 85) < -.1) return; const f = T.vn(x / 130 + 9, z / 130) > .22, c = s.wc >= .5 ? BUSH[2] : f ? BUSH[look === LOOK[0] ? 0 : 1] : look.tree, k = f ? .8 : .8 + b; q[0] = 1.3 + b * b * 3; q[1] = c[0] * k; q[2] = c[1] * k; q[3] = c[2] * k; q[4] = -.1;
  }}));
  // Drifting bells high over the ground, in loose schools (see fauna.mjs).
  fields.push(new Field(THREE, U, scene, C.bellGeo(THREE, kitGeo, mat4, LOW), {n: LOW ? 7 : 10, cell: LOW ? 800 : 580, range: 2700, alt: 4000, seed: 53, float: 1, vs: C.BELL_VS(2700), fs: C.BELL_FS, fill(x, z, a, b, s, q) {
    if (b < .25 || s.land < .3 || T.vn(x / 1500 + 7, z / 1500) < -.12) return; q[0] = 9 + a * a * 30; q[1] = s.wc > .4 ? .75 : .30; q[2] = s.wc > .4 ? .40 : .80; q[3] = s.wk > .4 || s.wv > .4 ? .45 : .95; if (s.wk > .4 || s.wv > .4) { q[1] = 1; q[2] = .55; } q[4] = 120 + a * 230;
  }}));
  // Gliders: flocks circling their own spot, wings beaten in the shader.
  const FN = 3, PER = LOW ? 12 : 22, g = new THREE.InstancedBufferGeometry(), sh = [], ns = [], tri = (...v) => { for (let i = 0; i < 9; i += 3) sh.push(v[i], v[i + 1], v[i + 2]); };
  // Body, two-part wings with a trailing edge, and a forked tail.
  tri(0, .02, -1.25, .2, .02, -.3, 0, .2, -.2); tri(0, .02, -1.25, 0, .2, -.2, -.2, .02, -.3); tri(0, .2, -.2, .2, .02, -.3, 0, .05, 1.0); tri(0, .2, -.2, 0, .05, 1.0, -.2, .02, -.3); tri(0, -.16, -.3, 0, .05, 1.0, .2, .02, -.3); tri(0, -.16, -.3, -.2, .02, -.3, 0, .05, 1.0); tri(0, .05, .8, .42, .06, 1.75, 0, .05, 1.35); tri(0, .05, .8, 0, .05, 1.35, -.42, .06, 1.75);
  for (const k of [1, -1]) { tri(.15 * k, .06, -.42, 1.25 * k, .1, -.55, .15 * k, .05, .38); tri(1.25 * k, .1, -.55, 1.2 * k, .06, .3, .15 * k, .05, .38); tri(1.25 * k, .1, -.55, 2.2 * k, .08, -.12, 1.2 * k, .06, .3); tri(2.2 * k, .08, -.12, 2.95 * k, .05, .55, 1.2 * k, .06, .3); }
  const id = new Float32Array(FN * PER * 4); for (let i = 0; i < FN * PER; i++) { id[i * 4] = i % FN; id[i * 4 + 1] = T.hash(i, 5) * 6.28; id[i * 4 + 2] = T.hash(i, 9); id[i * 4 + 3] = T.hash(i, 13); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sh), 3));
  g.setAttribute('iF', new THREE.InstancedBufferAttribute(id, 4)); g.instanceCount = FN * PER;
  const mat = new THREE.ShaderMaterial({uniforms: {...U, uF: {value: new Array(FN * 3).fill(0)}, uTint: {value: [.8, .8, .8]}}, side: THREE.DoubleSide, extensions: {derivatives: true}, vertexShader: `precision highp float;attribute vec4 iF;uniform vec3 uF[${FN}],uShip;varying vec3 vV,vO;varying float vS;` + SKY + `
 // The flock follows a wandering leader point; each bird has its own place and small swerves.
 vec3 lead(float t,float k){return vec3(sin(t*.050+k)*190.+sin(t*.13+k*2.)*46.,sin(t*.09+k)*22.,cos(t*.043+k*1.7)*190.+cos(t*.11+k)*46.);}
void main(){vec3 c=iF.x<.5?uF[0]:iF.x<1.5?uF[1]:uF[2];float k=iF.x*2.1,lag=iF.z*2.6,t=uTime-lag;vec3 a=lead(t,k),b=lead(t+.25,k);vec3 of=vec3(cos(iF.y),0.,sin(iF.y))*(7.+iF.w*30.);of.y=(iF.z-.5)*22.+sin(uTime*.7+iF.y*3.)*3.;of.xz+=vec2(sin(uTime*.43+iF.y*5.),cos(uTime*.39+iF.y*7.))*6.;
 vec3 o=c+a+of;vec3 aw=o-vec3(uShip.x-uCam.x,uShip.y,uShip.z-uCam.y);float sd=length(aw),fr=1.-smoothstep(25.,170.,sd);o+=aw/max(sd,1.)*fr*70.;
 vec3 f=normalize(b-a+aw/max(sd,1.)*fr*6.);vec3 r=normalize(cross(f,vec3(0.,1.,0.)));vec3 e=lead(t+.9,k)-b;float bank=clamp(dot(e-(b-a)*2.6,r)*.035,-.7,.7);vec3 u=normalize(cross(r,f)+r*bank);r=normalize(cross(f,u));
 float s=1.7+iF.w*1.2;vec3 p=position*s;float x=abs(position.x),fl=max(smoothstep(-.35,.25,sin(uTime*.55+iF.y*2.)),fr);float q=uTime*(7.+iF.w*2.5)+iF.y*6.;p.y+=(sin(q)*x*.42+sin(q-1.1)*max(0.,x-1.2)*.55)*s*fl+x*x*.045*s*(1.-fl);
 o+=r*p.x+u*p.y-f*p.z;vV=o-vec3(0.,uCamY,0.);vO=position;vS=iF.w;gl_Position=projectionMatrix*viewMatrix*vec4(o,1.);}`,
  fragmentShader: `precision highp float;varying vec3 vV,vO;varying float vS;uniform vec3 uTint;` + SKY + `void main(){float L=length(vV);vec3 vd=vV/L;vec3 N=normalize(cross(dFdx(vV),dFdy(vV)));if(dot(N,vd)>0.)N=-N;float x=abs(vO.x);vec3 al=mix(uTint,uTint*vec3(.16,.18,.26),smoothstep(1.7,2.5,x)+smoothstep(.9,1.6,vO.z)*.8);al=mix(al,vec3(.85,.42,.10),step(vO.z,-.85));al*=.8+.4*vS;vec3 c=al*light(N,1.)*.8+al*u_hor*uDay*.22+al*pow(max(dot(vd,uSun),0.),2.)*uDay;c=mix(c,fogCol(vd,uCamY),haze(uCamY,uCamY+vV.y,L));gl_FragColor=vec4(tm(c),1.);}`});
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 16; scene.add(mesh); C.create(THREE, U, scene, LOW); flocks = {mesh, mat, anchor: new Float32Array(FN * 3).fill(1e9), n: FN, k: 0};
}
export function update(x, z, agl, t, yaw) {
  for (const f of fields) if (slim && f.cell < 40) f.mesh.visible = false; else f.update(x, z, agl, f.n > 60 ? 70 : f.n > 34 ? 170 : 50);
  const F = flocks; F.mesh.visible = agl < 2500; if (!F.mesh.visible) return; const u = F.mat.uniforms.uF.value;
  for (let i = 0; i < F.n; i++) {
    const o = i * 3; let dx = F.anchor[o] - x, dz = F.anchor[o + 2] - z;
    if (Math.hypot(dx, dz) > 2600) { F.k++; const a = yaw + (T.hash(F.k, i) - .5) * 1.3, r = 700 + T.hash(i, F.k) * 1500; F.anchor[o] = x - Math.sin(a) * r; F.anchor[o + 2] = z - Math.cos(a) * r; F.anchor[o + 1] = T.ground(F.anchor[o], F.anchor[o + 2]) + 45 + T.hash(F.k, 7) * 110; dx = F.anchor[o] - x; dz = F.anchor[o + 2] - z; }
    u[o] = dx; u[o + 1] = F.anchor[o + 1] - (dx * dx + dz * dz) / (2 * T.R); u[o + 2] = dz;
  }
}
