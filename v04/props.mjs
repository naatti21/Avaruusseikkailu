// Bases and deposits, built from code: a small modelling kit, one shader for paint, steel, concrete, glass, rock and
// crystal, baked contact shading and shadows laid on the ground. Models are cached, so a second mine costs nothing.
import * as L from './life.mjs';
import {SKY} from './sky.mjs';

export const W = [.70, .72, .74], G = [.33, .36, .39], D = [.07, .08, .095], O = [.82, .25, .04], TE = [.04, .21, .29], YE = [.80, .52, .05], CN = [.40, .38, .35], ST = [.46, .48, .51];
export const KC = {metalli: [1, .36, .10], vesi: [.10, .52, 1], kide: [.50, .20, 1], energia: [1, .70, .10]};
const PAINT = 0, STEEL = 1, CONC = 2, GLOW = 3, HAZ = 4, GLASS = 5, ROCK = 6, CRY = 7, POOL = 8, LEAF = 9;
let THREE, U; const mats = {}, cache = new Map();

const VS = `attribute vec3 color;attribute vec4 aM;varying vec3 vO,vP,vN,vV,vC;varying vec4 vM;uniform float uCamY;
void main(){vO=position;vP=normal;vC=color;vM=aM;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vV=w.xyz-vec3(0.,uCamY,0.);gl_Position=projectionMatrix*viewMatrix*w;}`;
const FS = `precision highp float;varying vec3 vO,vP,vN,vV,vC;varying vec4 vM;uniform vec3 uK;uniform float uLamp;
` + SKY + `
void main(){
 float L=length(vV);vec3 vd=vV/L;vec3 N=normalize(vN);if(dot(N,vd)>0.)N=-N;vec3 w=abs(normalize(vP));vec2 u=w.y>.6?vO.xz:w.x>w.z?vO.zy:vO.xy;
 vec4 a=texture2D(uDet,u/3.1),b=texture2D(uDet,u.yx/14.+.37);float k=floor(vM.x+.5),ao=vM.y,ed=vM.z;vec3 al=vC,em=vec3(0.);float gl=.3,met=0.,nr=smoothstep(520.,60.,L);
 if(k<.5||k==4.){
  if(k==4.){al=mix(vec3(.03),vec3(.85,.52,.03),step(.5,fract((u.x+u.y)/1.5)));}
  vec2 g=u/vec2(2.7,1.9);g.x+=fract(sin(floor(g.y)*41.3)*7.7)*.6;vec2 id=floor(g),e=abs(fract(g)-.5);vec2 aw=fwidth(g);float sm=max(smoothstep(.5-.018-aw.x,.5-.004,e.x),smoothstep(.5-.026-aw.y,.5-.006,e.y))*smoothstep(.35,.06,max(aw.x,aw.y));
  float tn=fract(sin(dot(id,vec2(12.98,78.2)))*437.5);al*=.93+.11*tn;al*=1.-.42*sm;float rv=length((e-vec2(.445,.42))*vec2(2.7,1.9));al*=1.+.5*(smoothstep(.09,.05,rv)-1.3*smoothstep(.13,.09,rv)*step(.09,rv))*nr;
  float run=texture2D(uDet,vec2(u.x/2.6,vO.y/40.)).a;if(w.y<.6)al*=1.-.24*smoothstep(.55,.9,run);
  float dirt=smoothstep(6.,.0,vO.y+(b.a-.5)*7.);al=mix(al,vec3(.25,.19,.13),dirt*.55*step(w.y,.6)+.18*clamp((b.b-.5)*2.+.2,0.,1.));
  al=mix(al,vec3(.62,.60,.57),ed*(.35+.6*clamp((a.b-.3)*2.,0.,1.)));gl=.55-.3*dirt+tn*.15;
 }else if(k==1.){al*=.72+.55*a.a;al=mix(al,vec3(.24,.10,.04),smoothstep(.62,.9,b.b)*.7*(1.-vO.y/140.));al=mix(al,vec3(.7),ed*.5);met=.8;gl=.75;if(vC.r>.9){al=vC*vec3(.95,.66,.50)*(.55+.9*smoothstep(.3,.8,b.g));N=normalize(N+(vec3(a.g,b.a,a.b)-.5)*.55);met=1.;gl=1.5;ao=max(ao,.45);}}
 else if(k==2.){al*=.62+.45*a.b+.35*b.a;al*=1.-.35*smoothstep(.40,.2,b.g);gl=.06;}
 else if(k==3.){em=vC*mix(2.6,1.05,uDay);al=vec3(0.);gl=0.;}
 else if(k==5.){al=vec3(.012,.02,.026);gl=1.7;vec2 q=floor(u/vec2(1.7,9.));em=vec3(1.,.70,.36)*(1.-uDay)*(.55+.45*fract(sin(q.x*17.3)*91.))*1.25+vec3(.05,.035,.02);}
 else if(k==6.){vec4 r3=texture2D(uDet,vec2(vO.y*1.3+b.a*8.,u.x*.15)/19.);al*=clamp(1.+(a.g-.5)*1.3+(b.g-.5)*1.1+(r3.a-.5)*.9,.25,2.1);
  vec4 q=texture2D(uDet,u/8.3+(b.xw-.5)*.12);float vein=smoothstep(.40,.24,q.g)*smoothstep(.40,.60,b.a+ed);al=mix(al,uK*.55+.05,vein*.9);em=uK*vein*mix(.75,.10,uDay);met=vein*.7;gl=.12+vein*.9;N=normalize(N+(vec3(a.g,a.b,b.g)-.5)*.8*nr);}
 else if(k==7.){vec3 rf=refract(vd,N,.72);float ax=w.x>w.z?vO.z:vO.x;vec2 q=vec2(ax+rf.x*3.+rf.z*3.,vO.y*.16+rf.y*1.2);vec4 i1=texture2D(uDet,q/15.),i2=texture2D(uDet,q/6.+.4);float fc=.5+.5*sin(dot(normalize(vP),vec3(7.1,3.3,9.7))*2.3);float nv=abs(dot(N,vd));float in1=smoothstep(.25,.95,i1.a)*.75+smoothstep(.55,.95,i2.a)*.45+fc*.55-.15;
  al=vC;float th=.35+.65*nv;vec3 body=mix(uK*vC,vC,.35);em=body*(in1*.75+.16)*mix(.55,.75,uDay)*(.35+uDay*.65)+body*pow(1.-nv,2.5)*(.5+.5*uDay)+uK*mix(1.35,.25,uDay)*exp(-max(vO.y,0.)/(4.+ed*10.))*.8;
  em+=body*pow(max(dot(vd,uSun),0.),3.)*1.4*uDay*th;al=body*.35;gl=1.5;float sp=texture2D(uDet,u/1.3+vd.xz*.9).b;em+=vec3(1.)*smoothstep(.86,.97,sp)*(.25+uDay)*nr*.8;}
 else if(k==8.){vec2 f=vO.xz/9.;vec4 p1=texture2D(uDet,f+uTime*.013),p2=texture2D(uDet,f.yx*1.7-uTime*.017);N=normalize(vec3((p1.a-.5)*.35+(p2.a-.5)*.3,1.,(p1.b-.5)*.2+(p2.r-.5)*.2));float r=ed;al=uK*mix(.10,.42,r);em=uK*mix(1.1,.22,uDay)*(.25+.6*r*r+.4*smoothstep(.55,.8,p1.a+p2.a-.4));gl=2.;}
 else{al*=.45+1.1*a.r;N=normalize(N+(vec3(a.r,a.b,b.r)-.5)*1.3);em=al*.35*(1.-uDay)+al*pow(max(dot(vd,uSun),0.),2.)*uDay;gl=.05;}
 float nv=max(dot(-vd,N),0.);vec3 c=al*(1.-met*.7)*light(N,1.)*mix(ao,1.,.22)+al*mix(u_hor,vec3(1.,.80,.58),.72)*uDay*(.42-.24*N.y)*ao;
 vec3 R=reflect(vd,N);vec3 sk=R.y>-.05?fogCol(normalize(vec3(R.x,max(R.y,.02),R.z)),uCamY):mix(u_gr0*.25,u_hor*.2,.4)*(.1+.9*uDay);float fr=.045+.95*pow(1.-nv,5.);
 c+=sk*mix(vec3(fr),al*1.25+fr*.4,met)*gl*ao;c+=vec3(1.,.92,.78)*pow(max(dot(R,uSun),0.),mix(18.,90.,min(gl,1.)))*gl*1.3*uDay*ao*smoothstep(0.,.08,uSun.y)*mix(vec3(.35),al*2.,met);
 c+=al*vec3(1.,.68,.38)*(1.-uDay)*uLamp*1.5*exp(-dot(vO.xz,vO.xz)/1500.)*exp(-max(vO.y,0.)/38.)*(.55+.45*N.y)*ao;c+=em;
 c=mix(c,fogCol(vd,uCamY),haze(uCamY,uCamY+vV.y,L));gl_FragColor=vec4(tm(c),1.);}`;
// The model pressed flat along the sun onto the sloping ground. The stencil keeps overlaps from doubling.
const SHV = `uniform vec3 uSun,uPl;uniform float uWorld;uniform vec2 uFade;varying float vF;uniform float uDay;
void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 o=uWorld>.5?vec3(0.):vec3(modelMatrix[3].x,modelMatrix[3].y,modelMatrix[3].z);float gy=o.y+uPl.x;vec2 sl=uPl.yz;float sy=max(uSun.y,.10);vec3 l=vec3(uSun.x,sy,uSun.z);
 float h=w.y-gy-dot(sl,w.xz-o.xz);float t=max(h,0.)/(l.y-dot(sl,l.xz)*.0);vec3 p=w.xyz-l*t;p.y=gy+dot(sl,p.xz-o.xz);float d=length(p.xz);p.y+=.12+d*.004;vF=smoothstep(.02,.16,uSun.y)*uDay*(1.-smoothstep(uFade.x*.6,uFade.x,d))*uFade.y;
 gl_Position=vF<=.01?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`;
export function shadowMat(pl, world) {
  return new THREE.ShaderMaterial({uniforms: {uSun: U.uSun, uDay: U.uDay, uPl: {value: pl}, uWorld: {value: world ? 1 : 0}, uFade: {value: new THREE.Vector2(world ? 400 : 3200, 1)}}, vertexShader: SHV, fragmentShader: 'precision mediump float;varying float vF;void main(){gl_FragColor=vec4(.015,.025,.06,.56*vF);}', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp});
}
export const stats = () => [...cache].map(([k, c]) => [k, c.geo.attributes.position.count / 3]);
export function init(three, u) {
  THREE = three; U = u; for (const k of [...Object.keys(KC), 'none']) mats[k] = new THREE.ShaderMaterial({uniforms: {...U, uK: {value: KC[k] || [1, .7, .4]}, uLamp: {value: 1}}, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, extensions: {derivatives: true}});
}

// ---------- Modelling kit ----------
const M = (...a) => L.mat4(THREE, ...a);
// Box with bevelled edges; the bevels are marked as edges, where the paint has worn off.
function bevel(w, h, d, b) {
  const x = w / 2, y = h / 2, z = d / 2, P = [], E = []; b = Math.min(b, x * .8, y * .8, z * .8);
  const v = (sx, sy, sz, f) => [sx * (x - (f === 0 ? 0 : b)), sy * (y - (f === 1 ? 0 : b)), sz * (z - (f === 2 ? 0 : b))], tri = (e, ...q) => { for (const p of q) { P.push(...p); E.push(e); } }, S = [1, -1];
  for (const s of S) { for (let f = 0; f < 3; f++) { const c = (p, q) => f === 0 ? v(s, p, q, 0) : f === 1 ? v(p, s, q, 1) : v(p, q, s, 2); tri(0, c(1, 1), c(-1, 1), c(-1, -1)); tri(0, c(1, 1), c(-1, -1), c(1, -1)); } }
  for (const p of S) for (const q of S) for (let f = 0; f < 3; f++) { const c = (r, face) => f === 0 ? v(r, p, q, face ? 1 : 2) : f === 1 ? v(p, r, q, face ? 0 : 2) : v(p, q, r, face ? 0 : 1); tri(1, c(1, 0), c(-1, 0), c(-1, 1)); tri(1, c(1, 0), c(-1, 1), c(1, 1)); }
  for (const p of S) for (const q of S) for (const r of S) tri(1, v(p, q, r, 0), v(p, q, r, 1), v(p, q, r, 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(E, 1)); g.computeVertexNormals();
  const N = g.attributes.normal, Q = g.attributes.position; for (let i = 0; i < N.count; i += 3) { if (N.getX(i) * (Q.getX(i) + Q.getX(i + 1)) + N.getY(i) * (Q.getY(i) + Q.getY(i + 1)) + N.getZ(i) * (Q.getZ(i) + Q.getZ(i + 1)) < 0) for (let k = i; k < i + 3; k++) N.setXYZ(k, -N.getX(k), -N.getY(k), -N.getZ(k)); } return g;
}
const DEEP = 14;                    // foundations reach below ground so slopes never show a gap
class Kit {
  constructor(o) { this.p = []; Object.assign(this, o); }
  add(g, c, k, m, flat) { this.p.push({g, c, k, m, flat}); return this; }
  box(w, h, d, c, x, y, z, ry = 0, k = PAINT, b = .14, rx = 0, rz = 0) { return this.add(bevel(w, h, d, b), c, k, M(x, y, z, rx, ry, rz)); }
  cyl(a, b, h, c, x, y, z, k = PAINT, n = 20, rx = 0, rz = 0, open = false) { return this.add(new THREE.CylinderGeometry(a, b, h, n, 1, open), c, k, M(x, y, z, rx, 0, rz), n < 9); }
  ring(r, t, c, x, y, z, k = STEEL, n = 28) { return this.add(new THREE.TorusGeometry(r, t, 6, n), c, k, M(x, y, z, Math.PI / 2)); }
  lit(w, h, d, x, y, z, c = [1, .78, .42], ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), c, GLOW, M(x, y, z, 0, ry)); }
  bulb(r, x, y, z, c = [1, .25, .12]) { return this.add(new THREE.SphereGeometry(r, 8, 6), c, GLOW, M(x, y, z)); }
  // A round bar between two points.
  bar(p, q, r, c = ST, k = STEEL, n = 6) { const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), l = d.length(); return this.add(new THREE.CylinderGeometry(r, r, l, n, 1, true), c, k, new THREE.Matrix4().compose(a.addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.multiplyScalar(1 / l)), new THREE.Vector3(1, 1, 1))); }
  pipe(pts, r, c = ST, k = STEEL) { const v = pts.map(p => new THREE.Vector3(...p)), cu = new THREE.CurvePath(); for (let i = 0; i < v.length - 1; i++) cu.add(new THREE.LineCurve3(v[i], v[i + 1])); const cr = new THREE.CatmullRomCurve3(v, false, 'catmullrom', .12); this.add(new THREE.TubeGeometry(cr, (v.length - 1) * 7, r, 8), c, k); for (const p of [pts[0], pts[pts.length - 1]]) this.add(new THREE.SphereGeometry(r * 1.5, 8, 6), D, STEEL, M(...p)); return this; }
  // Lattice tower: `n` corners, tapering from radius a to b between two heights.
  lattice(x, z, y0, y1, a, b, n, steps, r, c = O, c2 = ST, turn = 0) {
    const at = (i, t) => { const R = a + (b - a) * t, q = turn + i / n * Math.PI * 2; return [x + Math.cos(q) * R, y0 + (y1 - y0) * t, z + Math.sin(q) * R]; };
    for (let i = 0; i < n; i++) { this.bar(at(i, 0), at(i, 1), r, c, PAINT, 8); for (let s = 0; s < steps; s++) { const t = s / steps, u = (s + 1) / steps; this.bar(at(i, u), at(i + 1, u), r * .5, c2).bar(at(i, t), at(i + 1, u), r * .42, c2); if (steps < 9) this.bar(at(i + 1, t), at(i, u), r * .42, c2); } } return this;
  }
  rail(pts, h = 1.1, c = YE) { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], up = (p, y) => [p[0], p[1] + y, p[2]]; this.bar(up(a, h), up(b, h), .06, c, PAINT, 5).bar(up(a, h * .5), up(b, h * .5), .045, c, PAINT, 5); const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / 2.2)); for (let j = 0; j <= n; j++) { const t = j / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; this.bar(p, up(p, h), .055, c, PAINT, 5); } } return this; }
  ringRail(x, y, z, r, n = 14) { const p = []; for (let i = 0; i <= n; i++) p.push([x + Math.cos(i / n * 6.2832) * r, y, z + Math.sin(i / n * 6.2832) * r]); return this.rail(p); }
  ladder(x, z, y0, y1, ry = 0) { const c = Math.cos(ry) * .38, s = -Math.sin(ry) * .38; this.bar([x - c, y0, z - s], [x - c, y1, z - s], .06, YE, PAINT, 5).bar([x + c, y0, z + s], [x + c, y1, z + s], .06, YE, PAINT, 5); for (let y = y0 + .5; y < y1; y += .7) this.bar([x - c, y, z - s], [x + c, y, z + s], .04, ST, STEEL, 4); return this; }
  // Storage tank with a domed cap, bands, a railing and a ladder.
  tank(x, z, r, h, c, kc) { this.cyl(r + .5, r + .7, 1 + DEEP, CN, x, .5 - DEEP / 2, z, CONC, 24).cyl(r, r, h, c, x, 1 + h / 2, z, PAINT, 28).add(new THREE.SphereGeometry(r, 28, 7, 0, 6.2832, 0, 1.5708), c, PAINT, M(x, 1 + h, z, 0, 0, 0, 1, .38, 1)); for (const t of [.04, .5, .97]) this.ring(r + .04, .13, G, x, 1 + h * t, z); if (kc) this.add(new THREE.CylinderGeometry(r + .06, r + .06, .55, 28, 1, true), kc, GLOW, M(x, 1 + h * .74, z)); this.ringRail(x, 1 + h + .1, z, r * .93).ladder(x, z + r + .35, 0, h + 2).cyl(.35, .35, 1.1, ST, x, 1.4 + h + r * .36, z, STEEL, 10).cyl(.6, .6, .2, D, x, 2 + h + r * .36, z, STEEL, 10); return this; }
  // A flood lamp on a pole, with a soft cone added by the caller at night.
  lamp(x, z, h, a) { const c = Math.cos(a), s = Math.sin(a); this.cyl(.55, .7, 1 + 4, CN, x, -1.5, z, CONC, 10).bar([x, 0, z], [x, h, z], .16, G, PAINT, 8).bar([x, h, z], [x + c * 1.6, h + .5, z + s * 1.6], .1, G, PAINT).box(1.5, .35, .9, D, x + c * 1.9, h + .45, z + s * 1.9, -a).lit(1.2, .1, .65, x + c * 1.9, h + .23, z + s * 1.9, [1, .86, .6], -a); (this.lamps || (this.lamps = [])).push([x + c * 1.9, h + .2, z + s * 1.9]); return this; }
  // House with recessed windows, a door, a roof edge and machinery on top.
  house(x, z, w, h, d, c, ry = 0, roof = O) {
    const cs = Math.cos(ry), sn = Math.sin(ry), at = (a, b) => [x + a * cs + b * sn, z - a * sn + b * cs], put = (bw, bh, bd, col, a, y, b, k, bv) => { const p = at(a, b); return this.box(bw, bh, bd, col, p[0], y, p[1], ry, k, bv); };
    put(w + 1, 1.2 + DEEP, d + 1, CN, 0, .2 - DEEP / 2, 0, CONC); put(w, h, d, c, 0, .8 + h / 2, 0, PAINT, .3); put(w + .5, .6, d + .5, roof, 0, h + 1, 0, PAINT, .2); put(w - .8, .35, d - .8, D, 0, h + 1.35, 0, CONC);
    for (const s of [1, -1]) { put(w * .72, h * .26, .16, D, 0, .8 + h * .62, s * (d / 2 + .02), STEEL, .05); put(w * .68, h * .2, .2, D, 0, .8 + h * .62, s * (d / 2 + .04), GLASS, .03); for (let i = 1; i < 4; i++) put(.14, h * .24, .3, G, -w * .34 + i * w * .17, .8 + h * .62, s * (d / 2 + .05), PAINT, .03); put(.16, h * .22, d * .6, D, s * (w / 2 + .02), .8 + h * .62, 0, GLASS, .03); }
    put(1.7, 2.7, .3, D, w * .36, 2.1, d / 2 + .06, STEEL, .06); put(1.3, 2.3, .34, roof, w * .36, 2, d / 2 + .08, PAINT, .06); put(2.4, .2, 1.4, G, w * .36, 3.7, d / 2 + .7, STEEL, .05); put(2.2, .3, 1.6, G, w * .36, .75, d / 2 + .9, STEEL, .05);
    put(2.2, 1.4, 1.8, G, -w * .25, h + 2.1, -d * .15, PAINT); { const p = at(-w * .25, -d * .15); this.cyl(.7, .7, .3, D, p[0], h + 2.9, p[1], STEEL, 14); } put(1.2, .9, 2.4, ST, w * .15, h + 1.9, d * .1, STEEL); { const p = at(w * .38, -d * .3); this.bar([p[0], h + 1, p[1]], [p[0], h + 5.5, p[1]], .07).bulb(.22, p[0], h + 5.6, p[1]); } return this;
  }
  build(kind = 'none') { const o = new THREE.Group(), geo = merge(this.p); const m = new THREE.Mesh(geo, mats[kind] || mats.none); o.add(m); return {o, geo, lamps: this.lamps || []}; }
}
// Joins the parts and bakes how much open sky each corner sees, by marching through a coarse voxel copy of the model.
function merge(parts) {
  let n = 0; const gs = parts.map(p => { const g = p.g.index ? p.g.toNonIndexed() : p.g; if (p.m) g.applyMatrix4(p.m); if (p.flat) { g.deleteAttribute('normal'); g.computeVertexNormals(); } n += g.attributes.position.count; return g; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 4); let o = 0;
  gs.forEach((g, k) => { const c = g.attributes.position.count, p = parts[k], e = g.attributes.e, vc = g.attributes.color; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (let i = 0; i < c; i++) { const j = o + i; for (let q = 0; q < 3; q++) C[j * 3 + q] = p.c[q] * (vc ? vc.array[i * 3 + q] : 1); A[j * 4] = p.k; A[j * 4 + 1] = 1; A[j * 4 + 2] = e ? e.array[i] : 0; } o += c; });
  bake(P, N, A, n);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aM', new THREE.BufferAttribute(A, 4)); return g;
}
const DIR = []; for (let i = 0; i < 10; i++) { const y = 1 - (i + .5) / 10 * 1.15, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4; DIR.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
export function bake(P, N, A, n) {
  const lo = [1e9, 0, 1e9], hi = [-1e9, 0, -1e9]; for (let i = 0; i < n * 3; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < lo[k]) lo[k] = P[i + k]; if (P[i + k] > hi[k]) hi[k] = P[i + k]; } lo[1] = 0; hi[1] = Math.min(hi[1], 60);
  const s = Math.max(.9, (hi[0] - lo[0]) / 70, (hi[2] - lo[2]) / 70), X = Math.ceil((hi[0] - lo[0]) / s) + 2, Y = Math.ceil((hi[1] - lo[1]) / s) + 2, Z = Math.ceil((hi[2] - lo[2]) / s) + 2, V = new Uint8Array(X * Y * Z);
  const at = (x, y, z) => { const i = (x - lo[0]) / s | 0, j = (y - lo[1]) / s | 0, k = (z - lo[2]) / s | 0; return x < lo[0] || z < lo[2] || i >= X || j >= Y || k >= Z ? -1 : (j * Z + k) * X + i; };
  for (let t = 0; t < n * 3; t += 9) {
    const ax = P[t], ay = P[t + 1], az = P[t + 2], bx = P[t + 3] - ax, by = P[t + 4] - ay, bz = P[t + 5] - az, cx = P[t + 6] - ax, cy = P[t + 7] - ay, cz = P[t + 8] - az;
    const q = Math.min(60, Math.ceil(Math.sqrt(Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz)) / (s * .8))) || 1; for (let i = 0; i <= q; i++) for (let j = 0; j <= q - i; j++) { const u = i / q, v = j / q, y = ay + by * u + cy * v; if (y < 0) continue; const e = at(ax + bx * u + cx * v, y, az + bz * u + cz * v); if (e >= 0) V[e] = 1; }
  }
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; let open = 0, all = 0;
    for (const d of DIR) { const w = d[0] * nx + d[1] * ny + d[2] * nz; if (w < .12) continue; all += w; let hit = 0; for (let k = 0; k < 6; k++) { const r = s * (1.7 + k * 1.15), qy = y + d[1] * r; if (qy < 0) { hit = .6; break; } const e = at(x + d[0] * r, qy, z + d[2] * r); if (e < 0) break; if (V[e]) { hit = 1 - k / 7; break; } } open += w * (1 - hit); }
    A[i * 4 + 1] = y < 0 ? .3 : all ? .22 + .78 * open / all : .55;
  }
}
// Puts a model in a group with its shadow. `off`: how high the origin of a moving part is above the ground.
function solid(key, slope, make, kind, off = 0) {
  let c = cache.get(key); if (!c) { c = make().build(kind); cache.set(key, c); }
  const o = new THREE.Group(), m = new THREE.Mesh(c.geo, mats[kind] || mats.none), s = new THREE.Mesh(c.geo, shadowMat([-off, slope[0], slope[1]])); s.renderOrder = 13; m.renderOrder = 2; o.add(m, s); o.userData.lamps = c.lamps; return o;
}
// Soft particles: steam, sparks and floating dust. mode 0 smoke, 1 glowing.
function puffs(n, col, r, h, size, speed, glow) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), q = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = i * 2.4, k = Math.sqrt((i + .5) / n) * r; p[i * 3] = Math.cos(a) * k; p[i * 3 + 2] = Math.sin(a) * k; q[i * 3] = (i * .618) % 1; q[i * 3 + 1] = .6 + (i * .377 % 1) * .8; q[i * 3 + 2] = i * 1.7; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('q', new THREE.BufferAttribute(q, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({uniforms: {uTime: U.uTime, uDay: U.uDay, uC: {value: col}}, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute vec3 q;uniform float uTime;varying float vA;varying float vR;void main(){float t=fract(q.x+uTime*${speed.toFixed(3)}*q.y);vec3 p=position;p.y+=t*${h.toFixed(1)};p.xz+=vec2(sin(uTime*.5+q.z),cos(uTime*.43+q.z*1.3))*t*${(h * .12).toFixed(2)}+vec2(t*t*${(glow ? 0 : h * .3).toFixed(2)},0.);vA=smoothstep(0.,.12,t)*(1.-t)*(1.-t*.3);vR=q.z;vec4 w=modelViewMatrix*vec4(p,1.);float s=${size.toFixed(2)}*${glow ? '(1.2-t*.6)' : '(.5+t*1.9)'};gl_PointSize=min(s*projectionMatrix[1][1]*420./-w.z,220.);if(-w.z>1800.)vA=0.;gl_Position=projectionMatrix*w;}`,
    fragmentShader: `precision mediump float;uniform vec3 uC;uniform float uDay;varying float vA,vR;void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.;${glow ? 'float a=exp(-r*r*5.)*vA*mix(1.,.65,uDay);gl_FragColor=vec4(uC*a*1.6,1.);' : 'float a=smoothstep(1.,.1,r+.18*sin(atan(d.y,d.x)*3.+vR))*vA;gl_FragColor=vec4(uC*mix(.28,1.,uDay),a*.30);'}}`}));
  m.frustumCulled = false; m.renderOrder = 46; return m;
}
function halo(glowT, col, s, x, y, z, o = .8) { const m = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: new THREE.Color(...col), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: o})); m.scale.set(s, s, 1); m.position.set(x, y, z); return m; }
// Cones of light under the lamps, seen only in the dark.
function cones(lamps) {
  const g = new THREE.BufferGeometry(), P = [], Q = []; for (const [x, y, z] of lamps) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832, b = (i + 1) / 14 * 6.2832, r = y * .55; P.push(x, y, z, x + Math.cos(a) * r, .3, z + Math.sin(a) * r, x + Math.cos(b) * r, .3, z + Math.sin(b) * r); Q.push(1, 0, 0); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(Q, 1)); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: {uDay: U.uDay}, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float q;varying float v;void main(){v=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision mediump float;varying float v;uniform float uDay;void main(){gl_FragColor=vec4(vec3(1.,.8,.5)*v*v*.20*(1.-uDay),1.);}'})); m.renderOrder = 47; return m;
}

// ---------- Rocks and crystals ----------
const rnd = s => { let v = s * 7919 + 13; return () => (v = v * 16807 % 2147483647) / 2147483647; };
// A stone split along random planes: flat faces and sharp edges like real rubble.
function boulder(seed, cuts = 13, sub = 4) {
  const r = rnd(seed), pl = []; for (let i = 0; i < cuts * 2; i++) { const y = 1 - (i + r()) / cuts, a = i * 2.4 + r() * 1.2, q = Math.sqrt(1 - y * y); pl.push([q * Math.cos(a), y, q * Math.sin(a), 0.60 + r() * .22]); }
  const g = new THREE.IcosahedronGeometry(1, sub), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let m = 1.02; for (const q of pl) { const d = x * q[0] + y * q[1] + z * q[2]; if (d > .05 && q[3] / d < m) m = q[3] / d; } m *= 1 + .025 * Math.sin(x * 9 + seed) * Math.sin(y * 8 + z * 7); p.setXYZ(i, x * m, y * m, z * m); } g.deleteAttribute('uv'); return g;
}
// Six-sided crystal with an uneven point; base at the origin, growing along +y.
function gem(r, h, seed, n = 6, tip = .28) {
  const q = rnd(seed), P = [], E = [], w = []; for (let i = 0; i < n; i++) w.push(.82 + q() * .36); const off = [(q() - .5) * r * .9, (q() - .5) * r * .9], v = (i, k) => { const a = i % n / n * 6.2832, R = r * w[i % n] * (k ? 1 : .78); return [Math.cos(a) * R, k ? h * (1 - tip * (.75 + w[(i + 2) % n] * .3)) : 0, Math.sin(a) * R]; }, top = [off[0], h, off[1]];
  const tri = (...t) => { for (const p of t) { P.push(...p); E.push(h > 14 ? 1 : .35); } }; for (let i = 0; i < n; i++) { tri(v(i, 0), v(i + 1, 1), v(i + 1, 0)); tri(v(i, 0), v(i, 1), v(i + 1, 1)); tri(v(i, 1), top, v(i + 1, 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(E, 1)); g.computeVertexNormals(); return g;
}
const STONES = {metalli: [.36, .20, .125], vesi: [.52, .60, .68], kide: [.25, .22, .32], energia: [.15, .14, .15]};
const ORE = {
  // Rust-red ledges with veins and lumps of native metal.
  metalli(k, r) {
    // Tilted strata: slabs of dark rock with bright bands of metal between them.
    for (let c = 0; c < 5; c++) { const a = c * 1.257 + .5, d = 9 + (c % 2) * 3, x = Math.cos(a) * d, z = Math.sin(a) * d, ry = -a + (r() - .5) * .6, tz = .34 + r() * .3; let y = -1.2; for (let j = 0; j < 6; j++) { const ore = j % 2 === 1, h = ore ? .7 + r() * .5 : 1.7 + r() * 1.3, w = (9.5 - j * .95) * (ore ? .97 : 1); k.add(boulder(c * 7 + j + 3, 15, 4), ore ? [1, .55, .24] : STONES.metalli.map(v => v * (.8 + r() * .5 * 0 + (j % 4) * .12)), ore ? STEEL : ROCK, M(x + Math.cos(a) * y * -.32, y + h * .5, z + Math.sin(a) * y * -.32, 0, ry, tz, w * .72, h * 1.05, w * .6), true); y += h * .95; } }
    for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = 14 + r() * 9, s = .7 + r() * 1.9; k.add(boulder(i % 8 + 50, 11, 3), STONES.metalli, ROCK, M(Math.cos(a) * d, s * .3, Math.sin(a) * d, r() * 3, r() * 6, 0, s * 1.2, s * .8, s), true); }
    for (let i = 0; i < 20; i++) { const a = r() * 6.283, d = r() * 19, s = .35 + r() * .9; k.add(boulder(i % 6 + 40, 8, 2), [1, .60, .28], STEEL, M(Math.cos(a) * d, s * .4, Math.sin(a) * d, r() * 3, r() * 3, 0, s, s * .8, s), true); }
    // Native metal grown into square rods in the middle.
    for (let i = 0; i < 24; i++) { const d = Math.sqrt(i) * 1.15, a = i * 2.4, h = 9 - d * 1.15 + r() * 3.5; k.add(gem(.55 + r() * .75, h, i + 9, 4, .06), [1, .58 + r() * .1, .26], STEEL, M(Math.cos(a) * d, -.5, Math.sin(a) * d, Math.sin(a) * d * .07, r() * 3, -Math.cos(a) * d * .07), true); }
  },
  // Blue ice standing round a warm spring.
  vesi(k, r) {
    const P = [], E = []; for (let i = 0; i < 40; i++) { const f = j => { const a = j / 40 * 6.2832, R = 11.5 + Math.sin(a * 3) * 1.4 + Math.sin(a * 5 + 1) * .9; return [Math.cos(a) * R, .75, Math.sin(a) * R]; }; P.push(0, .75, 0, ...f(i + 1), ...f(i)); E.push(0, 1, 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(E, 1)); g.computeVertexNormals(); k.add(g, [1, 1, 1], POOL);
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832 + r() * .15, d = 12.6 + Math.sin(a * 3) * 1.4 + r() * 1.6, s = 1.5 + r() * 1.7; k.add(boulder(i % 9 + 60, 11, 4), STONES.vesi, ROCK, M(Math.cos(a) * d, s * .25, Math.sin(a) * d, r(), r() * 6, 0, s * 1.2, s * .8, s), true); }
    for (let c = 0; c < 6; c++) { const a = c * 1.05 + .35, d = 16.5 + (c % 2) * 3; for (let j = 0; j < 7; j++) { const h = (j ? 4 + r() * 8 : 14 + r() * 7), b = r() * 6.283, o = j ? 1.2 + r() * 2.2 : 0; k.add(gem(j ? .7 + r() * .9 : 2.2 + r() * .7, h, c * 11 + j, 5, .42), [.72, .92, 1], CRY, M(Math.cos(a) * d + Math.cos(b) * o, -.4, Math.sin(a) * d + Math.sin(b) * o, Math.sin(b) * (j ? .42 : .1), b, -Math.cos(b) * (j ? .42 : .1)), true); } }
  },
  // A geode broken open: dark shell, tall violet prisms inside.
  kide(k, r) {
    for (let i = 0; i < 13; i++) { const a = i / 13 * 4.9 + .9 + Math.PI / 2 + .35, s = 5 + r() * 3; k.add(boulder(i + 80), STONES.kide, ROCK, M(Math.cos(a) * 15, s * .35, Math.sin(a) * 15, Math.sin(a) * -.35, r() * 6, Math.cos(a) * .35, s, s * (1 + r() * .7), s * .95), true); }
    for (let i = 0; i < 40; i++) { const d = Math.sqrt(i / 40) * 12.5, a = i * 2.4, big = i < 6, h = big ? 15 + r() * 11 : 3.5 + r() * 8 * (1.2 - d / 16), l = d / 12.5 * .55; k.add(gem(big ? 1.7 + r() * 1.1 : .5 + r() * .8, h, i + 200, 6, .2 + r() * .1), i % 5 ? [.86, .74, 1] : [1, .80, .95], CRY, M(Math.cos(a) * d, -.6, Math.sin(a) * d, Math.sin(a) * l + r() * .16 - .08, a, -Math.cos(a) * l + r() * .16 - .08), true); }
    for (let i = 0; i < 14; i++) { const a = r() * 6.283, d = 17 + r() * 8, s = .5 + r() * 1.2; k.add(boulder(i % 5 + 90, 9, 2), STONES.kide, ROCK, M(Math.cos(a) * d, s * .4, Math.sin(a) * d, r() * 3, r() * 3, 0, s), true); }
  },
  // Basalt columns round a hot vent.
  energia(k, r) {
    for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) { const px = (x + (z & 1) * .5) * 2.9, pz = z * 2.51, d = Math.hypot(px, pz); if (d > 20 || d < 5.2) continue; const n = Math.sin(px * .31 + 1) * Math.cos(pz * .27) * 4 + r() * 3.4, h = Math.max(.5, 12.5 - Math.abs(d - 9) * 1.25 + n); if (d > 16 && r() < .4) continue; const tone = .7 + r() * .8; k.add(new THREE.CylinderGeometry(1.62, 1.68, h + 2, 6), STONES.energia.map(v => v * tone), ROCK, M(px, h / 2 - 1, pz, r() * .05, Math.PI / 6 * 0, r() * .05), true); if (r() < .16) k.add(gem(.45 + r() * .4, 2.2 + r() * 3, x * 13 + z + 99, 5, .4), [1, .9, .6], CRY, M(px, h - .2, pz, r() * .5 - .25, r() * 3, r() * .5 - .25), true); }
    k.add(new THREE.CircleGeometry(5.4, 24), [1, 1, 1], POOL, M(0, 1.1, 0, -Math.PI / 2)); k.add(new THREE.TorusGeometry(5, .8, 6, 22), [.10, .06, .04], ROCK, M(0, 1, 0, Math.PI / 2), true);
  },
};
const MOTES = {metalli: [1, .5, .2], vesi: [.4, .8, 1], kide: [.8, .5, 1], energia: [1, .75, .25]};
function oreEffects(g, kind, glowT, s = 1) {
  const w = KC[kind]; g.add(puffs(26, MOTES[kind], 17 * s, 26, 1.0, .10, true)); const h = halo(glowT, w, 46 * s, 0, 5 * s, 0, .3); g.add(h);
  if (kind === 'vesi') g.add(puffs(16, [.92, .97, 1], 8, 22, 6, .09, false)); if (kind === 'energia') { const p = puffs(20, [.96, .90, .78], 3.4, 46, 6.5, .16, false); p.position.y = 2; g.add(p); const q = puffs(18, [1, .55, .12], 3.5, 30, .8, .5, true); g.add(q); } return h;
}

// ---------- Modules ----------
// Each returns {g, tick?(t)}: a group whose origin is at ground level. o: {level, kind, glowT, slope: [dy/dx, dy/dz], H(x, z)}.
const FLAT = [0, 0];
export const MODULE = {
  mine(o) {
    const {level, kind, glowT} = o, sl = o.slope || FLAT, H = 21 + level * 3, g = new THREE.Group(), kc = KC[kind].map(v => v * .9 + .1);
    g.add(solid('mine' + level + kind, sl, () => {
      const k = new Kit(); k.box(26, DEEP + 2.4, 26, CN, 0, 1.2 - DEEP / 2, 0, 0, CONC, .5); for (const [x, z] of [[0, 13.05], [0, -13.05]]) k.box(24, .7, .2, YE, x, 1.8, z, 0, HAZ, .03); for (const x of [13.05, -13.05]) k.box(.2, .7, 24, YE, x, 1.8, 0, 0, HAZ, .03);
      // Derrick: braced legs, drill floor with railing, crown block and beacon.
      k.lattice(0, 0, 2.4, H + 2, 8.6, 2.5, 4, 5, .42, O, ST, Math.PI / 4); k.box(13.4, .5, 13.4, G, 0, 7, 0, 0, STEEL, .1); const f = 6.5; k.rail([[-f, 7.2, -f], [f, 7.2, -f], [f, 7.2, f], [2, 7.2, f]]).rail([[-2, 7.2, f], [-f, 7.2, f], [-f, 7.2, -f]]);
      for (let i = 0; i < 9; i++) k.box(3.4, .18, .62, ST, 0, 2.7 + i * .52, 11.6 - i * .6, 0, STEEL, .04); k.rail([[1.8, 2.4, 11.8], [1.8, 7.2, 6.6]]).rail([[-1.8, 2.4, 11.8], [-1.8, 7.2, 6.6]]);
      k.box(6, 1.1, 6, W, 0, H + 2.4, 0, 0, PAINT, .25).box(4.2, 2.2, 2.4, O, 0, H + 4, 0, 0, PAINT, .3).cyl(1.25, 1.25, .5, ST, 1.4, H + 4.1, 1.4, STEEL, 18, Math.PI / 2).cyl(1.25, 1.25, .5, ST, -1.4, H + 4.1, 1.4, STEEL, 18, Math.PI / 2).ringRail(0, H + 2.9, 0, 3.2, 10).bar([0, H + 5, 0], [0, H + 8, 0], .1).bulb(.45, 0, H + 8.2, 0);
      k.cyl(3.0, 3.6, 2.2, G, 0, 3.4, 0, STEEL, 24).cyl(2.2, 2.2, 1.2, O, 0, 5, 0, PAINT, 24); for (let i = 0; i < 8; i++) k.cyl(.22, .22, .5, ST, Math.cos(i * .785) * 2.7, 4.7, Math.sin(i * .785) * 2.7, STEEL, 6);
      // Mud pumps and pipes on the foundation.
      for (const s of [1, -1]) { k.box(4.2, 2.6, 3, TE, s * 9.4, 3.7, -8.6, 0, PAINT, .3).cyl(1, 1, 3.2, ST, s * 9.4, 5.2, -8.6, STEEL, 16, 0, Math.PI / 2); k.pipe([[s * 9.4, 4, -7], [s * 9.4, 4, -3], [s * 5, 4, -1.5], [s * 2.6, 4, 0]], .3); }
      // Tanks, one more for every level, with a pipe rack back to the drill.
      for (let i = 0; i < level; i++) { const x = 21, z = -11 + i * 10.5; k.tank(x, z, 4, 11.5, W, kc); k.pipe([[x - 4, 3.4, z], [x - 5.6, 3.4, z], [x - 5.6, 5.4, z], [11, 5.4, z * .5], [6, 5.4, z * .3]], .32, i % 2 ? O : ST, i % 2 ? PAINT : STEEL); }
      k.house(-21, 5, 11, 5.4, 8.5, W, 0, O); k.lamp(-14.5, 14, 11, -.9).lamp(14.5, 16, 11, -2.2).lamp(-13, -16, 11, .8); k.pipe([[-15.5, 2.4, 3], [-13, 2.8, 3], [-9, 3.2, 2], [-3, 3.6, 0]], .22, D);
      // Conveyor from the drill floor to the heap.
      k.bar([-4, 7.6, -6], [-17, 12.4, -17], .28, YE, PAINT).bar([-6, 7.6, -4], [-19, 12.4, -15], .28, YE, PAINT); for (let i = 0; i < 8; i++) { const t = i / 7; k.bar([-4 - 13 * t, 7.6 + 4.8 * t, -6 - 11 * t], [-6 - 13 * t, 7.6 + 4.8 * t, -4 - 11 * t], .13); } k.bar([-15, 0, -13], [-15.6, 11.4, -14.6], .25, G, PAINT).bar([-13.6, 0, -15], [-15.6, 11.4, -14.6], .25, G, PAINT);
      const r = rnd(level + 5); for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 6.5, s = .8 + r() * 1.3; k.add(boulder(i % 7 + 20, 10, 2), STONES[kind], ROCK, M(-20 + Math.cos(a) * d, Math.max(.2, 4.6 - d * .72), -18 + Math.sin(a) * d, r() * 3, r() * 3, 0, s), true); }
      if (kind !== 'metalli') for (let i = 0; i < 9; i++) k.add(gem(.4 + r() * .4, 1.6 + r() * 2, i + 5, 6), [.9, .9, 1], CRY, M(-20 + (r() - .5) * 8, 2, -18 + (r() - .5) * 8, r() - .5, 0, r() - .5), true);
      return k;
    }, kind));
    const drill = solid('drill' + level, sl, () => { const d = new Kit(); d.cyl(.55, .55, H, ST, 0, H / 2, 0, STEEL, 14); for (let i = 0; i < 26; i++) d.box(3.3, .16, .8, ST, 0, 1 + i * .34, 0, i * .55, STEEL, .05, .22); d.box(3, 2.6, 2.2, O, 0, H * .62, 0, 0, PAINT, .3).box(3.3, .7, .9, D, 0, H * .62 + 1.7, 0, 0, STEEL); return d; }, 'none', 0); g.add(drill);
    // Lumps riding the belt.
    const lumps = new THREE.Group(); { const c = cache.get('lumps' + kind) || (() => { const k = new Kit(), r = rnd(3); for (let i = 0; i < 6; i++) { const s = .55 + r() * .35; k.add(boulder(i + 20, 9, 1), i % 2 ? STONES[kind] : KC[kind].map(v => v * .5 + .1), i % 2 ? ROCK : STEEL, M(-13 * i / 7, 4.8 * i / 7, -11 * i / 7, i, i, 0, s), true); } const b = k.build(kind); cache.set('lumps' + kind, b); return b; })(); lumps.add(new THREE.Mesh(c.geo, mats[kind])); } g.add(lumps); g.add(cones([[-13.3, 11, 12.5], [13.4, 11, 14.5], [-11.7, 11, -14.6]]));
    const lamps = []; for (const [x, z] of [[-13.3, 12.5], [13.4, 14.5], [-11.7, -14.6]]) { const h = halo(glowT, [1, .75, .42], 9, x, 11.2, z); g.add(h); lamps.push(h); } const red = halo(glowT, [1, .2, .1], 9, 0, H + 8.2, 0); g.add(red); const smoke = puffs(9, [.7, .68, .66], .6, 20, 3.4, .12, false); smoke.position.set(9.4, 5.5, -8.6); g.add(smoke);
    return {g, tick(t) { drill.rotation.y = t * 2.6; drill.position.y = Math.sin(t * .8) * 1.3 + 1.2; const u = (t * .22) % 1; lumps.position.set(-5 - 13 * u / 7, 8 + 4.8 * u / 7, -5 - 11 * u / 7); const n = 1 - U.uDay.value; for (let i = 0; i < 3; i++) lamps[i].material.opacity = n * .9; red.material.opacity = .25 + .75 * Math.max(0, Math.sin(t * 2.6)); }};
  },
  radar(o) {
    const sl = o.slope || FLAT, g = new THREE.Group();
    const lv = o.level || 1; g.add(solid('radar' + lv, sl, () => {
      const k = new Kit(); k.cyl(8.6, 9.2, 1.4 + DEEP, CN, 0, .7 - DEEP / 2, 0, CONC, 12).cyl(6.6, 7.4, 5, W, 0, 3.9, 0, PAINT, 12).cyl(7.0, 7.0, .7, O, 0, 6.6, 0, PAINT, 12); for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * 6.2832; if (i % 3) k.box(1.9, 1.2, .3, D, Math.sin(a) * 6.75, 4.6, Math.cos(a) * 6.75, a, GLASS, .05); }
      k.ringRail(0, 6.9, 0, 6.6, 18).lattice(0, 0, 6.9, 16.5, 3.2, 2.0, 6, 3, .22, W, ST).cyl(2.7, 2.7, .6, G, 0, 16.6, 0, STEEL, 20).ladder(0, 7.3, 1.4, 7.2);
      // Radome on its own footing, and a server shed.
      k.cyl(4.2, 4.6, 1.4 + DEEP, CN, 13, .7 - DEEP / 2, -7, CONC, 20).cyl(3.7, 3.9, 2, G, 13, 2.4, -7, PAINT, 20).add(new THREE.IcosahedronGeometry(4.6, 2), W, PAINT, M(13, 6.4, -7), true); k.house(-14, -5, 8, 4, 6, W, .4, TE); k.pipe([[-10, 1, -4], [-8, .7, -3], [-6, .9, -2]], .22, D).pipe([[8.5, .8, -5], [7, .7, -4], [5.6, .9, -2.6]], .22, D);
      if (lv > 1) k.cyl(3.2, 3.6, 1.4 + DEEP, CN, 14, .7 - DEEP / 2, 7, CONC, 20).cyl(2.7, 2.9, 5, G, 14, 3.9, 7, PAINT, 20).add(new THREE.IcosahedronGeometry(3.5, 2), W, PAINT, M(14, 9.2, 7), true).ringRail(14, 6.4, 7, 3.1, 10); if (lv > 2) k.box(4, 1.4 + DEEP, 4, CN, -14, .7 - DEEP / 2, 6, 0, CONC).lattice(-14, 6, 1.4, 30, 1.9, .6, 3, 9, .18, O, ST).bulb(.4, -14, 30.6, 6).box(.5, 4, 1.6, W, -13, 26, 6, .3, PAINT, .1).box(.5, 4, 1.6, W, -15, 26, 6, -.3, PAINT, .1);
      k.lamp(-6, 11, 9, -1.2); for (let i = 0; i < 3; i++) k.bar([-16 + i * 2, 5, -7], [-16 + i * 2, 9 + i * 1.6, -7], .06).bulb(.15, -16 + i * 2, 9.1 + i * 1.6, -7); return k;
    }));
    const dish = solid('dish', sl, () => {
      const k = new Kit(), pr = [], T = -1.05; for (let i = 0; i <= 12; i++) pr.push(new THREE.Vector2(i * .8, i * i * .032)); const m = M(0, 2.6, 0, Math.PI / 2 + T * .5); k.add(new THREE.LatheGeometry(pr, 40), W, PAINT, m); k.add(new THREE.TorusGeometry(9.6, .22, 6, 48), O, PAINT, m.clone().multiply(M(0, 4.6, 0, Math.PI / 2)));
      const at = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z]; };
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, c = Math.cos(a), s = Math.sin(a), q = r => r * r * .05 - .25; k.bar(at(0, -1.6, 0), at(c * 6, q(6), s * 6), .1).bar(at(c * 6, q(6), s * 6), at(c * 9.4, q(9.4), s * 9.4), .1).bar(at(c * 3, -1, s * 3), at(c * 3, q(3), s * 3), .08); }
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; k.bar(at(Math.cos(a) * 8.8, 3.9, Math.sin(a) * 8.8), at(0, 9.6, 0), .13, W, PAINT); } k.add(new THREE.CylinderGeometry(.5, 1.0, 1.7, 14), G, PAINT, m.clone().multiply(M(0, 9.6, 0))); k.add(new THREE.SphereGeometry(.42, 10, 8), [.4, 1, .85], GLOW, m.clone().multiply(M(0, 8.6, 0)));
      k.box(1.1, 4.4, 2.2, G, 1.9, .8, 0, 0, PAINT, .2).box(1.1, 4.4, 2.2, G, -1.9, .8, 0, 0, PAINT, .2).box(3.2, 1.6, 2.6, D, 0, -.8, -.6, 0, STEEL, .2); return k;
    }, 'none', 18); dish.position.y = 18; g.add(dish);
    const spin = solid('spin', sl, () => new Kit().bar([0, 0, 0], [0, 2, 0], .16).box(5.4, 1, .45, O, 0, 2.3, 0, 0, PAINT, .15).box(5, .7, .1, D, 0, 2.3, .28, 0, STEEL, .03), 'none', 6); spin.position.set(-14, 6, -5); g.add(spin); g.add(cones([[-5.3, 9, 9.2]])); const l = halo(o.glowT, [1, .75, .42], 8, -5.3, 9.2, 9.2), f = halo(o.glowT, [.3, 1, .8], 6, 0, 0, 0, .7); dish.add(f); f.position.set(0, 4.6 + 2.6, 7.2); g.add(l);
    return {g, tick(t) { dish.rotation.y = t * .32; spin.rotation.y = -t * 2.2; l.material.opacity = .9 * (1 - U.uDay.value); }};
  },
  lab(o) {
    const sl = o.slope || FLAT, g = new THREE.Group();
    const lv = o.level || 1; g.add(solid('lab' + lv, sl, () => {
      const k = new Kit(); k.cyl(14.2, 14.8, 1.8 + DEEP, CN, 0, .9 - DEEP / 2, 0, CONC, 40).cyl(13, 13.4, 1.5, W, 0, 2.5, 0, PAINT, 40).ring(13.1, .28, O, 0, 3.3, 0, PAINT, 48); k.add(new THREE.CircleGeometry(12.7, 32), [.10, .062, .035], CONC, M(0, 3.28, 0, -Math.PI / 2));
      // Garden: beds, a path, trees and crops under the glass.
      const r = rnd(9); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 2.6 + Math.sqrt(i) * 1.75, h = i % 4 ? .7 + r() : 3.6 + r() * 3.2 * (1 - d / 16), c = i % 3 ? [.09, .34, .08] : [.24, .42, .07]; if (d > 11.4) continue; if (h > 2) k.bar([Math.cos(a) * d, 3.2, Math.sin(a) * d], [Math.cos(a) * d + .3, 3 + h, Math.sin(a) * d], .17, [.20, .12, .07], CONC); for (let j = 0; j < (h > 2 ? 4 : 2); j++) k.add(new THREE.IcosahedronGeometry(h > 2 ? 1.1 + r() * .7 : .7 + r() * .4, h > 2 ? 2 : 1), c, LEAF, M(Math.cos(a) * d + (r() - .5) * 1.8, 3 + h + (r() - .4) * 1.2, Math.sin(a) * d + (r() - .5) * 1.8, 0, r() * 3, 0, 1, .75, 1)); }
      for (let i = 0; i < 5; i++) k.box(.9, .4, 5.4, W, -6 + i * 3, 3.5, 7.2, 0, PAINT, .1).lit(.12, .08, 5.2, -6 + i * 3, 5.6, 7.2, [1, .45, .85]); k.cyl(.7, .9, 7.6, W, 0, 7, 0, PAINT, 14).cyl(2.4, 1.2, .8, W, 0, 11, 0, PAINT, 18).add(new THREE.CylinderGeometry(2.1, 2.1, .1, 18), [.85, 1, .8], GLOW, M(0, 10.55, 0));
      // Geodesic frame.
      const ico = new THREE.IcosahedronGeometry(13, 2).attributes.position, seen = new Set(), key = p => p.map(v => Math.round(v * 4)).join(); for (let i = 0; i < ico.count; i += 3) for (let j = 0; j < 3; j++) { const p = [ico.getX(i + j), ico.getY(i + j), ico.getZ(i + j)], q = [ico.getX(i + (j + 1) % 3), ico.getY(i + (j + 1) % 3), ico.getZ(i + (j + 1) % 3)]; if (p[1] < -1.2 || q[1] < -1.2) continue; const id = [key(p), key(q)].sort().join('|'); if (seen.has(id)) continue; seen.add(id); const f = v => [v[0], 3.3 + Math.max(0, v[1]), v[2]]; if (p[1] <= 0 && q[1] <= 0) continue; k.bar(f(p), f(q), .15, W, PAINT, 5); }
      // Two living modules on either side, joined by ribbed passages.
      for (const s of [1, -1]) { k.box(7, 2 + DEEP, 17, CN, s * 21.5, .6 - DEEP / 2, 0, 0, CONC, .3); k.add(new THREE.CylinderGeometry(3.5, 3.5, 14, 26), W, PAINT, M(s * 21.5, 4.6, 0, Math.PI / 2)); for (const z of [7, -7]) k.add(new THREE.SphereGeometry(3.5, 26, 8), W, PAINT, M(s * 21.5, 4.6, z, 0, 0, 0, 1, 1, .5)); for (let i = 0; i < 5; i++) k.add(new THREE.TorusGeometry(3.56, .16, 4, 26), i % 2 ? G : O, PAINT, M(s * 21.5, 4.6, -6 + i * 3)); for (let i = 0; i < 4; i++) k.box(.4, 1.5, 1.7, D, s * 24.95, 5, -4.5 + i * 3, 0, GLASS, .1).box(.3, 1.8, 2, G, s * 24.82, 5, -4.5 + i * 3, 0, PAINT, .1);
        k.add(new THREE.CylinderGeometry(1.9, 1.9, 7, 18), G, PAINT, M(s * 15.4, 4.2, 0, 0, 0, Math.PI / 2)); for (let i = 0; i < 5; i++) k.add(new THREE.TorusGeometry(1.95, .13, 4, 16), ST, STEEL, M(s * (13.4 + i * 1.1), 4.2, 0, 0, Math.PI / 2)); k.box(2.2, .9, 3, G, s * 21.5, 8.4, 2, 0, PAINT).cyl(.8, .8, .25, D, s * 21.5, 8.95, 2, STEEL, 14).ladder(s * 18.4, 5, 0, 7, Math.PI / 2); }
      k.box(3, 3.4, .4, O, 21.5, 3.6, 8.9, 0, PAINT, .15).box(2.2, 2.6, .5, D, 21.5, 3.5, 8.95, 0, STEEL, .1).box(4, .4, 3, G, 21.5, 1.4, 10.4, 0, STEEL); k.lamp(12, 15, 9, -1.8).lamp(-12, 15, 9, -1.3);
      if (lv > 1) { k.cyl(6, 6.6, 1.6 + DEEP, CN, 9, .8 - DEEP / 2, 21, CONC, 28).cyl(5.2, 5.4, 6, W, 9, 4.6, 21, PAINT, 28).cyl(5.6, 5.6, .6, O, 9, 7.8, 21, PAINT, 28).add(new THREE.SphereGeometry(5, 28, 10, 0, 6.2832, 0, 1.5708), D, GLASS, M(9, 8, 21, 0, 0, 0, 1, .7, 1)).add(new THREE.CylinderGeometry(1.6, 1.6, 5, 18), G, PAINT, M(6.5, 4, 14.8, Math.PI / 2)); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; k.lit(1.4, 1.4, .2, 9 + Math.sin(a) * 5.35, 4.8, 21 + Math.cos(a) * 5.35, [.5, .9, 1], a); } }
      if (lv > 2) { k.cyl(4.6, 5, 1.6 + DEEP, CN, -10, .8 - DEEP / 2, 21, CONC, 24).cyl(2.6, 3.8, 12, W, -10, 7.4, 21, PAINT, 24); for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(4.2 - i * .4, .24, 5, 28), i % 2 ? O : TE, PAINT, M(-10, 4 + i * 3, 21, Math.PI / 2)); k.add(new THREE.SphereGeometry(2.2, 22, 14), [.45, .8, 1], GLOW, M(-10, 15.4, 21)); }
      k.cyl(1.7, 1.7, 5, TE, -9, 3, -15, PAINT, 18).cyl(1.7, 1.7, 5, TE, -5, 3, -15.6, PAINT, 18).pipe([[-9, 5.8, -15], [-7, 6.4, -15.3], [-5, 5.8, -15.6]], .2).box(8, DEEP + 1, 5, CN, -7, .4 - DEEP / 2, -15.3, 0, CONC);
      return k;
    }));
    // Solar panels follow the sun.
    const sun = []; for (let i = 0; i < 4; i++) { const p = solid('solar', sl, () => { const k = new Kit(); k.box(6.4, .18, 4.2, G, 0, 0, 0, 0, STEEL, .05); for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) k.box(1.46, .06, 1.24, [.02, .05, .16], -2.34 + a * 1.56, .12, -1.36 + b * 1.36, 0, GLASS, .02); return k; }, 'none', 4); p.position.set(-11 + i * 7.4, 4, -22); g.add(p); sun.push(p); } g.add(solid('solarp', sl, () => { const k = new Kit(); for (let i = 0; i < 4; i++) k.cyl(.6, .8, DEEP, CN, -11 + i * 7.4, .5 - DEEP / 2, -22, CONC, 10).bar([-11 + i * 7.4, 0, -22], [-11 + i * 7.4, 3.9, -22], .2, G, PAINT, 8); return k; }));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(12.9, 36, 14, 0, 6.2832, 0, 1.5708), new THREE.ShaderMaterial({uniforms: U, vertexShader: 'varying vec3 vN,vV;uniform float uCamY;void main(){vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vV=w.xyz-vec3(0.,uCamY,0.);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'precision highp float;varying vec3 vN,vV;' + SKY + 'void main(){float L=length(vV);vec3 d=vV/L,N=normalize(vN);if(dot(N,d)>0.)N=-N;float f=.06+.9*pow(1.-max(dot(-d,N),0.),4.);vec3 R=reflect(d,N);R.y=abs(R.y);vec3 c=fogCol(R,uCamY)*f+vec3(1.,.95,.8)*pow(max(dot(R,uSun),0.),220.)*2.*uDay+vec3(.35,.9,.5)*.05*(1.-uDay);gl_FragColor=vec4(tm(c)*(1.-haze(uCamY,uCamY+vV.y,L)),f*.55);}', transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor})); dome.position.y = 3.3; dome.renderOrder = 30; g.add(dome);
    g.add(cones([[11.6, 9, 13.2], [-11.5, 9, 13.2]])); const lamps = [halo(o.glowT, [1, .75, .42], 8, 11.6, 9.2, 13.2), halo(o.glowT, [1, .75, .42], 8, -11.5, 9.2, 13.2), halo(o.glowT, [.8, 1, .7], 24, 0, 9, 0)]; g.add(...lamps);
    return {g, tick() { const s = U.uSun.value, n = 1 - U.uDay.value; for (let i = 0; i < 4; i++) { sun[i].rotation.set(Math.max(-1, Math.min(1, s.z)) * .8, 0, Math.max(-1, Math.min(1, -s.x)) * .8); } lamps[0].material.opacity = lamps[1].material.opacity = n * .9; lamps[2].material.opacity = n * .35; }};
  },
  pad(o) {
    const sl = o.slope || FLAT, g = new THREE.Group(), cols = [O, G, TE, W], SP = [[-9, -8], [9, -8], [-9, 8], [9, 8]];
    const lv = o.level || 1; g.add(solid('pad' + lv, sl, () => {
      const k = new Kit(); k.box(40, DEEP + 1.4, 36, CN, 0, .7 - DEEP / 2, 0, 0, CONC, .5); for (const z of [18.02, -18.02]) k.box(38, .5, .15, YE, 0, 1, z, 0, HAZ, .03);
      for (const [x, z] of SP) { k.cyl(6, 6.5, .9, G, x, 1.7, z, STEEL, 6).cyl(5.4, 5.4, .2, D, x, 2.15, z, PAINT, 6); k.add(new THREE.RingGeometry(3.6, 4.2, 32), YE, PAINT, M(x, 2.28, z, -Math.PI / 2)); k.box(3.2, .06, .5, W, x, 2.28, z, 0, PAINT, .02).box(.5, .06, 2.6, W, x - 1.4, 2.28, z, 0, PAINT, .02).box(.5, .06, 2.6, W, x + 1.4, 2.28, z, 0, PAINT, .02); for (let i = 0; i < 6; i++) k.bulb(.22, x + Math.cos(i * 1.047) * 5.7, 2.3, z + Math.sin(i * 1.047) * 5.7, i % 2 ? [.3, 1, .8] : [1, .75, .3]); }
      // Ribbed containers.
      const box = (x, y, z, c, ry = 0) => { k.box(6.2, 2.7, 2.6, c, x, y, z, ry, PAINT, .12); const cs = Math.cos(ry), sn = Math.sin(ry); for (let i = 0; i < 7; i++) for (const s of [1, -1]) k.box(.22, 2.3, .16, c.map(v => v * .7), x + (-2.6 + i * .87) * cs + s * 1.34 * sn, y, z - (-2.6 + i * .87) * sn + s * 1.34 * cs, ry, PAINT, .03); };
      for (let i = 0; i < 9; i++) box(-13 + (i % 4) * 6.8 + (i > 3 ? 3 : 0), 1.4 + 1.4 + (i > 3 ? i > 6 ? 5.6 : 2.8 : 0), 22 + (i % 2) * .3, cols[i * 3 % 4], (i % 3 - 1) * .04); k.box(32, DEEP + 1.4, 7, CN, 0, .7 - DEEP / 2, 22.2, 0, CONC);
      if (lv > 1) { k.box(9, DEEP + 1.4, 26, CN, 25.5, .7 - DEEP / 2, 2, 0, CONC); for (let i = 0; i < 8; i++) box(25.5, 2.8 + (i >> 2) * 2.8, -6 + (i % 4) * 5, cols[i % 4], 0); } if (lv > 2) { for (const x of [21, 30]) for (const z of [-10, 14]) k.bar([x, 1.4, z], [x, 13, z], .35, O, PAINT, 8); for (const x of [21, 30]) k.box(.8, .8, 25, O, x, 13.2, 2, 0, PAINT, .1); k.box(11, 1, 1.4, YE, 25.5, 14, -1, 0, PAINT, .1).box(2, 1.2, 2, D, 25.5, 13, -1, 0, STEEL).bar([25.5, 12.4, -1], [25.5, 8.6, -1], .1); }
      // Control tower and charging mast.
      k.box(6, DEEP + 1.6, 6, CN, -25, .8 - DEEP / 2, -10, 0, CONC).box(3.6, 9, 3.6, W, -25, 6, -10, 0, PAINT, .3).box(7, .7, 7, G, -25, 10.6, -10, 0, PAINT, .2).box(6, 2.6, 6, D, -25, 12.2, -10, 0, GLASS, .5).box(7, .7, 7, O, -25, 13.8, -10, 0, PAINT, .2).ladder(-25, -7.9, 1.6, 10.6).bar([-25, 14, -10], [-25, 19, -10], .1).bulb(.3, -25, 19.2, -10); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.bar([-25 + x * 2.9, 10.9, -10 + z * 2.9], [-25 + x * 2.9, 13.6, -10 + z * 2.9], .12, W, PAINT);
      k.lamp(18, 16, 12, -2.4).lamp(-18, -16, 12, .7); k.box(3, 3.4, 2, TE, 0, 3, -14.6, 0, PAINT, .2); for (const [x, z] of SP) k.pipe([[x * .12, 1.8, -13.5], [x * .4, 1.55, (z - 13) * .5], [x * .62, 1.7, z]], .14, D, PAINT); return k;
    }));
    const drones = [], rotors = []; for (let i = 0; i < 4; i++) {
      const m = solid('drone' + i, sl, () => { const k = new Kit(); k.box(3.2, 1, 4, W, 0, .2, 0, 0, PAINT, .3).box(2, .7, 1.4, D, 0, .7, -1.4, 0, GLASS, .25).box(3.3, .3, 1, O, 0, .5, 1, 0, PAINT, .1); for (const [x, z] of [[3.1, 2.5], [-3.1, 2.5], [3.1, -2.5], [-3.1, -2.5]]) k.bar([x * .4, .3, z * .5], [x, .5, z], .2, G, PAINT, 8).cyl(.42, .5, .8, D, x, .6, z, STEEL, 12).ring(1.55, .1, O, x, .85, z, PAINT, 24).bulb(.13, x * 1.5, .85, z, x > 0 ? [.3, 1, .5] : [1, .2, .15]); for (const s of [1, -1]) k.bar([s * 1.2, -.2, -1.5], [s * 1.5, -1.6, -1.8], .09).bar([s * 1.2, -.2, 1.5], [s * 1.5, -1.6, 1.8], .09).bar([s * 1.5, -1.6, -2.2], [s * 1.5, -1.6, 2.2], .1); k.box(2.3, 1.5, 2.9, cols[i], 0, -1.1, 0, 0, PAINT, .12); return k; }, 'none', 4); g.add(m); drones.push(m);
      const ro = new THREE.Group(); m.add(ro); const blade = cache.get('blade') || (() => { const b = new Kit().box(2.7, .04, .26, D, 0, 0, 0, 0, STEEL, .015).build(); cache.set('blade', b); return b; })(); for (const [x, z] of [[3.1, 2.5], [-3.1, 2.5], [3.1, -2.5], [-3.1, -2.5]]) { const b = new THREE.Mesh(blade.geo, mats.none); b.position.set(x, 1.05, z); ro.add(b); rotors.push(b); }
    }
    g.add(cones([[16.6, 12, 14.7], [-16.5, 12, -14.8]])); const l = [halo(o.glowT, [1, .75, .42], 9, 16.6, 12.2, 14.7), halo(o.glowT, [1, .75, .42], 9, -16.5, 12.2, -14.8)]; g.add(...l);
    // Drones lift off, tilt into the flight, vanish into the distance, come back and rest on their own pad.
    return {g, tick(t) {
      for (let i = 0; i < 4; i++) {
        const u = (t / 44 + i * .25) % 1, rest = u > .78, v = rest ? 0 : u / .78, q = v < .5 ? v * 2 : 2 - v * 2, up = Math.min(1, q * 7), e0 = Math.max(0, (q - .1) / .9), e = e0 * e0 * (3 - 2 * e0), a = Math.atan2(SP[i][1], SP[i][0]) + .25, r = e * 760, m = drones[i], go = v < .5;
        m.position.set(SP[i][0] + Math.cos(a) * r, 4.1 + up * up * (3 - 2 * up) * 26 + e * 40 + (rest ? 0 : Math.sin(t * 2.1 + i) * .35), SP[i][1] + Math.sin(a) * r); const turn = go ? 0 : Math.min(1, Math.max(0, (v - .5) * 30)); m.rotation.set((q > .1 && q < .97 ? -.2 : 0), -a - Math.PI / 2 + turn * Math.PI, Math.sin(t * 1.3 + i) * .03);
        for (let j = 0; j < 4; j++) rotors[i * 4 + j].rotation.y = t * (rest ? 0 : 37) * (j % 2 ? 1 : -1);
      }
      l[0].material.opacity = l[1].material.opacity = .9 * (1 - U.uDay.value);
    }};
  },
  mast(o) {
    const sl = o.slope || FLAT, g = new THREE.Group();
    g.add(solid('mast', sl, () => {
      const k = new Kit(); k.cyl(8, 9, 2 + DEEP, CN, 0, 1 - DEEP / 2, 0, CONC, 6); k.lattice(0, 0, 2, 92, 5, 1.1, 3, 14, .34, W, O); for (const [y, r] of [[30, 4.6], [58, 3.6], [84, 2.6]]) { k.cyl(r, r, .35, G, 0, y, 0, STEEL, 16).ringRail(0, y + .2, 0, r - .1, 12); }
      for (let i = 0; i < 6; i++) { const a = i * 2.2, y = i < 3 ? 32 : 60, r = i < 3 ? 5 : 4; k.add(new THREE.SphereGeometry(1.7, 18, 8, 0, 6.2832, 0, 1.15), W, PAINT, M(Math.cos(a) * r, y + 1.8, Math.sin(a) * r, Math.PI / 2, 0, -a - Math.PI / 2 + Math.PI)).bar([Math.cos(a) * (r - 1.4), y + 1.8, Math.sin(a) * (r - 1.4)], [Math.cos(a) * r, y + 1.8, Math.sin(a) * r], .16); }
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.05, x = Math.cos(a) * 34, z = Math.sin(a) * 34; k.box(3, DEEP + 1.6, 3, CN, x, .8 - DEEP / 2, z, a, CONC); for (const y of [57, 83]) k.bar([Math.cos(a) * 1.8, y, Math.sin(a) * 1.8], [x, 1.6, z], .07, D, STEEL, 4); }
      k.house(9, 9, 6.5, 3.8, 5, W, .78, TE); k.ladder(0, 3.2, 2, 30).bulb(.35, 0, 58.8, 0).bulb(.35, 0, 30.8, 0); k.cyl(1.6, 1.1, 2, G, 0, 93, 0, STEEL, 12); for (let i = 0; i < 4; i++) k.bar([Math.cos(i * 1.57) * 1.4, 93.6, Math.sin(i * 1.57) * 1.4], [Math.cos(i * 1.57) * 2.3, 98.6, Math.sin(i * 1.57) * 2.3], .13, O, PAINT); k.add(gem(1.7, 7, 4, 6, .45), [.6, 1, .9], CRY, M(0, 94, 0), true); return k;
    }));
    const rings = []; for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(5 + i * 2.6, .16, 6, 56), new THREE.MeshBasicMaterial({color: 0x7affd0, fog: false})); r.position.y = 97; g.add(r); rings.push(r); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 5000, 10, 1, true), new THREE.MeshBasicMaterial({color: 0x7affd0, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); beam.position.y = 2600; g.add(beam); const h = halo(o.glowT, [.4, 1, .8], 34, 0, 97, 0, .7); g.add(h);
    return {g, tick(t) { for (let i = 0; i < rings.length; i++) rings[i].rotation.set(t * (.4 + i * .2), t * (.3 - i * .15), 0); beam.material.opacity = .3 + .15 * Math.sin(t * 2); h.scale.setScalar(30 + 8 * Math.sin(t * 2)); }};
  },
  // Landing pad: painted deck, lights, blast marks, a fuel cart with its hose.
  plate(o) {
    const g = new THREE.Group(), k0 = 'plate'; g.add(solid(k0, o.slope || FLAT, () => {
      const k = new Kit(); k.cyl(12, 13, .75 + DEEP, CN, 0, .1 - DEEP / 2, 0, CONC, 8).cyl(11.4, 11.6, .28, G, 0, .55, 0, STEEL, 8); k.add(new THREE.RingGeometry(9.2, 10.4, 8, 1, Math.PI / 8 * 0), YE, HAZ, M(0, .71, 0, -Math.PI / 2, 0, Math.PI / 8)); k.add(new THREE.RingGeometry(5.6, 6.1, 48), W, PAINT, M(0, .71, 0, -Math.PI / 2)); k.add(new THREE.CircleGeometry(4.6, 32), D, CONC, M(0, .705, 1.2, -Math.PI / 2));
      for (let i = 0; i < 4; i++) k.box(.55, .05, 2.4, W, Math.cos(i * 1.5708) * 7.6, .72, Math.sin(i * 1.5708) * 7.6, i * 1.5708 + 1.5708, PAINT, .02); for (let i = 0; i < 16; i++) k.cyl(.3, .36, .22, D, Math.cos(i * .3927) * 11, .78, Math.sin(i * .3927) * 11, STEEL, 8).bulb(.2, Math.cos(i * .3927) * 11, .93, Math.sin(i * .3927) * 11, i % 4 ? [.35, 1, .8] : [1, .7, .25]);
      // Ramp, bollards and the fuel cart.
      k.box(5, .4, 5, G, 0, .2, -13.6, 0, STEEL, .05, -.12); const x = 15.5, z = -7; k.box(3, .5, 5, D, x, 1.1, z, .3, STEEL).add(new THREE.CylinderGeometry(1.3, 1.3, 4.4, 20), W, PAINT, M(x, 2.6, z, Math.PI / 2, 0, -.3)).add(new THREE.CylinderGeometry(1.34, 1.34, .7, 20), O, PAINT, M(x, 2.6, z, Math.PI / 2, 0, -.3)); for (const [a, b] of [[1.5, 1.7], [-1.5, 1.7], [1.5, -1.7], [-1.5, -1.7]]) k.add(new THREE.CylinderGeometry(.75, .75, .5, 14), D, CONC, M(x + a, .75, z + b, 0, 0, Math.PI / 2)); k.pipe([[x - 1, 2, z + 1.8], [13, .9, -3], [11.5, .9, -1.5], [9, .85, -2]], .14, D, PAINT); for (const s of [1, -1]) k.lamp(s * 13.4, 9.5, 8, s > 0 ? -2.5 : -.6); return k;
    })); const h = [halo(o.glowT, [1, .75, .42], 7, 11.9, 8.2, 8.4), halo(o.glowT, [1, .75, .42], 7, -11.8, 8.2, 8.4)]; g.add(...h, cones([[11.9, 8, 8.4], [-11.8, 8, 8.4]])); return {g, tick() { h[0].material.opacity = h[1].material.opacity = .9 * (1 - U.uDay.value); }};
  },
  // Life between the buildings: a rover on its rounds, people at work, crates.
  // Specialities of a base.
  refinery(o) {
    const g = new THREE.Group(), kc = KC[o.kind].map(v => v * .9 + .1), sl = o.slope || FLAT;
    g.add(solid('refinery' + o.kind, sl, () => {
      const k = new Kit(); k.box(34, DEEP + 1.4, 30, CN, 0, .7 - DEEP / 2, 0, 0, CONC, .5); for (const z of [15.05, -15.05]) k.box(32, .5, .15, YE, 0, 1, z, 0, HAZ, .03);
      // Distillation columns with platforms.
      for (const [x, z, r, h, c] of [[-9, -7, 2.3, 24, W], [-2.5, -8, 1.7, 19, TE], [3, -7.5, 1.3, 15, W]]) { k.cyl(r, r, h, c, x, 1.4 + h / 2, z, PAINT, 26).add(new THREE.SphereGeometry(r, 22, 7, 0, 6.2832, 0, 1.5708), c, PAINT, M(x, 1.4 + h, z)).cyl(r + .5, r + .8, 1.4, G, x, 2, z, PAINT, 20); for (let y = 6; y < h; y += 6) k.cyl(r + 1.2, r + 1.2, .18, G, x, y + 1.4, z, STEEL, 18).ringRail(x, y + 1.5, z, r + 1.15, 10); k.ring(r + .06, .16, O, x, h * .9, z, PAINT); k.ladder(x, z + r + .3, 1.4, h + 1); k.bulb(.3, x, h + r + 1.6, z); }
      // Ball tanks on legs.
      for (const x of [-9, 0, 9]) { k.add(new THREE.SphereGeometry(3.7, 28, 18), W, PAINT, M(x, 6.2, 8)).ring(3.72, .16, O, x, 6.2, 8, PAINT, 36); k.add(new THREE.CylinderGeometry(3.45, 3.45, .5, 28, 1, true), kc, GLOW, M(x, 4.9, 8)); for (let i = 0; i < 6; i++) { const q = i * 1.047; k.bar([x + Math.cos(q) * 3.5, 1.2, 8 + Math.sin(q) * 3.5], [x + Math.cos(q) * 3.3, 6, 8 + Math.sin(q) * 3.3], .2, G, PAINT, 8); } k.pipe([[x, 2.6, 8], [x, 2, 5], [x, 5.4, 1], [x, 5.4, 0]], .28); }
      // Pipe rack through the middle.
      for (const x of [-14, -7, 0, 7, 14]) k.bar([x, 1.4, -2], [x, 6.4, -2], .22, O, PAINT, 8).bar([x, 1.4, 1.4], [x, 6.4, 1.4], .22, O, PAINT, 8).box(.4, .4, 4, O, x, 6.2, -.3, 0, PAINT, .05); for (let i = 0; i < 5; i++) k.pipe([[-15.5, 6.7, -1.7 + i * .7], [0, 6.7, -1.7 + i * .7], [15.5, 6.7, -1.7 + i * .7]], .2 + (i % 2) * .08, [ST, TE, ST, O, W][i], i % 2 ? PAINT : STEEL); for (const x of [-9, -2.5, 3]) k.pipe([[x, 13, -5], [x + 1, 11, -3], [x + 1, 6.7, -1.5]], .25);
      // Flare stack and pump house.
      k.lattice(13, -10, 1.4, 25, 1.7, .5, 3, 8, .16, O, ST).cyl(.35, .35, 26, ST, 13, 14, -10, STEEL, 10).cyl(.7, .4, 1.4, D, 13, 27.4, -10, STEEL, 14); k.house(11, 1.6, 8, 3.8, 5, TE, 0, O); k.lamp(16, 13, 11, -2.2).lamp(-16, 13, 11, -.8); return k;
    }, o.kind));
    g.add(cones([[14.9, 11, 11.5], [-14.7, 11, 11.6]])); const l = [halo(o.glowT, [1, .75, .42], 9, 14.9, 11.2, 11.5), halo(o.glowT, [1, .75, .42], 9, -14.7, 11.2, 11.6)], f = halo(o.glowT, [1, .5, .15], 9, 13, 29.5, -10), f2 = halo(o.glowT, [1, .85, .5], 4, 13, 28.6, -10); g.add(...l, f, f2); const smoke = puffs(8, [.42, .40, .40], .5, 26, 3.6, .1, false); smoke.position.set(13, 31, -10); g.add(smoke);
    return {g, tick(t) { l[0].material.opacity = l[1].material.opacity = .9 * (1 - U.uDay.value); const k = 1 + .18 * Math.sin(t * 17) + .12 * Math.sin(t * 29); f.scale.set(9 * k, 12 * k, 1); f2.scale.set(3.6 * k, 6 * k, 1); }};
  },
  market(o) {
    const g = new THREE.Group(), sl = o.slope || FLAT, cols = [[1, .36, .10], [.10, .52, 1], [.50, .20, 1], [1, .70, .10]];
    g.add(solid('market', sl, () => {
      const k = new Kit(); k.cyl(18, 18.6, 1.4 + DEEP, CN, 0, .7 - DEEP / 2, 0, CONC, 40).cyl(9.5, 10, 6.4, W, 0, 4.6, 0, PAINT, 32).cyl(11.6, 11.6, .7, O, 0, 8, 0, PAINT, 32).cyl(7, 8.4, 3, W, 0, 9.8, 0, PAINT, 32).cyl(7.2, 7.2, .5, TE, 0, 11.5, 0, PAINT, 32).add(new THREE.SphereGeometry(5.6, 30, 10, 0, 6.2832, 0, 1.5708), D, GLASS, M(0, 11.7, 0, 0, 0, 0, 1, .62, 1));
      for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * 6.2832; k.box(2.6, 2.6, .3, D, Math.sin(a) * 9.78, 5, Math.cos(a) * 9.78, a, GLASS, .05).box(.4, 6.2, .5, G, Math.sin(a + .196) * 9.8, 4.6, Math.cos(a + .196) * 9.8, a + .196, PAINT, .08); if (i % 2) k.lit(1.5, .7, .1, Math.sin(a) * 7.9, 10, Math.cos(a) * 7.9, [1, .8, .5], a); }
      // Four stalls, one for each resource, under coloured awnings.
      for (let i = 0; i < 4; i++) { const a = i * 1.5708 + .785, s = Math.sin(a), c = Math.cos(a), x = s * 14, z = c * 14, q = cols[i]; k.box(5.6, 1.1, 1.4, W, x, 2, z, a, PAINT, .12).box(6.4, .25, 3.8, q.map(v => v * .7), x, 5.1, z, a, PAINT, .08, .22).lit(5.4, .16, .1, x + s * 1.85, 4.5, z + c * 1.85, q, a); for (const e of [1, -1]) k.bar([x + c * 2.8 * e + s * 1.4, 1.4, z - s * 2.8 * e + c * 1.4], [x + c * 2.8 * e + s * 1.4, 4.9, z - s * 2.8 * e + c * 1.4], .1, G, PAINT, 6); for (let j = 0; j < 4; j++) k.box(1, .8, .9, j % 2 ? q.map(v => v * .6) : ST, x + c * (j * 1.25 - 1.9), 2.95, z - s * (j * 1.25 - 1.9), a, j % 2 ? PAINT : STEEL, .1); }
      // Sign tower.
      k.box(2.4, 12, 1.2, G, 0, 18, 0, 0, PAINT, .2); for (let i = 0; i < 4; i++) k.lit(1.8, 1.9, 1.36, 0, 14.4 + i * 2.6, 0, cols[i]); k.bar([0, 24, 0], [0, 28, 0], .1).bulb(.35, 0, 28.2, 0).lamp(13, -9, 9, -.6).lamp(-13, 9, 9, 2.6); return k;
    }));
    // A small trader hops between the roof and the sky.
    const ship = solid('trader', sl, () => { const k = new Kit(); k.box(4, 2.4, 8, W, 0, 0, 0, 0, PAINT, .7).box(3, 1.5, 2.6, D, 0, .8, -3.2, 0, GLASS, .5).box(4.2, .5, 2.4, O, 0, .6, 1.4, 0, PAINT, .12); for (const s of [1, -1]) k.box(3.4, .35, 3, TE, s * 3.4, .2, 1, 0, PAINT, .12).cyl(1, 1.15, 3, G, s * 4.8, .1, 1.2, STEEL, 16).cyl(.8, .8, .2, [.5, .85, 1], s * 4.8, -1.5, 1.2, GLOW, 14).bar([s * 1.4, -1, -2], [s * 1.7, -2.2, -2], .14); return k; }, 'none', 8); g.add(ship);
    g.add(cones([[14.6, 9, -10.1], [-14.6, 9, 10]])); const l = [halo(o.glowT, [1, .75, .42], 8, 14.6, 9.2, -10.1), halo(o.glowT, [1, .75, .42], 8, -14.6, 9.2, 10)], jet = halo(o.glowT, [.5, .8, 1], 9, 0, -2, 1.2); g.add(...l); ship.add(jet);
    return {g, tick(t) { l[0].material.opacity = l[1].material.opacity = .9 * (1 - U.uDay.value); const u = (t / 38) % 1, v = u < .55 ? 0 : u < .775 ? (u - .55) / .225 : (1 - u) / .225, e = v * v * (3 - 2 * v); ship.position.set(-22 - e * 520, 3.6 + Math.min(1, v * 6) * 24 + e * 160, 12 + e * 420); ship.rotation.set(v > .15 ? .12 : 0, u < .775 ? 1.0 : 1.0 + Math.PI * Math.min(1, (u - .775) * 20) * (v > .05 ? 1 : v * 20), 0); jet.material.opacity = v > 0 ? .8 : 0; }};
  },
  hangar(o) {
    const g = new THREE.Group(), sl = o.slope || FLAT, R0 = 13;
    g.add(solid('hangar', sl, () => {
      const k = new Kit(); k.box(36, DEEP + 1.4, 34, CN, 0, .7 - DEEP / 2, 0, 0, CONC, .5).box(12, .06, 14, D, 0, 1.44, 12, 0, CONC, .02); for (const x of [-6.2, 6.2]) k.box(.5, .08, 28, YE, x, 1.46, 2, 0, HAZ, .02);
      // Arched hall made of plates and ribs, open to the front.
      for (let i = 0; i < 15; i++) { const a = (i + .5) / 15 * Math.PI, x = Math.cos(a) * R0, y = 1.4 + Math.sin(a) * R0 * .92; k.box(2.75, .5, 21, i % 5 === 2 ? TE : W, x, y, -5, 0, PAINT, .1, 0, a + 1.5708); }
      for (let j = 0; j < 5; j++) for (let i = 0; i < 15; i++) { const a = i / 15 * Math.PI, b = (i + 1) / 15 * Math.PI, z = -15 + j * 5.1; k.bar([Math.cos(a) * 13.5, 1.4 + Math.sin(a) * 12.45, z], [Math.cos(b) * 13.5, 1.4 + Math.sin(b) * 12.45, z], .28, j === 4 ? O : G, PAINT, 6); }
      k.box(23, 9.4, .5, W, 0, 5.6, -15.2, 0, PAINT, .2).box(15, 3, .5, W, 0, 11.4, -15.2, 0, PAINT, .2); for (let i = 0; i < 5; i++) k.lit(2.6, .22, .3, -8 + i * 4, 10.6, -14.8, [1, .92, .75]); for (const x of [-9.6, 9.6]) for (let i = 0; i < 4; i++) k.lit(.25, .2, 3, x, 8.9, -12.5 + i * 4.6, [1, .92, .75]);
      // A ship under work, a gantry crane and tool racks.
      k.add(new THREE.CylinderGeometry(.35, 1.6, 6, 18), W, PAINT, M(0, 4.3, .5, -Math.PI / 2)).add(new THREE.CylinderGeometry(1.6, 1.9, 7, 18), W, PAINT, M(0, 4.3, -6, -Math.PI / 2)).box(12, .4, 3.4, TE, 0, 4, -6.6, 0, PAINT, .12).box(.3, 3, 2.6, O, 1.8, 6, -8.6, 0, PAINT, .1, 0, -.35).box(.3, 3, 2.6, O, -1.8, 6, -8.6, 0, PAINT, .1, 0, .35).cyl(1.3, 1.6, 1, D, 0, 4.3, -10, STEEL, 18, Math.PI / 2); for (const x of [-3.6, 3.6]) k.bar([x, 1.4, -6.6], [x, 3.8, -6.6], .3, YE, PAINT, 8); k.bar([0, 1.4, -1], [0, 3.2, -1], .25, YE, PAINT, 8);
      for (const x of [-15.4, 15.4]) for (const z of [4, 14]) k.bar([x, 1.4, z], [x, 16, z], .4, YE, PAINT, 8); for (const x of [-15.4, 15.4]) k.box(.8, .9, 13, YE, x, 16.2, 9, 0, PAINT, .1); k.box(32, 1.1, 1, YE, 0, 17, 8, 0, PAINT, .12).box(2.4, 1.4, 2, D, 5, 16.2, 8, 0, STEEL, .15).bar([5, 15.4, 8], [5, 7, 8], .09).box(3, 1.6, 2.2, G, 5, 6.2, 8, 0, STEEL, .2); k.bulb(.3, -15.4, 17.2, 14).bulb(.3, 15.4, 17.2, 14);
      for (let i = 0; i < 6; i++) k.box(1.8, 1.5, 1.6, [O, G, TE][i % 3], -16 + (i % 2) * 2.1, 2.1, -12 + (i >> 1) * 2.4, 0, PAINT, .1); k.cyl(1.2, 1.2, 3.4, O, 15.8, 3, -10, PAINT, 16).cyl(1.2, 1.2, 3.4, TE, 15.8, 3, -7, PAINT, 16); return k;
    }));
    const inside = halo(o.glowT, [1, .82, .55], 30, 0, 7, -4), weld = halo(o.glowT, [.6, .85, 1], 7, 2.2, 4.4, -3.4); g.add(inside, weld);
    return {g, tick(t) { inside.material.opacity = .10 + .32 * (1 - U.uDay.value); weld.material.opacity = Math.sin(t * .7) > .2 ? .35 + .65 * Math.abs(Math.sin(t * 43) * Math.sin(t * 31)) : 0; }};
  },
  school(o) {
    const g = new THREE.Group(), sl = o.slope || FLAT;
    g.add(solid('school', sl, () => {
      const k = new Kit(); k.box(34, DEEP + 1.2, 28, CN, 0, .6 - DEEP / 2, 0, 0, CONC, .5); for (let i = 0; i < 7; i++) k.box(1.6, .05, .5, W, -13 + i * 3, 1.22, 9, 0, PAINT, .02);
      // Control tower with a slanted glass cab.
      k.cyl(2.5, 3.3, 17, W, -9, 9.7, -5, PAINT, 24).cyl(5, 3, 2.4, G, -9, 19.2, -5, PAINT, 24).cyl(5.6, 4.7, 3.2, D, -9, 22, -5, GLASS, 24).cyl(5.9, 5.9, .7, O, -9, 23.9, -5, PAINT, 24).cyl(3, 4.6, 1, W, -9, 24.7, -5, PAINT, 24).ringRail(-9, 20.4, -5, 5.6, 14); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; k.bar([-9 + Math.cos(a) * 4.75, 20.4, -5 + Math.sin(a) * 4.75], [-9 + Math.cos(a) * 5.65, 23.6, -5 + Math.sin(a) * 5.65], .1, W, PAINT, 5); } for (const y of [5, 10, 15]) k.ring(3.32 - y * .045, .16, O, -9, y, -5, PAINT, 30); k.bar([-9, 25, -5], [-9, 31, -5], .1).bulb(.3, -9, 31.2, -5);
      k.house(5, -6, 16, 5, 9, W, 0, TE);
      // Practice ring on a frame, windsock mast and two trainers.
      k.add(new THREE.TorusGeometry(4, .28, 8, 40), [.35, .85, 1], GLOW, M(11, 8.2, 8, 0, .5)).bar([11, 1.2, 8], [11, 4, 8], .3, G, PAINT, 8).cyl(1.6, 1.8, .6, G, 11, 1.5, 8, STEEL, 16);
      for (const x of [-10, -2]) { k.add(new THREE.CylinderGeometry(.18, .85, 3.4, 16), W, PAINT, M(x, 2.7, 5, -Math.PI / 2)).add(new THREE.CylinderGeometry(.85, .6, 3, 16), O, PAINT, M(x, 2.7, 8.2, -Math.PI / 2)).box(6, .2, 1.7, W, x, 2.6, 7.6, 0, PAINT, .08).box(.18, 1.5, 1.3, TE, x, 3.9, 9.2, 0, PAINT, .06).box(.9, .7, 1.7, D, x, 3.4, 5.9, 0, GLASS, .3); for (const s of [1, -1]) k.bar([x + s, 1.2, 8], [x + s * .5, 2.3, 8], .1); k.bar([x, 1.2, 5], [x, 2.2, 5], .1); }
      k.bar([3, 1.2, 11], [3, 9, 11], .12, W, PAINT, 8).lamp(15, -11, 10, 2.4).lamp(-15, 11, 10, -.8); return k;
    }));
    const sock = solid('sock', sl, () => { const k = new Kit(); for (let i = 0; i < 5; i++) k.add(new THREE.CylinderGeometry(.62 - i * .09, .72 - i * .09, 1, 14, 1, true), i % 2 ? W : O, PAINT, M(0, 0, -.5 - i, -Math.PI / 2)); return k; }, 'none', 9); sock.position.set(3, 8.9, 11); g.add(sock);
    g.add(cones([[13.6, 10, -9.7], [-13.7, 10, 9.6]])); const l = [halo(o.glowT, [1, .75, .42], 8, 13.6, 10.2, -9.7), halo(o.glowT, [1, .75, .42], 8, -13.7, 10.2, 9.6)], ring = halo(o.glowT, [.35, .85, 1], 13, 11, 8.2, 8); g.add(...l, ring);
    return {g, tick(t) { l[0].material.opacity = l[1].material.opacity = .9 * (1 - U.uDay.value); ring.material.opacity = .25 + .15 * Math.sin(t * 2); sock.rotation.set(.18 + Math.sin(t * 2.3) * .08, .8 + Math.sin(t * .5) * .35, 0); }};
  },
  // Building slip of the new ship beside the hangar. o.ship: the model standing on it.
  dock(o) {
    const g = new THREE.Group(), sl = o.slope || FLAT; g.add(solid('dock', sl, () => {
      const k = new Kit(); k.box(31, DEEP + 1.4, 30, CN, 0, .7 - DEEP / 2, 0, 0, CONC, .5); for (const z of [15.05, -15.05]) k.box(29, .5, .15, YE, 0, 1, z, 0, HAZ, .03); for (const x of [-4.3, 4.3]) k.box(1.9, .06, 25, D, x, 1.43, 0, 0, STEEL, .02).box(.16, .07, 25, YE, x - 1.1, 1.44, 0, 0, HAZ, .02).box(.16, .07, 25, YE, x + 1.1, 1.44, 0, 0, HAZ, .02);
      // Two service towers with working platforms and one crane beam over the slip.
      for (const s of [1, -1]) { k.lattice(s * 13.6, 3, 1.4, 15, 1.1, 1.1, 3, 5, .16, s > 0 ? O : YE, ST); k.box(3.2, .25, 5, G, s * 13, 9.4, 3, 0, STEEL, .05).box(3.2, .25, 5, G, s * 13, 5.6, 3, 0, STEEL, .05); for (const y of [5.7, 9.5]) for (const z of [.6, 5.4]) k.bar([s * 11.5, y, z], [s * 11.5, y + 1.1, z], .06, YE, PAINT, 5).bar([s * 11.5, y + 1.1, .6], [s * 11.5, y + 1.1, 5.4], .05, YE, PAINT, 5); k.bulb(.3, s * 13.6, 18.2, 3); k.cyl(1, 1, 2.6, s > 0 ? TE : O, s * 12.8, 2.7, -9, PAINT, 16).box(2, 1.5, 1.8, s > 0 ? O : G, s * 12.6, 2.1, 11, .2, PAINT, .1); }
      k.box(29, 1, 1.1, YE, 0, 16.6, 3, 0, PAINT, .12).box(2.2, 1.2, 1.8, D, -3.5, 15.7, 3, 0, STEEL, .15).bar([-3.5, 15, 3], [-3.5, 11.2, 3], .08).box(1.2, .5, 1.2, O, -3.5, 11, 3, 0, PAINT, .1);
      for (const [x, z] of [[-14, -13], [14, -13], [-14, 13], [14, 13]]) k.cyl(.25, .3, .5, D, x, 1.6, z, STEEL, 8).bulb(.2, x, 1.95, z, [.35, 1, .8]); return k;
    }));
    if (o.ship) { o.ship.position.set(0, 1.4 + 2.05, 0); g.add(o.ship); } const weld = halo(o.glowT, [.6, .85, 1], 6, 3.2, 4.6, 2), top = halo(o.glowT, [1, .75, .42], 26, 0, 12, 0); g.add(weld, top); let last = 0;
    return {g, tick(t) { top.material.opacity = .30 * (1 - U.uDay.value); weld.material.opacity = o.busy && Math.sin(t * .9) > 0 ? .3 + .7 * Math.abs(Math.sin(t * 47) * Math.sin(t * 29)) : 0; if (o.ship) { o.ship.userData.step(Math.min(.05, Math.max(0, t - last)), 0, 0, 0, 0, 0, 0, true); last = t; } }};
  },
  yard(o) {
    const g = new THREE.Group(), H = o.H; g.add(solid('yard', o.slope || FLAT, () => { const k = new Kit(), r = rnd(21); for (let i = 0; i < 9; i++) { const x = -30 + (i % 3) * 2.8, z = 27 + (i / 3 | 0) * 2.6; k.box(2.1, 1.6, 1.8, [O, G, TE, W][i % 4], x, .7, z, r() * .4, PAINT, .1); } for (let i = 0; i < 7; i++) k.cyl(.6, .6, 1.6, i % 2 ? O : TE, 27 + (i % 3) * 1.5, .8, 24 + (i / 3 | 0) * 1.5, PAINT, 14); return k; }));
    const car = solid('rover', o.slope || FLAT, () => { const k = new Kit(); k.box(2.8, .5, 5.4, G, 0, 1.3, 0, 0, STEEL, .15).box(2.7, 1.7, 2.6, W, 0, 2.3, -1.1, 0, PAINT, .4).box(2.75, .9, 1.7, D, 0, 2.6, -1.7, 0, GLASS, .35).box(2.6, 1, 2.3, O, 0, 1.9, 1.5, 0, PAINT, .15).bar([1.1, 3, -.2], [1.1, 5, -.2], .05).lit(.5, .25, .1, .9, 1.7, -2.75, [1, .95, .8]).lit(.5, .25, .1, -.9, 1.7, -2.75, [1, .95, .8]).lit(2.4, .12, .08, 0, 1.6, 2.72, [1, .15, .08]); for (const s of [1, -1]) for (const z of [-1.9, 0, 1.9]) k.add(new THREE.CylinderGeometry(.72, .72, .55, 16), D, CONC, M(s * 1.55, .72, z, 0, 0, Math.PI / 2)).add(new THREE.CylinderGeometry(.34, .34, .6, 10), ST, STEEL, M(s * 1.55, .72, z, 0, 0, Math.PI / 2)); return k; }); g.add(car);
    // Closed route round the site; heights are sampled once.
    const N = 160, R = new Float32Array(N * 3), KEY = [[-30, 14], [-34, -4], [-28, -34], [0, -42], [34, -38], [36, 6], [34, 34], [22, 47], [-20, 46], [-34, 34]]; { const cu = new THREE.CatmullRomCurve3(KEY.map(p => new THREE.Vector3(p[0], 0, p[1])), true); for (let i = 0; i < N; i++) { const p = cu.getPointAt(i / N); R[i * 3] = p.x; R[i * 3 + 1] = H(p.x, p.z); R[i * 3 + 2] = p.z; } }
    const men = [], man = (x, z, c) => { const m = solid('man' + c, FLAT, () => { const k = new Kit(), S = c ? O : W; k.add(new THREE.SphereGeometry(.34, 14, 10), S, PAINT, M(0, 1.78, 0)).add(new THREE.SphereGeometry(.27, 12, 8), D, GLASS, M(0, 1.79, -.13)).box(.66, .78, .44, S, 0, 1.1, 0, 0, PAINT, .14).box(.52, .7, .3, G, 0, 1.18, .34, 0, PAINT, .08).box(.17, .7, .2, S, .45, 1.08, -.05, 0, PAINT, .06).box(.17, .7, .2, S, -.45, 1.08, -.05, 0, PAINT, .06).lit(.3, .06, .04, 0, 1.45, -.24, [.4, 1, .9]); return k; }); const legs = []; for (const s of [1, -1]) { const l = solid('leg' + c, FLAT, () => new Kit().box(.24, .78, .28, c ? O : W, 0, -.36, 0, 0, PAINT, .06).box(.26, .16, .42, D, 0, -.74, -.05, 0, CONC, .04), 'none', .8); l.position.set(s * .18, .8, 0); m.add(l); legs.push(l); } const y0 = H(x, z); m.position.set(x, y0, z); g.add(m); men.push({m, legs, x, z, y0, y1: H(x + 9, z + 5)}); }; man(-19, 21, 0); man(-9, 46, 1); man(20, 40, 0);
    return {g, tick(t) {
      const u = (t * .0105 % 1) * N, i = u | 0, f = u - i, a = i * 3, b = (i + 1) % N * 3, c = (i + 3) % N * 3; car.position.set(R[a] + (R[b] - R[a]) * f, R[a + 1] + (R[b + 1] - R[a + 1]) * f, R[a + 2] + (R[b + 2] - R[a + 2]) * f); const h = Math.atan2(-(R[c] - R[a]), -(R[c + 2] - R[a + 2])); let d = h - car.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); car.rotation.y += d * .06;
      // Workers walk 10 m back and forth with pauses.
      for (let j = 0; j < men.length; j++) { const q = men[j], p = (t / 26 + j * .37) % 1, w = p < .3 ? p / .3 : p < .5 ? 1 : p < .8 ? 1 - (p - .5) / .3 : 0, walk = p < .3 || p > .5 && p < .8; q.m.position.set(q.x + 9 * w, q.y0 + (q.y1 - q.y0) * w + (walk ? Math.abs(Math.sin(t * 5)) * .05 : 0), q.z + 5 * w); q.m.rotation.y = p < .5 ? -2.08 : 1.06; const s = walk ? Math.sin(t * 5 + j) * .55 : 0; q.legs[0].rotation.x = s; q.legs[1].rotation.x = -s; }
    }};
  },
  // Untouched deposit: a different formation for each resource.
  ore(o) {
    const {kind, glowT} = o, g = new THREE.Group(); g.add(solid('ore' + kind, o.slope || FLAT, () => { const k = new Kit(); ORE[kind](k, rnd(kind.length + 7)); return k; }, kind)); const h = oreEffects(g, kind, glowT);
    return {g, tick(t) { h.material.opacity = (.10 + .30 * (1 - U.uDay.value)) * (1 + .2 * Math.sin(t * 1.7)); }};
  },
};
// Where the modules stand around the deposit; the landing plate is in front (+z).
export const SPOT = {focus: [64, 34], dock: [52, 82], mine: [0, 0], radar: [-52, -22], lab: [58, -26], pad: [-62, 34], mast: [12, -66], plate: [0, 62]};
