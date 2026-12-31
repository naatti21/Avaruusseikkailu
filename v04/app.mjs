// Avaruusseikkailu 0.4 "Tukikohdat": fly from orbit to the surface, scan, build bases and open the next planet.
// Rendering: the planet is a camera-centred clipmap of 12 grid levels whose heights come from the
// GLSL terrain function, bent onto the sphere in the vertex shader (no loading screens or cuts).
import * as T from './terrain.mjs';
import * as B from './bases.mjs';
import * as G from './game.mjs';
import * as K from './sky.mjs';
import * as L from './life.mjs';
import * as M from './models.mjs';
import * as A from './audio.mjs';
import * as F from './flight.mjs';
import * as Y from './missions.mjs';
import * as Z from './story.mjs';
import * as X from './look.mjs';
import * as P from './props.mjs';
import * as C from './fauna.mjs';
import * as V from './belt.mjs';
import * as VW from './beltview.mjs';
const SKY = K.SKY;
const THREE = window.THREE;
const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const LOW = Q.get('quality') === 'low' || (Q.get('quality') !== 'high' && (navigator.hardwareConcurrency || 4) <= 4);
const SHOW_FPS = Q.has('fps');

// ---------- Renderer ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({canvas, antialias: !LOW && Q.get('fx') === '0', powerPreference: 'high-performance'});
const MAX_PR = Math.min(devicePixelRatio || 1, LOW ? 1 : 1.75); let pr = Math.min(MAX_PR, 1.25); renderer.setPixelRatio(pr);
renderer.setClearColor(0x000000);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(64, 1, 1, 2.5e6);
scene.add(cam);
const SUN = new THREE.Vector3(.55, .30, -.78).normalize();
const U = {uCam: {value: new THREE.Vector2()}, uCamY: {value: 0}, uSun: {value: SUN}, uTime: {value: 0}, uDay: {value: 1}, uShip: {value: new THREE.Vector3()}, uBase: {value: new THREE.Vector4(0, 0, 0, 0)}, uPulse: {value: new THREE.Vector4(0, 0, 0, 0)}, uLand: {value: new THREE.Vector3(0, 0, 0)}, uDet: {value: X.detailTexture(THREE, LOW ? 2 : 8)}, uOrg: {value: new THREE.Vector2()}, uRock: {value: Array.from({length: 6}, () => new THREE.Vector4(0, 0, 0, 0))}, ...T.UNI, ...K.LU};

// ---------- Sky ----------
const skyMat = new THREE.ShaderMaterial({uniforms: U, depthWrite: false, depthTest: false, side: THREE.BackSide,
  vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: `precision highp float;varying vec3 vD;` + SKY + `
const vec3 MOON=vec3(.35,.55,.76);
void main(){vec3 d=normalize(vD);float a=atmA(uCamY);vec3 c=fogCol(d,uCamY);a*=uDay;
 float su=max(dot(d,uSun),0.);c+=vec3(1.,.93,.8)*(smoothstep(.9994,.9997,su)*6.+pow(su,900.)*.7)*smoothstep(-.05,.0,uSun.y+.02);
 vec3 C=normalize(GIANT);float r=.15;float b=dot(d,C);float disc=b*b-1.+r*r;vec3 Nr=normalize(vec3(.28,1.,.32));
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
 if(uDay<.6&&d.y>.02){float az=atan(d.x,-d.z);float cu=vn(vec2(az*3.+uTime*.03,uTime*.05))*.12;float bnd=d.y-.24-cu;float ray=vn(vec2(az*38.+cu*30.,uTime*.25))*.4+.6;c+=(vec3(.10,.95,.55)*exp(-max(bnd,0.)*11.)+vec3(.45,.15,.8)*exp(-abs(bnd-.16)*9.)*.5)*smoothstep(-.03,.03,bnd)*ray*(1.-smoothstep(.4,1.7,abs(az)))*atmA(uCamY)*(1.-uDay/.6)*.38;}
 gl_FragColor=vec4(tm(c),1.);}`});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1e6, 32, 16), skyMat);
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

// ---------- Terrain clipmap ----------
// Low quality uses coarser rings but one more level, so the surface still reaches the horizon from orbit.
let N = LOW ? 48 : 88; const LEVELS = LOW ? 13 : 12, C0 = 4, uHalf = {value: N / 2};
// Two meshes per density: the full grid for the innermost level, and a ring for the others, whose middle is covered by the level inside.
function gridGeo(n, ring) {
  const g = new THREE.PlaneGeometry(n, n, n, n); g.rotateX(-Math.PI / 2); if (!ring) return g;
  const p = g.attributes.position.array, id = g.index.array, keep = [], lim = n / 4 - 2; for (let i = 0; i < id.length; i += 3) { let m = 0; for (let k = 0; k < 3; k++) { const o = id[i + k] * 3; m = Math.max(m, Math.abs(p[o]), Math.abs(p[o + 2])); } if (m > lim) keep.push(id[i], id[i + 1], id[i + 2]); }
  g.setIndex(keep); return g;
}
const GRID = {[N]: [gridGeo(N), gridGeo(N, true)]}; if (!LOW) GRID[64] = [gridGeo(64), gridGeo(64, true)];
function setGrid(n) { N = n; uHalf.value = n / 2; levels.forEach((L, l) => { L.m.geometry = GRID[n][l ? 1 : 0]; }); }
const terrVS = `precision highp float;
uniform float uC,uHalf;uniform vec2 uSnap;
varying vec3 vP,vN,vUp;varying vec2 vAbs;varying float vH,vSl;varying vec4 vW,vM;
` + SKY + `
void main(){
 vec2 a=uSnap+position.xz*uC;vec2 dc=abs(a-uCam);float cd=max(dc.x,dc.y);
 float k=clamp((cd/(uHalf*uC)-.72)/.2,0.,1.);a-=mod(a,2.*uC)*k;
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
uniform vec3 uHole;uniform vec4 uBase,uPulse,uRock[6];
varying vec3 vP,vN,vUp;varying vec2 vAbs;varying float vH,vSl;varying vec4 vW,vM;
` + SKY + `
float snow0(float h,float n,float sl){return smoothstep(820.,1050.,h+n*90.)*smoothstep(.6,.8,sl);}
void main(){
 if(uHole.z>0.&&abs(vAbs.x-uHole.x)<uHole.z&&abs(vAbs.y-uHole.y)<uHole.z)discard;
 vec3 V=vP-vec3(0.,uCamY,0.);float L=length(V);vec3 vd=V/L;float fd=smoothstep(2500.,200.,L);
 vec3 N=normalize(vN),up=normalize(vUp);
 // Relief finer than the mesh: three scales, each faded where it would only shimmer.
 if(vH>0.){float f2=smoothstep(9000.,1500.,L);vec2 g=vec2(0.);
  if(f2>0.){vec2 q=vAbs/64.;float a0=vn(q);g+=vec2(a0-vn(q+vec2(.3,0.)),a0-vn(q+vec2(0.,.3)))*.75*f2;}
  if(fd>0.){vec2 q=vAbs/13.;float a0=vn(q);g+=vec2(a0-vn(q+vec2(.3,0.)),a0-vn(q+vec2(0.,.3)))*.5*fd;}
  N=normalize(N+vec3(g.x,0.,g.y)*(1.25-.7*smoothstep(.8,1.,vSl))*(1.-vM.x*.8));}
 float n=vn(vAbs/45.)*.5*smoothstep(12000.,1500.,L)+vn(vAbs/9.)*.3*fd+vn(vAbs/420.)*.4;
 float sl=vSl+n*.05;
 float wi=vW.x,wc=vW.y,wk=vW.z,wv=vW.w,wg=vM.w*(1.-smoothstep(2600.,7600.,length(vAbs-B_GEY)+vn(vAbs/2100.)*1900.)),wp=max(0.,1.-wi-wc-wk-wv-wg);
 vec3 rock=mix(vec3(.17,.155,.14),vec3(.34,.31,.27),sin(vH*.11+n*3.)*.25+n*.4+.5);
 vec3 cP=mix(rock,mix(u_pl0,u_pl1,clamp(n*.8+.42+vn(vAbs/1300.)*.35,0.,1.)),smoothstep(.76,.88,sl));
 vec3 cG=mix(u_gr0,u_gr1,n*.7+.5);
 float pn=vn(vAbs/55.+vec2(3.,1.))*(1.-smoothstep(900.,3800.,length(vAbs-B_GEY)));float pool=smoothstep(.55,.6,pn);cG=mix(cG,vec3(.88,.36,.06),smoothstep(.36,.55,pn)*(1.-pool)*.85);
 cG=mix(cG,mix(vec3(.02,.30,.42),vec3(.10,.66,.62),1.-smoothstep(.6,.75,pn)),pool);
 vec3 cI=mix(vec3(.36,.50,.64),vec3(.84,.89,.96),smoothstep(.66,.88,sl));
 float lake=vM.x;float cr=1.-smoothstep(0.,.05,abs(vn(vAbs/30.)));float eye=length(vAbs-B_ICE);
 vec3 lc=mix(vec3(.38,.62,.80),vec3(.16,.34,.55),smoothstep(300.,0.,abs(eye-1400.+vn(vAbs/200.)*150.)));
 cI=mix(cI,mix(lc,vec3(.9,.97,1.),cr*.55),lake);
 vec3 cC=mix(vec3(.10,.055,.19),mix(vec3(.30,.19,.50),vec3(.56,.40,.66),n*.6+.5),smoothstep(.68,.90,sl));
 float vein=(1.-smoothstep(0.,.035,abs(vn(vAbs/90.))))*(1.-smoothstep(.85,.95,sl));
 float bands=sin(vH*.075+n*2.2)*.5+.5;
 vec3 cK=mix(mix(vec3(.36,.10,.045),vec3(.80,.36,.13),bands),mix(vec3(.62,.30,.13),vec3(.84,.55,.30),n*.7+.5),smoothstep(.86,.96,sl));
 vec3 cV=mix(vec3(.028,.024,.026),vec3(.13,.105,.10),smoothstep(.6,.9,sl)*(n*.5+.5));
 vec3 col=cP*wp+cG*wg+cI*wi+cC*wc+cK*wk+cV*wv;
 // Woods beyond the tree models: dark canopy with light crowns, in the same places as the trees.
 float gr=wp;float wd=vn(vAbs/700.+vec2(3.,0.))+vn(vAbs/190.)*.5;float wood=smoothstep(-.22,.02,wd)*smoothstep(.3,.5,gr)*smoothstep(740.,640.,vH)*step(6.,vH)*smoothstep(.62,.8,vSl);
 if(wood>0.){float far=smoothstep(1500.,2700.,L);float px=L*.0016;float c1=vn(vAbs/23.)*smoothstep(34.,9.,px),c2=vn(vAbs/61.)*smoothstep(90.,24.,px);float crown=clamp(.5+c1*.75+c2*.5,0.,1.);
  vec3 tc=mix(u_tree,u_tree2,smoothstep(.12,.42,vn(vAbs/420.+vec2(20.,0.))));col=mix(col,tc*(.35+1.15*crown),wood*mix(.28,.88,far)*mix(1.,smoothstep(.12,.4,crown),far*.6));}
  // Crisp surface: blades, cracks and gravel from the detail texture at three sizes. The step towards the sun gives them relief.
 vec2 du=vAbs-uOrg;vec2 sd=normalize(uSun.xz+1e-4);vec4 d1=texture2D(uDet,du/5.),d2=texture2D(uDet,du.yx/30.),d3=texture2D(uDet,du/360.),e1=texture2D(uDet,du/5.+sd*.006),e2=texture2D(uDet,du.yx/30.+sd.yx*.007);
 float steep=1.-smoothstep(.70,.90,sl);float gw=(wp+wg*.25)*(1.-steep)*(1.-snow0(vH,n,sl)),iw=max(wi*(1.-steep*.6),snow0(vH,n,sl)*(1.-wv));vec4 rs=texture2D(uDet,vec2(du.x+du.y,vH*1.7)/22.);
 vec3 mk=vec3(gw,clamp(steep+wv+wk*.4+wc*.3,0.,1.)*(1.-iw),0.);mk.z=max(0.,1.-mk.x-mk.y);
 float da=dot(d1.rgb-.5,mk)*1.05+dot(d2.rgb-.5,mk)*.75+(d3.a-.5)*.55+(rs.g-.5)*mk.y*.7*steep;float rel1=dot(d1.rgb-e1.rgb,mk)*1.1+dot(d2.rgb-e2.rgb,mk)*1.0;
 float dk=1.-.72*iw-.5*vM.x;if(vH>0.){col*=clamp(1.+(da+rel1*uDay)*dk,.25,2.2);col=mix(col,col*vec3(1.22,1.05,.72),clamp((d3.r-.5)*1.6+(d2.a-.5)*1.2,0.,.8)*mk.x);}
 float snow=snow0(vH,n,sl)*(1.-wv);col=mix(col,vec3(.92,.95,.98),snow);
 float land=vM.z;col=mix(col,vec3(.78,.72,.56),smoothstep(14.,4.,vH)*step(0.,vH)*land*(1.-lake));
 vec3 em=vec3(0.);
 em+=vec3(.55,.25,.95)*vein*wc*1.4;
 float lava=vM.y;float lf=.75+.25*sin(uTime*1.7+vn(vAbs/60.+uTime*.05)*6.);
 col=mix(col,vec3(.05,.03,.02),lava*.6);em+=vec3(1.,.30,.05)*lava*lf*1.8*mix(1.,smoothstep(.3,.7,vn(vAbs/25.+uTime*.02)*.5+.6),fd);
 float spec=0.;
 if(vH<0.){float dep=-vH;
  col=mix(u_sea0,u_sea1,smoothstep(0.,140.,dep));
  vec2 wv2=vec2(vn(vAbs/18.+uTime*.25),vn(vAbs/18.-uTime*.2+5.));
  N=normalize(up+vec3(wv2.x,0.,wv2.y)*.06);
  float fr=pow(1.-max(dot(-vd,N),0.),4.);col=mix(col,fogCol(reflect(vd,N),0.),.25+.6*fr);
  spec=pow(max(dot(reflect(vd,N),uSun),0.),120.)*1.6;
  col=mix(col,vec3(.85,.9,.9),smoothstep(6.,0.,dep)*.6*(vn(vAbs/12.+uTime*.3)*.5+.5));
 }
 float sunUp=dot(up,uSun);float lit=smoothstep(-.12,.12,sunUp);
 float cs=1.-.55*cloudS(vAbs+uSun.xz/max(uSun.y,.15)*(${T.CLOUD}.-max(vH,0.)),uTime)*smoothstep(${T.CLOUD}.,0.,vH);
 // Long shadows of the nearest rock towers.
 if(uDay>.02&&uSun.y>.03&&L<5000.){vec2 sh=normalize(uSun.xz);float te=uSun.y/length(uSun.xz);for(int i=0;i<6;i++){vec4 k=uRock[i];if(k.w<=0.)continue;vec2 q=k.xy-vAbs;float al=dot(q,sh);if(al<0.||al>k.w*1.1/te)continue;float hh=(vH+al*te-k.z)/k.w;float pr=abs(dot(q,vec2(-sh.y,sh.x)));float w=k.w*(.185-.09*hh);cs*=1.-.72*(1.-smoothstep(w*.8,w*1.12+al*.03,pr))*(1.-smoothstep(.92,1.04,hh));}}
 float ao=.65+.35*smoothstep(.55,.95,vSl);
  // Trodden ground and lamp light around the nearest base.
 float bd=length(vAbs-uBase.xy);if(uBase.w>0.&&bd<400.){float tr=smoothstep(135.+n*50.,60.,bd)*uBase.w;col=mix(col,vec3(.20,.165,.13)*(1.+n*.35),tr*.62);em+=col*vec3(1.,.66,.34)*(exp(-bd*bd/3200.)*.9+exp(-bd*bd/14000.)*.35)*uBase.z;}
 col=col*light(N,cs)*mix(1.,ao,.7)*mix(.35,1.,max(lit,1.-uDay))+em+vec3(1.,.9,.75)*spec*lit*uDay;
 // Scanner pulse travelling over the ground.
 if(uPulse.w>0.){float pd=length(vAbs-uPulse.xy)-uPulse.z;float pw=20.+uPulse.z*.012;float g2=smoothstep(.93,1.,max(abs(sin(vAbs.x*.0157)),abs(sin(vAbs.y*.0157))))*smoothstep(6000.,500.,L);
  col+=vec3(.25,1.,.82)*uPulse.w*(exp(-pd*pd/(pw*pw))*.9+step(pd,0.)*exp(min(pd,0.)/(pw*14.))*(.05+.6*g2));}
 col=mix(col,fogCol(vd,uCamY),haze(uCamY,max(vH,0.),L));
 gl_FragColor=vec4(tm(col),1.);
}`;
const levels = [];
for (let l = 0; l < LEVELS; l++) {
  const c = C0 * 2 ** l;
  const mat = new THREE.ShaderMaterial({vertexShader: terrVS, fragmentShader: terrFS,
    uniforms: {...U, uHalf, uC: {value: c}, uSnap: {value: new THREE.Vector2()}, uHole: {value: new THREE.Vector3()}}});
  const m = new THREE.Mesh(GRID[N][l ? 1 : 0], mat); m.frustumCulled = false; m.renderOrder = l; scene.add(m);
  levels.push({c, m, mat, snapX: 0, snapZ: 0});
}
function updateLevels(cx, cz, cy) {
  const agl = Math.max(cy, 0);
  const horizon = T.R * Math.acos(T.R / (T.R + agl)) + 40000;
  for (let l = 0; l < LEVELS; l++) {
    const L = levels[l], c = L.c;
    L.snapX = Math.round(cx / (2 * c)) * 2 * c; L.snapZ = Math.round(cz / (2 * c)) * 2 * c;
    L.mat.uniforms.uSnap.value.set(L.snapX, L.snapZ);
    if (l > 0) { const F = levels[l - 1]; L.mat.uniforms.uHole.value.set(F.snapX, F.snapZ, (N / 2 - .5) * F.c); }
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
 float edge=vn(a/700.+uTime*.01)*.5+.5;float thick=cloudS(a+vec2(uSeed)+uSun.xz*700.,uTime);float dusk=(1.-smoothstep(0.,.4,uSun.y))*smoothstep(-.2,.02,uSun.y);
 vec3 top=mix(vec3(1.,.97,.93),vec3(1.,.55,.34),dusk)*(1.02-.30*thick-.12*edge);
 vec3 bot=mix(vec3(.70,.78,.88),vec3(.62,.36,.40),dusk)*(1.06-.34*d*thick);
 vec3 col=mix(bot,top,clamp(above*.85+.6*(1.-thick),0.,1.))*mix(.09,1.08,max(uDay,dusk*.6)*mix(1.,.18+.82*lit,above));
 col+=vec3(1.,.72,.45)*pow(max(dot(vd,uSun),0.),6.)*.6*(1.-d)*lit;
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
const hemi = new THREE.HemisphereLight(0x9fc4d8, 0x40362e, .55); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x9db4ff, 0); moon.position.set(-62, 36, -70); scene.add(moon);
scene.fog = new THREE.FogExp2(0x9ec2cc, 0);

// ---------- Ship ----------
const ship = new THREE.Group(); scene.add(ship);
function glowTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [o, s] of stops) g.addColorStop(o, s);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
const glowT = glowTex([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]);
const smokeT = glowTex([[0, 'rgba(255,255,255,.9)'], [.5, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
const engGlow = []; for (const x of [2.35, -2.35, 0]) { const g = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0x9fd0ff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); g.position.set(x, 0, 6.2); ship.add(g); engGlow.push(g); }
const plasma = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({color: 0xff7a3a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide}));
plasma.scale.set(4.5, 3, 9); plasma.position.z = -3; ship.add(plasma);

// Reflections for the ship and buildings: the sky rendered once into an environment map.
let baseMats, envMap;
{
  const envScene = new THREE.Scene(); const sk = new THREE.Mesh(sky.geometry, skyMat); sk.frustumCulled = false; envScene.add(sk);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4e6, 4e6), new THREE.MeshBasicMaterial({color: 0x3a4a40})); ground.rotation.x = -Math.PI / 2; ground.position.y = -2000; envScene.add(ground);
  U.uCamY.value = 1500;
  const rt = new THREE.WebGLCubeRenderTarget(64); const cc = new THREE.CubeCamera(1, 3e6, rt); cc.update(renderer, envScene);
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromCubemap(rt.texture).texture;
  baseMats = M.init(THREE, env); P.init(THREE, U); pm.dispose(); envMap = env;
}
const kiuruM = M.ship(envMap, U); let shipM = kiuruM, hullM = kiuruM.userData.mats[0], sampoM = null, big = false; ship.add(shipM);
const ALL = {hull: 1, engines: 1, wings: 1, cabin: 1, drive: 1};
// Puts the chosen ship under the camera; the engine glows move to its nozzles.
function applyShip() {
  big = B.sampo(state.eco); if (big && !sampoM) sampoM = M.sampo(envMap, U, ALL); const m = big ? sampoM : kiuruM; if (m !== shipM) { ship.remove(shipM); ship.add(m); shipM = m; hullM = m.userData.mats[0]; }
  shipM.userData.paint(Y.PAINTS[state.mis.paint]); const w = big ? 4.3 : 2.35; engGlow[0].position.set(w, 0, big ? 9.3 : 6.2); engGlow[1].position.set(-w, 0, big ? 9.3 : 6.2); engGlow[2].position.set(0, big ? .2 : 0, big ? 7.1 : 6.2); plasma.scale.set(big ? 9 : 4.5, 3.4, big ? 13 : 9); applyTurret();
}
// Turrets by level: one on the roof, a second under the belly from level 2.
let guns = [], gunIx = '';
function applyTurret() {
  const n = state.eco.up.turret, ix = n + (big ? 's' : 'k'); if (ix === gunIx) return; gunIx = ix; for (const t of guns) { t.g.parent.remove(t.g); t.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } guns = []; if (!n) return;
  for (let i = 0; i < (n > 1 ? 2 : 1); i++) { const t = M.turret(n), k = big ? 2.3 : 1.5; t.g.scale.set(k, i ? -k : k, k); t.g.position.set(0, GUN[big ? 1 : 0][i], GUN[big ? 1 : 0][2]); t.under = i > 0; shipM.add(t.g); guns.push(t); }
}
const GUN = [[1.12, -.95, -.6], [2.6, -1.4, 1]], gunV = new THREE.Vector3(), gunQ = new THREE.Quaternion();
function gunsStep(dt) {
  if (!guns.length || !BF.on) return; gunV.set(BF.ax, BF.ay, BF.az); if (BF.aim < 0 && BF.aimRock < 0) gunV.set(S.f[0], S.f[1], S.f[2]); gunQ.copy(ship.quaternion).conjugate(); gunV.applyQuaternion(gunQ);
  const yaw = Math.atan2(-gunV.x, -gunV.z), el = Math.asin(Math.max(-1, Math.min(1, gunV.y))), k = Math.min(1, dt * 10); for (let i = 0; i < guns.length; i++) { const t = guns[i]; let d = yaw - t.body.rotation.y; d -= Math.round(d / 6.28319) * 6.28319; t.body.rotation.y += d * k; const e = Math.max(-.12, Math.min(1.35, t.under ? -el : el)); t.guns.rotation.x += (e - t.guns.rotation.x) * k; t.guns.position.z = BF.firing * .16; }
}
// Vapour trails from the wingtips: two ribbons through the last positions, rebuilt in place every frame.
const TN = 40, trails = [0, 1].map(() => {
  const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(TN * 4), 2).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < TN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: {uDay: U.uDay}, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec2 a;varying vec2 vA;void main(){vA=a;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'precision mediump float;varying vec2 vA;uniform float uDay;void main(){float e=1.-vA.y*vA.y;gl_FragColor=vec4(vec3(mix(.35,1.,uDay)),vA.x*e*e*.55);}'}));
  m.frustumCulled = false; m.renderOrder = 45; m.visible = false; scene.add(m); return {m, g, P: new Float64Array(TN * 3), A: new Float32Array(TN), live: 0};
}); let trailT = 0;
const tipV = new THREE.Vector3();
function trailStep(dt, on) {
  trailT += dt; const push = trailT > .045; if (push) trailT = 0;
  for (let k = 0; k < 2; k++) {
    const t = trails[k], P = t.P, A = t.A; for (let i = 0; i < TN; i++) A[i] = Math.max(0, A[i] - dt * .62);
    if (push) { P.copyWithin(3, 0, TN * 3 - 3); A.copyWithin(1, 0, TN - 1); }
    shipM.userData.tips[k].getWorldPosition(tipV); P[0] = tipV.x + camP.x; P[1] = tipV.y; P[2] = tipV.z + camP.z; A[0] = on;
    t.live = on > 0 ? 2 : t.live - dt; t.m.visible = t.live > 0; if (!t.m.visible) continue;
    const V = t.g.attributes.position.array, B2 = t.g.attributes.a.array;
    for (let i = 0; i < TN; i++) {
      const o = i * 3, n = Math.min(TN - 1, i + 1) * 3, q = Math.max(0, i - 1) * 3, x = P[o] - camP.x, y = P[o + 1], z = P[o + 2] - camP.z, dx = P[n] - P[q], dy = P[n + 1] - P[q + 1], dz = P[n + 2] - P[q + 2], vy = y - camP.y;
      let sx = dy * z - dz * vy, sy = dz * x - dx * z, sz = dx * vy - dy * x; const w = (.10 + i * .022) / (Math.hypot(sx, sy, sz) || 1); sx *= w; sy *= w; sz *= w;
      const v = i * 6, u = i * 4; V[v] = x + sx; V[v + 1] = y + sy; V[v + 2] = z + sz; V[v + 3] = x - sx; V[v + 4] = y - sy; V[v + 5] = z - sz; B2[u] = B2[u + 2] = A[i]; B2[u + 1] = 1; B2[u + 3] = -1;
    }
    t.g.attributes.position.needsUpdate = t.g.attributes.a.needsUpdate = true;
  }
}
// Specks in the air that stretch into streaks with speed: they show how fast the ship moves near the ground.
const MB = 170, MN = LOW ? 110 : 240, moteU = {uW: {value: new THREE.Vector3()}, uVel: {value: new THREE.Vector3()}, uA: {value: 0}}; let motes;
{ const g = new THREE.BufferGeometry(), p = new Float32Array(MN * 6), e = new Float32Array(MN * 2); for (let i = 0; i < MN; i++) { for (let k = 0; k < 3; k++) p[i * 6 + k] = p[i * 6 + 3 + k] = Math.random() * MB; e[i * 2 + 1] = 1; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
  motes = new THREE.LineSegments(g, new THREE.ShaderMaterial({uniforms: {...moteU, uDay: U.uDay}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute float e;uniform vec3 uW,uVel;varying float vA;void main(){vec3 p=mod(position-uW,${MB}.)-${MB / 2}.;float d=length(p);p+=uVel*e;vA=(1.-e)*smoothstep(${MB / 2}.,30.,d)*smoothstep(6.,16.,d);vec4 q=viewMatrix*vec4(p,0.);gl_Position=projectionMatrix*vec4(q.xyz,1.);}`, fragmentShader: 'precision mediump float;varying float vA;uniform float uA,uDay;void main(){gl_FragColor=vec4(vec3(1.,.97,.86)*vA*uA*mix(.35,1.,uDay),1.);}'})); motes.frustumCulled = false; motes.renderOrder = 55; scene.add(motes); }
let mox = 0, moy = 0, moz = 0; function moteStep(dt) {
  const vx = (camP.x - mox) / Math.max(dt, 1e-3), vy = (camP.y - moy) / Math.max(dt, 1e-3), vz = (camP.z - moz) / Math.max(dt, 1e-3), v = Math.hypot(vx, vy, vz); mox = camP.x; moy = camP.y; moz = camP.z; const k = v > 3000 ? 0 : Math.min(.022, 30 / Math.max(v, 1)); moteU.uVel.value.set(vx * k + .12, vy * k + .12, vz * k); moteU.uW.value.set(((camP.x % MB) + MB) % MB, ((camP.y % MB) + MB) % MB, ((camP.z % MB) + MB) % MB);
  moteU.uA.value = Math.exp(-Math.max(0, camP.y) / 5000) * Math.min(.55, .16 + v / 1700); motes.visible = v < 3000 && camP.y < 14000;
}
// Dust thrown up by the landing jets.
const dust = []; for (let i = 0; i < 18; i++) { const d = new THREE.Sprite(new THREE.SpriteMaterial({map: smokeT, color: 0xc9b795, transparent: true, depthWrite: false, opacity: 0, fog: false})); d.visible = false; d.renderOrder = 30; scene.add(d); dust.push({s: d, x: 0, y: 0, z: 0, a: 0, t: 9}); } let dustT = 0, dustI = 0;
function dustStep(dt, hover, agl) {
  dustT -= dt; if (hover > .3 && agl < 60 && dustT < 0) { dustT = .09; const d = dust[dustI = (dustI + 1) % dust.length]; d.x = S.x; d.z = S.z; d.a = Math.random() * 6.28; d.t = 0; d.y = T.ground(S.x, S.z); }
  for (let i = 0; i < dust.length; i++) { const d = dust[i]; d.s.visible = d.t < 1.7; if (!d.s.visible) continue; d.t += dt; const r = 5 + 34 * (1 - Math.exp(-d.t * 1.7)); d.s.position.set(d.x + Math.cos(d.a) * r - camP.x, d.y + 1.5 + d.t * 3, d.z + Math.sin(d.a) * r - camP.z); const k = 6 + d.t * 13; d.s.scale.set(k, k * .7, 1); d.s.material.opacity = .34 * Math.min(1, d.t * 6) * Math.max(0, 1 - d.t / 1.7) * (.25 + .75 * U.uDay.value); }
}
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: glowT, color: 0x000000, transparent: true, opacity: .5, depthWrite: false, fog: false}));
shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 20; scene.add(shadow);
const glare = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xffe2b8, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, opacity: .6}));
glare.scale.set(26000, 26000, 1); glare.renderOrder = -5; scene.add(glare);

// ---------- Landmarks ----------
const props = [];       // {g: Group, x, z, y}
const colliders = [];   // flat-space shapes: {k:'cyl', x, z, r, y0, y1} | {k:'arch', ...}
const stdM = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: .8, metalness: .05, ...o});
function place(x, z, y, far = 1e9) { const g = new THREE.Group(); scene.add(g); const p = {g, x, z, y, far, site: null}; props.push(p); return g; }
function dropProps(keep) {
  for (let i = props.length - 1; i >= 0; i--) { const p = props[i]; if (keep(p)) continue; scene.remove(p.g); p.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); props.splice(i, 1); }
}
const anim = [];
function buildLandmarks() {
  dropProps(() => false); anim.length = 0; colliders.length = 0; archInfo = null;
  for (const l of G.landmarksOf(state.planet)) {
    const gh = T.ground(l.x, l.z), model = l.build || l.id;
    if (model === 'beacon') {
      const g = place(l.x, l.z, l.alt);
      const m = stdM(0xc9ced4, {metalness: .6, roughness: .35});
      const core = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 40, 12), m); g.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(26, 2.2, 8, 40), m); ring.rotation.x = Math.PI / 2; g.add(ring);
      for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(46, .6, 14), stdM(0x1d3d6e, {metalness: .7, roughness: .3})); p.position.x = s * 52; g.add(p); }
      const light = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xff4a3a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); light.position.y = 24; light.scale.set(30, 30, 1); g.add(light);
      anim.push(t => { light.material.opacity = (Math.sin(t * 3) > .6) ? 1 : .1; g.rotation.y = t * .05; });
    } else if (model === 'geyser') {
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
    } else if (model === 'lander') {
      const g = place(l.x, l.z, gh - 6);
      const m = stdM(0xb8b2a6, {metalness: .4, roughness: .6}), r = stdM(0x9a4a22);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 18, 12), m); b.position.y = 9; g.add(b);
      const top = new THREE.Mesh(new THREE.ConeGeometry(9, 12, 12), m); top.position.y = 24; g.add(top);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 3, 12), r); band.position.y = 5; g.add(band);
      for (let i = 0; i < 3; i++) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 16, 1.5), m); const a = i * 2.09; leg.position.set(Math.cos(a) * 13, 4, Math.sin(a) * 13); leg.rotation.z = Math.cos(a) * .5; leg.rotation.x = -Math.sin(a) * .5; g.add(leg); }
      g.rotation.z = .22; g.rotation.x = .1;
      colliders.push({k: 'cyl', x: l.x, z: l.z, r: 16, y0: gh - 10, y1: gh + 30});
    } else if (model === 'ice') {
      const g = place(l.x, l.z, T.height(l.x, l.z));
      const m = new THREE.MeshStandardMaterial({color: 0x9fd8ff, emissive: 0x1a5a9a, roughness: .15, metalness: .1, transparent: true, opacity: .88});
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, rr = i ? 30 + i * 18 : 0, h = i ? 70 + (9 - i) * 22 : 340;
        const s = new THREE.Mesh(new THREE.ConeGeometry(i ? 12 + (9 - i) * 2 : 30, h, 6), m); s.position.set(Math.cos(a) * rr, h / 2 - 4, Math.sin(a) * rr); s.rotation.z = i ? Math.cos(a) * .25 : 0; s.rotation.x = i ? Math.sin(a) * .25 : 0; g.add(s);
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0x6ab8ff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .5})); glow.position.y = 200; glow.scale.set(420, 420, 1); g.add(glow);
      anim.push(t => { glow.material.opacity = .3 + .15 * Math.sin(t * 1.4); });
      colliders.push({k: 'cyl', x: l.x, z: l.z, r: 34, y0: -100, y1: T.height(l.x, l.z) + 330});
    } else if (model === 'crystal') {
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
    } else if (model === 'arch') {
      const legA = T.ground(l.x - 230, l.z), legB = T.ground(l.x + 230, l.z), base = Math.min(legA, legB) - 30;
      const g = place(l.x, l.z, base);
      const m = stdM(0xa8532c, {roughness: .95, flatShading: true});
      const arch = new THREE.Mesh(new THREE.TorusGeometry(230, 38, 8, 28, Math.PI), m); g.add(arch);
      for (const s of [1, -1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(45, 60, 120, 8), m); leg.position.set(s * 230, -40, 0); g.add(leg); }
      colliders.push({k: 'arch', x: l.x, z: l.z, y: base, R: 230, r: 44});
      archInfo = {x: l.x, z: l.z, y: base};
    } else if (model === 'volcano') {
      const g = place(l.x, l.z, T.height(l.x, l.z));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xff5a1a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .7})); glow.position.y = 80; glow.scale.set(1400, 700, 1); g.add(glow);
      const puffs = [];
      for (let k = 0; k < (LOW ? 14 : 24); k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: smokeT, color: 0x4a4644, transparent: true, depthWrite: false})); g.add(s); puffs.push(s); }
      anim.push(t => { glow.material.opacity = .55 + .15 * Math.sin(t * 2.3);
        for (let k = 0; k < puffs.length; k++) { const s = puffs[k]; const f = (t * .03 + k / puffs.length) % 1; s.position.set(Math.sin(k * 1.7) * 120 * f + f * f * 1400, 250 + f * 3600, Math.cos(k * 2.3) * 120 * f + f * 500); const sc = 300 + 1500 * f; s.scale.set(sc, sc, 1); s.material.opacity = Math.min(1, f * 6) * (1 - f) * .85; s.material.color.setScalar(.22 + .25 * f); } });
    } else if (model === 'tower') {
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

// ---------- State ----------
let state = G.initialState();
try { const raw = localStorage.getItem(G.STORE); if (raw) state = G.restore(raw); } catch {}
Y.shuffle(state.mis, Math.random());
const S = {...F.newAxes(), loop: 0, over: false, sink: 0, grab: 0, landT: 0, rise: 0, lift: 0, exit: 0, kx: 0, ky: 0, kz: 0, hover: 0, steer: 0, up: 0, right: 0, x: state.pos.x, y: state.pos.y, z: state.pos.z, yaw: state.pos.yaw, pitch: state.pos.pitch, bank: 0, speed: 0, thr: .35, boost: false,
  landed: false, scan: 0, scanId: null, low: 0, lastAlt: state.pos.y, archSide: 0, auto: null, pad: false, near: null, nearD: 1e9, drill: 0, day: .06, scanCd: 0, shake: 0, heat: 0, t: 0, bump: 0};
F.orient(S, S.yaw, S.pitch);
const camP = new THREE.Vector3(S.x, S.y + 6, S.z + 20);
const camOff = new THREE.Vector3(0, 6, 20);
// invert = classic flight-stick pitch: pull (drag down) lifts the nose. Teemu's preference, so it is the default.
let invert = true, mode = 'intro';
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
  addEventListener('keydown', e => { input.keys.add(e.code); if (e.repeat) return; if (e.code === 'KeyL') toggleLog(); if (e.code === 'KeyM') toggleSound(); if (e.code === 'KeyQ') scan(); if (e.code === 'KeyE' && mode === 'fly') { if (panelOpen()) closeBase(); else if (!$('act').hidden) $('act').click(); } });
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

// ---------- Audio ----------
const chime = () => A.play('find', .7);
function toggleSound() { A.init(); A.setOn(!A.isOn()); $('snd').textContent = A.isOn() ? 'Ääni ✓' : 'Ääni'; }
$('snd').addEventListener('click', toggleSound);
A.prepare();

// ---------- UI ----------
let noteT = 0;
function note(t, s = 3) { $('note').textContent = t; $('note').style.opacity = 1; noteT = s; }
let cardOpen = false; const cardQ = [];
function showCard(title, text, kick = 'Uusi löytö') { if (cardOpen) { cardQ.push([title, text, kick]); return; } $('cardK').textContent = kick; $('cardT').textContent = title; $('cardP').textContent = text; $('card').hidden = false; cardOpen = true; }
function maybeFinale() { if (G.complete(state) && !state.finaleShown) { state = {...state, finaleShown: true}; persist(); showCard('Signaali', G.FINALE); return true; } return false; }
$('cardX').addEventListener('click', () => { $('card').hidden = true; cardOpen = false; if (cardQ.length) showCard(...cardQ.shift()); else maybeFinale(); });
function tab(n) { for (const t of ['mis', 'sites', 'story']) { $('t-' + t).hidden = t !== n; $('b-' + t).classList.toggle('on', t === n); } }
for (const t of ['mis', 'sites', 'story']) $('b-' + t).addEventListener('click', () => tab(t));
function toggleLog() { if (mode !== 'fly' || panelOpen()) return; const l = $('log'); l.hidden = !l.hidden; if (!l.hidden) renderLog(); }
$('logb').addEventListener('click', toggleLog); $('logx').addEventListener('click', toggleLog); $('tgt').addEventListener('click', toggleLog);
const invLabel = () => { $('inv').textContent = invert ? 'Nokka ylös: veto alas (käänteinen)' : 'Nokka ylös: työntö ylös'; };
$('inv').addEventListener('click', () => { invert = !invert; invLabel(); try { localStorage.setItem('avaruus-v04-invert', invert ? '1' : '0'); } catch {} });
invLabel();
$('reset').addEventListener('click', () => { if (!confirmReset()) return; state = G.initialState(); Object.assign(S, {x: G.START.x, y: G.START.y, z: G.START.z, yaw: 0, pitch: G.START.pitch, speed: 0, thr: .35, landed: false, rise: 0, auto: null}); F.orient(S, 0, G.START.pitch); loadPlanet(); goalDirty(); persist(); renderLog(); });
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
  for (const s of siteList) { const q = B.at(state.eco, s.id); if (!q) continue; const [u, v] = P(s.x, s.z), b = B.isBase(q); x.fillStyle = kcol(s.kind); x.strokeStyle = state.site === s.id ? '#fff' : '#06101a'; x.lineWidth = 2; x.beginPath(); if (b) x.rect(u - 6, v - 6, 12, 12); else { x.moveTo(u, v - 5); x.lineTo(u + 5, v); x.lineTo(u, v + 5); x.lineTo(u - 5, v); x.closePath(); } x.fill(); x.stroke(); }
  for (const l of LM) {
    const [u, v] = P(l.x, l.z), f = G.isFound(state, l.id);
    x.fillStyle = f ? '#7affd0' : tgt && tgt.id === l.id ? '#ffd27a' : 'rgba(255,255,255,.75)';
    x.beginPath(); x.arc(u, v, l.id === 'beacon' ? 7 : 5, 0, 7); if (l.id === 'beacon') { x.strokeStyle = x.fillStyle; x.lineWidth = 2; x.stroke(); } else x.fill();
    if (!f) { x.fillStyle = '#000'; x.fillText('?', u, v + 4); }
  }
  if (storyAt) { const [a, b] = P(storyAt.x, storyAt.z); x.strokeStyle = '#ffd27a'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, 10, 0, 7); x.stroke(); x.fillStyle = '#ffd27a'; x.fillText('!', a, b + 4); }
  const [u, v] = P(S.x, S.z); x.save(); x.translate(u, v); x.rotate(S.yaw * -1); x.fillStyle = '#fff';
  x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 7); x.lineTo(-6, 7); x.fill(); x.restore();
}
function renderSites() {
  $('planetT').textContent = T.PLANETS[state.planet].name; const box = $('sites'); box.innerHTML = '';
  const ks = siteList.filter(s => B.known(state.eco, s.id)).sort((a, b) => (B.isBase(B.at(state.eco, b.id)) - B.isBase(B.at(state.eco, a.id))) || Math.hypot(a.x - S.x, a.z - S.z) - Math.hypot(b.x - S.x, b.z - S.z));
  if (!ks.length) box.append(el('p', 'small', 'Ei tunnettuja esiintymiä. Lennä alle 20 kilometriin ja paina SKANNAA.'));
  for (const s of ks) { const q = B.at(state.eco, s.id), r = el('div', 'site' + (state.site === s.id ? ' sel' : '')), i = el('i'); i.style.background = kcol(s.kind); const d = el('div'), names = ['radar', 'lab', 'pad', 'mast'].filter(m => q[m]).map(m => B.MODULES[m].name.toLowerCase() + (q[m] > 1 ? ' ' + q[m] : '')); if (q.focus) names.unshift(B.FOCUS[q.focus].name.toLowerCase());
    d.append(el('b', '', B.isBase(q) ? B.baseName(s) : B.siteName(s)), el('p', '', G.distLabel(Math.hypot(s.x - S.x, s.z - S.z)) + (q.mine ? ' · ' + Math.round(B.rate(state.eco, q)) + '/min' + (linked.has(s.id) ? ' · lennokit hakevat' : ' · siilo ' + Math.floor(q.s) + '/' + B.MINE[q.mine].cap) : ' · ei kaivosta') + (names.length ? ' · ' + names.join(', ') : '')));
    const b = el('button', '', state.site === s.id ? 'Poista kohde' : 'Kohteeksi'); b.type = 'button'; b.onclick = () => { state = {...state, site: state.site === s.id ? null : s.id, target: null}; goalDirty(); persist(); renderLog(); }; r.append(i, d, b); box.append(r); }
  const pl = $('planets'); pl.innerHTML = ''; { const b = el('button', beltGo || BF.on ? '' : 'main', BF.on ? 'Asteroidivyö: olet täällä' : beltGo ? 'Asteroidivyö: poista kohde' : 'Asteroidivyö: kohteeksi'); b.type = 'button'; b.disabled = BF.on; b.onclick = () => { beltGo = !beltGo; goalDirty(); renderSites(); }; pl.append(b, el('p', 'small', '100 kilometrin korkeudella: malmia, vanhoja hylkyjä ja omia tehtäviä.')); }
  T.PLANETS.forEach((p, i) => { const ok = B.reachable(state.eco, i), here = i === state.planet, b = el('button', ok && !here ? 'main' : '', here ? p.name + ': olet täällä' : ok ? 'Matkusta: ' + p.name : p.name + (i > 1 ? ': vaatii Louhen maston ja Sampon' : ': vaatii signaalimaston ja lämpökilven')); b.type = 'button'; b.disabled = here || !ok; b.onclick = () => travel(i); pl.append(b); });
}
function renderCrew() {
  const e = state.eco, ch = Z.chapter(e), box = $('crew'); box.innerHTML = ''; $('chT').textContent = (ch < Z.LAST ? 'Luku ' + ch + ': ' : '') + Z.CHAPTERS[ch].name; $('chP').textContent = Z.CHAPTERS[ch].intro || (ch === 1 ? 'Kuuran retkikunta katosi Ilmattarelle kaksi vuotta sitten. Selvitä, minne se lähti, ja rakenna masto, jolla kutsun voi kuulla.' : 'Kuuran miehistö on kotona. Kolme maailmaa odottaa yhä tutkijaansa.');
  for (const c of Z.CREW) { const r = el('div', 'site' + (Z.isSafe(e, c.id) ? ' safe' : '')), i = el('i'), d = el('div'); i.style.background = Z.isSafe(e, c.id) ? '#7affd0' : Z.open(e, c.id) ? '#ffd27a' : '#56646e'; d.append(el('b', '', c.name), el('p', '', c.job + ' · ' + T.PLANETS[c.planet].name)); r.append(i, d, el('span', 'small', Z.status(e, c))); box.append(r); }
}
function renderLog() {
  drawMap(); renderCrew();
  $('list').innerHTML = '';
  renderSites(); renderMissions();
  LM.forEach((l, i) => {
    const li = document.createElement('li'), f = G.isFound(state, l.id);
    li.className = (f ? 'found' : '') + (state.target === l.id ? ' sel' : '');
    const b = document.createElement('b'); b.textContent = (i + 1) + '. ' + (f ? l.name : '???'); li.append(b);
    const p = document.createElement('p'); p.textContent = f ? l.log : 'Vihje: ' + l.where + ' · ' + G.distLabel(Math.hypot(l.x - S.x, l.z - S.z)); li.append(p);
    if (!f) { const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = state.target === l.id ? 'Valittu kohteeksi' : 'Valitse kohteeksi'; bt.onclick = () => { state = {...G.setTarget(state, l.id), site: null}; goalDirty(); persist(); renderLog(); }; li.append(bt); }
    $('list').append(li);
  });
  $('feats').innerHTML = '';
  for (const f of G.FEATS) { const li = document.createElement('li'); li.className = G.hasFeat(state, f.id) ? 'ok' : ''; li.textContent = (G.hasFeat(state, f.id) ? '✓ ' : '') + f.name + ': ' + f.how; $('feats').append(li); }
}
function earn(id) { const before = state; state = G.earn(state, id); if (state !== before) { const f = G.FEATS.find(x => x.id === id); note('Taidonnäyte: ' + f.name, 4); chime(); persist(); } }
function persist() { state.eco.at = Date.now(); state = {...state, pos: {x: S.x, y: Math.max(0, S.y), z: S.z, yaw: S.yaw, pitch: S.pitch}}; try { localStorage.setItem(G.STORE, G.save(state)); } catch {} }

// ---------- Bases: view and actions ----------
let siteList = [], linked = new Set(); const siteProps = new Map(), lists = G.allSites();   // every planet: drones keep working on the ones left behind
const kcol = k => B.KIND[k].col, plans = () => G.isFound(state, G.towerId(state.planet));
const ctx = () => ({planet: state.planet, plans: plans(), last: state.planet === T.PLANETS.length - 1});
const siteById = id => siteList.find(s => s.id === id) || null;
const grow = [];      // modules rising out of the ground: {o, t}
function loadPlanet() {
  T.setPlanet(state.planet); K.setLook(state.planet); mapBase = null; grow.length = 0; offerList = []; hideOffer(); clearMission(); applyPaint(); applyKit(); S.near = S.auto = null; S.pad = false; meteor = null; if (meteorM) meteorM.visible = false;
  LM = G.landmarksOf(state.planet); buildLandmarks(); landCols = colliders.length; siteProps.clear();
  siteList = lists[state.planet];
  for (const s of siteList) { s.siteName = B.siteName(s); s.baseName = B.baseName(s); s.landLabel = 'Laskeudu: ' + B.KIND[s.kind].name.toLowerCase(); } planStale = true;
  L.setPlanet(state.planet, [...siteList.map(s => ({x: s.x, z: s.z, r: 118})), ...G.landmarksOf(state.planet).map(l => ({x: l.x, z: l.z, r: 70}))]);
  linked = B.links(state.eco, lists); for (const s of siteList) buildSite(s); siteColliders();
  BF = V.create(state.planet); V.wreckState(BF, state.eco.belt, Date.now()); VW.setField(BF); beltGo = false; spaceT = 45;
}
const RAD = {mine: [15, 34], radar: [9, 26], lab: [15, 16], pad: [0, 0], mast: [8, 98], focus: [15, 20], dock: [16, 19]};
let landCols = 0;
const slip = q => q.focus === 'hangar';       // the new ship is built beside every hangar
// What stands there: Sampo as far as it is built, or the small ship while Sampo flies.
function slipShip() { const y = state.eco.story, m = y.sampo ? M.ship(envMap, U) : y.parts.hull ? M.sampo(envMap, U, y.parts) : null; if (m) m.userData.paint(Y.PAINTS[state.mis.paint]); return m; }
function siteColliders() {
  colliders.length = landCols;
  for (const s of siteList) { const q = B.at(state.eco, s.id); if (!B.isBase(q)) continue;
    for (const m in RAD) if ((m === 'dock' ? slip(q) : q[m]) && RAD[m][0]) { const x = s.x + P.SPOT[m][0], z = s.z + P.SPOT[m][1], g = T.ground(x, z); colliders.push({k: 'cyl', x, z, r: RAD[m][0], y0: g - 20, y1: g + RAD[m][1]}); } }
}
// (Re)builds the model of one site; `fresh` is a module that should rise into place.
function buildSite(s, fresh) {
  dropProps(p => p.site !== s.id); siteProps.delete(s.id);
  const q = B.at(state.eco, s.id); if (!q) return;
  const g = place(s.x, s.z, s.h, 14000), pr0 = props[props.length - 1]; pr0.site = s.id; const ticks = [];
  const put = (name, lvl) => { const [dx, dz] = P.SPOT[name] || [0, 0], H = (x, z) => T.ground(s.x + dx + x, s.z + dz + z), m = P.MODULE[name === 'focus' ? lvl : name]({ship: name === 'dock' ? slipShip() : null, busy: name === 'dock' && !B.sampoReady(state.eco), level: lvl, kind: s.kind, glowT, slope: [(H(22, 0) - H(-22, 0)) / 44, (H(0, 22) - H(0, -22)) / 44], H: (x, z) => H(x, z) - H(0, 0)}); m.g.position.set(dx, T.ground(s.x + dx, s.z + dz) - s.h, dz); g.add(m.g); if (m.tick) ticks.push(m.tick); if (name === fresh) { grow.push({o: m.g, y: m.g.position.y, t: 0}); m.g.scale.y = .01; } return m.g; };
  if (B.isBase(q)) { for (const m of ['mine', 'radar', 'lab', 'pad', 'mast']) if (q[m]) put(m, q[m]); if (q.focus) put('focus', q.focus); if (slip(q)) put('dock'); put('plate'); put('yard'); }
  else put('ore');
  // A thin column of light marks the place from afar.
  const col = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 900, 6, 1, true), new THREE.MeshBasicMaterial({color: kcol(s.kind), transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); col.position.set(0, 450, 0); col.visible = !B.isBase(q); g.add(col);
  siteProps.set(s.id, {p: pr0, ticks, col});
}
function basesStep(dt) {
  for (let i = grow.length - 1; i >= 0; i--) { const a = grow[i]; a.t = Math.min(1, a.t + dt / 3.2); const k = 1 - (1 - a.t) ** 3; a.o.scale.y = Math.max(.01, k); if (a.t >= 1) grow.splice(i, 1); }
  let best = null, bd = 1e12; for (let i = 0; i < siteList.length; i++) { const s = siteList[i]; if (!state.eco.sites[s.id]) { if (Math.hypot(s.x - S.x, s.z - S.z) < 700 && S.y - s.h < 600) revealAt(s.x, s.z, 10); continue; } const d = (s.x - S.x) ** 2 + (s.z - S.z) ** 2; if (d < bd) { bd = d; best = s; } }
  S.near = best; S.nearD = Math.sqrt(bd); const q = best && state.eco.sites[best.id], base = B.isBase(q);
  U.uBase.value.set(best ? best.x : 0, best ? best.z : 0, 1 - U.uDay.value, base ? 1 : 0);
  if (best) { const v = siteProps.get(best.id); if (v) v.col.material.opacity = .32 * Math.min(1, Math.max(0, (S.nearD - 120) / 900)); if (v && S.nearD < 9000) for (let i = 0; i < v.ticks.length; i++) v.ticks[i](S.t); }
  S.drill = base && q.mine ? Math.max(0, 1 - Math.hypot(S.nearD, S.y - best.h) / 260) : 0;
  if (!best) return;
  // Cargo: any low pass over a mine picks up what it has dug.
  const reach = B.craneReach(state.eco);
  if (q.mine && q.s >= 5 && S.nearD < reach && S.y - best.h < reach * .7) { const n = B.collect(state.eco, best.id); if (n) { gain(best.kind, n); A.play('cargo', .7); persist(); } }
  if (!q.mine && S.landed && S.nearD < 200) { state.eco.stock[best.kind] += B.HAND / 60 * dt; S.drill = .5; }
}
const gains = []; function gain(kind, n) { const e = $('gain'), d = document.createElement('div'); d.textContent = '+' + n + ' ' + B.KIND[kind].name; d.style.color = kcol(kind); e.append(d); setTimeout(() => d.remove(), 2200); }
function revealAt(x, z, range) {
  const f = B.reveal(state.eco, siteList, x, z, range); for (const s of f) buildSite(s); if (f.length) { persist(); goalDirty(); } return f;
}
const pulse = {on: false, r: 0, max: 0};
function scan() {
  if (mode !== 'fly' || S.scanCd > 0) return;
  if (BF.on) { S.scanCd = 4; A.play('scan', .9); let n = 0; for (let i = 0; i < V.ORES; i++) if (!BF.rocks[i].gone) { BF.rocks[i].flash = 3; n++; } BF.dirty = true; goalT = 0; note('Malmikiviä jäljellä ' + n + '. Ne välähtävät hetken.', 3); return; }
  if (S.y > B.SCAN_ALT) { note('Liian korkealla. Skanneri toimii alle 20 kilometrissä.', 3); return; }
  S.scanCd = B.perk(state.eco, 'scout', 1) ? 3 : 6; pulse.on = true; pulse.r = 0; pulse.max = B.scanReach(state.eco); U.uPulse.value.set(S.x, S.z, 0, 1); A.play('scan', .9);
  const f = revealAt(S.x, S.z, pulse.max), c = {}; for (const s of f) c[B.KIND[s.kind].name] = (c[B.KIND[s.kind].name] || 0) + 1;
  note(f.length ? 'Löytyi: ' + Object.entries(c).map(([k, n]) => k.toLowerCase() + (n > 1 ? ' ×' + n : '')).join(', ') : 'Ei uusia esiintymiä ' + pulse.max / 1000 + ' km säteellä. Kokeile toisaalla.', 4);
}
$('scan').addEventListener('click', scan);

// Where animals may not stand: inside a base, a deposit or a landmark.
const wild = (x, z) => { for (let i = 0; i < siteList.length; i++) { const dx = siteList[i].x - x, dz = siteList[i].z - z; if (dx * dx + dz * dz < 14400) return true; } for (let i = 0; i < colliders.length; i++) { const c = colliders[i], dx = c.x - x, dz = c.z - z, r = (c.r || 0) + (c.R || 0) + 12; if (dx * dx + dz * dz < r * r) return true; } return false; };

// Autopilot: brings the ship to the landing plate of a site, or to a level spot ahead. A thumb resting on the
// stick does not cancel it; pushing the stick all the way for a moment does.
const groundR = (x, z) => { const g = T.ground(x, z); let h = g + L.rockTop(x, z); for (let i = 0; i < colliders.length; i++) { const c = colliders[i]; if (c.k !== 'cyl') continue; const dx = c.x - x, dz = c.z - z, w = c.r + 16; if (dx * dx + dz * dz < w * w && c.y1 + 8 > h) h = c.y1 + 8; } return h; };
function autoTo(x, z, floor, yaw, pad) { S.auto = {x, z, floor, yaw, pad, vx: S.f[0] * S.speed, vy: S.f[1] * S.speed, vz: S.f[2] * S.speed}; S.landed = false; S.rise = 0; S.boost = false; S.grab = 0; S.loop = 0; A.play('servo', .5); }
function autoland() { const s = S.near; if (!s) return; const base = B.isBase(B.at(state.eco, s.id)); autoTo(s.x + P.SPOT.plate[0], s.z + P.SPOT.plate[1], base ? 2.75 : 2.1, 0, base); }
// Level, dry, lava-free ground nearest to where the ship is heading.
function landHere() {
  const d0 = Math.min(1100, 90 + S.speed * 2.1), x0 = S.x - Math.sin(S.yaw) * d0, z0 = S.z - Math.cos(S.yaw) * d0; let best = null, bs = 1e9;
  for (let i = 0; i < 90; i++) { const a = i * 2.4, r = Math.sqrt(i) * 95, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, q = T.sample(x, z, SMP), h = q.h; if (h < 4 || q.lava > .02 || L.rockTop(x, z) > 0) continue; let hit = false; for (const c of colliders) if (Math.hypot(c.x - x, c.z - z) < (c.r || 0) + (c.R || 0) + 22) { hit = true; break; } if (hit) continue;
    const sl = Math.max(Math.abs(T.height(x + 9, z) - h), Math.abs(T.height(x - 9, z) - h), Math.abs(T.height(x, z + 9) - h), Math.abs(T.height(x, z - 9) - h)), sc = Math.max(0, sl - .7) * 260 + r; if (sl < 3.2 && sc < bs) { bs = sc; best = [x, z]; } }
  if (!best) { note('Ei laskeutumispaikkaa lähellä. Etsi tasaisempaa maata.', 3); return; }
  autoTo(best[0], best[1], 2.1, null, false);
}
function autoStep(dt) {
  const a = S.auto, y0 = S.yaw, done = F.landStep(S, a, groundR, dt), w = (S.yaw - y0) / Math.max(dt, 1e-4);
  S.bank += (Math.max(-.7, Math.min(.7, w * .6)) - S.bank) * Math.min(1, dt * 3); S.heat = 0; S.hover = Math.hypot(a.x - S.x, a.z - S.z) < 420 ? 1 : 0;
  if (done) { S.auto = null; S.pad = a.pad; touchdown(); }
}
function touchdown() { S.landed = true; S.landT = 0; S.sink = 0; S.hover = 0; S.thr = 0; S.speed = 0; A.play('thud', .8); A.play('servo', .4, .8, .25); S.shake = .35; $('warn').hidden = true; earn('land'); persist(); if (S.near && S.nearD < 260 && !B.isBase(B.at(state.eco, S.near.id))) note('Käsin louhinta käynnissä. Rakenna kaivos, niin työ jatkuu ilman sinua.', 4); }
function takeoff() {
  if (!S.landed) return; S.landed = false; S.pad = false; S.thr = Math.max(.45, S.thr); S.hover = 1; S.lift = 0; A.play('ignite', .5, 1.15); A.play('servo', .4, 1.15);
  // Straight up first, clear of everything standing nearby.
  const g = T.ground(S.x, S.z); let top = Math.max(g + 70, L.rockTop(S.x, S.z) + g); for (const c of colliders) if (Math.hypot(c.x - S.x, c.z - S.z) < 190 + (c.r || 0)) top = Math.max(top, (c.k === 'arch' ? c.y + c.R + c.r : c.y1) + 22); S.rise = Math.min(top, S.y + 420);
  // While rising, turn to the nearest heading with nothing tall in the way.
  S.exit = S.yaw; for (let i = 0; i < 24; i++) { const y = S.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .27; let ok = true; for (let d = 80; d < 2000 && ok; d += 60) ok = groundR(S.x - Math.sin(y) * d, S.z - Math.cos(y) * d) < S.rise + d * .12 - 12; if (ok) { S.exit = y; break; } }
}

// Falling meteors: a short-lived bonus somewhere near.
let meteor = null, meteorT = 70; let meteorM = null;
function meteorStep(dt) {
  if (!meteor) { meteorT -= dt; if (meteorT > 0 || S.y > 9000 || S.landed || mis) return;
    meteorT = 150 + Math.random() * 90; const a = S.yaw + (Math.random() - .5) * 1.6, d = 5000 + Math.random() * 3500, x = S.x - Math.sin(a) * d, z = S.z - Math.cos(a) * d; if (Math.hypot(x, z) > G.WORLD - 1000 || T.height(x, z) < 5) { meteorT = 15; return; }
    meteor = {x, z, y: T.ground(x, z), t: 0, kind: B.KINDS[Math.floor(Math.random() * 4)], n: 40 + Math.floor(Math.random() * 5) * 10}; meteor.label = 'Meteori: ' + B.KIND[meteor.kind].name.toLowerCase();
    if (!meteorM) { meteorM = new THREE.Group(); const c = o => new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); const h = c(0xffe0b0); h.scale.set(150, 150, 1); meteorM.add(h); for (let i = 1; i < 14; i++) { const s = c(0xff7a30); s.scale.setScalar(130 - i * 7); s.material.opacity = .8 - i * .055; s.position.set(i * 62, i * 80, i * 24); meteorM.add(s); } scene.add(meteorM); }
    note('Meteori putoaa! Lennä paikalle ja nappaa malmi.', 4); }
  const m = meteor; m.t += dt; const fall = Math.max(0, 1 - m.t / 6); meteorM.visible = true;
  const c = T.curve(m.x + fall * 5400 - camP.x, m.z + fall * 2100 - camP.z, m.y + 12 + fall * 7000, CUR); meteorM.position.set(c[0], c[1], c[2]); meteorM.scale.setScalar(fall > 0 ? 1.3 : .35 + .05 * Math.sin(m.t * 5));
  if (fall === 0 && !m.hit) { m.hit = true; const d = Math.hypot(m.x - S.x, m.z - S.z); A.play('thud', Math.max(.15, 1 - d / 9000), .6, Math.min(3, d / 1500)); if (d < 3000) S.shake = .5; }
  const near = B.perk(state.eco, 'haul', 2) ? 1200 : 350; if (m.hit && Math.hypot(m.x - S.x, m.z - S.z) < near && S.y - m.y < near) { state.eco.stock[m.kind] += m.n; gain(m.kind, m.n); A.play('cargo', .8); note('Meteorimalmi talteen.', 2); endMeteor(); persist(); }
  else if (m.t > 100) endMeteor();
}
function endMeteor() { meteor = null; if (meteorM) meteorM.visible = false; }

// What the marker points at. The plan (objective and candidate places) is made only when goalDirty() says the
// game state changed; twice a second only the nearest candidate is picked, without allocating.
const GOAL = {on: false, x: 0, y: 0, z: 0, name: '', col: '', lm: null, obj: null}, CAND = []; let goalT = 0, planStale = true, selSite = null, planLm = null, planHome = null;
function goalDirty() { goalT = 0; planStale = true; }
function setGoal(x, y, z, name, col, lm) { GOAL.on = true; GOAL.x = x; GOAL.y = y; GOAL.z = z; GOAL.name = name; GOAL.col = col; GOAL.lm = lm; GOAL.flat = false; }
function goalLandmark(l) { setGoal(l.x, G.markerY(l, T.ground(l.x, l.z)), l.z, G.isFound(state, l.id) ? l.name : 'Tuntematon merkki', '#ffd27a', l); }
function goalSite(s) { setGoal(s.x, s.h + 30, s.z, B.isBase(state.eco.sites[s.id]) ? s.baseName : s.siteName, kcol(s.kind), null); }
function planGoal() {
  planStale = false; CAND.length = 0; planLm = planHome = null; const o = GOAL.obj = Z.goal(state.eco, ctx()), e = state.eco; goalLine(o); chapterCheck(o.ch); storyAt = null;
  selSite = state.site && B.known(e, state.site) ? siteById(state.site) : null;
  const known = siteList.filter(s => e.sites[s.id]), free = known.filter(s => !e.sites[s.id].mine), mined = new Set(known.filter(s => e.sites[s.id].mine).map(s => s.kind));
  if (o.id === 'mine') { const m = free.filter(s => s.kind === 'metalli'); CAND.push(...(m.length ? m : free)); }
  else if (o.id === 'kinds') { CAND.push(...free.filter(s => !mined.has(s.kind)));
    // Nothing known of the missing kind: point at the biome that has it.
    if (!CAND.length) { const k = B.KINDS.find(k => !mined.has(k)), b = T.BIOME[{metalli: 'canyon', vesi: 'ice', kide: 'crystal', energia: 'geyser'}[k]]; planHome = {x: b[0], y: T.ground(b[0], b[1]) + 300, z: b[1], name: 'Etsi täältä: ' + B.KIND[k].name.toLowerCase(), col: kcol(k)}; } }
  else if (o.id === 'tower') planLm = G.landmark(G.towerId(state.planet));
  else if (o.id === 'lab' || o.id === 'pad' || o.id === 'mast') CAND.push(...known.filter(s => e.sites[s.id].mine));
  else if (o.id === 'lab2' || o.id === 'focus') { const m = known.filter(s => e.sites[s.id].mine), l = m.filter(s => e.sites[s.id].lab); CAND.push(...(o.id === 'lab2' && l.length ? l : m)); }
  else if (o.id === 'shield') CAND.push(...known.filter(s => e.sites[s.id].lab));
  else if (o.id === 'hangar') CAND.push(...known.filter(s => e.sites[s.id].mine));
  else if (o.id === 'part' || o.id === 'swap') CAND.push(...known.filter(s => e.sites[s.id].focus === 'hangar'));
  else if (o.id === 'crew') { storyAt = Z.offer(e, o.who, misEnv()); if (storyAt) planHome = {x: storyAt.x, y: T.ground(storyAt.x, storyAt.z) + 120, z: storyAt.z, name: storyAt.name, col: '#ffd27a'}; }
  lone = !CAND.length && !planHome && !planLm;
}
function goalStep(dt) {
  goalT -= dt; if (goalT > 0) return; goalT = .5; if (planStale) planGoal(); GOAL.on = false;
  if (BF.on || beltGo) { beltGoal(); return; }
  if (meteor && meteor.hit) { setGoal(meteor.x, meteor.y + 20, meteor.z, meteor.label, '#ff9a52', null); return; }
  if (selSite) { goalSite(selSite); return; }
  if (!state.target) {
    let b = null, d = 1e18; for (let i = 0; i < CAND.length; i++) { const s = CAND[i], q = (s.x - S.x) ** 2 + (s.z - S.z) ** 2; if (q < d) { d = q; b = s; } }
    if (b) { goalSite(b); return; } if (planHome) { setGoal(planHome.x, planHome.y, planHome.z, planHome.name, planHome.col, null); return; } if (planLm) { goalLandmark(planLm); return; }
  }
  const l = G.nextTarget(state, S.x, S.z); if (l && (state.target || !lone)) goalLandmark(l);
}
// ---------- The asteroid belt (rules in belt.mjs, drawing in beltview.mjs) ----------
let BF = null, beltGo = false, spaceT = 45, lootT = 0, wreckIx = -1; const LOOTED = [0, 0, 0, 0, 0], HAUL = [0, 0, 0, 0], PUSH = [0, 0, 0], ORE = ['Metallikivi', 'Jääkivi', 'Kidekivi', 'Energiakivi'];
const half = () => big ? 13 : 8, turrets = () => state.eco.up.turret;
function beltGoal() {
  if (!BF.on) { setGoal(V.AT.x, V.AT.y, V.AT.z, 'Asteroidivyö', '#ffb45a', null); GOAL.flat = true; return; }
  if (BF.raid) return; let k = -1, w = -1, b = 1e18; const x = S.x - V.AT.x, y = S.y - V.AT.y, z = S.z - V.AT.z;
  for (let i = 0; i < BF.wrecks.length; i++) { const q = BF.wrecks[i]; if (q.done) continue; const d = (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2; if (d < b) { b = d; w = i; } }
  if (turrets()) { b = Math.min(b, 3000 * 3000); for (let i = 0; i < V.ORES; i++) { const q = BF.rocks[i]; if (q.gone) continue; const dx = q.x - x, dy = q.y - y, dz = q.z - z, d = i === BF.aimRock ? 0 : (dx * dx + dy * dy + dz * dz) * (dx * S.f[0] + dy * S.f[1] + dz * S.f[2] < 0 ? 6 : 1); if (d < b) { b = d; k = i; } } }
  if (k >= 0) { const q = BF.rocks[k]; setGoal(V.AT.x + q.x, V.AT.y + q.y, V.AT.z + q.z, ORE[q.ore - 1], kcol(V.KINDS[q.ore - 1]), null); }
  else if (w >= 0) { const q = BF.wrecks[w]; setGoal(V.AT.x + q.x, V.AT.y + q.y, V.AT.z + q.z, 'Vanha hylky', '#c9a4ff', null); } else return;
  GOAL.flat = true;
}
function beltStep(dt) {
  if (S.y < 30000 && !BF.on) return; if (BF.on && V.collide(BF, S, half(), PUSH)) { S.x = PUSH[0]; S.y = PUSH[1]; S.z = PUSH[2]; bump(); }
  V.step(BF, S, turrets(), half(), dt, !!mis || cardOpen); for (let i = 0; i < BF.evN; i++) beltEvent(BF.ev[i]); wreckIx = -1; if (BF.on) for (let i = 0; i < 2; i++) if (!BF.wrecks[i].done && BF.wrecks[i].scan > 0) wreckIx = i;
  if (lootT > 0 && (lootT -= dt) <= 0) for (let i = 0; i < 5; i++) if (LOOTED[i]) { gain(i < 4 ? V.KINDS[i] : 'osa', LOOTED[i]); LOOTED[i] = 0; }
}
function beltEvent(e) {
  const id = e.id;
  if (id === 'fire') A.play('gun', .5, turrets() > 2 ? .85 : 1); else if (id === 'shot') A.play('gun', .22, 1.7);
  else if (id === 'loot') { const k = e.a, n = e.b; if (k < 4) { state.eco.stock[V.KINDS[k]] += n; HAUL[k] += n; } else { state.eco.stock.osa += n; goalDirty(); } LOOTED[k] += n; if (lootT <= 0) A.play('cargo', .6, 1.2); lootT = .5; }
  else if (id === 'boom') { const q = e.b ? BF.drones[e.a] : BF.rocks[e.a]; VW.burst(q.x, q.y, q.z, !e.b); A.play('boom', e.b ? .8 : .65, e.b ? 1.25 : .9); S.shake = Math.max(S.shake, .25); goalT = 0; }
  else if (id === 'hit') { A.play('thud', .9, 1.2); A.play('clang', .35, .8); S.shake = .9; S.flash = .5; if (e.a > 0 && e.a < 3) note('Kilpi heikkenee, käänny!', 1.5); }
  else if (id === 'cargo') { A.play('clang', .5, .7); note('Rahtilaivaan osui!', 1.5); }
  else if (id === 'raid') { A.play('call', .9, .6); note('Vartijoita tulossa! Lennä kaarretta, tykit ampuvat itse.', 3.5); goalT = 0; }
  else if (id === 'won') { A.play('find', .8, 1.1); if (!mis) note('Hyökkäys torjuttu! Kerää saalis.', 3); } else if (id === 'left') { if (!mis) note('Vartijat luovuttivat.', 3); }
  else if (id === 'lost') { let lost = 0; for (let k = 0; k < 4; k++) { const n = Math.min(Math.floor(HAUL[k] * .3), Math.floor(state.eco.stock[V.KINDS[k]])); state.eco.stock[V.KINDS[k]] -= n; HAUL[k] -= n; lost += n; } A.play('servo', .7, .5); if (!mis) note(lost ? 'Kilpi petti. Vartijat veivät osan tämän reissun lastista.' : 'Kilpi petti. Vartijat vetäytyivät.', 4); }
  else if (id === 'enter') { beltGo = false; goalT = 0; hideOffer(); V.wreckState(BF, state.eco.belt, Date.now()); for (let k = 0; k < 4; k++) HAUL[k] = 0; let left = 0; for (let i = 0; i < V.ORES; i++) if (!BF.rocks[i].gone) left++; if (left < 12) V.restock(BF); note(turrets() ? 'Asteroidivyö. Lennä hehkuvien malmikivien luo, tykit ampuvat itse.' : B.advanced(state.eco) ? 'Asteroidivyö. Hylyistä löytyy osia. Tykkitornin saat laboratoriosta.' : 'Asteroidivyö. Hylyistä löytyy osia. Tykkitornit aukeavat ensimmäisen maston jälkeen.', 6); A.play('find', .5, .8); }
  else if (id === 'leave') { goalT = 0; if (offer && offer.space) hideOffer(); persist(); }
  else if (id === 'wreck') { const k = state.planet + ':' + e.a, first = !state.eco.belt[k]; state.eco.belt[k] = Date.now(); const n = first ? 4 : 2, m = V.KINDS[(state.planet + e.a * 2) % 4]; state.eco.stock.osa += n; state.eco.stock[m] += 80; gain('osa', n); gain(m, 80); goalDirty(); chime(); persist(); if (first) showCard('Vanha hylky', V.LOGS[state.planet][e.a], 'Löytö avaruudesta'); else note('Hylystä löytyi vielä ' + n + ' osaa.', 4); }
}
// The story: the goal line, the chapter cards and the flights that lead to each lost member.
let storyAt = null, storyT = 0, lone = false;
function goalLine(o) {
  const g = $('goal'), n = Z.safeCount(state.eco); g.innerHTML = ''; g.append(el('small', '', (o.ch < Z.LAST ? 'Luku ' + o.ch + ' · ' : '') + Z.CHAPTERS[o.ch].name + (o.ch > 1 ? ' · Kuura ' + n + '/' + Z.CREW.length : '')), el('span', '', o.text));
}
function chapterCheck(ch) {
  const y = state.eco.story; if (ch <= y.seen || mode !== 'fly') return; const c = Z.CHAPTERS[y.seen = ch]; persist(); if (c.intro) setTimeout(() => { chime(); showCard(c.name, c.intro, 'Luku ' + ch); }, 3600);
}
// Near the place of the next story flight the call comes on its own and stays until answered.
function storyStep(dt) {
  if (storyT > 0) storyT -= dt; if (!storyAt || storyT > 0 || offer || S.y > 9000 || S.landed || S.auto || S.rise || Math.hypot(storyAt.x - S.x, storyAt.z - S.z) > 7000) return;
  putOffer(storyAt); offerShow = 60;
}
function storyWon(m) {
  const c = Z.advance(state.eco, m.story); goalDirty(); if (!c) return; setTimeout(() => { chime(); showCard(c.name + ' on turvassa', c.thanks, 'Kuuran ' + c.job + ' · ' + Z.safeCount(state.eco) + '/' + Z.CREW.length); }, 5200);
}
function homeCheck() { if (!Z.finish(state.eco)) return; persist(); goalDirty(); const e = state.eco; A.play('find', .9, .7); A.play('ignite', .7, .8); S.flash = 1; showCard('Kotona', Z.ENDING + ' Kuuran miehistö 6/6. Tähtiä ' + state.mis.xp + ', tukikohtia ' + Object.keys(e.sites).filter(i => B.isBase(e.sites[i])).length + '. Peli jatkuu: kaikki maailmat ovat yhä auki.', 'Kuura on kotona'); }

// ---------- Missions: view and flow (rules are in missions.mjs) ----------
let mis = null, offerList = [], offer = null, offerT = 75, offerShow = 0, offerIx = 0, misDrawn = '', misHud = 0, resT = 0, beepT = 0, missX = 0, missY = 0, missZ = 0;
const MG = {on: true, x: 0, y: 0, z: 0, name: '', col: ''}, IMP = [0, 0], ZAX = new THREE.Vector3(0, 0, 1);
const freeAt = (x, z) => { if (L.rockTop(x, z) > 0) return false; for (const c of colliders) if (Math.hypot(c.x - x, c.z - z) < 60 + (c.r || 0) + (c.R || 0)) return false; return true; };
const misEnv = () => ({sample: (x, z) => T.sample(x, z, SMP), ground: T.ground, free: freeAt, bases: siteList.filter(s => B.isBase(B.at(state.eco, s.id))).map(s => ({x: s.x, z: s.z})), engine: B.engine(state.eco), spare: (B.perk(state.eco, 'scout', 2) ? 1 : 0) + (B.sampo(state.eco) ? 1 : 0)});
function makeOffers() { offerList = Y.offers(state.mis, misEnv(), S.x, S.z, S.yaw); offerIx = 0; return offerList; }
function reroll() { Y.shuffle(state.mis, Math.random()); offerList = []; }
let lastOffer = '';
// Radio calls are rare: three to five minutes of flying apart. The map lists missions at any time.
const pause = () => 180 + Math.random() * 120;
const offersStale = () => !offerList.length || Math.hypot(offerList[0].x - S.x, offerList[0].z - S.z) > 16000;
function hideOffer() { offer = null; $('offer').hidden = true; }
function showOffer() {
  if (offerIx >= offerList.length) reroll(); if (offersStale()) makeOffers(); if (!offerList.length) { offerT = 20; return; } if (offerList[offerIx].type === lastOffer && offerIx + 1 < offerList.length) offerIx++; const o = offerList[offerIx++]; lastOffer = o.type; offerShow = 16; putOffer(o);
}
const kindOf = o => (o.space ? V.TYPES : Y.TYPES)[o.type];
function putOffer(o) {
  offer = o; $('ofB').hidden = !o.story; $('ofB').textContent = o.story ? o.brief : '';
  $('ofT').textContent = offer.name; $('ofT').style.color = offer.col; $('ofP').textContent = kindOf(offer).what; $('ofM').textContent = Y.modText(offer); $('ofM').hidden = !offer.mod; $('ofI').textContent = offer.space ? 'Vyöllä' : G.distLabel(Math.hypot(offer.x - S.x, offer.z - S.z)); $('offer').hidden = false; A.play('scan', .35, 1.5);
}
function startMission(o) {
  hideOffer(); clearMission(); $('log').hidden = true; mis = o.space ? V.start(BF, o, S, turrets()) : Y.start(o, state.mis, misEnv(), S); missX = S.x; missY = S.y; missZ = S.z; misHud = 0; note(o.mod ? Y.modText(o) : kindOf(o).what, 6); beepT = 0; A.play('find', .5, 1.4);
  if (S.landed) takeoff(); buildMission();
}
function clearMission() { mis = null; for (const k in MV) MV[k].visible = false; $('mis').hidden = true; }
const nextOffer = m => { if (m && m.space) spaceT = 100 + Math.random() * 60; else offerT = pause(); };
function dropMission() { if (!mis) return; if (mis.space) { V.abort(BF); nextOffer(mis); clearMission(); persist(); return; } if (mis.story) storyT = 45; Y.remember(state.mis, mis.type); offerList = []; offerT = pause(); clearMission(); persist(); }
$('ofY').addEventListener('click', () => { if (offer) startMission(offer); }); $('ofN').addEventListener('click', () => { if (offer && offer.story) storyT = 90; else nextOffer(offer); hideOffer(); }); $('misX').addEventListener('click', dropMission);
// Everything a mission shows is built once and reused.
const MV = {}; let gateM, capM, spotM, whaleM, waveM, orbGeo, linkGeo;
{
  const add = k => { const g = MV[k] = new THREE.Group(); g.visible = false; scene.add(g); return g; }, lit = (c, o = 1) => new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide});
  const gg = add('gates'), tor = new THREE.TorusGeometry(Y.R_GATE, 3.2, 8, 40), disc = new THREE.CircleGeometry(Y.R_GATE, 32); gateM = []; for (let i = 0; i < 14; i++) { const g = new THREE.Group(), a = new THREE.Mesh(tor, new THREE.MeshBasicMaterial({color: 0x7ad4ff, transparent: true, fog: false})), b = new THREE.Mesh(disc, lit(0x7ad4ff, .12)); g.add(a, b); gg.add(g); gateM.push({g, a, b}); }
  const cg = add('caps'), tail = new THREE.CylinderGeometry(9, 1.5, 260, 8, 1, true); capM = []; for (let i = 0; i < 7; i++) { const g = new THREE.Group(), s = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xffb45a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})), t = new THREE.Mesh(tail, lit(0xff9a40, .32)); s.scale.set(130, 130, 1); t.position.y = 135; g.add(M.capsule(), s, t); cg.add(g); capM.push(g); }
  const sg = add('spots'); spotM = []; for (let i = 0; i < 6; i++) { const g = new THREE.Group(), m = lit(0xb7f07a, .75); m.depthTest = false; for (const [a, b] of [[36, 41], [96, 100], [215, 220]]) { const q = new THREE.Mesh(new THREE.RingGeometry(a, b, 48), m); q.rotation.x = -Math.PI / 2; g.add(q); } const c = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 700, 8, 1, true), lit(0xb7f07a, .35)); c.position.y = 350; g.add(c); sg.add(g); spotM.push({g, m, c}); }
  const re = add('reticle'), rm = lit(0xffffff, .95); rm.depthTest = false; for (const [a, b] of [[17, 22], [0, 4]]) { const q = new THREE.Mesh(new THREE.RingGeometry(a, b, 32), rm); q.rotation.x = -Math.PI / 2; re.add(q); }
  add('crate').add(M.crate()); whaleM = M.whale(U, glowT, Y.TAGS); add('whale').add(whaleM.g);
  waveM = new THREE.ShaderMaterial({uniforms: {uA: {value: 1}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec3 vN,vV;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'precision mediump float;varying vec3 vN,vV;uniform float uA;void main(){float r=pow(1.-abs(dot(vN,vV)),2.5);gl_FragColor=vec4(vec3(.45,.85,1.)*(r*1.4+.08)*uA,1.);}'});
  add('wave').add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), waveM));
  const rg = add('rescue'), beam = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1200, 8, 1, true), lit(0xff6a5a, .4)), fl = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xff5a40, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); beam.position.y = 600; fl.position.y = 14; fl.scale.set(60, 60, 1); rg.add(M.pod(), beam, fl);
  const ca = add('cargo'), cm = M.crate(), cb = new THREE.Mesh(beam.geometry, lit(0xe8b0ff, .4)); cm.scale.setScalar(1.5); cm.position.y = 3; cb.position.y = 600; ca.add(cm, cb);
  const go = add('goal'), gb = new THREE.Mesh(beam.geometry, lit(0xe8b0ff, .4)), gr = new THREE.Mesh(new THREE.RingGeometry(30, 34, 48), lit(0xe8b0ff, .8)); gb.position.y = 600; gr.rotation.x = -Math.PI / 2; gr.position.y = 1.5; gr.material.depthTest = false; go.add(gb, gr);
  // Lights of a trail: one set of points, drawn as a small core and a wide halo.
  const og = add('orbs'); orbGeo = new THREE.BufferGeometry(); orbGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Y.ORBS * 3), 3)); for (const [size, color] of [[44, 0xff9a30], [19, 0xffd452]]) { const q = new THREE.Points(orbGeo, new THREE.PointsMaterial({map: glowT, size, color, transparent: true, blending: size > 20 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, fog: false})); q.frustumCulled = false; og.add(q); }
  const pg = add('probe'), ps = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0x5affc0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); ps.scale.set(46, 46, 1); pg.add(M.probe(), ps);
  linkGeo = new THREE.BufferGeometry(); linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); const ln = new THREE.Line(linkGeo, new THREE.LineBasicMaterial({color: 0x7affd0, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); ln.frustumCulled = false; add('link').add(ln);
}
let rivalM = null;
function makeRival() { if (rivalM) return; rivalM = M.ship(envMap, U); rivalM.userData.paint(Y.PAINTS[3]); const g = MV.rival = new THREE.Group(), s = new THREE.Sprite(new THREE.SpriteMaterial({map: glowT, color: 0xff6aa8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})); s.scale.set(40, 40, 1); s.position.z = 7; rivalM.scale.setScalar(1.5); g.rotation.order = 'YXZ'; g.add(rivalM, s); scene.add(g); }
function putAt(o, x, y, z) { const c = T.curve(x - camP.x, z - camP.z, y, CUR); o.position.set(c[0], c[1], c[2]); }
function buildMission() {
  if (mis.rival) makeRival(); if (MV.rival) MV.rival.visible = !!mis.rival;
  MV.gates.visible = !!mis.gates; MV.caps.visible = mis.type === 'catch'; MV.spots.visible = !!mis.spots; MV.reticle.visible = mis.type === 'drop'; MV.whale.visible = mis.type === 'whale'; MV.rescue.visible = mis.type === 'rescue'; MV.cargo.visible = mis.type === 'courier'; MV.orbs.visible = mis.type === 'trail'; MV.probe.visible = mis.type === 'chase';
  if (mis.spots) for (const v of spotM) { const c = new THREE.Color(mis.col); v.m.color.copy(c); v.c.material.color.copy(c); v.g.children[0].visible = v.g.children[1].visible = mis.type === 'drop'; }
  if (mis.gates) for (let i = 0; i < gateM.length; i++) { const v = gateM[i], q = mis.gates[i]; v.g.visible = !!q; if (q) v.g.quaternion.setFromUnitVectors(ZAX, v3.set(q.nx, q.ny, q.nz)); }
  if (mis.caps) for (let i = 0; i < capM.length; i++) capM[i].visible = i < mis.total;
}
function misStep(dt) {
  if (resT > 0) { resT -= dt; if (resT <= 0) $('result').hidden = true; }
  if (!mis && BF.on) { if (offer) { offerShow -= dt; if (offerShow <= 0) { nextOffer(offer); hideOffer(); } } else if (!BF.raid && (spaceT -= dt) <= 0) { offerShow = 16; putOffer(V.offer(BF, turrets(), Math.random())); } return; }
  if (mis && mis.space) { const e = V.mission(BF, mis, S, dt); if (e === 'mark') { A.play('cargo', .8, .9 + mis.n * .1); note('Mittaus ' + mis.n + '/' + mis.total, 1.5); } else if (e) endMission(); return; }
  if (!mis) { if (S.y > 12000 || S.landed || S.auto || S.rise) return; if (offer) { offerShow -= dt; if (offerShow <= 0) { if (offer.story) storyT = 60; else offerT = pause(); hideOffer(); } } else { storyStep(dt); if (offer) return; offerT -= dt; if (offerT <= 0) showOffer(); } return; }
  // Gates that turn out to stand inside a rock tower move above it.
  if (mis.gates) for (let i = mis.n; i < mis.total && i < mis.n + 4; i++) { const q = mis.gates[i]; if (!q.checked && Math.hypot(q.x - S.x, q.z - S.z) < 1800) { q.checked = true; const h = L.rockTop(q.x, q.z); if (h) { q.y = Math.max(q.y, T.ground(q.x, q.z) + h + 50); if (i === mis.n) mis.ty = q.y; } } }
  if (mis.wx && !S.landed && !S.auto && !S.rise) { const k = Y.gust(mis) * dt * (B.perk(state.eco, 'scout', 2) ? .33 : 1); S.x += mis.wx * k; S.z += mis.wz * k; }
  if (mis.type === 'search' && mis.phase) { beepT -= dt; if (beepT <= 0) { beepT = 1.7 - mis.score * 1.5; A.play('scan', .25 + mis.score * .3, 1.2 + mis.score * 1.4); } }
  // Thrown by a shock wave: the push fades within a second. The whale itself is solid.
  if (S.kx || S.kz) { S.x += S.kx * dt; S.y += S.ky * dt; S.z += S.kz * dt; const k = Math.exp(-dt * 2.6); S.kx *= k; S.ky *= k; S.kz *= k; if (Math.abs(S.kx) + Math.abs(S.kz) < 4) S.kx = S.ky = S.kz = 0; }
  if (mis.whale) { const w = mis.whale, dx = S.x - w.x, dy = S.y - w.y, dz = S.z - w.z, a = -Math.sin(w.h), b = -Math.cos(w.h), al = dx * a + dz * b, sx = dx - a * al, sz = dz - b * al, q = Math.hypot(sx / 33, dy / 27, sz / 33), lim = Math.sqrt(Math.max(0, 1 - (al / 100) ** 2)); if (q < lim) { const k = lim / Math.max(q, .05); S.x = w.x + a * al + sx * k; S.y = w.y + dy * k; S.z = w.z + b * al + sz * k; } }
  const ev = Y.step(mis, S, missX, missY, missZ, T.ground, dt); missX = S.x; missY = S.y; missZ = S.z; if (ev) misEvent(ev);
}
const TURN = {3: 'Täysosuma!', 2: 'Hyvä osuma', 1: 'Reunalla'};
function misEvent(ev) {
  if (ev === 'gate') { S.speed += 45; A.play('cargo', .8, .8 + mis.n * .07); } else if (ev === 'miss') { A.play('servo', .6, .6); note('Ohi! +4 s', 1.5); }
  else if (ev === 'caught') { A.play('cargo', .9, 1 + mis.ok * .1); note('Kapseli napattu ' + mis.ok + '/' + mis.total, 2); } else if (ev === 'lost') { A.play('thud', .4, .7, .4); note('Kapseli osui maahan', 2); }
  else if (ev === 'hit' || ev === 'off') { A.play('thud', .5); if (ev === 'hit') A.play('cargo', .8, 1.1); note((TURN[mis.spots[mis.n - 1].pts] || 'Ohi') + ' · ' + G.distLabel(mis.score), 2.5); }
  else if (ev === 'tag') { A.play('clang', .8, 1.3); A.play('cargo', .8, .9 + mis.n * .15); A.play('call', .9, 1.5); note('Lähetin kiinni ' + mis.n + '/' + mis.total + '. Valas ryntää!', 2); }
  else if (ev === 'charge') { A.play('call', 1, .7); note('Paineaalto tulossa, väistä kauemmas!', 1.6); }
  else if (ev === 'burst') { A.play('boom', .8, .8); S.shake = Math.max(S.shake, .3); }
  else if (ev === 'shock') { const w = mis.whale, d = Math.hypot(S.x - w.x, S.y - w.y, S.z - w.z) || 1; S.speed *= .45; S.shake = 1.4; S.kx = (S.x - w.x) / d * 260; S.ky = Math.abs(S.y - w.y) / d * 200 + 60; S.kz = (S.z - w.z) / d * 260; S.bank += 2.2 * (S.right < 0 ? -1 : 1); A.play('thud', 1, .8); note('Paineaalto osui!', 1.5); }
  else if (ev === 'board') { A.play('servo', .6, 1.2); const c = mis.type === 'courier'; note(c ? 'Lasti kyydissä. Lennä varovasti perille.' : mis.story ? Z.member(mis.story).name + ' on kyydissä! Lennä tukikohtaan.' : 'Lentäjä kyydissä! Vie hänet tukikohtaan.', 4); MV.rescue.visible = MV.cargo.visible = false; MV.goal.visible = c; }
  else if (ev === 'orb') { S.speed += 5; A.play('cargo', .45, .8 + (mis.ok % 12) * .07); }
  else if (ev === 'mark') { A.play('cargo', .8, .9 + mis.n * .1); note('Merkki ' + mis.n + '/' + mis.total, 1.5); }
  else if (ev === 'photo') { A.play('clang', .5, 1.9); A.play('servo', .4, 1.6); S.flash = 1; note('Kuva ' + mis.ok + '/' + mis.total, 1.5); }
  else if (ev === 'seen') { A.play('call', .7, 1.8); note('Tutka huomaa sinut, matalammaksi!', 2); }
  else if (ev === 'signal') { A.play('scan', .8, 1.4); note('Signaali kuuluu. Seuraa sen voimakkuutta.', 4); }
  else endMission();
}
function endMission() {
  const m = mis, q = Y.reward(state.mis, m, B.KINDS, B.missionPay(state.eco)); clearMission(); offerList = []; nextOffer(m); storyT = m.stars ? 14 : 5; const lines = [];
  if (m.stars) { state.eco.stock[q.kind] += q.n; gain(q.kind, q.n); A.play('find', .9, m.stars > 2 ? 1.1 : 1); state.eco.stock.osa += q.parts; setTimeout(() => gain('osa', q.parts), 500); goalDirty(); if (m.story) storyWon(m); } else A.play('servo', .7, .5);
  if (m.type === 'race') lines.push(m.score >= 0 ? 'Voitit ' + m.score.toFixed(1).replace('.', ',') + ' sekunnilla.' : m.stars ? 'Kilpailija ehti ' + (-m.score).toFixed(1).replace('.', ',') + ' s ennen sinua.' : ''); if (m.type === 'trail') lines.push('Valoja ' + m.ok + '/' + m.total + '.'); if (m.type === 'photo') lines.push('Kuvia ' + m.ok + '/' + m.total + (m.stars ? ', aika ' + Y.clock(m.t) : '') + '.'); if (m.type === 'low' && m.stars) lines.push('Tutkan näkyvissä ' + Math.round(m.seen) + ' s.'); if ((m.type === 'chase' || m.type === 'search') && m.stars) lines.push('Aika ' + Y.clock(m.t) + '.'); if (m.dents) lines.push('Kolhuja ' + m.dents + '.'); if (m.stars && m.mod) lines.push(Y.MODS[m.mod].name + ': palkkio ×' + String(m.mul).replace('.', ',') + '.');
  if (m.type === 'gates' && m.stars) { lines.push('Aika ' + Y.clock(m.score) + (m.stars < 3 ? ', kolme tähteä ' + Y.clock(m.gold) : '')); } if (m.type === 'catch') lines.push('Kapseleita ' + m.ok + '/' + m.total); if (m.type === 'drop') lines.push('Pisteet ' + m.ok + '/' + m.total * 3); if (m.type === 'whale' && m.stars) lines.push('Aika ' + Y.clock(m.t) + (m.hits ? ', osumia ' + m.hits : ', ei yhtään osumaa') + '.');
  if (m.space) { if (m.stars && (m.type === 'dig' || m.type === 'wreck')) lines.push('Aika ' + Y.clock(m.t) + '.'); if (m.type === 'escort' && m.stars) lines.push('Rahtilaiva pääsi perille, runko ' + Math.round(m.ship.hp / V.HULL * 100) + ' %.'); if (m.type === 'hunt' && m.stars) lines.push('Kilpeä jäi ' + m.score + '/10.'); }
  if (!m.stars) lines.push(m.type === 'escort' ? 'Rahtilaiva joutui kääntymään takaisin.' : m.cap < 1 ? 'Kuorma hajosi.' : m.type === 'race' ? 'Kilpailija ehti liian kauas.' : m.type === 'low' && m.alarm >= 1 ? 'Tutka huomasi sinut.' : m.type === 'gates' ? 'Liikaa ohi menneitä portteja tai aika loppui.' : m.story ? 'Tällä kertaa ei onnistunut. Voit yrittää heti uudelleen.' : 'Tällä kertaa ei onnistunut. Uusi tehtävä tulee pian.'); if (q.crew) lines.push(q.crew + ' liittyi miehistöön: kaivokset tuottavat 5 % enemmän.'); if (q.rankUp) lines.push('Uusi arvo: ' + Y.RANKS[Y.rank(state.mis)].name + '. Uusi maalaus löytyy Tehtävät-välilehdeltä.');
  $('rsS').textContent = Y.starText(m.stars); $('rsT').textContent = m.name; $('rsP').textContent = lines.join(' '); $('result').hidden = false; resT = q.rankUp || q.crew ? 8 : 5; persist();
}
// Landing help for a rescue: the wreck, then the plate of the nearest base.
function misLand() { const g = mis.phase ? mis.base : mis.site; if (mis.phase) { const s = siteList.find(q => q.x === g.x && q.z === g.z); if (s) { S.near = s; autoland(); return; } } const p = Y.findLand({sample: (x, z) => T.sample(x, z, SMP), free: (x, z) => Math.hypot(x - g.x, z - g.z) > 42 && freeAt(x, z)}, g.x, g.z, 75) || g; autoTo(p.x, p.z, 2.1, null, false); }
function misDraw() {
  if (!mis) return; const t = S.t, pulse = .6 + .4 * Math.sin(t * 6);
  if (mis.gates) for (let i = 0; i < mis.total; i++) { const q = mis.gates[i], v = gateM[i], cur = i === mis.n; v.g.visible = i >= mis.n && i < mis.n + 5; if (!v.g.visible) continue; putAt(v.g, q.x, q.y, q.z); v.a.material.color.setHex(cur ? 0xffd27a : 0x7ad4ff); v.b.material.color.setHex(cur ? 0xffd27a : 0x7ad4ff); v.a.material.opacity = cur ? 1 : .6 - (i - mis.n) * .1; v.b.material.opacity = cur ? .10 + .12 * pulse : .05; }
  if (mis.caps) for (let i = 0; i < mis.total; i++) { const c = mis.caps[i]; capM[i].visible = !c.state; if (!c.state) { putAt(capM[i], c.x, c.y, c.z); capM[i].rotation.set(0, t * .8 + i, Math.sin(t * .9 + i) * .12); } }
  if (mis.spots) {
    for (let i = 0; i < spotM.length; i++) { const v = spotM[i], q = i < mis.total ? mis.spots[i] : null, any = mis.type === 'photo', cur = any || i === mis.n; v.g.visible = !!q && (any ? !q.state : i >= mis.n); if (v.g.visible) { putAt(v.g, q.x, q.y + 3, q.z); v.m.opacity = cur ? .5 + .3 * pulse : .2; v.c.material.opacity = cur ? .4 : .15; } }
  }
  if (mis.crate) {
    const seen = Y.impact(S, T.ground, IMP); if (seen) putAt(MV.reticle, IMP[0], T.ground(IMP[0], IMP[1]) + 3, IMP[1]); MV.reticle.visible = !!seen && !mis.crate.on && !S.landed; const c = mis.crate; MV.crate.visible = c.on; if (c.on) { putAt(MV.crate, c.x, c.y, c.z); MV.crate.rotation.set(t * 2, t, 0); }
  }
  if (mis.whale) { const w = mis.whale; putAt(MV.whale, w.x, w.y, w.z); MV.whale.rotation.set(0, 0, 0); MV.whale.rotateY(w.h); MV.whale.rotateX(w.pitch); whaleM.tick(w.t, w.v, w.charge, mis.phase ? mis.n : -1); MV.wave.visible = w.wave >= 0; if (w.wave >= 0) { MV.wave.position.copy(MV.whale.position); MV.wave.scale.setScalar(Math.max(1, w.wave)); waveM.uniforms.uA.value = Math.max(0, 1 - w.wave / (Y.R_PULSE + 60)); } }
  if (mis.site) { const c = mis.type === 'courier'; if (!mis.phase) { putAt(c ? MV.cargo : MV.rescue, mis.site.x, mis.site.y, mis.site.z); if (c) MV.cargo.children[1].material.opacity = .4 * Math.min(1, Math.max(0, (Math.hypot(mis.site.x - S.x, mis.site.z - S.z) - 60) / 300)); MV.rescue.children[2].material.opacity = pulse; } else if (c) putAt(MV.goal, mis.base.x, mis.base.y, mis.base.z); }
  if (mis.lost && mis.phase && !mis.hide) { MV.rescue.visible = true; putAt(MV.rescue, mis.lost.x, mis.lost.y, mis.lost.z); }
  if (mis.orbs) { const a = orbGeo.attributes.position; for (let i = 0; i < mis.total; i++) { const q = mis.orbs[i], c = T.curve(q.x - camP.x, q.z - camP.z, q.y, CUR); a.array[i * 3] = c[0]; a.array[i * 3 + 1] = q.state || i > mis.n + 22 ? -1e6 : c[1]; a.array[i * 3 + 2] = c[2]; } a.needsUpdate = true; }
  if (mis.rival) { const r = mis.rival, wait = !mis.n; putAt(MV.rival, r.x - (wait ? 95 * mis.gates[0].nz : 0), r.y + (wait ? Math.sin(t * 1.4) * 3 : 0), r.z + (wait ? 95 * mis.gates[0].nx : 0)); MV.rival.rotation.set(r.pitch, r.h, r.bank); rivalM.userData.step(.016, wait ? .15 : .9, wait ? 0 : .4, -r.bank, r.pitch, wait ? 0 : .8, wait ? 1 : 0, false); }
  if (mis.probe) { const w = mis.probe; putAt(MV.probe, w.x, w.y, w.z); MV.probe.rotation.order = 'YXZ'; MV.probe.rotation.set(w.pitch, w.h, w.bank); MV.probe.children[1].material.opacity = mis.near ? pulse : .35; MV.link.visible = !!mis.near; if (mis.near) { const a = linkGeo.attributes.position; a.array[0] = MV.probe.position.x; a.array[1] = MV.probe.position.y; a.array[2] = MV.probe.position.z; a.array[3] = ship.position.x; a.array[4] = ship.position.y; a.array[5] = ship.position.z; a.needsUpdate = true; } }
}
const shieldText = () => 'kilpi ' + '▮'.repeat(Math.max(0, BF.shield)) + '▯'.repeat(V.SHIELD - Math.max(0, BF.shield));
function misBar(dt) {
  const show = !!mis || BF.raid > 0; if ($('mis').hidden === show) $('mis').hidden = !show; if (!show) return; if ($('misX').hidden === !!mis) $('misX').hidden = !mis;
  if (!mis) { misHud -= dt; if (misHud > 0) return; misHud = .2; txt($('misT'), 'Vartijoita ' + BF.alive + ' · ' + shieldText()); txt($('misP'), Y.clock(V.RAID_TIME - BF.raid)); return; }
  MG.x = mis.tx; MG.y = mis.ty; MG.z = mis.tz; MG.name = mis.label; MG.col = mis.col; misHud -= dt; if (misHud > 0) return; misHud = .2;
  let a = mis.label, b = Y.clock(Y.timeLeft(mis));
  if (mis.space) { if (BF.raid && mis.type !== 'escort') a = 'Vartijoita ' + BF.alive + ' · ' + shieldText(); }
  else if (mis.rival) { const g = mis.gates[Math.min(mis.n, mis.total - 1)], s = (g.d - Math.hypot(g.x - S.x, g.y - S.y, g.z - S.z) - mis.rival.s) / mis.rival.pace; b = !mis.n ? 'Lennä portista' : s >= 0 ? 'edellä ' + s.toFixed(1).replace('.', ',') + ' s' : 'jäljessä ' + (-s).toFixed(1).replace('.', ',') + ' s'; }
  else if (mis.type === 'trail') { a = 'Valoja ' + mis.ok + '/' + mis.total; if (!mis.n) b = 'Lennä nauhaan'; }
  else if (mis.type === 'chase' && mis.phase) { a = 'Yhteys ' + Math.round(mis.score * 100) + ' %' + (mis.near ? '' : ', lähemmäs!'); }
  else if (mis.type === 'search' && mis.phase) a = 'Signaali ' + Math.round(mis.score * 100) + ' %';
  else if (mis.type === 'low' && mis.phase) a += ' · tutka ' + Math.round(mis.alarm * 100) + ' %';
  else if (mis.type === 'photo' && !mis.phase) b = 'Aika alkaa 1. kuvasta';
  else if (mis.dents && mis.site) a += ' · kolhuja ' + mis.dents;
  else if (mis.type === 'gates') b = mis.n ? Y.clock(mis.t + mis.pen) + ' / ★★★ ' + Y.clock(mis.gold) : 'Lennä portista'; else if (mis.type === 'catch') { a = 'Napattu ' + mis.ok + '/' + mis.total; b = 'jäljellä ' + (mis.total - mis.n); } else if (mis.type === 'whale') { if (!mis.phase) b = G.distLabel(Math.hypot(mis.whale.x - S.x, mis.whale.z - S.z)); if (mis.whale.charge > 0) a = 'VÄISTÄ!'; }
  txt($('misT'), a); txt($('misP'), b);
}
const applyPaint = applyShip;
function renderMissions() {
  const p = state.mis, r0 = Y.rank(p), nx = Y.RANKS[r0 + 1], box = $('misList'); $('rankT').textContent = Y.RANKS[r0].name + ' · ' + p.xp + ' ★'; $('rankP').textContent = (nx ? 'Seuraava arvo ' + nx.name + ': ' + (nx.at - p.xp) + ' ★ puuttuu.' : 'Ylin arvo saavutettu.') + (p.crew ? ' Miehistö ' + p.crew + ' (kaivokset +' + Math.round((Y.boost(p) - 1) * 100) + ' %): ' + Array.from({length: p.crew}, (_, i) => Y.crewName(i).split(',')[0]).join(', ') + '.' : ' Pelasta lentäjiä, niin saat miehistön, joka tehostaa kaivoksia.');
  box.innerHTML = '';
  if (BF.on) for (const t of turrets() ? V.ORDER : ['wreck']) { const D = V.TYPES[t], e = el('div', 'site'), i = el('i'), d = el('div'), b = el('button', 'main', 'Aloita'); i.style.background = D.col; d.append(el('b', '', D.name), el('p', 'say', D.say), el('p', '', D.what + (p.best[t] ? ' · paras ' + Y.starText(p.best[t]) : ''))); b.type = 'button'; b.disabled = !!mis; b.onclick = () => startMission(V.offer(BF, turrets(), 0, t)); e.append(i, d, b); box.append(e); }
  else if (S.y > 12000) box.append(el('p', 'small', 'Lennä alle 12 kilometriin, niin tehtävät tulevat näkyviin.'));
  else { if (offersStale()) makeOffers(); const st = Z.seek(state.eco, state.planet), so = st && Z.offer(state.eco, st.id, misEnv()); for (const o of so ? [so, ...offerList] : offerList) { const e = el('div', 'site' + (o.story ? ' sel' : '')), i = el('i'), d = el('div'), b = el('button', 'main', 'Aloita'); if (o.story) d.append(el('p', 'kicker', 'Tarina · ' + st.name)); i.style.background = o.col; d.append(el('b', '', o.name), el('p', 'say', o.brief), el('p', '', Y.TYPES[o.type].what)); if (o.mod) d.append(el('p', 'modl', Y.modText(o) + ' Palkkio ×' + String(Y.MODS[o.mod].mul).replace('.', ',') + '.')); d.append(el('p', '', G.distLabel(Math.hypot(o.x - S.x, o.z - S.z)) + (p.best[o.type] ? ' · paras ' + Y.starText(p.best[o.type]) : ''))); b.type = 'button'; b.onclick = () => startMission(o); e.append(i, d, b); box.append(e); } if (!offerList.length) box.append(el('p', 'small', 'Tässä ei ole tehtäviä. Lennä mantereen ylle.')); const b = el('button', '', 'Arvo uudet tehtävät'); b.type = 'button'; b.onclick = () => { reroll(); hideOffer(); renderMissions(); }; box.append(b); }
  const pb = $('paints'); pb.innerHTML = ''; Y.PAINTS.forEach((q, i) => { const ok = i <= r0, b = el('button', p.paint === i ? 'on' : '', ok ? q.name : q.name + ' (' + Y.RANKS[i].name + ')'); b.type = 'button'; b.disabled = !ok; b.onclick = () => { p.paint = i; applyPaint(); persist(); renderMissions(); }; pb.append(b); });
}

const cap0 = n => n >= 10000 ? Math.floor(n / 1000) + 'k' : String(Math.floor(n)), txt = (e, v) => { if (e.textContent !== v) e.textContent = v; };
const chips = {}; for (const k of [...B.KINDS, 'osa']) { const d = document.createElement('div'); d.innerHTML = '<i></i><b>0</b><small></small>'; d.querySelector('i').style.background = kcol(k); d.querySelector('small').textContent = B.KIND[k].name; $('res').append(d); chips[k] = d.querySelector('b'); }
let act1 = '', act2 = '';
function actionsHud() {
  for (const k in chips) txt(chips[k], cap0(state.eco.stock[k]));
  const hideGoal = !!(mis || offer || BF.raid); if ($('goal').hidden !== hideGoal) $('goal').hidden = hideGoal;
  let a = '', b = ''; const n = S.near;
  if (S.auto) a = 'stop'; else if (mis && mis.site && !S.landed && Math.hypot(mis.tx - S.x, mis.tz - S.z) < 6000) a = 'mis'; else if (mis && mis.type === 'drop' && !S.landed) a = mis.crate.on ? '' : 'drop'; else if (S.rise || mis && !S.landed) a = ''; else if (S.landed) { b = 'up'; if (n && S.nearD < 260) a = 'build'; } else if (n && S.nearD < 6000 && S.y - n.h < 4500) a = 'land'; else if (INFO.agl < 1000 && S.speed < 500) a = 'here'; else if (S.y > 30000 && !BF.on && !beltGo && !mis) a = 'belt';
  const la = a === 'land' ? n.landLabel : a === 'here' ? 'Laskeudu tähän' : a === 'mis' ? (mis.type === 'courier' ? (mis.phase ? 'Laskeudu perille' : 'Laskeudu lastille') : mis.phase ? 'Laskeudu tukikohtaan' : 'Laskeudu hätäpaikalle') : a === 'drop' ? 'PUDOTA' : a === 'belt' ? 'Asteroidivyölle' : a;
  if (la !== act1) { act1 = la; const e = $('act'); e.hidden = !a; e.dataset.a = a; e.textContent = a === 'stop' ? 'Keskeytä lasku' : a === 'build' ? 'Rakenna' : la; e.classList.toggle('main', a === 'build' || a === 'land' || a === 'mis' || a === 'drop'); }
  if (b !== act2) { act2 = b; $('act2').hidden = !b; }
  txt($('scan'), S.scanCd > 0 ? String(Math.ceil(S.scanCd)) : 'SKANNAA'); $('scan').classList.toggle('cd', S.scanCd > 0);
}
$('act').addEventListener('click', e => { const a = e.currentTarget.dataset.a; if (a === 'land') autoland(); else if (a === 'here') landHere(); else if (a === 'mis') misLand(); else if (a === 'drop') { if (Y.release(mis, S)) A.play('servo', .7, 1.4); } else if (a === 'belt') { beltGo = true; goalT = 0; note('Merkki näyttää suunnan asteroidivyölle.', 3); } else if (a === 'stop') dropAuto(); else if (a === 'build') openBase(); });
$('act2').addEventListener('click', takeoff);
function dropAuto() { if (!S.auto) return; S.auto = null; S.thr = Math.max(.3, S.thr); S.speed = Math.max(60, S.speed); }

// Building panel
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const costRow = cost => { const d = el('div', 'cost'); for (const k in cost) { const c = el('span', state.eco.stock[k] >= cost[k] ? '' : 'no'); const i = el('i'); i.style.background = kcol(k); c.append(i, B.KIND[k].name + ' ' + cost[k]); d.append(c); } return d; };
let panelSite = null; const panelOpen = () => !$('base').hidden;
function openBase() { panelSite = S.near; if (!panelSite) return; $('base').hidden = false; renderBase(); }
function closeBase() { $('base').hidden = true; panelSite = null; }
$('basex').addEventListener('click', closeBase);
let baseTab = 'mods', giveKind = 'metalli';
const card = (name, what, cls = '') => { const r = el('div', 'mod' + cls), h = el('div', 'mh'); h.append(el('b', '', name), el('p', '', what)); r.append(h); return r; };
// A buy button, or the reason why it is not one.
const buy = (r, cost, why, label, run) => { if (cost) r.append(costRow(cost)); const b = el('button', why ? '' : 'main', why || label); b.type = 'button'; b.disabled = !!why; b.onclick = run; r.append(b); return r; };
const bought = () => { A.play('clang', .5, 1.3); A.play('servo', .5); persist(); goalDirty(); renderBase(); };
function renderBase() {
  const s = panelSite, e = state.eco, q = B.at(e, s.id), base = B.isBase(q), box = $('mods'), adv = B.advanced(e); $('baseT').textContent = base ? B.baseName(s) : B.siteName(s); box.innerHTML = '';
  $('baseP').textContent = q.mine ? (q.focus ? B.FOCUS[q.focus].name + '. ' : '') + 'Tuotanto ' + Math.round(B.rate(e, q)) + '/min' + (linked.has(s.id) ? ', lennokit vievät varastoon' : ' · siilossa ' + Math.floor(q.s) + '/' + B.MINE[q.mine].cap) : 'Koskematon esiintymä. Kaivos perustaa tukikohdan.';
  const tabs = [['mods', 'Rakennukset', true], ['focus', 'Erikoistuminen', q.mine > 0 && adv], ['sampo', 'Sampo', q.focus === 'hangar'], ['ship', 'Alus', q.lab > 0]].filter(t => t[2]); if (!tabs.some(t => t[0] === baseTab)) baseTab = 'mods';
  if (tabs.length > 1) { const d = el('div', 'tabs'); for (const [id, name] of tabs) { const b = el('button', id === baseTab ? 'on' : '', name); b.type = 'button'; b.onclick = () => { baseTab = id; $('base').scrollTop = 0; renderBase(); }; d.append(b); } box.append(d); }
  if (baseTab === 'mods') for (const m in B.MODULES) {
    const D = B.MODULES[m], lvl = q[m], cost = B.nextCost(e, s.id, m), why = B.blocked(e, s.id, m, ctx()), later = B.capped(e, s.id, m); if (m !== 'mine' && !q.mine) continue;
    const r = card(D.name + (lvl && D.cost.length > 1 ? ' ' + lvl : ''), lvl && cost && !later ? 'Seuraava taso: ' + (m === 'mine' ? B.MINE[lvl + 1].rate + '/min, siilo ' + B.MINE[lvl + 1].cap : D.next[lvl]) : D.what, lvl ? ' has' : '');
    if (cost && !later && why !== 'Masto on jo rakennettu') buy(r, cost, why, lvl ? 'Paranna' : 'Rakenna', () => doBuild(s, m)); else r.append(el('small', 'ok', lvl ? 'Valmis' + (later && cost ? '. ' + why : '') : why)); box.append(r);
  }
  if (baseTab === 'focus') {
    box.append(el('p', 'small', 'Jokaisella tukikohdalla on yksi erikoistuminen. Sen voi vaihtaa maksamalla uudelleen.'));
    if (q.focus === 'market') { const r = card('Vaihda raaka-aineita', '100 annettua antaa 60 toista. Anna:'), a = el('div', 'pick'), b = el('div', 'pick'); for (const k of B.KINDS) { const x = el('button', k === giveKind ? 'on' : '', B.KIND[k].name + ' ' + cap0(e.stock[k])); x.type = 'button'; x.onclick = () => { giveKind = k; renderBase(); }; a.append(x); if (k !== giveKind) { const y = el('button', '', '+60 ' + B.KIND[k].name.toLowerCase()); y.type = 'button'; y.disabled = e.stock[giveKind] < 100; y.onclick = () => { if (B.trade(e, giveKind, k)) { A.play('cargo', .7); persist(); renderBase(); } }; b.append(y); } } r.append(a, el('p', '', 'Ota:'), b); box.append(r); }
    for (const f in B.FOCUS) { const on = q.focus === f, r = card(B.FOCUS[f].name, B.FOCUS[f].what, on ? ' has' : ''); if (on) r.append(el('small', 'ok', 'Valittu')); else buy(r, B.FOCUS_COST, B.blockedFocus(e, s.id, f), q.focus ? 'Vaihda tähän' : 'Valitse', () => { if (B.setFocus(e, s.id, f)) { buildSite(s, 'focus'); siteColliders(); bought(); note(B.FOCUS[f].name + ' valmistuu.', 3); closeBase(); } }); box.append(r); }
  }
  if (baseTab === 'sampo') {
    const n = B.SHIP_PARTS.filter(k => e.story.parts[k]).length; box.append(el('p', 'small', n < 5 ? 'Alus, jolla Kuuran miehistö tuodaan kotiin. Valmiina ' + n + '/5. Osia saat jokaisesta onnistuneesta tehtävästä ja asteroidivyön hylyistä.' : 'Sampo on valmis. Valitse, kummalla aluksella lennät.'));
    if (n === 5) for (const id in Z.SHIPS) { const on = (id === 'sampo') === B.sampo(e), r = card(Z.SHIPS[id].name, Z.SHIPS[id].what, on ? ' has' : ''); if (on) r.append(el('small', 'ok', 'Lennät tällä')); else buy(r, null, '', 'Vaihda tähän', () => swapShip(id)); box.append(r); }
    for (const k of B.SHIP_PARTS) { const on = e.story.parts[k], r = card(Z.PARTS[k].name, Z.PARTS[k].what, on ? ' has' : ''); if (on) r.append(el('small', 'ok', 'Valmis')); else buy(r, Z.PARTS[k].cost, Z.blockedPart(e, k), 'Rakenna', () => { if (!Z.buildPart(e, k)) return; rebuildSlip(); bought(); note('Sampo: ' + Z.PARTS[k].name.toLowerCase() + ' valmistuu.', 4); closeBase(); }); if (n < 5) box.append(r); }
  }
  if (baseTab === 'ship') {
    for (const k in B.UPGRADES) { const D = B.UPGRADES[k], n = e.up[k], c = B.upCost(e, k), why = B.blockedUp(e, k), later = B.laterUp(e, k) || (k !== 'turret' && n >= 3 && !adv ? B.STAGE_TEXT[0] : ''), r = card(D.name + ' ' + (k === 'shield' || !n && k === 'turret' ? '' : n), D.what + ': ' + D.unit(D.val[n]) + (c && !later ? ' → ' + D.unit(D.val[n + 1]) : ''), n ? ' has' : ''); if (c && !later) buy(r, c, why, 'Paranna', () => { if (B.upgrade(e, k)) { applyTurret(); bought(); } }); else r.append(el('small', 'ok', later || 'Valmis')); box.append(r); }
    box.append(el('h2', '', 'Aluksen haarat'), el('p', 'small', adv ? 'Kaksi ensimmäistä askelta voi hankkia joka haarasta. Mestaruuksia on käytössä yksi kerrallaan.' : 'Haarat avautuvat ensimmäisen signaalimaston jälkeen.'));
    for (const b in B.PERKS) { box.append(el('h3', 'br ' + b, B.BRANCH[b].name + ': ' + B.BRANCH[b].what.toLowerCase())); B.PERKS[b].forEach((P0, i) => { const on = B.perk(e, b, i + 1), r = card((i + 1) + '. ' + P0.name, P0.what, on ? ' has' : ''); if (on) r.append(el('small', 'ok', 'Käytössä')); else if (!adv) r.append(el('small', 'ok', 'Lukittu')); else buy(r, B.perkCost(e, b, i + 1), B.blockedPerk(e, b, i + 1), 'Hanki', () => { if (B.buyPerk(e, b, i + 1)) { applyKit(); bought(); } }); box.append(r); }); }
  }
}
// Parts of the chosen branches on the ship itself.
let kitIx = ''; const kitG = new THREE.Group(); kiuruM.add(kitG);
function applyKit() { const e = state.eco, id = Object.keys(B.PERKS).map(b => e.perks[b] + (e.master === b ? 'm' : '')).join(); if (id === kitIx) return; kitIx = id; while (kitG.children.length) { const c = kitG.children[0]; kitG.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } for (const b in B.PERKS) for (let i = 1; i <= 3; i++) if (B.perk(e, b, i)) kitG.add(M.addon(b, i)); }
function rebuildSlip() { for (const s of siteList) { const q = B.at(state.eco, s.id); if (q && slip(q)) buildSite(s, 'dock'); } }
function swapShip(id) { if (!Z.choose(state.eco, id)) return; applyShip(); rebuildSlip(); bought(); closeBase(); A.play('ignite', .6, id === 'sampo' ? .8 : 1.2); note('Lennät nyt aluksella ' + Z.SHIPS[id].name + '.', 4); }
function doBuild(s, m) {
  if (!B.build(state.eco, s.id, m, ctx())) return; linked = B.links(state.eco, lists); buildSite(s, m); siteColliders(); goalDirty();
  if (state.site === s.id) state = {...state, site: null};
  // The plate now stands under a ship that landed on bare ground.
  if (Math.hypot(S.x - s.x - P.SPOT.plate[0], S.z - s.z - P.SPOT.plate[1]) < 9) S.pad = true;
  for (let i = 0; i < 5; i++) A.play('clang', .55 - i * .05, .8 + ((i * 7) % 5) * .13, i * .55 + .1); A.play('servo', .5, .7); S.shake = .3;
  if (m === 'radar') { const f = revealAt(s.x, s.z, B.RADAR_REACH[B.at(state.eco, s.id).radar]); note('Tutka paljasti ' + f.length + ' uutta esiintymää.', 4); }
  else if (m === 'mast') { const at = state.planet; note('Signaalimasto valmistuu.', 3); if (at) setTimeout(() => { chime(); showCard(at > 1 ? 'Kapteeni kuulee' : 'Vastaus taivaalta', at > 1 ? G.FINALE3 : G.FINALE2, 'Signaalimasto'); }, 3600); }
  else note(B.MODULES[m].name + ' valmistuu.', 3);
  persist(); closeBase();
}
function travel(i) {
  if (!B.reachable(state.eco, i) || i === state.planet) return; $('log').hidden = true; $('jumpT').textContent = T.PLANETS[i].name; $('jump').hidden = false; A.play('scan', 1, .6); A.play('find', .7, .8, .3);
  if (i > 1 && !B.sampo(state.eco)) Z.choose(state.eco, 'sampo');
  setTimeout(() => { state = {...state, planet: i, target: null, site: null}; Object.assign(S, {x: G.START.x, y: 60000, z: G.START.z, yaw: 0, pitch: -.45, bank: 0, speed: 2500, thr: .5, landed: false, rise: 0, auto: null}); F.orient(S, 0, -.45); camOff.set(0, 6, 24); loadPlanet(); persist(); goalDirty(); setTimeout(() => { $('jump').hidden = true; note('Saavuit: ' + T.PLANETS[i].name + '. Laskeudu ja skannaa.', 5); }, 900); }, 900);
}
function catchUp() { const e = state.eco, before = B.KINDS.map(k => e.stock[k]), sec = B.offline(e, Date.now(), linked, Y.boost(state.mis)); e.at = Date.now(); if (panelOpen()) renderBase(); if (sec < 60) return; const got = B.KINDS.map((k, i) => [k, Math.floor(e.stock[k] - before[i])]).filter(g => g[1] > 0); if (got.length) note('Poissa ollessasi lennokit toivat: ' + got.map(([k, n]) => B.KIND[k].name.toLowerCase() + ' ' + n).join(', ') + '.', 7); }

// ---------- Flight ----------
// Scratch objects reused every frame (no allocations in the game loop).
const INFO = {agl: 0, inside: null};
const HIT = [0, 0], CUR = [0, 0, 0, 0, 0, 0], SMP = {}, AX = {sx: 0, sy: 0, boost: false};
const fwd = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
function collide() {
  const k = L.rockHit(S.x, S.y, S.z, HIT); if (k) { S.x = HIT[0]; S.z = HIT[1]; bump(); }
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
function bump() { if (S.bump > 0) return; S.bump = .6; S.speed *= .55; S.shake = .8; A.play('thud', .9, 1.1); A.play('clang', .4, .7); const k = mis ? Y.knock(mis) : ''; if (k === 'fail') endMission(); else note(k ? mis.cap >= 3 ? 'Kolhu! Vakaimet pelastivat kuorman.' : 'Kolhu! Yksi tähti meni.' : 'Kolahdus! Alus kesti.', 2); }

let LM = [];
function fly(dt) {
  keyAxes(dt); if (mis && mis.mod === 'noboost') AX.boost = false; const sx = AX.sx, sy = AX.sy, boost = AX.boost;
  const gH = T.ground(S.x, S.z); let agl = S.y - gH;
  const eng = B.engine(state.eco) * (boost && B.perk(state.eco, 'fast', 2) ? 1.25 : 1) * (boost && big && S.y > 12000 ? 1.8 : 1);
  const up = invert ? sy : -sy, push = Math.hypot(sx, sy); S.up = up; S.right = sx; S.steer = push; S.hover = Math.max(0, S.hover - dt * 1.5);
  if (S.auto) { S.grab = push > .8 ? S.grab + dt : 0; if (S.grab > .4) dropAuto(); }
  if (S.auto) { autoStep(dt); agl = S.y - T.ground(S.x, S.z); }
  else if (S.landed) {
    S.speed = 0; S.heat = 0; S.y += (gH + (S.pad ? 2.75 : 2.1) - S.y) * Math.min(1, dt * 3); S.bank *= .9; F.orient(S, S.yaw - sx * .6 * dt, S.pitch * .9);
    // A thumb still on the controls at touchdown must not send the ship straight up again.
    if (up < .3 && S.thr < .05) S.landT += dt; if (S.landT > .5 && (S.thr > .12 || up > .6)) takeoff(); else if (S.landT <= .5) S.thr = 0;
  } else if (S.rise) {
    S.hover = 1; S.heat = 0; S.bank *= .95; if (push > .15) S.exit = S.yaw; if (F.riseStep(S, S.rise, push > .15 ? sx : Math.max(-1.4, Math.min(1.4, (S.yaw - S.exit) * 2.5)), dt)) { S.rise = 0; S.speed = 70; } agl = S.y - gH; $('warn').hidden = true;
  } else {
    const near = S.y > 60000 ? V.dist(S) : 1e9, vfree = G.maxSpeed(Math.max(S.y, 0), boost, eng), vmax = near < 45000 ? V.limit(near, vfree, eng) * (boost && near < V.EDGE ? 1.3 : 1) : vfree, target = S.thr * vmax;
    if (S.speed < target) S.speed = Math.min(target, S.speed + (60 + vmax * .45) * (B.perk(state.eco, 'fast', 3) ? 2 : 1) * dt);
    else S.speed = Math.max(target, S.speed - (S.speed > vmax ? near < 45000 ? Math.max(200, S.speed * .4) : Math.max(90, S.speed * .05) : Math.max(220, S.speed * .3)) * dt);
    S.heat += (G.heating(S.y, S.speed, S.pitch, boost, eng) - S.heat) * Math.min(1, dt * 3);
    const idle = S.thr === 0 && !boost && agl < 3000; if (!idle) S.sink = 0;
    if (idle && push < .1) F.face(S, S.yaw, .03, 1.3, dt); else F.steer(S, sx, up, dt, (S.y > 30000 ? .75 : 1) * (B.perk(state.eco, 'fast', 1) ? 1.25 : 1) * (big ? .82 : 1));
    if (F.loopStep(S, up, dt)) earn('loop');
    S.bank += (-sx * .75 - S.bank) * Math.min(1, dt * 4);
    // Terrain-ahead assist: lift the nose towards the sky rather than letting a phone player crash.
    const look = Math.min(S.speed * 1.4, 2500) + 30;
    const gA = T.ground(S.x + S.f[0] * look, S.z + S.f[2] * look), clear = S.y + S.f[1] * look - gA;
    const danger = !idle && agl < 1500 && S.speed > 40 && (clear < 25 || (agl < 40 && S.f[1] < -.15));
    if (danger && S.f[1] < .93) { F.turn(S, 0, (S.u[1] >= 0 || up > .3 ? 1.35 : -1.35) * dt); F.axes(S); }
    $('warn').hidden = !danger;
    S.x += S.f[0] * S.speed * dt; S.y += S.f[1] * S.speed * dt; S.z += S.f[2] * S.speed * dt;
    if (S.y > 150000) { S.y = 150000; if (S.pitch > 0) F.orient(S, S.yaw, 0); }
    if (S.x * S.x + S.z * S.z > G.WORLD * G.WORLD) { const k = G.WORLD / Math.hypot(S.x, S.z); S.x *= k; S.z *= k; F.orient(S, Math.atan2(S.x, S.z), Math.max(-1, Math.min(1, S.pitch))); note('Retkialueen reuna. Käännytään takaisin mantereelle.', 3); }
    // Throttle closed: the lift jets take over and set the ship down where it is.
    let down = false; if (idle && S.speed < 160) { S.hover = 1; down = F.sinkStep(S, 2.1, T.ground, dt); }
    const g2 = T.ground(S.x, S.z);
    if (S.y < g2 + (idle ? 2.1 : 3)) { S.y = g2 + (idle ? 2.1 : 3); if (S.speed > 90) { F.orient(S, S.yaw, Math.max(S.pitch, .2)); bump(); } }
    agl = S.y - g2;
    if (down) { S.pad = false; touchdown(); }
    collide();
  }
  S.bump = Math.max(0, S.bump - dt);
  // Feats
  const crossed = (S.lastAlt - T.CLOUD) * (S.y - T.CLOUD) < 0;
  if (crossed && T.cloud(S.x, S.z, S.t) > .3) earn('clouds');
  S.lastAlt = S.y;
  S.low = G.lowFlight(S.low, agl, S.speed, dt); if (S.low > 5) earn('low');
  if (agl < 150 && T.sample(S.x, S.z, SMP).lava > .5) earn('lava');
  if (S.y > 100000 && GOAL.obj && GOAL.obj.id === 'home') homeCheck();
  if (S.y > 100000 && state.feats.includes('land')) earn('orbit');
  if (archInfo) {
    const lx = S.x - archInfo.x, lz = S.z - archInfo.z, side = Math.sign(lz);
    if (S.archSide && side !== S.archSide && S.y > archInfo.y && Math.hypot(lx, S.y - archInfo.y) < 186) earn('arch');
    S.archSide = Math.abs(lx) < 400 && Math.abs(lz) < 300 ? side : 0;
  }
  // Scanning
  let inside = null;
  for (const l of LM) if (!G.isFound(state, l.id) && G.inScanRange(l, S.x, S.y, S.z, T.ground(l.x, l.z))) { inside = l; break; }
  if (inside && S.scanId !== inside.id) { S.scanId = inside.id; S.scan = 0; }
  S.scan = G.scanStep(S.scan, !!inside, dt);
  if (S.scan >= 1 && inside) {
    state = G.discover(state, inside.id); S.scan = 0; S.scanId = null; chime();
    const kd = B.KINDS[LM.indexOf(inside) % 4]; state.eco.stock[kd] += 40; gain(kd, 40); goalDirty(); persist();
    showCard(inside.name, inside.log + (inside.id === G.towerId(state.planet) ? ' Löysit signaalimaston piirustukset.' : ''));
  }
  if (S.scanCd > 0) S.scanCd = Math.max(0, S.scanCd - dt);
  if (pulse.on) { pulse.r += dt * Math.max(1500, pulse.r * 1.6); const k = pulse.r / pulse.max; if (k >= 1) { pulse.on = false; U.uPulse.value.w = 0; } else { U.uPulse.value.z = pulse.r; U.uPulse.value.w = Math.min(1, (1 - k) * 1.6); } }
  B.tick(state.eco, dt * Y.boost(state.mis), linked); basesStep(dt); meteorStep(dt); beltStep(dt); goalStep(dt); misStep(dt);
  INFO.agl = agl; INFO.inside = inside; return INFO;
}

// ---------- Camera and HUD ----------
const proj = new THREE.Vector3();
const camUp = new THREE.Vector3(0, 1, 0), UPW = new THREE.Vector3(0, 1, 0);
function updateCamera(dt) {
  fwd.set(S.f[0], S.f[1], S.f[2]);
  const land = S.landed || S.auto && Math.hypot(S.auto.x - S.x, S.auto.z - S.z) < 160, dist = (land ? 46 : 33) * (big ? (land ? 1.4 : 1.75) : 1) + (land ? 0 : Math.min(S.speed, 3000) * .005);
  // Lag only the offset from the ship, so the camera keeps up at orbital speeds.
  // It rides on the ship's own roof side, so a loop is seen from behind all the way round.
  camUp.lerp(land ? UPW : v4.set(S.u[0], S.u[1], S.u[2]), 1 - Math.exp(-dt * (land ? 2 : 6))); if (camUp.lengthSq() < .05) camUp.set(S.r[0], S.r[1], S.r[2]); cam.up.copy(camUp).normalize();
  v3.copy(fwd).multiplyScalar(-dist).addScaledVector(cam.up, (land ? 15 : 8.5) * (big ? (land ? 1.35 : 2.1) : 1));
  camOff.lerp(v3, 1 - Math.exp(-dt * (land ? 1.6 : 7))); camP.set(S.x, S.y, S.z).add(camOff);
  const gc = T.ground(camP.x, camP.z); if (camP.y < gc + 2) camP.y = gc + 2;
  cam.position.set(0, camP.y, 0);
  v4.set(S.x - camP.x, S.y, S.z - camP.z).addScaledVector(fwd, land ? 24 : 30);
  cam.lookAt(v4);
  if (S.shake > 0) { cam.rotation.z += (Math.random() - .5) * S.shake * .03; cam.rotation.x += (Math.random() - .5) * S.shake * .02; S.shake = Math.max(0, S.shake - dt * 1.5); }
  if (S.heat > .05) { cam.rotation.z += (Math.random() - .5) * S.heat * .012; }
  const fov = 62 + Math.min(14, S.speed / 120) + (AX.boost ? 6 : 0);
  if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
  // Ship in render space
  ship.position.set(S.x - camP.x, S.y, S.z - camP.z);
  ship.quaternion.set(S.q[0], S.q[1], S.q[2], S.q[3]); ship.rotateZ(S.bank);
  const sg = T.ground(S.x, S.z), sa = S.y - sg;
  shadow.visible = sa < 80; if (shadow.visible) { shadow.position.set(S.x - camP.x, sg + .4, S.z - camP.z); const k = (big ? 24 : 14) + sa * .3; shadow.scale.set(k, k * 1.2, 1); shadow.rotation.z = S.yaw; shadow.material.opacity = .55 * (1 - sa / 80); }
  glare.position.copy(cam.position).addScaledVector(SUN, 60000); glare.material.opacity = Math.min(1, Math.max(0, SUN.y * 8 + .6)) * (.25 + .45 * Math.exp(-Math.max(camP.y, 0) / 20000));
  // Near plane follows the altitude so depth precision holds from the ground to orbit.
  const near = Math.min(6, Math.max(.8, (camP.y - gc) * .004));
  if (Math.abs(cam.near - near) / near > .1) { cam.near = near; cam.updateProjectionMatrix(); }
}
function placeProps() {
  for (const p of props) {
    const c = T.curve(p.x - camP.x, p.z - camP.z, p.y, CUR);
    p.g.position.set(c[0], c[1], c[2]);
    const th = c[3]; p.g.visible = th < .5 && Math.abs(p.x - camP.x) < p.far && Math.abs(p.z - camP.z) < p.far;
    if (th > 1e-6) { v3.set(c[5], 0, -c[4]).normalize(); p.g.quaternion.setFromAxisAngle(v3, th); } else p.g.quaternion.identity();
  }
}
function hud(info) {
  const {agl, inside} = info; actionsHud(); misBar(.016);
  txt($('spd'), S.speed < 1000 ? String(Math.round(S.speed)) : (S.speed / 1000).toFixed(1) + 'k');
  txt($('alt'), String(S.y > 9999 ? (S.y / 1000).toFixed(S.y > 99999 ? 0 : 1) : Math.round(Math.max(0, agl)))); txt($('altU'), S.y > 9999 ? 'km kork.' : 'm maasta');
  $('thrFill').style.height = (S.thr * 100) + '%';
  const m = $('mark'), l = inside || (mis ? MG : GOAL.on ? GOAL : null);
  if (!l) { txt($('tgtName'), 'Vapaa lento'); txt($('tgtInfo'), 'Avaa kartta'); m.hidden = true; return; }
  const flat = !inside && (l.flat || l === MG && mis.space), d = flat ? Math.hypot(l.x - S.x, l.y - S.y, l.z - S.z) : Math.hypot(l.x - S.x, l.z - S.z), my = inside ? G.markerY(l, T.ground(l.x, l.z)) : l.y, color = inside ? '#7affd0' : l.col;
  if (l === MG && mis && mis.hide) { txt($('tgtName'), 'Kadonnut lähetin'); txt($('tgtInfo'), 'Suunta tuntematon'); m.hidden = true; return; }
  const brg = G.bearing(S.x, S.z, l.x, l.z), rel = ((brg + S.yaw * 180 / Math.PI) % 360 + 540) % 360 - 180;
  txt($('tgtName'), inside ? 'Tallennetaan ' + Math.round(S.scan * 100) + ' %' : wreckIx >= 0 ? 'Tutkitaan ' + Math.round(BF.wrecks[wreckIx].scan * 100) + ' %' : l.name);
  txt($('tgtInfo'), G.distLabel(d) + ' · ' + (Math.abs(rel) < 8 ? 'suoraan edessä' : (rel > 0 ? 'oikealla ' : 'vasemmalla ') + Math.round(Math.abs(rel)) + '°'));
  if (flat) proj.set(l.x - camP.x, my, l.z - camP.z).project(cam); else { const c = T.curve(l.x - camP.x, l.z - camP.z, my, CUR); proj.set(c[0], c[1], c[2]).project(cam); }
  const W = innerWidth, H = innerHeight; let x = (proj.x * .5 + .5) * W, y = (-proj.y * .5 + .5) * H;
  const behind = proj.z > 1, off = behind || x < 20 || x > W - 20 || y < 130 || y > H - 20;
  if (off) { let dx = x - W / 2, dy = y - H / 2; if (behind) { dx = -dx; dy = -dy; } const s = Math.min((W / 2 - 26) / Math.abs(dx || 1), (H / 2 - 135) / Math.abs(dy || 1)); x = W / 2 + dx * s; y = H / 2 + dy * s; }
  m.hidden = !inside && d < 150; $('ring').style.borderColor = color; $('mtxt').style.color = color; m.style.transform = `translate(${x}px,${y}px)`;
  $('ring').className = (off ? 'edge' : '') + (inside ? ' scan' : '');
  $('ring').style.background = inside ? `conic-gradient(rgba(122,255,208,.45) ${S.scan * 360}deg,transparent 0)` : '';
  $('mtxt').textContent = G.distLabel(flat ? d : Math.hypot(d, S.y - my));
}

// ---------- Adaptive quality ----------
let ftSum = 0, ftN = 0, qT = 0;
function adapt(dt) {
  ftSum += dt; ftN++; qT += dt; if (qT < 2) return;
  const avg = ftSum / ftN; ftSum = ftN = qT = 0;
  if (avg > 1 / 52 && N === 88 && pr < 1.2) setGrid(64);          // first the finer ground mesh goes, then resolution
  else if (avg > 1 / 46 && fxOn && pr < 1.05) fxOn = false;       // then the light effects
  else if (avg > 1 / 40 && pr > .6) { pr = Math.max(.6, pr - .15); renderer.setPixelRatio(pr); resize(); }
  else if (avg > 1 / 40) { L.trim(); if (clouds[1]) clouds[1].visible = false; }
  else if (avg < 1 / 57 && pr < MAX_PR) { pr = Math.min(MAX_PR, pr + .1); renderer.setPixelRatio(pr); resize(); }
  if (SHOW_FPS) { $('fps').hidden = false; $('fps').textContent = Math.round(1 / avg) + ' FPS · ' + pr.toFixed(2) + 'x'; }
  window.__v04.fps = Math.round(1 / avg);
}
const fx = Q.get('fx') === '0' ? null : X.post(THREE, renderer, LOW); let fxOn = !!fx;
function draw() {
  if (!fxOn) { renderer.setRenderTarget(null); renderer.render(scene, cam); return; }
  proj.copy(SUN).multiplyScalar(1000).add(cam.position).project(cam); const sx = proj.x * .5 + .5, sy = proj.y * .5 + .5, off = Math.max(0, Math.abs(proj.x) - 1, Math.abs(proj.y) - 1), st = proj.z < 1 ? Math.max(0, 1 - off * 1.4) * Math.min(1, Math.max(0, SUN.y + .06) * 9) * (.35 + .65 * Math.exp(-Math.max(camP.y, 0) / 9000)) : 0;
  fxBoost += ((AX.boost && !S.landed && !S.auto && mode === 'fly' ? 1 : 0) - fxBoost) * .12; fx.render(scene, cam, sx, sy, st, fxBoost + Math.min(.35, S.shake * .3), U.uDay.value);
}
let fxBoost = 0;
function resize() { renderer.setSize(innerWidth, innerHeight, false); if (fx) fx.size(innerWidth * pr, innerHeight * pr); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- Loop ----------
let last = 0, saveT = 0, info = INFO;
function frame(now) {
  const raw = Math.min(.1, (now - last) / 1000 || 0), dt = Math.min(raw, 1 / 20); last = now;
  if (mode === 'fly' && !cardOpen && $('log').hidden && !panelOpen() && $('jump').hidden) { S.t += dt; info = fly(dt); saveT += dt; if (saveT > 5) { saveT = 0; persist(); } }
  step(dt);
  hud(info);
  if (noteT > 0) { noteT -= dt; if (noteT <= 0) $('note').style.opacity = 0; }
  adapt(raw || dt);          // before drawing: resizing clears the canvas, which showed as a black frame
  draw();
  requestAnimationFrame(frame);
}
// Day and night: about ten minutes of light and four of dusk, aurora and lamplight.
function sunStep(dt) {
  S.day = (S.day + dt / 840) % 1; const w = S.day * Math.PI * 2, y = state.planet === 2 ? .10 + .30 * Math.sin(w) : .27 + .50 * Math.sin(w), az = -.61 + .75 * Math.sin(w + 1.3);
  SUN.set(-Math.sin(az), 0, -Math.cos(az)).multiplyScalar(Math.sqrt(1 - Math.min(.8, y * y))); SUN.y = y; SUN.normalize();
  const k = Math.min(1, Math.max(0, (SUN.y + .16) / .34)), day = k * k * (3 - 2 * k), high = Math.min(1, Math.max(0, (S.y - 40000) / 45000)), dusk = Math.min(1, Math.max(high, SUN.y / .35)); U.uDay.value = day;
  sunL.position.copy(SUN).multiplyScalar(100); sunL.intensity = 1.5 * Math.min(1, Math.max(high, (SUN.y + .05) / .15));   // orbit is above the planet's shadow
  sunL.color.setRGB(1, .55 + .4 * dusk, .28 + .55 * dusk);
  const lit = (1 - day) * U.uBase.value.w * Math.max(0, 1 - Math.hypot(S.x - U.uBase.value.x, S.z - U.uBase.value.y) / 130); hemi.intensity = .46 + .33 * day + lit * 1.1; hemi.color.setRGB(.75 + lit * .25, .86 - lit * .06, 1 - lit * .45); moon.intensity = .75 * (1 - day); baseMats.solid.envMapIntensity = .16 + .8 * Math.max(day, high * .6);
}
const SND = {thr: 0, boost: false, speed: 0, air: 0, agl: 0, heat: 0, landed: false, drill: 0, hover: 0, steer: 0};
function step(dt) {
  sunStep(mode === 'fly' ? dt : 0);
  updateCamera(dt);
  U.uCam.value.set(camP.x, camP.z); U.uCamY.value = camP.y; U.uTime.value = S.t;
  U.uOrg.value.set(Math.floor(camP.x / 360) * 360, Math.floor(camP.z / 360) * 360); L.nearRocks(camP.x, camP.z, U.uRock.value);
  updateLevels(camP.x, camP.z, camP.y); moteStep(dt);
  sky.position.copy(cam.position);
  placeProps(); misDraw(); VW.update(camP, dt, S.t, S, BF.guard, mis && mis.space && mis.pts ? mis : null); gunsStep(dt);
  U.uShip.value.set(S.x, S.y, S.z); L.update(camP.x, camP.z, camP.y - T.ground(camP.x, camP.z), S.t, S.yaw); C.update(S, camP.x, camP.z, camP.y - T.ground(camP.x, camP.z), mode === 'fly' ? dt : 0, wild);
  for (const f of anim) f(S.t);
  const boosting = AX.boost && !S.landed && !S.auto, cruise = S.auto ? .5 : S.thr, thrV = mode === 'intro' ? .5 : S.landed ? 0 : Math.max(.12, cruise), air = Math.exp(-Math.max(S.y, 0) / 9000);
  shipM.userData.step(dt, thrV, boosting ? 1 : 0, S.right, S.up, Math.min(1, Math.max(0, (S.speed - 240) / 500)), S.hover, S.landed || S.hover > 0);
  for (let i = 0; i < 3; i++) { const g = engGlow[i], k = (i === 2 ? 1.5 : 1) * (1.2 + thrV * 2.6 + (boosting ? 1.4 : 0)) * (.94 + Math.random() * .12); g.scale.set(k, k, 1); g.material.opacity = S.landed ? 0 : .22 + thrV * .35 + (boosting ? .08 : 0); g.material.color.setRGB(.62 + (boosting ? .38 : 0), .82, boosting ? .6 : 1); }
  hullM.envMapIntensity = .3 + .9 * Math.max(U.uDay.value, S.y > 60000 ? .6 : 0);
  ship.updateMatrixWorld(true); trailStep(dt, S.landed || S.auto || air < .25 || S.speed < 140 ? 0 : Math.min(1, Math.max(S.steer > .35 ? (S.steer - .35) * 1.6 : 0, S.speed > 345 && S.y < 5000 ? .35 : 0)));
  dustStep(dt, S.hover, S.y - T.ground(S.x, S.z));
  if (S.auto) U.uLand.value.set(S.auto.x, S.auto.z, 30); else if (S.landed || S.hover > 0) U.uLand.value.set(S.x, S.z, 30); else U.uLand.value.z = 0;
  plasma.material.opacity = S.heat * .55 * (.8 + Math.random() * .2);
  $('heat').style.opacity = (S.heat * .9).toFixed(2); if (S.flash > 0) { S.flash = Math.max(0, S.flash - dt * 3); $('flash').style.opacity = (S.flash * .5).toFixed(2); }
  const dens = Math.exp(-Math.max(camP.y, 0) / 6000);
  const fk = Math.max(.05, Math.exp(-Math.max(camP.y, 0) / 9000));
  { const h = K.LOOK[state.planet].hor, dk = fk * (.07 + .93 * U.uDay.value); scene.fog.color.setRGB(h[0] * 1.05 * dk, h[1] * dk, h[2] * dk); } scene.fog.density = dens / 30000;
  // Inside a cloud: white-out overlay
  const inCloud = Math.abs(camP.y - T.CLOUD - 190) < 260 ? T.cloud(camP.x, camP.z, S.t) * (1 - Math.abs(camP.y - T.CLOUD - 190) / 260) : 0;
  $('fog').style.opacity = Math.min(.92, inCloud * 1.3).toFixed(2);
  SND.thr = cruise; SND.boost = boosting; SND.speed = S.speed; SND.air = dens; SND.agl = info.agl; SND.heat = S.heat; SND.landed = S.landed; SND.drill = S.drill; SND.hover = S.hover; SND.steer = S.steer; A.step(dt, SND);
}

// ---------- Start ----------
L.create(THREE, U, scene, LOW); VW.create(THREE, U, scene, glowT, LOW); loadPlanet();
$('go').textContent = state.found.length || state.feats.length || Object.keys(state.eco.sites).length ? 'Jatka retkeä' : 'Aloita';
$('load').textContent = '';
$('go').addEventListener('click', () => {
  document.body.classList.remove('intro'); mode = 'fly'; if (!A.isOn()) toggleSound();
  catchUp(); goalDirty();
  if (maybeFinale()) {}
  else if (S.y > 60000 && !state.found.length) note('Kiertoradalla. Lennä alas pilvien läpi ja skannaa maasto. Merkki näyttää suunnan.', 6);
  else if (!Object.keys(state.eco.sites).length) note('Skannaa maasto ja perusta ensimmäinen tukikohta.', 5);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'fly') persist(); else if (!document.hidden && mode === 'fly') catchUp(); A.suspend(document.hidden); });
window.__v04 = {V, VW, get belt() { return BF; }, putOffer, applyTurret, beltTo() { beltGo = true; goalDirty(); }, orient(y, p) { F.orient(S, y, p); }, C, S, G, T, B, U, GOAL, loadPlanet, travel, scan, autoland, openBase, doBuild, siteAt: siteById, renderBase, Y, Z, storyWon, applyShip, swapShip, showCard, get storyAt() { return storyAt; }, startMission, makeOffers, showOffer, misLand, get mis() { return mis; }, life: L.update, get sites() { return siteList; }, get state() { return state; }, set state(v) { state = v; }, renderer, scene, cam, levels, draw, step, fly, hud, fps: 0, get pr() { return pr; },
  start() { $('go').click(); }, setPos(x, y, z, yaw = 0, pitch = 0) { Object.assign(S, {x, y, z, rise: 0}); F.orient(S, yaw, pitch); camOff.set(Math.sin(yaw) * 18, 5, Math.cos(yaw) * 18); camP.set(x, y, z).add(camOff); }};
requestAnimationFrame(frame);
