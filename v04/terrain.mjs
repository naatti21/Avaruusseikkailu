// Planet Ilmatar: one height function written twice, in JS (collision, placing landmarks)
// and in GLSL (drawing). Keep the two in step: tests/v04.test.mjs checks the JS side,
// and the GLSL uses the same constants, hash and octave order.
export const R = 300000;            // planet radius in metres
export const CLOUD = 5200;          // cloud layer altitude
// The planets share the height function: each has its own biome centres, tower island and noise offset.
export const PLANETS = [
  {id: 'ilmatar', name: 'Ilmatar', off: [0, 0], tower: [58000, -10000],
   biome: {ice: [-22000, -14000], crystal: [20000, -22000], canyon: [26000, 14000], volcano: [-24000, 29000], geyser: [3000, -3000]}},
  {id: 'louhi', name: 'Louhi', off: [204800, 122880], tower: [-57000, 14000],
   biome: {ice: [24000, 21000], crystal: [-21000, 19000], canyon: [-23000, -17000], volcano: [21000, -20000], geyser: [-2000, 4000]}},
  {id: 'tuonela', name: 'Tuonela', off: [-204800, 122880], tower: [21000, 54000],
   biome: {ice: [-24000, 13000], crystal: [1000, -27000], canyon: [25000, -13000], volcano: [21000, 20000], geyser: [-3000, -1000]}},
];
// The current planet's values. setPlanet() copies into these same arrays, so holders stay valid.
export const BIOME = Object.fromEntries(Object.entries(PLANETS[0].biome).map(([k, v]) => [k, [...v]]));
export const TOWER = [...PLANETS[0].tower];
const OFF = [0, 0];
// Uniforms for every shader that includes GLSL; setPlanet() updates the values in place.
export const UNI = {uBio: {value: new Array(10).fill(0)}, uTower: {value: [0, 0]}, uOff: {value: [0, 0]}};
export function setPlanet(i) {
  const p = PLANETS[i]; let n = 0;
  for (const k of ['ice', 'crystal', 'canyon', 'volcano', 'geyser']) { BIOME[k][0] = p.biome[k][0]; BIOME[k][1] = p.biome[k][1]; UNI.uBio.value[n++] = p.biome[k][0]; UNI.uBio.value[n++] = p.biome[k][1]; }
  for (let a = 0; a < 2; a++) { TOWER[a] = UNI.uTower.value[a] = p.tower[a]; OFF[a] = UNI.uOff.value[a] = p.off[a]; }
}
setPlanet(0);
const SIG2 = 15000 * 15000;

const fract = x => x - Math.floor(x);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// Cell coordinates wrap at 1024 so the hash only sees small integers, and every step is rounded
// to float32 like the GPU does: the CPU and GPU terrain then agree to within centimetres.
const F = Math.fround, frac32 = x => F(x - Math.floor(x));
export function hash(x, y) {
  x = x - 1024 * Math.floor(x / 1024); y = y - 1024 * Math.floor(y / 1024);
  let a = frac32(F(x * F(.1031))), b = frac32(F(y * F(.1031))), c = a;
  const d = F(F(F(a * F(b + F(33.33))) + F(b * F(c + F(33.33)))) + F(c * F(a + F(33.33))));
  a = F(a + d); b = F(b + d); c = F(c + d);
  return frac32(F(F(a + b) * c));
}
export function vn(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy) * 2 - 1;
}
export function fbm(x, y, o) {
  let s = 0, a = .5;
  for (let i = 0; i < o; i++) { s += a * vn(x, y); const nx = 1.6 * x - 1.2 * y + 17.1, ny = 1.2 * x + 1.6 * y - 9.3; x = nx; y = ny; a *= .5; }
  return s;
}
export function rdg(x, y, o) {
  let s = 0, a = .5;
  for (let i = 0; i < o; i++) { const n = 1 - Math.abs(vn(x, y)); s += a * n * n; const nx = 1.6 * x - 1.2 * y + 17.1, ny = 1.2 * x + 1.6 * y - 9.3; x = nx; y = ny; a *= .5; }
  return s;
}
const g = (x, y, c) => { const dx = x - c[0], dy = y - c[1]; return Math.exp(-(dx * dx + dy * dy) / SIG2); };

// Full terrain sample: height (can be below sea level 0) plus the masks the shader colours with.
export function sample(x, y, out = {}) {
  const X = x + OFF[0], Y = y + OFF[1];
  const n1 = fbm(X / 5000, Y / 5000, 6);
  const cst = Math.hypot(x, y) + fbm(X / 9000 + 3.7, Y / 9000 + 1.1, 4) * 9000;
  const land = 1 - smooth(42000, 52000, cst);
  const tx = x - TOWER[0], ty = y - TOWER[1];
  const isl = smooth(.25, .6, fbm(X / 7000 + 40, Y / 7000 + 40, 3)) + Math.exp(-(tx * tx + ty * ty) / (2600 * 2600)) * 1.2;
  let wi = g(x, y, BIOME.ice), wc = g(x, y, BIOME.crystal), wk = g(x, y, BIOME.canyon), wv = g(x, y, BIOME.volcano), wg = g(x, y, BIOME.geyser) * .8, wp = .12;
  const tot = wi + wc + wk + wv + wg + wp; wi /= tot; wc /= tot; wk /= tot; wv /= tot; wg /= tot; wp /= tot;
  let h = wp * (120 + 160 * n1) + wg * (40 + 60 * n1), lake = 0, lava = 0;
  if (wi > .0005) {
    const r = rdg(X / 4000 + 5, Y / 4000 + 2, 4), k = Math.max(r - .45, 0);
    let hi = 100 + 120 * n1 + 5200 * k * k;
    const lx = x - BIOME.ice[0], ly = y - BIOME.ice[1];
    lake = 1 - smooth(2600, 4200, Math.hypot(lx, ly) + n1 * 900);
    hi = mix(hi, 25, lake); h += wi * hi;
  }
  if (wc > .0005) { const r = rdg(X / 6000 + 1, Y / 6000 + 8, 5); h += wc * (140 + 1300 * r * r * r + 60 * n1); }
  if (wk > .0005) {
    const m = smooth(-.08, .08, fbm(X / 3200 + 4, Y / 3200 + 9, 4)); let hk = mix(60 + 30 * n1, 520 + 60 * n1, m);
    const riv = 1 - smooth(.015, .07, Math.abs(fbm(X / 8000 + 7, Y / 8000 + 3, 3)));
    hk = mix(hk, 25, riv * .95); h += wk * hk;
  }
  if (wv > .0005) {
    const vx = x - BIOME.volcano[0], vy = y - BIOME.volcano[1], r = Math.hypot(vx, vy), q = r / 900;
    let hv = 90 + 140 * n1 + 1800 * Math.exp(-r / 4000) - 900 * Math.exp(-q * q * q * q);
    const ln = Math.abs(fbm(X / 2600 + 13, Y / 2600 + 7, 3));
    const flow = (1 - smooth(.006, .02, ln)) * smooth(12000, 2500, r) * smooth(800, 1600, r);
    hv -= flow * 30;
    lava = Math.max(flow, smooth(700, 450, r)) * smooth(.2, .5, wv);
    h += wv * hv;
  }
  const sea = -650 + 260 * n1 + isl * 1100;
  h = mix(sea, h, land) + fbm(X / 350 + 9, Y / 350 + 4, 3) * 10 * land;
  out.h = h; out.lake = lake; out.lava = lava; out.land = land; out.wi = wi; out.wc = wc; out.wk = wk; out.wv = wv; out.wg = wg;
  return out;
}
const HS = {};                       // reused: height() runs many times a frame
export const height = (x, y) => sample(x, y, HS).h;
// Solid ground under the ship: water and the frozen lake count as a surface.
export const ground = (x, y) => Math.max(height(x, y), 0);
export function cloud(x, y, t) {
  const d = fbm((x + t * 9) / 5000 + 2, y / 5000 + 6, 5), c = fbm(x / 40000 + 5, y / 40000 + 1, 2);
  return smooth(.08, .34, d) * smooth(-.25, .25, c);
}

// GLSL twin of the functions above.
const f = v => { const s = String(v); return s.includes('.') || s.includes('e') ? s : s + '.'; };
export const GLSL = `
const float PR=${f(R)};
uniform vec2 uBio[5];uniform vec2 uTower,uOff;
#define B_ICE uBio[0]
#define B_CRY uBio[1]
#define B_CAN uBio[2]
#define B_VOL uBio[3]
#define B_GEY uBio[4]
#define TOWERP uTower
float hash(vec2 p){p=mod(p,1024.);vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vn(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y)*2.-1.;}
const mat2 OM=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p,int o){float s=0.,a=.5;for(int i=0;i<8;i++){if(i>=o)break;s+=a*vn(p);p=OM*p+vec2(17.1,-9.3);a*=.5;}return s;}
float rdg(vec2 p,int o){float s=0.,a=.5;for(int i=0;i<8;i++){if(i>=o)break;float n=1.-abs(vn(p));s+=a*n*n;p=OM*p+vec2(17.1,-9.3);a*=.5;}return s;}
float gw(vec2 p,vec2 c){vec2 d=p-c;return exp(-dot(d,d)/${f(SIG2)});}
// w = (ice, crystal, canyon, volcano), m = (lake, lava, land, geyser)
float terrain(vec2 p,out vec4 w,out vec4 m){
 vec2 q0=p+uOff;
 float n1=fbm(q0/5000.,6);
 float cst=length(p)+fbm(q0/9000.+vec2(3.7,1.1),4)*9000.;
 float land=1.-smoothstep(42000.,52000.,cst);
 vec2 tp=p-TOWERP;
 float isl=smoothstep(.25,.6,fbm(q0/7000.+vec2(40.,40.),3))+exp(-dot(tp,tp)/(2600.*2600.))*1.2;
 float wi=gw(p,B_ICE),wc=gw(p,B_CRY),wk=gw(p,B_CAN),wv=gw(p,B_VOL),wg=gw(p,B_GEY)*.8,wp=.12;
 float tot=wi+wc+wk+wv+wg+wp;wi/=tot;wc/=tot;wk/=tot;wv/=tot;wg/=tot;wp/=tot;
 float h=wp*(120.+160.*n1)+wg*(40.+60.*n1),lake=0.,lava=0.;
 if(wi>.0005){float r=rdg(q0/4000.+vec2(5.,2.),4),k=max(r-.45,0.);float hi=100.+120.*n1+5200.*k*k;
  lake=1.-smoothstep(2600.,4200.,length(p-B_ICE)+n1*900.);hi=mix(hi,25.,lake);h+=wi*hi;}
 if(wc>.0005){float r=rdg(q0/6000.+vec2(1.,8.),5);h+=wc*(140.+1300.*r*r*r+60.*n1);}
 if(wk>.0005){float mm=smoothstep(-.08,.08,fbm(q0/3200.+vec2(4.,9.),4));float hk=mix(60.+30.*n1,520.+60.*n1,mm);
  float riv=1.-smoothstep(.015,.07,abs(fbm(q0/8000.+vec2(7.,3.),3)));hk=mix(hk,25.,riv*.95);h+=wk*hk;}
 if(wv>.0005){vec2 vd=p-B_VOL;float r=length(vd),q=r/900.;
  float hv=90.+140.*n1+1800.*exp(-r/4000.)-900.*exp(-q*q*q*q);
  float ln=abs(fbm(q0/2600.+vec2(13.,7.),3));
  float flow=(1.-smoothstep(.006,.02,ln))*smoothstep(12000.,2500.,r)*smoothstep(800.,1600.,r);
  hv-=flow*30.;lava=max(flow,smoothstep(700.,450.,r))*smoothstep(.2,.5,wv);h+=wv*hv;}
 float sea=-650.+260.*n1+isl*1100.;
 h=mix(sea,h,land)+fbm(q0/350.+vec2(9.,4.),3)*10.*land;
 w=vec4(wi,wc,wk,wv);m=vec4(lake,lava,land,wg);
 return h;}
float terrainH(vec2 p){vec4 a,b;return terrain(p,a,b);}
// Flat planet coordinates (relative to the camera) onto the sphere, camera at the top.
vec3 curve(vec2 rel,float h){float d=length(rel);float th=d/PR;vec2 dir=d>0.?rel/d:vec2(0.);
 float s=sin(th),c=cos(th),s2=sin(th*.5);float r=PR+h;
 return vec3(dir.x*r*s,h*c-2.*PR*s2*s2,dir.y*r*s);}
float cloudS(vec2 p,float t){return smoothstep(.08,.34,fbm((p+vec2(t*9.,0.))/5000.+vec2(2.,6.),3))*smoothstep(-.25,.25,fbm(p/40000.+vec2(5.,1.),2));}
float cloudD(vec2 p,float t){return smoothstep(.08,.34,fbm((p+vec2(t*9.,0.))/5000.+vec2(2.,6.),5))*smoothstep(-.25,.25,fbm(p/40000.+vec2(5.,1.),2));}
// Haze along a view ray through an exponential atmosphere (scale height 6 km).
float haze(float hc,float hp,float L){float H=6000.;float a=exp(-max(hc,0.)/H),b=exp(-max(hp,0.)/H);
 float dh=hp-hc;float I=abs(dh)<1.?L*a:L*H*(a-b)/dh;return 1.-exp(-I/85000.);}
`;
// Same mapping in JS, for objects placed on the planet.
export function curve(rx, rz, h, out = []) {
  const d = Math.hypot(rx, rz), th = d / R, dx = d > 0 ? rx / d : 0, dz = d > 0 ? rz / d : 0;
  const s = Math.sin(th), c = Math.cos(th), s2 = Math.sin(th / 2), r = R + h;
  out[0] = dx * r * s; out[1] = h * c - 2 * R * s2 * s2; out[2] = dz * r * s; out[3] = th; out[4] = dx; out[5] = dz;
  return out;
}
