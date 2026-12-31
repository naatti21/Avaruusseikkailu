// Shared shader code: tone mapping, sky colour and haze. Every material that includes SKY needs the uniforms in U.
import * as T from './terrain.mjs';
// Look of each planet: horizon, zenith, plains low/high, dry ground low/high, sea shallow/deep, tree canopy, haze tint for three.js fog.
export const LOOK = [
  {hor: [.56, .82, .98], zen: [.035, .21, .64], pl0: [.05, .24, .13], pl1: [.34, .50, .14], gr0: [.62, .50, .32], gr1: [.92, .82, .62], sea0: [.03, .42, .44], sea1: [.005, .06, .14], tree: [.055, .27, .12], tree2: [.62, .27, .05]},
  {hor: [.96, .58, .44], zen: [.26, .12, .38], pl0: [.24, .05, .13], pl1: [.58, .22, .20], gr0: [.38, .22, .26], gr1: [.80, .54, .44], sea0: [.10, .50, .38], sea1: [.03, .06, .10], tree: [.10, .42, .46], tree2: [.70, .16, .40]},
  {hor: [.40, .74, .72], zen: [.035, .09, .22], pl0: [.045, .075, .10], pl1: [.30, .37, .40], gr0: [.13, .14, .18], gr1: [.55, .58, .62], sea0: [.10, .62, .58], sea1: [.008, .03, .07], tree: [.34, .42, .44], tree2: [.52, .46, .26]},
];
const NAMES = ['tree', 'tree2', 'hor', 'zen', 'pl0', 'pl1', 'gr0', 'gr1', 'sea0', 'sea1'];
export const LU = Object.fromEntries(NAMES.map(n => ['u_' + n, {value: [0, 0, 0]}]));
export function setLook(i) { for (const n of NAMES) for (let k = 0; k < 3; k++) LU['u_' + n].value[k] = LOOK[i][n][k]; }
setLook(0);
export const SKY = T.GLSL + `
uniform sampler2D uDet;uniform vec2 uOrg;uniform vec3 uSun;uniform float uCamY;uniform float uTime;uniform vec2 uCam;uniform float uDay;
uniform vec3 ${NAMES.map(n => 'u_' + n).join(',')};
const vec3 GIANT=vec3(-.62,.36,-.70);
vec3 tm(vec3 c){c*=.95;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);float l=dot(c,vec3(.299,.587,.114));return clamp(pow(max(mix(vec3(l),c,1.16),0.),vec3(1./1.18)),0.,1.);}
float atmA(float hc){return exp(-max(hc,0.)/9000.);}
vec3 fogCol(vec3 d,float hc){
 float a=atmA(hc);float dip=acos(clamp(PR/(PR+max(hc,0.)),0.,1.));float e=d.y+sin(dip);
 float su=max(dot(d,uSun),0.);float low=(1.-smoothstep(0.,.42,uSun.y));float dusk=low*smoothstep(-.22,.02,uSun.y);
 vec3 hor=mix(u_hor,vec3(1.,.48,.20),dusk*(.25+.75*pow(su,2.)));vec3 zen=mix(u_zen,vec3(.16,.14,.36),dusk*.5);
 float day=mix(.13,1.,uDay);hor*=mix(.14,1.,max(uDay,dusk*.7));zen*=day;
 vec3 c=mix(hor,zen,pow(clamp(e*1.15,0.,1.),.46))*a*.92;
 vec2 hz=normalize(vec2(d.x,d.z)+1e-5);float side=smoothstep(-.6,.4,dot(hz,normalize(uSun.xz)));
 c+=hor*(exp(-abs(e)*mix(10.,22.,1.-a))*.8+exp(-abs(e)*90.)*.6)*(1.-a)*(.25+.85*side);
 c+=vec3(1.,.74,.44)*(pow(su,8.)*.30+pow(su,64.)*.35)*(.25+a)*smoothstep(-.2,.02,uSun.y);
 return c;}
// Light on a surface with normal N: sun, sky fill, gas giant's reflected light at night.
vec3 light(vec3 N,float sh){float nl=max(dot(N,uSun),0.)*smoothstep(-.06,.10,uSun.y);
 vec3 sc=mix(vec3(1.,.50,.22),vec3(1.,.93,.80),smoothstep(0.,.35,uSun.y));
 return sc*2.1*nl*sh+mix(vec3(.115,.155,.27),mix(u_zen,u_hor,.55)*.62,uDay)*(.62+.38*N.y)+vec3(.34,.40,.58)*(1.-uDay)*max(dot(N,GIANT),0.);}
`;
