// Animals: drifting bells, birds, grazing herds and sky rays. Bells and birds move in the vertex shader; herds and rays
// are steered here, a few bodies a frame, and bend their limbs in the shader. All of them notice the ship.
import * as T from './terrain.mjs';
import {SKY} from './sky.mjs';

let THREE, U;
const kit = parts => {        // parts: {g, c: [r, g, b], a: [part, phase, px, py]}
  let n = 0; const gs = parts.map(p => { const g = p.g.index ? p.g.toNonIndexed() : p.g; if (p.m) g.applyMatrix4(p.m); if (p.flat) { g.deleteAttribute('normal'); g.computeVertexNormals(); } n += g.attributes.position.count; return g; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 4); let o = 0;
  gs.forEach((g, k) => { const c = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (let i = 0; i < c; i++) { C.set(parts[k].c, (o + i) * 3); A.set(parts[k].a || [0, 0, 0, 0], (o + i) * 4); } o += c; });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aP', new THREE.BufferAttribute(A, 4)); return g;
};
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// Tube through a row of [x, y, z, width, height] rings.
function body(rows, n = 12) { const p = [], ix = []; for (const [x, y, z, w, h] of rows) for (let i = 0; i < n; i++) { const a = i / n * 6.2832; p.push(x + Math.cos(a) * w, y + Math.sin(a) * h, z); } for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; ix.push(a, b, a + n, b, b + n, a + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }

// ---------- Bells: used by the instanced field in life.mjs ----------
export const BELL_VS = range => `precision highp float;attribute vec4 iP,iC;attribute vec3 color;varying vec3 vN,vC,vV,vO;varying float vL,vK,vF;uniform vec3 uShip;
` + SKY + `
void main(){float id=iC.w,s=iP.w;vec3 p=position;float per=.62+.5*fract(id*3.7);float ph=uTime*per*2.+id*7.;float k=pow(.5+.5*sin(ph),3.);
 // Swims in slow loops, with a push upwards at every squeeze.
 float a=.055+.03*fract(id*1.9);vec2 w1=vec2(a,a*.83);vec3 c=vec3(sin(uTime*w1.x+id*3.)*130.,sin(uTime*.11+id*5.)*34.-cos(ph)*2.6*per,cos(uTime*w1.y+id*2.1)*130.);vec3 v=vec3(cos(uTime*w1.x+id*3.)*130.*w1.x,0.,-sin(uTime*w1.y+id*2.1)*130.*w1.y);
 vec3 C=vec3(iP.x,iP.y,iP.z)+c;vec3 aw=C-uShip;float sd=length(aw);float fear=1.-smoothstep(50.,330.,sd);C+=aw/max(sd,1.)*fear*fear*120.;v+=aw/max(sd,1.)*fear*30.;
 vec2 rel=C.xz-uCam;float d=length(rel);s*=1.-smoothstep(${(range * .8).toFixed(1)},${range.toFixed(1)},d);
 float dep=max(-p.y,0.);k=mix(k,.5+.5*sin(uTime*9.+id),fear*.7);
 if(color.g<.5){float r=length(p.xz);p.xz*=1.-.26*k*smoothstep(.25,1.,r);p.y+=.20*k*(1.-r*.6);}
 else{float ln=dep*dep*.035;p.xz*=1.-.26*k*exp(-dep*1.2);p.xz+=vec2(sin(uTime*1.7*per-dep*1.9+id+color.b*6.),cos(uTime*1.4*per-dep*1.6+id*2.+color.b*4.))*(.05+.09*dep)*smoothstep(0.,.6,dep);p.xz-=v.xz*ln*.10;p.y+=.12*k*sin(dep*2.-ph);}
 p.xz+=v.xz*.022*p.y*step(0.,p.y+2.);float cr=cos(id),sr=sin(id);p=vec3(p.x*cr-p.z*sr,p.y,p.x*sr+p.z*cr);vO=position;vN=vec3(normal.x*cr-normal.z*sr,normal.y,normal.x*sr+normal.z*cr);
 vec3 w=vec3(rel.x,C.y-d*d/(2.*PR),rel.y)+p*s;vV=w-vec3(0.,uCamY,0.);vL=length(vV);vC=iC.rgb;vK=color.g;vF=fear+k*.25;gl_Position=s<=0.?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);}`;
export const BELL_FS = `precision highp float;varying vec3 vN,vC,vV,vO;varying float vL,vK,vF;
` + SKY + `
void main(){vec3 N=normalize(vN),vd=vV/vL;float nv=abs(dot(N,vd)),rim=pow(1.-nv,2.2);float th=atan(vO.z,vO.x),r=length(vO.xz);vec3 c;float a;
 if(vK<.5){float rib=pow(.5+.5*cos(th*16.),6.)*smoothstep(.15,.9,r);float spot=smoothstep(.74,.86,texture2D(uDet,vec2(th*.6,r*1.3)).b)*(1.-r*.5);float edge=smoothstep(.86,1.,r);c=vC*(.30+.55*uDay)*(.55+.45*N.y)+vC*rim*(1.2+vF)+vC*rib*.55+mix(vC,vec3(1.),.6)*(spot*.8+edge*(.5+vF*1.6));a=.24+.55*rim+.22*rib+.35*spot+.35*edge;}
 else if(vK<.8){float pul=pow(.5+.5*sin(vO.y*3.+uTime*4.),4.);c=mix(vC,vec3(1.),.35)*(.45+.4*uDay+pul*(.5+vF));a=.55*smoothstep(-5.6,-1.,vO.y)+.12;}
 else{c=mix(vC,vec3(1.,.9,.75),.45)*(.8+vF*1.4+.3*uDay);a=.75;}
 c+=vC*pow(max(dot(vd,uSun),0.),3.)*uDay*.9;c=mix(c,fogCol(vd,uCamY),haze(uCamY,uCamY+vV.y,vL));gl_FragColor=vec4(tm(c),clamp(a,0.,.95));}`;
export function bellGeo(three, kitGeo, mat4, LOW) {
  const P = [], seg = LOW ? 16 : 24, dome = []; for (let i = 0; i <= 7; i++) { const a = i / 7 * 1.72; dome.push(new three.Vector2(Math.max(.001, Math.sin(a) * (i === 7 ? .97 : 1)), Math.cos(a) * .74)); } P.push({g: new three.LatheGeometry(dome, seg), c: [1, 0, 1]});
  P.push({g: new three.TorusKnotGeometry(.24, .085, 26, 4, 2, 3), m: mat4(three, 0, .28, 0, 1.57, 0, 0), c: [1, 1, 1]});
  const strip = (w, l, n, fr) => { const g = new three.PlaneGeometry(w, l, 1, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = .5 - p.getY(i) / l; p.setXYZ(i, p.getX(i) * (1 - t * .8), -t * l, fr * Math.sin(t * 14) * (p.getX(i) > 0 ? 1 : -1) * (1 - t)); } return g; };
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + .4; P.push({g: strip(.34, 3.3, 9, .10), m: mat4(three, Math.cos(a) * .2, .12, Math.sin(a) * .2, 0, -a, 0), c: [1, .6, i / 4]}); }
  const nt = LOW ? 9 : 14; for (let i = 0; i < nt; i++) { const a = i / nt * 6.283; P.push({g: strip(.05, 4 + (i % 3) * .8, 7, 0), m: mat4(three, Math.cos(a) * .92, -.08, Math.sin(a) * .92, 0, -a + 1.57, 0), c: [1, .7, i / nt]}); }
  return kitGeo(three, P);
}

// ---------- Steered animals ----------
const SKIN = [[[.30, .19, .10], [.78, .62, .38]], [[.16, .08, .24], [.80, .38, .40]], [[.05, .10, .13], [.70, .86, .84]]], RAY = [[[.05, .14, .24], [.70, .82, .86]], [[.22, .05, .13], [.95, .62, .42]], [[.04, .05, .10], [.55, 1, .90]]];
const FS = `precision highp float;varying vec3 vN,vV,vO,vC;varying float vG;uniform vec3 uA,uB;
` + SKY + `
void main(){float L=length(vV);vec3 vd=vV/L,N=normalize(vN);if(dot(N,vd)>0.)N=-N;vec3 w=abs(N);vec2 u=w.y>.6?vO.xz:w.x>w.z?vO.zy:vO.xy;vec4 a=texture2D(uDet,u/2.4),b=texture2D(uDet,u/9.+.2);
 vec3 al=mix(uB,uA,clamp(vC.r+(b.a-.5)*.9,0.,1.));al=mix(al,uA*.45,smoothstep(.60,.72,b.a+(a.b-.5)*.25)*vC.r*.8);al*=.72+.56*a.b;al=mix(al,vec3(.05,.04,.04),vC.g);float gl=vC.b;
 vec3 c=al*light(N,1.)+al*mix(u_hor,vec3(1.,.8,.58),.7)*uDay*(.34-.2*N.y)+mix(vec3(.25,.95,1.),uB,.2)*gl*(mix(1.6,.45,uDay)+vG*1.2)*(.7+.3*sin(uTime*2.+vO.z));c+=al*pow(1.-max(dot(-vd,N),0.),3.)*u_hor*uDay*.7;
 c=mix(c,fogCol(vd,uCamY),haze(uCamY,uCamY+vV.y,L));gl_FragColor=vec4(tm(c),1.);}`;
// aP: x part (0 body, 1 thigh, 2 shin, 3 neck, 4 tail), y phase, zw hinge (y, z)
const HERD_POSE = `vec3 rx(vec3 p,vec2 h,float a){float c=cos(a),s=sin(a);p.yz-=h;p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);p.yz+=h;return p;}
vec3 pose(vec3 p){float g=iB.y,am=iB.z;if(aP.x>.5&&aP.x<2.5){float q=g+aP.y;float th=sin(q)*.55*am,kn=max(0.,cos(q))*1.05*am;if(aP.x>1.5)p=rx(p,vec2(1.75,aP.w+.12),kn);p=rx(p,vec2(aP.z,aP.w),th);}
 else if(aP.x<3.5&&aP.x>2.5){float t=smoothstep(-1.6,-3.6,p.z);float dn=iB.w;p=rx(p,vec2(aP.z,aP.w),-dn*1.28+sin(g*2.)*.05*am+sin(uTime*.9+iA.w*9.)*.05);p.x+=sin(uTime*.6+iA.w*20.)*.35*t*(1.-am);}
 else if(aP.x>3.5){float t=max(0.,p.z-1.7);p.x+=sin(uTime*2.2+iA.w*13.-t)*.22*t;p.y+=sin(g*2.)*.08*am*t;}p.y+=abs(sin(g))*.22*am;return p;}`;
const RAY_POSE = `vec3 pose(vec3 p){float x=abs(p.x);float f=sin(iB.y-x*.22-p.z*.06);p.y+=f*x*x*.021*iB.z;p.x*=1.-.05*f*f*iB.z;if(aP.x>.5){float t=max(0.,p.z-5.);p.x+=sin(uTime*1.6-t*.35+iA.w)*t*.10;p.y+=sin(uTime*1.1-t*.3+iA.w)*t*.07;}float c=cos(iB.w),s=sin(iB.w);p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);return p;}`;
const vs = (pose, shade) => `precision highp float;attribute vec3 color;attribute vec4 aP,iA,iB;varying vec3 vN,vV,vO,vC;varying float vG;uniform float uFear;
` + SKY + pose + `
void main(){float s=.82+fract(iA.w*7.3)*.42;vec3 q=pose(position),q2=pose(position+normal*.02);vec3 n=normalize(q2-q);float c=cos(iB.x),sn=sin(iB.x);
 #define TURN(v) vec3(v.x*c+v.z*sn,v.y,-v.x*sn+v.z*c)
 vec3 p=TURN(q)*s;vN=TURN(n);vO=position;vC=color;vG=uFear;vec3 w=iA.xyz+p;float d=length(w.xz);
 ${shade ? 'float sy=max(uSun.y,.12);w.xz-=uSun.xz/sy*max(p.y,0.);w.y=iA.y+.18+d*.004;vG=smoothstep(.02,.16,uSun.y)*uDay*(1.-smoothstep(400.,900.,d));' : ''}
 w.y-=d*d/(2.*PR);vV=w-vec3(0.,uCamY,0.);gl_Position=iA.w<0.?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);}`;
class Pack {
  constructor(scene, geo, n, pose, shade) {
    this.n = n; this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iA', this.A); geo.setAttribute('iB', this.B); geo.instanceCount = n;
    this.u = {...U, uA: {value: [0, 0, 0]}, uB: {value: [0, 0, 0]}, uFear: {value: 0}};
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({uniforms: this.u, vertexShader: vs(pose), fragmentShader: FS, side: THREE.DoubleSide})); this.mesh.frustumCulled = false; this.mesh.renderOrder = 16; scene.add(this.mesh); this.sh = null;
    if (shade) { this.sh = new THREE.Mesh(geo, new THREE.ShaderMaterial({uniforms: this.u, vertexShader: vs(pose, 1), fragmentShader: 'precision mediump float;varying float vG;void main(){if(vG<.01)discard;gl_FragColor=vec4(.015,.025,.06,.52*vG);}', transparent: true, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp})); this.sh.frustumCulled = false; this.sh.renderOrder = 13; scene.add(this.sh); }
    // Position, heading, gait phase, speed, head, timer, target
    this.x = new Float64Array(n); this.z = new Float64Array(n); this.y = new Float32Array(n); this.h = new Float32Array(n); this.g = new Float32Array(n); this.v = new Float32Array(n); this.d = new Float32Array(n); this.t = new Float32Array(n); this.tx = new Float64Array(n); this.tz = new Float64Array(n); this.b = new Float32Array(n);
    this.cx = 1e12; this.cz = 1e12; this.try = 0; this.on = false;
  }
  show(v) { this.mesh.visible = v; if (this.sh) this.sh.visible = v; }
}
let herd, rays, seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, smp = {};
export function create(three, u, scene, LOW) {
  THREE = three; U = u; const P = [], leg = (x, z, ph) => { P.push({g: body([[0, 0, 0, .34, .40], [0, 0, .75, .30, .34], [0, 0, 1.75, .17, .19]].map(r => r), 7), m: M(x, 3.55, z, Math.PI / 2), c: [.85, 0, 0], a: [1, ph, 3.4, z]}, {g: body([[0, 0, 0, .18, .19], [0, 0, .9, .12, .13], [0, 0, 1.6, .13, .15], [0, 0, 1.76, .24, .26]], 7), m: M(x, 1.82, z + .05, Math.PI / 2), c: [1, .35, 0], a: [2, ph, 3.4, z]}); };
  // Grazer: high shoulders, a long neck with a crest of light, thin legs. Faces -z, about 7 m tall.
  P.push({g: body([[0, 3.9, -2.1, .25, .3], [0, 4.05, -1.7, .75, .85], [0, 4.0, -.7, 1.05, 1.15], [0, 3.8, .6, 1.0, 1.05], [0, 3.7, 1.5, .72, .8], [0, 3.75, 2.05, .2, .25]], 14), c: [.75, 0, 0]});
  P.push({g: body([[0, 3.35, -1.5, .5, .2], [0, 2.95, -.5, .75, .2], [0, 2.95, .7, .7, .2], [0, 3.2, 1.5, .4, .15]], 10), c: [0, 0, 0]});
  for (const [x, z, p] of [[.55, -1.45, 0], [-.55, -1.45, 3.14], [.5, 1.25, 1.9], [-.5, 1.25, 5.04]]) leg(x, z, p);
  const nk = {a: [3, 0, 4.2, -1.6]}; P.push({g: body([[0, 0, 0, .55, .62], [0, .15, .9, .36, .42], [0, .1, 1.9, .27, .3], [0, 0, 2.9, .22, .25]], 10), m: M(0, 4.25, -1.6, Math.PI + .95, 0, 0), c: [.7, 0, 0], ...nk});
  P.push({g: body([[0, 0, .35, .10, .12], [0, .03, .1, .30, .32], [0, 0, -.4, .30, .30], [0, -.09, -1.0, .19, .17], [0, -.12, -1.25, .15, .12]], 10), m: M(0, 6.6, -3.35, -.2), c: [.85, 0, 0], ...nk});
  for (const s of [1, -1]) { P.push({g: new THREE.SphereGeometry(.09, 6, 5), m: M(s * .29, 6.68, -3.5), c: [0, 1, 0], ...nk}, {g: new THREE.ConeGeometry(.09, 1.3, 5), m: M(s * .24, 7.2, -2.95, .75, 0, -s * .35), c: [0, .2, .5], ...nk}, {g: new THREE.ConeGeometry(.12, .5, 5), m: M(s * .38, 6.75, -3.1, .2, 0, -s * 1.2), c: [.6, 0, 0], ...nk}); }
  for (let i = 0; i < 7; i++) P.push({g: new THREE.ConeGeometry(.2 + (i % 2) * .05, .75 - Math.abs(i - 2) * .06, 4), m: M(0, 5.15 - Math.abs(i - 1) * .06 - i * .05, -1.1 + i * .45, .35, 0, 0, .35, 1, 1), c: [0, 0, 1]});
  P.push({g: body([[0, 3.8, 1.8, .2, .22], [0, 3.5, 2.7, .11, .12], [0, 3.0, 3.5, .06, .07], [0, 2.8, 3.8, .2, .2], [0, 2.6, 4.2, .02, .02]], 6), c: [.9, 0, 0], a: [4, 0, 0, 0]});
  herd = new Pack(scene, kit(P), LOW ? 6 : 11, HERD_POSE, true);
  // Sky ray: broad wings that ripple, a whip tail, lights along the edge. Faces -z, 26 m across.
  const R = [], W = 22, H = 10, pos = [], col = [], ix = [], edge = x => { const a = Math.abs(x) / 13; return [-5.5 * Math.pow(1 - a, .62) + a * 3.4, 5.2 * (1 - a) + a * 4.6]; };
  for (const s of [1, -1]) for (let i = 0; i <= W; i++) { const x = (i / W * 2 - 1) * 13, a = Math.abs(x) / 13, [f, r] = edge(x); for (let j = 0; j <= H; j++) { const t = j / H; pos.push(x, s * (1.55 * Math.pow(1 - a, 1.7) + .10) * Math.sin(Math.min(1, t * 1.25 + .02) * Math.PI) * (s > 0 ? 1 : .6), f + (r - f) * t); col.push(s > 0 ? 1 : 0, 0, s > 0 && t > .02 && t < .12 ? .9 : s < 0 && (i % 3 === 1) && j === 4 ? 1 : 0); } }
  const off = (W + 1) * (H + 1); for (let q = 0; q < 2; q++) for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { const a = q * off + i * (H + 1) + j, b = a + H + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(ix); wg.computeVertexNormals(); const vc = new Float32Array(ix.length * 3); ix.forEach((v, i) => { vc[i * 3] = col[v * 3]; vc[i * 3 + 1] = col[v * 3 + 1]; vc[i * 3 + 2] = col[v * 3 + 2]; });
  R.push({g: wg, c: [1, 0, 0]}, {g: body([[0, .1, 4.4, .5, .35], [0, 0, 9, .2, .18], [0, 0, 16, .08, .08], [0, 0, 24, .02, .02]], 6), c: [1, 0, .15], a: [1, 0, 0, 0]}); for (const s of [1, -1]) R.push({g: body([[s * 1.5, -.1, -4.6, .5, .25], [s * 1.75, -.35, -6, .34, .18], [s * 1.55, -.6, -7.2, .08, .08]], 6), c: [1, 0, .2]}, {g: new THREE.SphereGeometry(.24, 8, 6), m: M(s * 2.3, .3, -3.6), c: [0, 1, 0]});
  const rg = kit(R); rg.attributes.color.array.set(vc, 0); rays = new Pack(scene, rg, LOW ? 3 : 5, RAY_POSE, false);
}
export function setPlanet(i) { if (!herd) return; for (let k = 0; k < 3; k++) { herd.u.uA.value[k] = SKIN[i][0][k]; herd.u.uB.value[k] = SKIN[i][1][k]; rays.u.uA.value[k] = RAY[i][0][k]; rays.u.uB.value[k] = RAY[i][1][k]; } herd.on = rays.on = false; herd.try = rays.try = 0; }
const turn = (h, to, k) => { let d = (to - h) % 6.28318; if (d > 3.14159) d -= 6.28318; else if (d < -3.14159) d += 6.28318; return h + Math.max(-k, Math.min(k, d)); };
const good = (x, z) => { const s = T.sample(x, z, smp); return s.h > 8 && s.lava < .02 && s.lake < .1 && Math.abs(T.height(x + 12, z) - s.h) < 5 && Math.abs(T.height(x, z + 12) - s.h) < 5; };
// S: the ship {x, y, z, yaw, speed, landed}. cx, cz, cy: the camera. solid(x, z): true where an animal may not stand.
export function update(S, cx, cz, agl, dt, solid) {
  const H = herd, n = H.n;
  if (H.on && Math.hypot(H.cx - cx, H.cz - cz) > 2300) H.on = false;
  if (!H.on && agl < 2200 && (H.try -= dt) < 0) { const a = S.yaw + (rnd() - .5) * 1.5, r = 420 + rnd() * 800, x = cx - Math.sin(a) * r, z = cz - Math.cos(a) * r; H.try = .15; if (good(x, z) && !solid(x, z)) { H.on = true; H.cx = x; H.cz = z; for (let i = 0; i < n; i++) { const q = i * 2.4, k = 9 + Math.sqrt(i) * 13; H.x[i] = H.tx[i] = x + Math.cos(q) * k; H.z[i] = H.tz[i] = z + Math.sin(q) * k; H.y[i] = T.ground(H.x[i], H.z[i]); H.h[i] = rnd() * 6.28; H.t[i] = rnd() * 8; H.v[i] = 0; H.d[i] = 1; } } }
  H.show(H.on && agl < 2200); let scared = 0;
  if (H.mesh.visible) {
    const A = H.A.array, B = H.B.array;
    for (let i = 0; i < n; i++) {
      const ax = H.x[i] - S.x, az = H.z[i] - S.z, sd = Math.hypot(ax, az, (S.y - H.y[i]) * 1.3), flee = !S.landed && sd < 210; let want = 0, max = 0;
      if (flee) { scared = Math.max(scared, 1 - sd / 210); H.tx[i] = H.x[i] + ax / (sd + 1) * 150 + Math.sin(i * 4.1) * 40; H.tz[i] = H.z[i] + az / (sd + 1) * 150 + Math.cos(i * 4.1) * 40; H.t[i] = 2.5 + rnd() * 2; }
      const dx = H.tx[i] - H.x[i], dz = H.tz[i] - H.z[i], d = Math.hypot(dx, dz); H.t[i] -= dt;
      if (d > 4) { want = Math.atan2(-dx, -dz); H.h[i] = turn(H.h[i], want, dt * (flee ? 2.6 : 1.1)); max = flee || d > 60 ? 15 : 2.6; }
      else if (H.t[i] < 0) { H.t[i] = 5 + rnd() * 11; if (i === 0) { const a = rnd() * 6.28, qx = H.cx + Math.cos(a) * 45, qz = H.cz + Math.sin(a) * 45; if (good(qx, qz) && !solid(qx, qz)) { H.cx = qx; H.cz = qz; } } const a = rnd() * 6.28, k = 12 + Math.sqrt(rnd()) * 42; H.tx[i] = H.cx + Math.cos(a) * k; H.tz[i] = H.cz + Math.sin(a) * k; }
      H.v[i] += (max - H.v[i]) * Math.min(1, dt * 1.6); const st = H.v[i] * dt, nx = H.x[i] - Math.sin(H.h[i]) * st, nz = H.z[i] - Math.cos(H.h[i]) * st;
      if (solid(nx, nz) || T.height(nx, nz) < 3) { H.tx[i] = H.x[i] + Math.sin(H.h[i]) * 30; H.tz[i] = H.z[i] + Math.cos(H.h[i]) * 30; H.v[i] = 0; } else { H.x[i] = nx; H.z[i] = nz; }
      H.y[i] = T.ground(H.x[i], H.z[i]); H.g[i] = (H.g[i] + dt * (H.v[i] > .2 ? 1.3 + H.v[i] * .72 : 0)) % 6.28318; const eat = H.v[i] < .3 && !flee && (H.t[i] % 7) > 2.2 ? 1 : 0; H.d[i] += (eat - H.d[i]) * Math.min(1, dt * 1.5);
      const j = i * 4; A[j] = H.x[i] - cx; A[j + 1] = H.y[i]; A[j + 2] = H.z[i] - cz; A[j + 3] = .06 + i * .131; B[j] = H.h[i]; B[j + 1] = H.g[i]; B[j + 2] = Math.min(1, H.v[i] * .22 + (H.v[i] > .3 ? .25 : 0)); B[j + 3] = H.d[i];
    }
    H.u.uFear.value += (scared - H.u.uFear.value) * Math.min(1, dt * 4); H.A.needsUpdate = H.B.needsUpdate = true;
    if (scared > 0) { let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += H.x[i]; mz += H.z[i]; } H.cx = mx / n; H.cz = mz / n; }
  }
  // Rays circle on their own, swing over to fly beside a calm ship and scatter from a fast one.
  const Q = rays, m = Q.n; if (Q.on && Math.hypot(Q.x[0] - cx, Q.z[0] - cz) > 3200) Q.on = false;
  if (!Q.on && agl < 3500) { Q.on = true; const a = S.yaw + (rnd() - .5) * 1.2, r = 700 + rnd() * 700; for (let i = 0; i < m; i++) { Q.x[i] = cx - Math.sin(a) * r + (i % 3 - 1) * 34; Q.z[i] = cz - Math.cos(a) * r + i * 26; Q.y[i] = T.ground(Q.x[i], Q.z[i]) + 130 + rnd() * 60; Q.h[i] = a + 1.6; Q.v[i] = 30; Q.t[i] = rnd() * 6; } }
  Q.show(Q.on && agl < 3500); if (!Q.mesh.visible) return;
  const A = Q.A.array, B = Q.B.array, dS = Math.hypot(Q.x[0] - S.x, Q.z[0] - S.z), near = !S.landed && dS < 1000 && S.speed < 420, fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw); let fear = 0;
  for (let i = 0; i < m; i++) {
    const side = i % 2 ? 1 : -1, row = (i + 1) >> 1; let gx, gz, gy, sp;
    if (near) { gx = S.x + fx * (135 - row * 18) - fz * side * (21 + row * 17); gz = S.z + fz * (135 - row * 18) + fx * side * (21 + row * 17); gy = S.y + 13 + side * 6; sp = Math.min(400, S.speed + Math.max(-25, Math.min(70, (gx - Q.x[i]) * fx + (gz - Q.z[i]) * fz))); }
    else if (i === 0) { Q.t[0] += dt; const a = Q.t[0] * .05; gx = Q.x[0] - Math.sin(Q.h[0] + Math.sin(a * 1.7) * .5) * 200; gz = Q.z[0] - Math.cos(Q.h[0] + Math.sin(a * 1.7) * .5) * 200; gy = T.ground(Q.x[0], Q.z[0]) + 150 + Math.sin(a * 3) * 60; sp = 30; }
    else { const s = Math.sin(Q.h[0]), c = Math.cos(Q.h[0]); gx = Q.x[0] + s * row * 30 + c * side * row * 30; gz = Q.z[0] + c * row * 30 - s * side * row * 30; gy = Q.y[0] + side * 7; sp = 30 + Math.min(40, Math.hypot(gx - Q.x[i], gz - Q.z[i]) * .25); }
    const ax = Q.x[i] - S.x, ay = Q.y[i] - S.y, az = Q.z[i] - S.z, d = Math.hypot(ax, ay, az); if (d < 34 && !S.landed) { gx = Q.x[i] + ax * 6; gz = Q.z[i] + az * 6; gy = Q.y[i] + (ay > 0 ? 60 : -40); fear = 1; }
    const h0 = Q.h[i]; Q.h[i] = turn(h0, Math.atan2(-(gx - Q.x[i]), -(gz - Q.z[i])), dt * (near ? 1.5 : .5)); Q.v[i] += (sp - Q.v[i]) * Math.min(1, dt * .9); Q.x[i] -= Math.sin(Q.h[i]) * Q.v[i] * dt; Q.z[i] -= Math.cos(Q.h[i]) * Q.v[i] * dt; const low = T.ground(Q.x[i], Q.z[i]) + 24; Q.y[i] = Math.max(low, Q.y[i] + Math.max(-45, Math.min(45, (gy - Q.y[i]) * .8)) * dt);
    const w = dt > 0 ? (Q.h[i] - h0) / dt : 0; Q.b[i] += (Math.max(-.8, Math.min(.8, w * 1.1)) - Q.b[i]) * Math.min(1, dt * 2); Q.g[i] = (Q.g[i] + dt * (1.5 + Math.min(3, Q.v[i] * .012))) % 6.28318;
    const j = i * 4; A[j] = Q.x[i] - cx; A[j + 1] = Q.y[i]; A[j + 2] = Q.z[i] - cz; A[j + 3] = .1 + i * .137; B[j] = Q.h[i]; B[j + 1] = Q.g[i]; B[j + 2] = 1; B[j + 3] = Q.b[i];
  }
  Q.u.uFear.value += (fear - Q.u.uFear.value) * Math.min(1, dt * 3); Q.A.needsUpdate = Q.B.needsUpdate = true;
}
export const animals = () => ({herd, rays});
