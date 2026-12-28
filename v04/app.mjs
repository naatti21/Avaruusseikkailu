// Avaruusseikkailu 0.4 "Löytöretki": fly from orbit down to planet Ilmatar and explore.
// Rendering: the planet is a camera-centred clipmap of 12 grid levels whose heights come from the
// GLSL terrain function, bent onto the sphere in the vertex shader (no loading screens or cuts).
import * as T from './terrain.mjs';
import * as G from './game.mjs';
const THREE = window.THREE;
const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const LOW = Q.get('quality') === 'low' || (Q.get('quality') !== 'high' && (navigator.hardwareConcurrency || 4) <= 4);
const SHOW_FPS = Q.has('fps');

// ---------- Renderer ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
const MAX_PR = Math.min(devicePixelRatio || 1, LOW ? 1 : 1.75); let pr = Math.min(MAX_PR, 1.25); renderer.setPixelRatio(pr);
renderer.setClearColor(0x000000);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(64, 1, 1, 2.5e6);
scene.add(cam);
const SUN = new THREE.Vector3(.55, .30, -.78).normalize();
const U = {uCam: {value: new THREE.Vector2()}, uCamY: {value: 0}, uSun: {value: SUN}, uTime: {value: 0}};

const SKY = T.GLSL + `
uniform vec3 uSun;uniform float uCamY;uniform float uTime;uniform vec2 uCam;
vec3 tm(vec3 c){c=1.-exp(-c*1.35);float l=dot(c,vec3(.299,.587,.114));c=max(mix(vec3(l),c,1.18),0.);return mix(c,c*c*(3.-2.*c),.35);}
float atmA(float hc){return exp(-max(hc,0.)/9000.);}
vec3 fogCol(vec3 d,float hc){
 float a=atmA(hc);float dip=acos(clamp(PR/(PR+max(hc,0.)),0.,1.));float e=d.y+sin(dip);
 float su=max(dot(d,uSun),0.);float low=1.-smoothstep(0.,.45,uSun.y);
 vec3 hor=mix(vec3(.56,.74,.84),vec3(1.,.66,.42),low*pow(su,3.)*.85);vec3 zen=vec3(.10,.30,.58);
 vec3 c=mix(hor,zen,pow(clamp(e,0.,1.),.5))*a;
 vec2 hz=normalize(vec2(d.x,d.z)+1e-5);float side=smoothstep(-.6,.4,dot(hz,normalize(uSun.xz)));
 c+=hor*(exp(-abs(e)*mix(10.,22.,1.-a))*.8+exp(-abs(e)*90.)*.6)*(1.-a)*(.25+.85*side);
 c+=vec3(1.,.82,.58)*pow(su,8.)*.4*(.25+a);
 return c;}
`;

// ---------- Sky ----------
const skyMat = new THREE.ShaderMaterial({uniforms: U, depthWrite: false, depthTest: false, side: THREE.BackSide,
  vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: `precision highp float;varying vec3 vD;` + SKY + `
const vec3 GG=vec3(-.62,.36,-.70);const vec3 MOON=vec3(.35,.55,.76);
void main(){vec3 d=normalize(vD);float a=atmA(uCamY);vec3 c=fogCol(d,uCamY);
 float su=max(dot(d,uSun),0.);c+=vec3(1.,.93,.8)*smoothstep(.9994,.9997,su)*6.;
 vec3 C=normalize(GG);float r=.15;float b=dot(d,C);float disc=b*b-1.+r*r;vec3 Nr=normalize(vec3(.28,1.,.32));
 float dn=dot(d,Nr);float tr=abs(dn)>1e-4?dot(C,Nr)/dn:-1.;vec3 P=d*tr-C;float rr=length(P)/r;
 float ring=tr>0.&&dot(d,C)>0.?smoothstep(1.35,1.42,rr)*(1.-smoothstep(2.15,2.3,rr))*(.55+.45*sin(rr*41.))*(.65+.35*sin(rr*9.)):0.;
 float tp=disc>0.?b-sqrt(disc):1e9;if(tp<0.){disc=-1.;tp=1e9;}float vis=1.-a*.72;
 if(disc>0.){vec3 n=(d*tp-C)/r;float lat=dot(n,Nr);float bd=sin(lat*21.+vn(vec2(lat*26.,atan(n.x,n.z)*2.))*1.6);
  vec3 pc=mix(vec3(.72,.50,.34),vec3(.95,.84,.66),bd*.5+.5);pc*=smoothstep(-.2,.45,dot(n,uSun))*.95+.03;
  if(ring>0.&&tr<tp)pc=mix(pc,vec3(.86,.8,.68)*.8,ring*.8);
  c=mix(c,pc+c*.35,vis);
 }else if(ring>0.)c=mix(c,vec3(.86,.8,.68)*.85+c*.3,ring*.8*vis);
 vec3 M=normalize(MOON);float mb=dot(d,M);float md=mb*mb-1.+.0004;
 if(md>0.&&mb>0.){vec3 n=(d*(mb-sqrt(md))-M)/.02;c=mix(c,vec3(.8,.8,.82)*(.05+max(dot(n,uSun),0.))+c*.3,vis);}
 vec3 q=d*320.;vec3 ce=floor(q);float h=hash(ce.xy+ce.z*31.7);
 float st=step(.9975,h)*smoothstep(.45,.0,length(fract(q)-.5))*(.4+hash(ce.zy)*1.2);
 c+=vec3(st)*pow(1.-a,3.)*(disc>0.?0.:1.);
 gl_FragColor=vec4(tm(c),1.);}`});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1e6, 32, 16), skyMat);
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

// ---------- Terrain clipmap ----------
// Low quality uses coarser rings but one more level, so the surface still reaches the horizon from orbit.
const N = LOW ? 48 : 64, LEVELS = LOW ? 13 : 12, C0 = 4;
const gridGeo = new THREE.PlaneGeometry(N, N, N, N); gridGeo.rotateX(-Math.PI / 2);
const terrVS = `precision highp float;
uniform float uC;uniform vec2 uSnap;
varying vec3 vP,vN,vUp;varying vec2 vAbs;varying float vH,vSl;varying vec4 vW,vM;
` + SKY + `
void main(){
 vec2 a=uSnap+position.xz*uC;vec2 dc=abs(a-uCam);float cd=max(dc.x,dc.y);
 float k=clamp((cd/(${N / 2}.*uC)-.72)/.2,0.,1.);a-=mod(a,2.*uC)*k;
 float h=terrain(a,vW,vM);float e=uC;
 float hx=terrainH(a+vec2(e,0.)),hz=terrainH(a+vec2(0.,e));
 vec3 nf=normalize(vec3(h-hx,e,h-hz));
 if(h<0.)nf=vec3(0.,1.,0.);
 vSl=nf.y;vH=h;vAbs=a;
 vec2 rel=a-uCam;float d=length(rel);float th=d/PR;vec2 dir=d>0.?rel/d:vec2(1.,0.);
 float s=sin(th),c=cos(th);
 vUp=vec3(dir.x*s,c,dir.y*s);vec3 er=vec3(dir.x*c,-s,dir.y*c),ep=vec3(-dir.y,0.,dir.x);
 vN=vUp*nf.y+er*(nf.x*dir.x+nf.z*dir.y)+ep*(-nf.x*dir.y+nf.z*dir.x);
 vP=curve(rel,max(h,0.));
 gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
 if(th>1.35)gl_Position=vec4(0.,0.,2.,1.);
}`;
const terrFS = `precision highp float;
uniform vec3 uHole;
varying vec3 vP,vN,vUp;varying vec2 vAbs;varying float vH,vSl;varying vec4 vW,vM;
` + SKY + `
void main(){
 if(uHole.z>0.&&abs(vAbs.x-uHole.x)<uHole.z&&abs(vAbs.y-uHole.y)<uHole.z)discard;
 vec3 V=vP-vec3(0.,uCamY,0.);float L=length(V);vec3 vd=V/L;float fd=smoothstep(2500.,200.,L);
 vec3 N=normalize(vN),up=normalize(vUp);
 if(fd>0.&&vH>0.){vec2 q=vAbs/7.;float b0=vn(q),bx=vn(q+vec2(.35,0.)),bz=vn(q+vec2(0.,.35));
  vec2 q2=vAbs/38.;float c0=vn(q2),cx=vn(q2+vec2(.35,0.)),cz=vn(q2+vec2(0.,.35));
  N=normalize(N+vec3(b0-bx+(c0-cx)*1.6,0.,b0-bz+(c0-cz)*1.6)*fd*(1.2-.6*vSl));}
 float n=vn(vAbs/45.)*.5*smoothstep(12000.,1500.,L)+vn(vAbs/9.)*.3*fd+vn(vAbs/420.)*.4;
 float sl=vSl+n*.05;
 float wi=vW.x,wc=vW.y,wk=vW.z,wv=vW.w,wg=vM.w,wp=max(0.,1.-wi-wc-wk-wv-wg);
 vec3 rock=mix(vec3(.30,.28,.26),vec3(.42,.39,.35),n*.5+.5);
 vec3 cP=mix(rock,mix(vec3(.10,.28,.20),vec3(.30,.44,.20),n*.5+.5),smoothstep(.74,.86,sl));
 vec3 cG=mix(vec3(.66,.60,.48),vec3(.86,.80,.68),n*.5+.5);
 float pn=vn(vAbs/55.+vec2(3.,1.))*smoothstep(4000.,1000.,length(vAbs-B_GEY));float pool=smoothstep(.55,.6,pn);cG=mix(cG,vec3(.95,.55,.18),smoothstep(.4,.55,pn)*(1.-pool)*.8);
 cG=mix(cG,vec3(.08,.55,.62),pool);
 vec3 cI=mix(vec3(.50,.66,.80),vec3(.90,.94,1.),smoothstep(.70,.86,sl));
 float lake=vM.x;float cr=1.-smoothstep(0.,.05,abs(vn(vAbs/30.)));float eye=length(vAbs-B_ICE);
 vec3 lc=mix(vec3(.38,.62,.80),vec3(.16,.34,.55),smoothstep(300.,0.,abs(eye-1400.+vn(vAbs/200.)*150.)));
 cI=mix(cI,mix(lc,vec3(.9,.97,1.),cr*.55),lake);
 vec3 cC=mix(vec3(.14,.10,.22),vec3(.52,.42,.70),smoothstep(.68,.88,sl));
 float vein=(1.-smoothstep(0.,.035,abs(vn(vAbs/90.))))*(1.-smoothstep(.85,.95,sl));
 float bands=sin(vH*.075+n*2.2)*.5+.5;
 vec3 cK=mix(mix(vec3(.50,.20,.10),vec3(.80,.48,.24),bands),vec3(.82,.62,.42),smoothstep(.88,.96,sl));
 vec3 cV=mix(vec3(.06,.055,.055),vec3(.24,.22,.21),smoothstep(.6,.9,sl)*(n*.5+.5));
 vec3 col=cP*wp+cG*wg+cI*wi+cC*wc+cK*wk+cV*wv;
 float snow=smoothstep(820.,1050.,vH+n*90.)*smoothstep(.6,.8,sl)*(1.-wv);col=mix(col,vec3(.92,.95,.98),snow);
 float land=vM.z;col=mix(col,vec3(.78,.72,.56),smoothstep(14.,4.,vH)*step(0.,vH)*land*(1.-lake));
 vec3 em=vec3(0.);
 em+=vec3(.55,.25,.95)*vein*wc*1.4;
 float lava=vM.y;float lf=.75+.25*sin(uTime*1.7+vn(vAbs/60.+uTime*.05)*6.);
 col=mix(col,vec3(.05,.03,.02),lava*.6);em+=vec3(1.,.30,.05)*lava*lf*1.8*mix(1.,smoothstep(.3,.7,vn(vAbs/25.+uTime*.02)*.5+.6),fd);
 float spec=0.;
 if(vH<0.){float dep=-vH;
  col=mix(vec3(.05,.33,.38),vec3(.01,.07,.12),smoothstep(0.,140.,dep));
  vec2 wv2=vec2(vn(vAbs/18.+uTime*.25),vn(vAbs/18.-uTime*.2+5.));
  N=normalize(up+vec3(wv2.x,0.,wv2.y)*.06);
  float fr=pow(1.-max(dot(-vd,N),0.),4.);col=mix(col,fogCol(reflect(vd,N),0.),.25+.6*fr);
  spec=pow(max(dot(reflect(vd,N),uSun),0.),120.)*1.6;
  col=mix(col,vec3(.85,.9,.9),smoothstep(6.,0.,dep)*.6*(vn(vAbs/12.+uTime*.3)*.5+.5));
 }
 float sunUp=dot(up,uSun);float lit=smoothstep(-.12,.12,sunUp);
 float cs=1.-.55*cloudS(vAbs+uSun.xz/max(uSun.y,.15)*(${T.CLOUD}.-max(vH,0.)),uTime)*smoothstep(${T.CLOUD}.,0.,vH);
 float ao=.65+.35*smoothstep(.55,.95,vSl);
 float dl=max(dot(N,uSun),0.)*lit*cs;
 vec3 amb=vec3(.30,.38,.46)*ao*(.55+.45*N.y)*(.25+.75*smoothstep(-.3,.1,sunUp));
 col=col*(vec3(1.,.9,.76)*1.25*dl+amb)+em+vec3(1.,.9,.75)*spec*lit;
 col=mix(col,fogCol(vd,uCamY),haze(uCamY,max(vH,0.),L));
 gl_FragColor=vec4(tm(col),1.);
}`;
const levels = [];
for (let l = 0; l < LEVELS; l++) {
  const c = C0 * 2 ** l;
  const mat = new THREE.ShaderMaterial({vertexShader: terrVS, fragmentShader: terrFS,
    uniforms: {...U, uC: {value: c}, uSnap: {value: new THREE.Vector2()}, uHole: {value: new THREE.Vector3()}}});
  const m = new THREE.Mesh(gridGeo, mat); m.frustumCulled = false; m.renderOrder = l; scene.add(m);
  levels.push({c, m, mat, snapX: 0, snapZ: 0});
}
function updateLevels(cx, cz, cy) {
  const agl = Math.max(cy, 0);
  const horizon = T.R * Math.acos(T.R / (T.R + agl)) + 40000;
  for (let l = 0; l < LEVELS; l++) {
    const L = levels[l], c = L.c;
    L.snapX = Math.round(cx / (2 * c)) * 2 * c; L.snapZ = Math.round(cz / (2 * c)) * 2 * c;
    L.mat.uniforms.uSnap.value.set(L.snapX, L.snapZ);
    if (l > 0) { const F = levels[l - 1]; L.mat.uniforms.uHole.value.set(F.snapX, F.snapZ, N / 2 * F.c); }
    const inner = l > 0 ? N / 2 * levels[l - 1].c : 0;
    L.m.visible = inner < horizon;
  }
}

// ---------- Clouds ----------
function capGeo(rad, rings, segs, thMax) {
  const pos = [], idx = [];
  pos.push(0, rad - T.R, 0);
  for (let i = 1; i <= rings; i++) {
    const th = thMax * (i / rings) ** 2;
    for (let j = 0; j < segs; j++) { const ph = j / segs * Math.PI * 2; pos.push(Math.sin(th) * Math.cos(ph) * rad, Math.cos(th) * rad - T.R, Math.sin(th) * Math.sin(ph) * rad); }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + (j + 1) % segs, 1 + j);
  for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = 1 + (i - 1) * segs + j, b = 1 + (i - 1) * segs + (j + 1) % segs, c = a + segs, d = b + segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
const cloudFS = `precision highp float;varying vec3 vP;uniform float uAlt,uSeed;` + SKY + `
void main(){vec3 n=normalize(vP+vec3(0.,PR,0.));float th=acos(clamp(n.y,-1.,1.));vec2 dir=length(n.xz)>1e-6?normalize(n.xz):vec2(1.,0.);
 vec2 a=uCam+dir*th*PR;float d=cloudD(a+vec2(uSeed),uTime);if(d<.02)discard;
 vec3 V=vP-vec3(0.,uCamY,0.);float L=length(V);vec3 vd=V/L;
 float above=smoothstep(uAlt-50.,uAlt+50.,uCamY);float sunUp=dot(n,uSun);float lit=smoothstep(-.15,.2,sunUp);
 float edge=vn(a/700.+uTime*.01)*.5+.5;
 vec3 top=mix(vec3(1.,.86,.72),vec3(1.,.98,.95),smoothstep(0.,.5,uSun.y))*(1.05-.25*edge);
 vec3 bot=vec3(.42,.47,.55)*(.8+.4*(1.-d));
 vec3 col=mix(bot,top,above*.85+.15*(1.-d))*(.18+.82*lit);
 col+=vec3(1.,.7,.45)*pow(max(dot(vd,uSun),0.),6.)*.5*(1.-d)*lit;
 col=mix(col,fogCol(vd,uCamY),haze(uCamY,uAlt,L)*.85);
 float al=d*.92*smoothstep(40.,900.,L);
 gl_FragColor=vec4(tm(col),al);}`;
const clouds = [];
for (const [alt, seed] of LOW ? [[T.CLOUD, 0]] : [[T.CLOUD, 0], [T.CLOUD + 380, 0]]) {
  const mat = new THREE.ShaderMaterial({uniforms: {...U, uAlt: {value: alt}, uSeed: {value: seed}}, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: cloudFS});
  const m = new THREE.Mesh(capGeo(T.R + alt, LOW ? 48 : 72, LOW ? 64 : 96, 1.25), mat); m.frustumCulled = false; m.renderOrder = 50; scene.add(m); clouds.push(m);
}

// ---------- Lights, fog for meshes ----------
const sunL = new THREE.DirectionalLight(0xfff0d8, 1.25); sunL.position.copy(SUN).multiplyScalar(100); scene.add(sunL, sunL.target);
scene.add(new THREE.HemisphereLight(0x9fc4d8, 0x40362e, .55));
scene.fog = new THREE.FogExp2(0x9ec2cc, 0);

// ---------- Ship ----------
const ship = new THREE.Group(); scene.add(ship);
const hullM = new THREE.MeshStandardMaterial({color: 0xe8ecef, metalness: .35, roughness: .42});
const darkM = new THREE.MeshStandardMaterial({color: 0x2a3036, metalness: .5, roughness: .5});
const accM = new THREE.MeshStandardMaterial({color: 0xf07a22, metalness: .2, roughness: .5});
const glassM = new THREE.MeshStandardMaterial({color: 0x14303f, metalness: .9, roughness: .12, emissive: 0x05202a});
{
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.75, 1.25, 8, 10), hullM); body.rotation.x = Math.PI / 2; ship.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.75, 4.2, 10), hullM); nose.rotation.x = -Math.PI / 2; nose.position.z = -6.1; ship.add(nose);
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), glassM); can.scale.set(.62, .5, 1.8); can.position.set(0, .7, -3.2); ship.add(can);
  const ws = new THREE.Shape(); ws.moveTo(0, -2.2); ws.lineTo(5.4, 1.8); ws.lineTo(5.4, 2.7); ws.lineTo(0, 3.2); ws.lineTo(0, -2.2);
  const wg = new THREE.ExtrudeGeometry(ws, {depth: .22, bevelEnabled: false}); wg.rotateX(Math.PI / 2);
  for (const sx of [1, -1]) {
    const w = new THREE.Mesh(wg, hullM); w.scale.x = sx; w.position.set(.4 * sx, -.15, 0); w.rotation.z = -.05 * sx; ship.add(w);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(.25, .3, 1.4), accM); tip.position.set(5.75 * sx, -.12, 2.3); ship.add(tip);
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(.55, .62, 4.2, 10), darkM); nac.rotation.x = Math.PI / 2; nac.position.set(1.7 * sx, -.1, 2.6); ship.add(nac);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(.18, 1.7, 2.2), hullM); fin.position.set(.9 * sx, 1.0, 3.2); fin.rotation.z = .35 * sx; fin.rotation.x = .25; ship.add(fin);
  }
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(.35, .1, 5), accM); stripe.position.set(0, .95, 1.2); ship.add(stripe);
}
function glowTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [o, s] of stops) g.addColorStop(o, s);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
const glowT = glowTex([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]);
const smokeT = glowTex([[0, 'rgba(255,255,255,.9)'], [.5, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
const flameM = new THREE.MeshBasicMaterial({color: 0x8fc8ff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false});
const flames = [];
for (const sx of [1, -1]) {
  const f = new THREE.Mesh(new THREE.ConeGeometry(.45, 1, 10, 1, true), flameM); f.rotation.x = Math.PI / 2; f.position.set(1.7 * sx, -.1, 4.7); ship.add(f); flames.push(f);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0x9fd0ff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); s.scale.set(2.4, 2.4, 1); s.position.set(1.7 * sx, -.1, 4.8); ship.add(s); flames.push(s);
}
const plasma = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({color: 0xff7a3a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide}));
plasma.scale.set(4.5, 3, 9); plasma.position.z = -3; ship.add(plasma);

// Ship reflections: the sky rendered once into an environment map.
{
  const envScene = new THREE.Scene(); const sk = new THREE.Mesh(sky.geometry, skyMat); sk.frustumCulled = false; envScene.add(sk);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4e6, 4e6), new THREE.MeshBasicMaterial({color: 0x3a4a40})); ground.rotation.x = -Math.PI / 2; ground.position.y = -2000; envScene.add(ground);
  U.uCamY.value = 1500;
  const rt = new THREE.WebGLCubeRenderTarget(64); const cc = new THREE.CubeCamera(1, 3e6, rt); cc.update(renderer, envScene);
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromCubemap(rt.texture).texture;
  for (const m of [hullM, darkM, accM, glassM]) { m.envMap = env; m.envMapIntensity = .9; m.needsUpdate = true; }
  pm.dispose();
}
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: glowT, color: 0x000000, transparent: true, opacity: .5, depthWrite: false, fog: false}));
shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 20; scene.add(shadow);
const glare = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xffe2b8, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, opacity: .6}));
glare.scale.set(26000, 26000, 1); glare.renderOrder = -5; scene.add(glare);

// ---------- Landmarks ----------
const props = [];       // {g: Group, x, z, y}
const colliders = [];   // flat-space shapes: {k:'cyl', x, z, r, y0, y1} | {k:'arch', ...}
const stdM = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: .8, metalness: .05, ...o});
function place(x, z, y) { const g = new THREE.Group(); scene.add(g); props.push({g, x, z, y}); return g; }
const anim = [];
function buildLandmarks() {
  for (const l of G.LANDMARKS) {
    const gh = T.ground(l.x, l.z);
    if (l.id === 'beacon') {
      const g = place(l.x, l.z, l.alt);
      const m = stdM(0xc9ced4, {metalness: .6, roughness: .35});
      const core = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 40, 12), m); g.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(26, 2.2, 8, 40), m); ring.rotation.x = Math.PI / 2; g.add(ring);
      for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(46, .6, 14), stdM(0x1d3d6e, {metalness: .7, roughness: .3})); p.position.x = s * 52; g.add(p); }
      const light = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xff4a3a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); light.position.y = 24; light.scale.set(30, 30, 1); g.add(light);
      anim.push(t => { light.material.opacity = (Math.sin(t * 3) > .6) ? 1 : .1; g.rotation.y = t * .05; });
    } else if (l.id === 'geyser') {
      const g = place(l.x, l.z, gh);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3, rr = 60 + i * 55, x = Math.cos(a) * rr, z = Math.sin(a) * rr, h0 = T.ground(l.x + x, l.z + z) - gh;
        const base = new THREE.Mesh(new THREE.CylinderGeometry(22, 30, 6, 16), stdM(0xd9c9a0)); base.position.set(x, h0, z); g.add(base);
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 6.4, 16), stdM(0x1aa0b0, {emissive: 0x0a4a55, roughness: .2})); pool.position.set(x, h0 + .2, z); g.add(pool);
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(3, 9, 1, 10, 1, true), new THREE.MeshBasicMaterial({color: 0xe8f6ff, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide}));
        jet.position.set(x, h0, z); g.add(jet);
        const puffs = [];
        for (let k = 0; k < 6; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: smokeT, color: 0xf4f8fa, transparent: true, depthWrite: false})); g.add(s); puffs.push(s); }
        const ph = i * 2.1, per = 7 + i;
        anim.push(t => {
          const c = ((t + ph) % per) / per, on = c < .45 ? Math.sin(c / .45 * Math.PI) : 0, hgt = 10 + 160 * on;
          jet.scale.set(1, hgt, 1); jet.position.y = h0 + hgt / 2; jet.material.opacity = .25 + .45 * on;
          for (let k = 0; k < puffs.length; k++) { const s = puffs[k]; const f = ((t * .25 + k / 6) % 1); s.position.set(x + Math.sin(k * 2 + t * .2) * 10 * f, h0 + 20 + f * (60 + 180 * on), z); const sc = 25 + 70 * f; s.scale.set(sc, sc, 1); s.material.opacity = (1 - f) * (.25 + .5 * on); }
        });
      }
    } else if (l.id === 'lander') {
      const g = place(l.x, l.z, gh - 6);
      const m = stdM(0xb8b2a6, {metalness: .4, roughness: .6}), r = stdM(0x9a4a22);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 18, 12), m); b.position.y = 9; g.add(b);
      const top = new THREE.Mesh(new THREE.ConeGeometry(9, 12, 12), m); top.position.y = 24; g.add(top);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 3, 12), r); band.position.y = 5; g.add(band);
      for (let i = 0; i < 3; i++) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 16, 1.5), m); const a = i * 2.09; leg.position.set(Math.cos(a) * 13, 4, Math.sin(a) * 13); leg.rotation.z = Math.cos(a) * .5; leg.rotation.x = -Math.sin(a) * .5; g.add(leg); }
      g.rotation.z = .22; g.rotation.x = .1;
      colliders.push({k: 'cyl', x: l.x, z: l.z, r: 16, y0: gh - 10, y1: gh + 30});
    } else if (l.id === 'ice') {
      const g = place(l.x, l.z, T.height(l.x, l.z));
      const m = new THREE.MeshStandardMaterial({color: 0x9fd8ff, emissive: 0x1a5a9a, roughness: .15, metalness: .1, transparent: true, opacity: .88});
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, rr = i ? 30 + i * 18 : 0, h = i ? 70 + (9 - i) * 22 : 340;
        const s = new THREE.Mesh(new THREE.ConeGeometry(i ? 12 + (9 - i) * 2 : 30, h, 6), m); s.position.set(Math.cos(a) * rr, h / 2 - 4, Math.sin(a) * rr); s.rotation.z = i ? Math.cos(a) * .25 : 0; s.rotation.x = i ? Math.sin(a) * .25 : 0; g.add(s);
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0x6ab8ff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .5})); glow.position.y = 200; glow.scale.set(420, 420, 1); g.add(glow);
      anim.push(t => { glow.material.opacity = .3 + .15 * Math.sin(t * 1.4); });
      colliders.push({k: 'cyl', x: l.x, z: l.z, r: 34, y0: -100, y1: T.height(l.x, l.z) + 330});
    } else if (l.id === 'crystal') {
      const g = place(l.x, l.z, gh);
      const m = new THREE.MeshStandardMaterial({color: 0xb58cff, emissive: 0x4a1a9a, roughness: .2, metalness: .2, flatShading: true});
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996, rr = i ? 40 + Math.sqrt(i) * 70 : 0, h = i ? 90 + (26 - i) * 11 : 460, w = i ? 10 + (26 - i) * 1.1 : 42;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr, y0 = T.ground(l.x + x, l.z + z) - gh;
        const s = new THREE.Mesh(new THREE.CylinderGeometry(w * .35, w, h, 6), m); s.position.set(x, y0 + h / 2 - 10, z); s.rotation.z = Math.cos(a) * .3 * (i ? 1 : 0); s.rotation.x = Math.sin(a) * .3 * (i ? 1 : 0); g.add(s);
        if (h > 200) colliders.push({k: 'cyl', x: l.x + x, z: l.z + z, r: w * .8, y0: gh + y0 - 20, y1: gh + y0 + h * .9});
      }
      // Scattered crystals across the valley
      const geo = new THREE.CylinderGeometry(2, 6, 30, 6), inst = new THREE.InstancedMesh(geo, m, 260), o = new THREE.Object3D();
      for (let i = 0; i < 260; i++) {
        const a = i * 2.39996, rr = 500 + Math.sqrt(i / 260) * 6000, x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = T.height(l.x + x, l.z + z) - gh, s = .6 + ((i * 37) % 11) / 5;
        o.position.set(x, y + 10 * s, z); o.rotation.set(Math.sin(i) * .4, i, Math.cos(i) * .4); o.scale.set(s, s * (1 + (i % 3)), s); o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
      }
      g.add(inst);
    } else if (l.id === 'arch') {
      const legA = T.ground(l.x - 230, l.z), legB = T.ground(l.x + 230, l.z), base = Math.min(legA, legB) - 30;
      const g = place(l.x, l.z, base);
      const m = stdM(0xa8532c, {roughness: .95, flatShading: true});
      const arch = new THREE.Mesh(new THREE.TorusGeometry(230, 38, 8, 28, Math.PI), m); g.add(arch);
      for (const s of [1, -1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(45, 60, 120, 8), m); leg.position.set(s * 230, -40, 0); g.add(leg); }
      colliders.push({k: 'arch', x: l.x, z: l.z, y: base, R: 230, r: 44});
      archInfo = {x: l.x, z: l.z, y: base};
    } else if (l.id === 'volcano') {
      const g = place(l.x, l.z, T.height(l.x, l.z));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xff5a1a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .7})); glow.position.y = 80; glow.scale.set(1400, 700, 1); g.add(glow);
      const puffs = [];
      for (let k = 0; k < (LOW ? 14 : 24); k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: smokeT, color: 0x4a4644, transparent: true, depthWrite: false})); g.add(s); puffs.push(s); }
      anim.push(t => { glow.material.opacity = .55 + .15 * Math.sin(t * 2.3);
        for (let k = 0; k < puffs.length; k++) { const s = puffs[k]; const f = (t * .03 + k / puffs.length) % 1; s.position.set(Math.sin(k * 1.7) * 120 * f + f * f * 1400, 250 + f * 3600, Math.cos(k * 2.3) * 120 * f + f * 500); const sc = 300 + 1500 * f; s.scale.set(sc, sc, 1); s.material.opacity = Math.min(1, f * 6) * (1 - f) * .85; s.material.color.setScalar(.22 + .25 * f); } });
    } else if (l.id === 'tower') {
      const g = place(l.x, l.z, gh - 20);
      const m = stdM(0x1c2026, {metalness: .85, roughness: .3});
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(10, 26, 380, 4), m); t1.position.y = 190; t1.rotation.y = Math.PI / 4; g.add(t1);
      const lines = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 26.5, 380, 4, 12, true), new THREE.MeshBasicMaterial({color: 0x7affd0, wireframe: true, transparent: true, opacity: .5})); lines.position.y = 190; lines.rotation.y = Math.PI / 4; g.add(lines);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 6000, 8, 1, true), new THREE.MeshBasicMaterial({color: 0x7affd0, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); beam.position.y = 380 + 3000; g.add(beam);
      const top = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0x7affd0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); top.position.y = 390; top.scale.set(120, 120, 1); g.add(top);
      anim.push(t => { beam.material.opacity = .25 + .15 * Math.sin(t * 2); lines.material.opacity = .3 + .3 * Math.sin(t * 1.3); });
      colliders.push({k: 'cyl', x: l.x, z: l.z, r: 28, y0: gh - 50, y1: gh + 365});
    }
  }
}
let archInfo = null;

// ---------- Ground rocks around the camera (sense of speed near the surface) ----------
const ROCKS = LOW ? 160 : 320, rockCell = 90, rockSpan = Math.ceil(Math.sqrt(ROCKS));
const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({roughness: .95, flatShading: true}), ROCKS);
rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); rocks.frustumCulled = false; scene.add(rocks);
const rockData = new Float32Array(ROCKS * 5); let rockCX = 1e9, rockCZ = 1e9;
const tmpO = new THREE.Object3D(), tmpC = new THREE.Color();
const ROCK_COL = [.08, .07, .07, .82, .9, .97, .45, .32, .62, .6, .3, .16, .4, .38, .35];
function placeRocks(cx, cz) {
  const ix = Math.floor(cx / rockCell), iz = Math.floor(cz / rockCell);
  if (ix === rockCX && iz === rockCZ) return; rockCX = ix; rockCZ = iz;
  let n = 0; const h0 = rockSpan >> 1;
  for (let a = 0; a < rockSpan; a++) for (let b = 0; b < rockSpan; b++) {
    if (n >= ROCKS) break;
    const gx = ix - h0 + a, gz = iz - h0 + b, r1 = T.hash(gx * 1.7, gz * 2.3), r2 = T.hash(gx + 9.1, gz - 3.3);
    const x = (gx + r1) * rockCell, z = (gz + r2) * rockCell, s = T.sample(x, z, SMP);
    const ok = s.h > 2 && s.lake < .3 && s.lava < .2 && r1 > .25;
    const size = ok ? 2 + r2 * r2 * 9 : 0;
    const o = n * 5, kind = s.wv > .4 ? 0 : s.wi > .4 ? 1 : s.wc > .4 ? 2 : s.wk > .4 ? 3 : 4;
    rockData[o] = x; rockData[o + 1] = s.h; rockData[o + 2] = z; rockData[o + 3] = size; rockData[o + 4] = kind;
    rocks.setColorAt(n, tmpC.setRGB(ROCK_COL[kind * 3], ROCK_COL[kind * 3 + 1], ROCK_COL[kind * 3 + 2])); n++;
  }
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
}
function updateRocks(cx, cz) {
  if (!rocks.visible) return;
  placeRocks(cx, cz);
  for (let i = 0; i < ROCKS; i++) {
    const o = i * 5, rx = rockData[o] - cx, rz = rockData[o + 2] - cz, s = rockData[o + 3];
    const drop = (rx * rx + rz * rz) / (2 * T.R);
    tmpO.position.set(rx, rockData[o + 1] - drop + s * .3, rz); tmpO.rotation.set(i, i * 1.3, i * .7); tmpO.scale.set(s, s * .7, s * 1.2);
    tmpO.updateMatrix(); rocks.setMatrixAt(i, tmpO.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
}

// ---------- State ----------
let state = G.initialState();
try { const raw = localStorage.getItem(G.STORE); if (raw) state = G.restore(raw); } catch {}
const S = {x: state.pos.x, y: state.pos.y, z: state.pos.z, yaw: state.pos.yaw, pitch: state.pos.pitch, bank: 0, speed: 0, thr: .35, boost: false,
  landed: false, scan: 0, scanId: null, low: 0, lastAlt: state.pos.y, archSide: 0, shake: 0, heat: 0, t: 0, bump: 0};
const camP = new THREE.Vector3(S.x, S.y + 6, S.z + 20);
const camOff = new THREE.Vector3(0, 6, 20);
// invert = classic flight-stick pitch: pull (drag down) lifts the nose. Teemu's preference, so it is the default.
let invert = true, mode = 'intro', sound = false;
try { if (localStorage.getItem('avaruus-v04-invert') === '0') invert = false; } catch {}

// ---------- Input ----------
const input = {sx: 0, sy: 0, keys: new Set()};
{
  const st = $('stick'), kn = $('knob'); let id = null, cx = 0, cy = 0;
  st.addEventListener('pointerdown', e => { id = e.pointerId; st.setPointerCapture(id); const r = st.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); });
  const move = e => { if (e.pointerId !== id) return; const m = st.offsetWidth * .38; let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > m) { dx *= m / d; dy *= m / d; }
    input.sx = dx / m; input.sy = dy / m; kn.style.transform = `translate(${dx}px,${dy}px)`; };
  st.addEventListener('pointermove', move);
  const up = e => { if (e.pointerId !== id) return; id = null; input.sx = input.sy = 0; kn.style.transform = ''; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  const th = $('thr'); let tid = null;
  const tset = e => { const r = th.getBoundingClientRect(); S.thr = Math.min(1, Math.max(0, (r.bottom - e.clientY) / r.height)); if (S.thr < .04) S.thr = 0; };
  th.addEventListener('pointerdown', e => { tid = e.pointerId; th.setPointerCapture(tid); tset(e); });
  th.addEventListener('pointermove', e => { if (e.pointerId === tid) tset(e); });
  th.addEventListener('pointerup', () => tid = null); th.addEventListener('pointercancel', () => tid = null);
  const b = $('boost');
  b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); S.boost = true; b.classList.add('on'); });
  const bu = () => { S.boost = false; b.classList.remove('on'); };
  b.addEventListener('pointerup', bu); b.addEventListener('pointercancel', bu);
  addEventListener('keydown', e => { input.keys.add(e.code); if (e.code === 'KeyL') toggleLog(); if (e.code === 'KeyM') toggleSound(); });
  addEventListener('keyup', e => input.keys.delete(e.code));
  addEventListener('blur', () => { input.keys.clear(); bu(); });
}
// Dead zone and a gentle curve so small thumb movements give fine control.
const shape = v => { const a = Math.max(0, Math.abs(v) - .08) / .92; return Math.sign(v) * (a * .45 + a * a * .55); };
function keyAxes(dt) {
  const k = input.keys; let sx = shape(input.sx), sy = shape(input.sy);
  if (k.has('KeyA') || k.has('ArrowLeft')) sx = -1; if (k.has('KeyD') || k.has('ArrowRight')) sx = 1;
  if (k.has('KeyW') || k.has('ArrowUp')) sy = -1; if (k.has('KeyS') || k.has('ArrowDown')) sy = 1;
  if (k.has('KeyR')) S.thr = Math.min(1, S.thr + dt * .6); if (k.has('KeyF')) S.thr = Math.max(0, S.thr - dt * .6);
  AX.sx = sx; AX.sy = sy; AX.boost = S.boost || k.has('Space') || k.has('ShiftLeft');
  return AX;
}

// ---------- Audio (synthesised, starts on first tap) ----------
let AC = null, eng = null, wind = null, engG = null, windG = null, windF = null, roar = null;
function initAudio() {
  if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const master = AC.createGain(); master.gain.value = .5; master.connect(AC.destination);
  eng = AC.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 60; const ef = AC.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 380;
  engG = AC.createGain(); engG.gain.value = 0; eng.connect(ef).connect(engG).connect(master); eng.start();
  const buf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  wind = AC.createBufferSource(); wind.buffer = buf; wind.loop = true; windF = AC.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = .7; windF.frequency.value = 400;
  windG = AC.createGain(); windG.gain.value = 0; wind.connect(windF).connect(windG).connect(master); wind.start();
  roar = AC.createGain(); roar.gain.value = 0; const rf = AC.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 220; const r2 = AC.createBufferSource(); r2.buffer = buf; r2.loop = true; r2.connect(rf).connect(roar).connect(master); r2.start();
}
function chime() {
  if (!AC || !sound) return; const t = AC.currentTime;
  [523, 659, 784, 1047].forEach((f, i) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .12); g.gain.linearRampToValueAtTime(.18, t + i * .12 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .12 + 1.2); o.connect(g).connect(AC.destination); o.start(t + i * .12); o.stop(t + i * .12 + 1.3); });
}
function audioStep(dens, agl) {
  if (!AC) return; const on = sound ? 1 : 0, t = AC.currentTime;
  engG.gain.setTargetAtTime(on * (.05 + .12 * S.thr + (S.boost ? .08 : 0)), t, .1); eng.frequency.setTargetAtTime(48 + S.thr * 60 + (S.boost ? 30 : 0), t, .2);
  const w = Math.min(1, S.speed / 900) * dens; windG.gain.setTargetAtTime(on * (w * .35 + (agl < 60 ? .05 : 0)), t, .15); windF.frequency.setTargetAtTime(250 + S.speed * .9, t, .2);
  roar.gain.setTargetAtTime(on * S.heat * .8, t, .1);
}
function toggleSound() { initAudio(); sound = !sound; if (AC && AC.state === 'suspended') AC.resume(); $('snd').textContent = sound ? 'Ääni ✓' : 'Ääni'; }
$('snd').addEventListener('click', toggleSound);

// ---------- UI ----------
let noteT = 0;
function note(t, s = 3) { $('note').textContent = t; $('note').style.opacity = 1; noteT = s; }
let cardOpen = false;
function showCard(title, text) { $('cardT').textContent = title; $('cardP').textContent = text; $('card').hidden = false; cardOpen = true; }
function maybeFinale() { if (G.complete(state) && !state.finaleShown) { state = {...state, finaleShown: true}; persist(); showCard('Signaali', G.FINALE); return true; } return false; }
$('cardX').addEventListener('click', () => { $('card').hidden = true; cardOpen = false; maybeFinale(); });
function toggleLog() { if (mode !== 'fly') return; const l = $('log'); l.hidden = !l.hidden; if (!l.hidden) renderLog(); }
$('logb').addEventListener('click', toggleLog); $('logx').addEventListener('click', toggleLog); $('tgt').addEventListener('click', toggleLog);
const invLabel = () => { $('inv').textContent = invert ? 'Nokka ylös: veto alas (käänteinen)' : 'Nokka ylös: työntö ylös'; };
$('inv').addEventListener('click', () => { invert = !invert; invLabel(); try { localStorage.setItem('avaruus-v04-invert', invert ? '1' : '0'); } catch {} });
invLabel();
$('reset').addEventListener('click', () => { if (!confirmReset()) return; state = G.initialState(); Object.assign(S, {x: G.START.x, y: G.START.y, z: G.START.z, yaw: 0, pitch: G.START.pitch, speed: 0, landed: false}); persist(); renderLog(); });
let resetArmed = -1e9;
function confirmReset() { if (performance.now() - resetArmed < 4000) return true; resetArmed = performance.now(); $('reset').textContent = 'Paina uudelleen: kaikki löydöt nollataan'; setTimeout(() => $('reset').textContent = 'Aloita alusta', 4000); return false; }
let mapBase = null;
function drawMap() {
  const c = $('map'), x = c.getContext('2d'), W = c.width, span = 130000;
  if (!mapBase) {
    mapBase = x.createImageData(W, W); const d = mapBase.data, step = 2;
    for (let j = 0; j < W; j += step) for (let i = 0; i < W; i += step) {
      const s = T.sample((i / W - .5) * span, (j / W - .5) * span), h = s.h; let r, g, b;
      if (h < 0) { const k = Math.min(1, -h / 500); r = 10 + 20 * (1 - k); g = 60 + 60 * (1 - k); b = 80 + 50 * (1 - k); }
      else { const k = Math.min(1, h / 1200); r = 70 + 120 * k + s.wk * 80 + s.wc * 30; g = 90 + 90 * k - s.wk * 30 - s.wv * 40; b = 70 + 100 * k + s.wi * 120 + s.wc * 90; if (s.lava > .3) { r = 255; g = 90; b = 20; } }
      for (let dy = 0; dy < step; dy++) for (let dx = 0; dx < step; dx++) { const o = ((j + dy) * W + i + dx) * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; }
    }
  }
  x.putImageData(mapBase, 0, 0);
  const P = (px, pz) => [(px / span + .5) * W, (pz / span + .5) * W];
  const tgt = G.nextTarget(state, S.x, S.z);
  x.font = 'bold 12px system-ui'; x.textAlign = 'center';
  for (const l of G.LANDMARKS) {
    const [u, v] = P(l.x, l.z), f = G.isFound(state, l.id);
    x.fillStyle = f ? '#7affd0' : tgt && tgt.id === l.id ? '#ffd27a' : 'rgba(255,255,255,.75)';
    x.beginPath(); x.arc(u, v, l.id === 'beacon' ? 7 : 5, 0, 7); if (l.id === 'beacon') { x.strokeStyle = x.fillStyle; x.lineWidth = 2; x.stroke(); } else x.fill();
    if (!f) { x.fillStyle = '#000'; x.fillText('?', u, v + 4); }
  }
  const [u, v] = P(S.x, S.z); x.save(); x.translate(u, v); x.rotate(S.yaw * -1); x.fillStyle = '#fff';
  x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 7); x.lineTo(-6, 7); x.fill(); x.restore();
}
function renderLog() {
  drawMap();
  const tgt = G.nextTarget(state, S.x, S.z);
  $('list').innerHTML = '';
  G.LANDMARKS.forEach((l, i) => {
    const li = document.createElement('li'), f = G.isFound(state, l.id);
    li.className = (f ? 'found' : '') + (tgt && tgt.id === l.id ? ' sel' : '');
    const b = document.createElement('b'); b.textContent = (i + 1) + '. ' + (f ? l.name : '???'); li.append(b);
    const p = document.createElement('p'); p.textContent = f ? l.log : 'Vihje: ' + l.where + ' · ' + G.distLabel(Math.hypot(l.x - S.x, l.z - S.z)); li.append(p);
    if (!f) { const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = tgt && tgt.id === l.id ? 'Valittu kohteeksi' : 'Valitse kohteeksi'; bt.onclick = () => { state = G.setTarget(state, l.id); persist(); renderLog(); }; li.append(bt); }
    $('list').append(li);
  });
  $('feats').innerHTML = '';
  for (const f of G.FEATS) { const li = document.createElement('li'); li.className = G.hasFeat(state, f.id) ? 'ok' : ''; li.textContent = (G.hasFeat(state, f.id) ? '✓ ' : '') + f.name + ': ' + f.how; $('feats').append(li); }
}
function earn(id) { const before = state; state = G.earn(state, id); if (state !== before) { const f = G.FEATS.find(x => x.id === id); note('Taidonnäyte: ' + f.name, 4); chime(); persist(); } }
function persist() { state = {...state, pos: {x: S.x, y: S.y, z: S.z, yaw: S.yaw, pitch: S.pitch}}; try { localStorage.setItem(G.STORE, G.save(state)); } catch {} }

// ---------- Flight ----------
// Scratch objects reused every frame (no allocations in the game loop).
const CUR = [0, 0, 0, 0, 0, 0], SMP = {}, AX = {sx: 0, sy: 0, boost: false};
const fwd = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
function collide() {
  for (const c of colliders) {
    if (c.k === 'cyl') {
      const dx = S.x - c.x, dz = S.z - c.z, d = Math.hypot(dx, dz);
      if (d < c.r + 4 && S.y > c.y0 && S.y < c.y1 + 4) { const k = (c.r + 4) / (d || 1); S.x = c.x + dx * k; S.z = c.z + dz * k; bump(); }
    } else if (c.k === 'arch') {
      const lx = S.x - c.x, ly = S.y - c.y, lz = S.z - c.z, rr = Math.hypot(lx, ly), tx = lx * c.R / (rr || 1), ty = ly * c.R / (rr || 1);
      const ex = lx - tx, ey = ly - ty, ez = lz, d = Math.hypot(ex, ey, ez);
      if (ly > -60 && d < c.r + 5) { const k = (c.r + 5) / (d || 1); S.x = c.x + tx + ex * k; S.y = c.y + ty + ey * k; S.z = c.z + ez * k; bump(); }
    }
  }
}
function bump() { if (S.bump > 0) return; S.bump = .6; S.speed *= .55; S.shake = .8; note('Kolahdus! Alus kesti.', 2); }

function fly(dt) {
  const {sx, sy, boost} = keyAxes(dt);
  const gH = T.ground(S.x, S.z); let agl = S.y - gH;
  if (S.landed) {
    S.speed = 0; S.y += (gH + 2.4 - S.y) * Math.min(1, dt * 3); S.pitch *= .9; S.bank *= .9;
    S.yaw -= sx * .6 * dt;
    if (S.thr > .05 || sy < -.5 && !invert || sy > .5 && invert) { S.landed = false; S.pitch = .3; S.y = gH + 6; note('Nousu.', 1.5); }
  } else {
    const vmax = G.maxSpeed(Math.max(S.y, 0), boost), target = S.thr * vmax;
    if (S.speed < target) S.speed = Math.min(target, S.speed + (60 + vmax * .45) * dt);
    else S.speed = Math.max(target, S.speed - (S.speed > vmax ? Math.max(90, S.speed * .05) : Math.max(220, S.speed * .3)) * dt);
    S.heat += (G.heating(S.y, S.speed, S.pitch, boost) - S.heat) * Math.min(1, dt * 3);
    const auth = S.y > 30000 ? .75 : 1;
    const py = invert ? -sy : sy;
    S.yaw -= sx * 1.15 * auth * dt * (1 - .3 * Math.abs(S.pitch));
    S.pitch = Math.max(-1.45, Math.min(1.45, S.pitch - py * 1.1 * auth * dt));
    S.bank += (-sx * .75 - S.bank) * Math.min(1, dt * 4);
    // Terrain-ahead assist: nudge the nose up rather than letting a phone player crash.
    const look = Math.min(S.speed * 1.4, 2500) + 30;
    fwd.set(-Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch));
    const gA = T.ground(S.x + fwd.x * look, S.z + fwd.z * look), clear = S.y + fwd.y * look - gA;
    const danger = agl < 1500 && S.speed > 40 && (clear < 25 || (agl < 40 && fwd.y < -.15));
    if (danger) S.pitch = Math.min(1.2, S.pitch + 1.1 * dt);
    $('warn').hidden = !danger;
    S.x += fwd.x * S.speed * dt; S.y += fwd.y * S.speed * dt; S.z += fwd.z * S.speed * dt;
    if (S.y > 150000) { S.y = 150000; S.pitch = Math.min(S.pitch, 0); }
    if (Math.hypot(S.x, S.z) > G.WORLD) { [S.x, S.z] = G.inWorld(S.x, S.z); S.yaw = Math.atan2(S.x, S.z); note('Retkialueen reuna. Käännytään takaisin mantereelle.', 3); }
    const g2 = T.ground(S.x, S.z);
    if (S.y < g2 + 3) { S.y = g2 + 3; if (S.speed > 90) { S.pitch = Math.max(S.pitch, .2); bump(); } }
    agl = S.y - g2;
    if (S.thr === 0 && agl < 40 && S.speed < 70) { S.landed = true; note('Laskeuduit. Kaasu ylös, niin lähdet.', 3); earn('land'); persist(); }
    collide();
  }
  S.bump = Math.max(0, S.bump - dt);
  // Feats
  const crossed = (S.lastAlt - T.CLOUD) * (S.y - T.CLOUD) < 0;
  if (crossed && T.cloud(S.x, S.z, S.t) > .3) earn('clouds');
  S.lastAlt = S.y;
  S.low = G.lowFlight(S.low, agl, S.speed, dt); if (S.low > 5) earn('low');
  if (agl < 150 && T.sample(S.x, S.z, SMP).lava > .5) earn('lava');
  if (S.y > 100000 && state.feats.includes('land')) earn('orbit');
  if (archInfo) {
    const lx = S.x - archInfo.x, lz = S.z - archInfo.z, side = Math.sign(lz);
    if (S.archSide && side !== S.archSide && S.y > archInfo.y && Math.hypot(lx, S.y - archInfo.y) < 186) earn('arch');
    S.archSide = Math.abs(lx) < 400 && Math.abs(lz) < 300 ? side : 0;
  }
  // Scanning
  const tgt = G.nextTarget(state, S.x, S.z);
  let inside = null;
  for (const l of G.LANDMARKS) if (!G.isFound(state, l.id) && G.inScanRange(l, S.x, S.y, S.z, T.ground(l.x, l.z))) { inside = l; break; }
  if (inside && S.scanId !== inside.id) { S.scanId = inside.id; S.scan = 0; }
  S.scan = G.scanStep(S.scan, !!inside, dt);
  if (S.scan >= 1 && inside) {
    state = G.discover(state, inside.id); S.scan = 0; S.scanId = null; chime(); persist();
    showCard(inside.name, inside.log);
  }
  return {agl, tgt, inside};
}

// ---------- Camera and HUD ----------
const proj = new THREE.Vector3();
function updateCamera(dt) {
  fwd.set(-Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch));
  const dist = 24 + Math.min(S.speed, 3000) * .005;
  // Lag only the offset from the ship, so the camera keeps up at orbital speeds.
  v3.copy(fwd).multiplyScalar(-dist); v3.y += 6.5;
  camOff.lerp(v3, 1 - Math.exp(-dt * 7)); camP.set(S.x, S.y, S.z).add(camOff);
  const gc = T.ground(camP.x, camP.z); if (camP.y < gc + 2) camP.y = gc + 2;
  cam.position.set(0, camP.y, 0);
  v4.set(S.x - camP.x, S.y, S.z - camP.z).addScaledVector(fwd, 30);
  cam.lookAt(v4);
  if (S.shake > 0) { cam.rotation.z += (Math.random() - .5) * S.shake * .03; cam.rotation.x += (Math.random() - .5) * S.shake * .02; S.shake = Math.max(0, S.shake - dt * 1.5); }
  if (S.heat > .05) { cam.rotation.z += (Math.random() - .5) * S.heat * .012; }
  const fov = 62 + Math.min(14, S.speed / 120) + (S.boost ? 4 : 0);
  if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
  // Ship in render space
  ship.position.set(S.x - camP.x, S.y, S.z - camP.z);
  ship.rotation.set(0, 0, 0); ship.rotateY(S.yaw); ship.rotateX(S.pitch); ship.rotateZ(S.bank);
  const sg = T.ground(S.x, S.z), sa = S.y - sg;
  shadow.visible = sa < 80; if (shadow.visible) { shadow.position.set(S.x - camP.x, sg + .4, S.z - camP.z); const k = 14 + sa * .3; shadow.scale.set(k, k * 1.2, 1); shadow.rotation.z = S.yaw; shadow.material.opacity = .55 * (1 - sa / 80); }
  glare.position.copy(cam.position).addScaledVector(SUN, 60000); glare.material.opacity = .25 + .45 * Math.exp(-Math.max(camP.y, 0) / 20000);
  // Near plane follows the altitude so depth precision holds from the ground to orbit.
  const near = Math.min(6, Math.max(.8, (camP.y - gc) * .004));
  if (Math.abs(cam.near - near) / near > .1) { cam.near = near; cam.updateProjectionMatrix(); }
}
function placeProps() {
  for (const p of props) {
    const c = T.curve(p.x - camP.x, p.z - camP.z, p.y, CUR);
    p.g.position.set(c[0], c[1], c[2]);
    const th = c[3]; p.g.visible = th < .5;
    if (th > 1e-6) { v3.set(c[5], 0, -c[4]).normalize(); p.g.quaternion.setFromAxisAngle(v3, th); } else p.g.quaternion.identity();
  }
}
function hud(info) {
  const {agl, tgt, inside} = info;
  $('spd').textContent = S.speed < 1000 ? Math.round(S.speed) : (S.speed / 1000).toFixed(1) + 'k';
  const a = S.y > 9999 ? (S.y / 1000).toFixed(S.y > 99999 ? 0 : 1) : Math.round(Math.max(0, agl));
  $('alt').textContent = a; $('altU').textContent = S.y > 9999 ? 'km kork.' : 'm maasta';
  $('cnt').textContent = state.found.length + '/' + G.LANDMARKS.length;
  $('thrFill').style.height = (S.thr * 100) + '%';
  const m = $('mark');
  const l = inside || tgt;
  if (!l) { $('tgtName').textContent = 'Kaikki löydetty'; $('tgtInfo').textContent = 'Lennä vapaasti'; m.hidden = true; return; }
  const d = Math.hypot(l.x - S.x, l.z - S.z), my = G.markerY(l, T.ground(l.x, l.z));
  const brg = G.bearing(S.x, S.z, l.x, l.z), rel = ((brg + S.yaw * 180 / Math.PI) % 360 + 540) % 360 - 180;
  $('tgtName').textContent = '◆ ' + (inside ? 'Tallennetaan… ' + Math.round(S.scan * 100) + ' %' : G.isFound(state, l.id) ? l.name : 'Tuntematon merkki');
  $('tgtInfo').textContent = G.distLabel(d) + ' · ' + (Math.abs(rel) < 8 ? 'suoraan edessä' : (rel > 0 ? 'oikealla ' : 'vasemmalla ') + Math.round(Math.abs(rel)) + '°');
  const c = T.curve(l.x - camP.x, l.z - camP.z, my, CUR);
  proj.set(c[0], c[1], c[2]).project(cam);
  const W = innerWidth, H = innerHeight; let x = (proj.x * .5 + .5) * W, y = (-proj.y * .5 + .5) * H;
  const behind = proj.z > 1, off = behind || x < 20 || x > W - 20 || y < 70 || y > H - 20;
  if (off) { let dx = x - W / 2, dy = y - H / 2; if (behind) { dx = -dx; dy = -dy; } const s = Math.min((W / 2 - 26) / Math.abs(dx || 1), (H / 2 - 80) / Math.abs(dy || 1)); x = W / 2 + dx * s; y = H / 2 + dy * s; }
  m.hidden = false; m.style.transform = `translate(${x}px,${y}px)`;
  $('ring').className = (off ? 'edge' : '') + (inside ? ' scan' : '');
  $('ring').style.background = inside ? `conic-gradient(rgba(122,255,208,.45) ${S.scan * 360}deg,transparent 0)` : '';
  $('mtxt').textContent = G.distLabel(Math.hypot(d, S.y - my));
}

// ---------- Adaptive quality ----------
let ftSum = 0, ftN = 0, qT = 0;
function adapt(dt) {
  ftSum += dt; ftN++; qT += dt; if (qT < 2) return;
  const avg = ftSum / ftN; ftSum = ftN = qT = 0;
  if (avg > 1 / 40 && pr > .6) { pr = Math.max(.6, pr - .15); renderer.setPixelRatio(pr); resize(); }
  else if (avg < 1 / 57 && pr < MAX_PR) { pr = Math.min(MAX_PR, pr + .1); renderer.setPixelRatio(pr); resize(); }
  if (SHOW_FPS) { $('fps').hidden = false; $('fps').textContent = Math.round(1 / avg) + ' FPS · ' + pr.toFixed(2) + 'x'; }
  window.__v04.fps = Math.round(1 / avg);
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- Loop ----------
let last = 0, saveT = 0, info = {agl: 0, tgt: null, inside: null};
function frame(now) {
  const raw = Math.min(.1, (now - last) / 1000 || 0), dt = Math.min(raw, 1 / 20); last = now;
  if (mode === 'fly' && !cardOpen && $('log').hidden) { S.t += dt; info = fly(dt); saveT += dt; if (saveT > 5) { saveT = 0; persist(); } }
  step(dt);
  hud(info);
  if (noteT > 0) { noteT -= dt; if (noteT <= 0) $('note').style.opacity = 0; }
  renderer.render(scene, cam);
  adapt(raw || dt);
  requestAnimationFrame(frame);
}
function step(dt) {
  updateCamera(dt);
  U.uCam.value.set(camP.x, camP.z); U.uCamY.value = camP.y; U.uTime.value = S.t;
  updateLevels(camP.x, camP.z, camP.y);
  sky.position.copy(cam.position);
  placeProps();
  rocks.visible = camP.y - T.ground(camP.x, camP.z) < 3000; updateRocks(camP.x, camP.z);
  for (const f of anim) f(S.t);
  const thrV = S.landed ? 0 : Math.max(.15, S.thr) * (S.boost ? 1.6 : 1);
  for (let i = 0; i < flames.length; i++) { const f = flames[i]; if (i % 2 === 0) { f.scale.set(1, 1.5 + thrV * 5 + Math.random() * .4, 1); f.position.z = 4.5 + (1.5 + thrV * 5) / 2; } else f.material.opacity = .35 + thrV * .4; }
  plasma.material.opacity = S.heat * .55 * (.8 + Math.random() * .2);
  $('heat').style.opacity = (S.heat * .9).toFixed(2);
  const dens = Math.exp(-Math.max(camP.y, 0) / 6000);
  const fk = Math.max(.05, Math.exp(-Math.max(camP.y, 0) / 9000));
  scene.fog.color.setRGB(.62 * fk, .76 * fk, .80 * fk); scene.fog.density = dens / 30000;
  // Inside a cloud: white-out overlay
  const inCloud = Math.abs(camP.y - T.CLOUD - 190) < 260 ? T.cloud(camP.x, camP.z, S.t) * (1 - Math.abs(camP.y - T.CLOUD - 190) / 260) : 0;
  $('fog').style.opacity = Math.min(.92, inCloud * 1.3).toFixed(2);
  audioStep(dens, info.agl);
}

// ---------- Start ----------
buildLandmarks();
$('go').textContent = state.found.length || state.feats.length ? 'Jatka retkeä' : 'Aloita';
$('load').textContent = '';
$('go').addEventListener('click', () => {
  document.body.classList.remove('intro'); mode = 'fly'; initAudio(); if (!sound) toggleSound();
  if (maybeFinale()) {}
  else if (S.y > 60000 && !state.found.length) note('Kiertoradalla. Paina nokka alas ja laskeudu pilvien läpi. Kultainen merkki näyttää suunnan.', 7);
  else note('Retki jatkuu.', 2);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'fly') persist(); });
window.__v04 = {S, G, T, get state() { return state; }, set state(v) { state = v; }, renderer, cam, levels, step, fly, hud, fps: 0, get pr() { return pr; },
  start() { $('go').click(); }, setPos(x, y, z, yaw = 0, pitch = 0) { Object.assign(S, {x, y, z, yaw, pitch}); camOff.set(Math.sin(yaw) * 18, 5, Math.cos(yaw) * 18); camP.set(x, y, z).add(camOff); }};
requestAnimationFrame(frame);
