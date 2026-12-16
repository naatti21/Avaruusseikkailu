// Rahtikierros: 3D flight, HUD and station screens. Rules live in game.mjs.
import * as G from './game.mjs';

const $=id=>document.getElementById(id);
const T=window.THREE;
if(!T){$('load').textContent='3D-kirjasto ei latautunut. Lataa sivu uudelleen.';throw new Error('three.js missing');}

// ---------- Tallennus ----------
let state;try{state=G.restore(localStorage.getItem(G.STORE));}catch{state=G.initialState();}
function save(){try{localStorage.setItem(G.STORE,JSON.stringify(state));}catch{}}

// ---------- Renderöinti ----------
const renderer=new T.WebGLRenderer({canvas:$('gl'),antialias:true,logarithmicDepthBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
const scene=new T.Scene();
const cam=new T.PerspectiveCamera(70,1,.5,3e6);
const hud=$('hud'),hx=hud.getContext('2d');
let W=0,H=0;
function resize(){W=innerWidth;H=innerHeight;const d=Math.min(devicePixelRatio||1,2);renderer.setSize(W,H,false);cam.aspect=W/H;cam.fov=W<H?80:65;cam.updateProjectionMatrix();hud.width=W*d;hud.height=H*d;hx.setTransform(d,0,0,d,0,0);}
addEventListener('resize',resize);resize();

function glowTex(c1,c2){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,c1);r.addColorStop(.25,c2);r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);return new T.CanvasTexture(c);}
function rng(seed){return()=>(seed=(seed*16807)%2147483647)/2147483647;}
function planetTex(seed,a,b,c){const cv=document.createElement('canvas');cv.width=1024;cv.height=512;const g=cv.getContext('2d'),r=rng(seed);
  const grd=g.createLinearGradient(0,0,0,512);grd.addColorStop(0,'#dfe8f0');grd.addColorStop(.12,a);grd.addColorStop(.5,b);grd.addColorStop(.88,a);grd.addColorStop(1,'#e6eef5');g.fillStyle=grd;g.fillRect(0,0,1024,512);
  for(let i=0;i<240;i++){g.fillStyle=c+(.25+r()*.4)+')';g.beginPath();g.ellipse(r()*1024,60+r()*392,20+r()*140,8+r()*40,r()*3,0,7);g.fill();}
  for(let i=0;i<140;i++){g.fillStyle='rgba(255,255,255,'+(.04+r()*.1)+')';g.beginPath();g.ellipse(r()*1024,r()*512,30+r()*160,3+r()*10,0,0,7);g.fill();}
  return new T.CanvasTexture(cv);}

// Tähtitaivas seuraa kameraa
const sky=new T.Group();scene.add(sky);
{const n=2500,p=new Float32Array(n*3),c=new Float32Array(n*3),r=rng(3);for(let i=0;i<n;i++){const u=r()*2-1,a=r()*6.283,s=Math.sqrt(1-u*u);p.set([Math.cos(a)*s*1.5e6,u*1.5e6,Math.sin(a)*s*1.5e6],i*3);const b=.5+r()*.5;c.set([b,b*.92,b],i*3);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3));
 sky.add(new T.Points(g,new T.PointsMaterial({size:2,sizeAttenuation:false,vertexColors:true,depthWrite:false})));}
const sunL=new T.DirectionalLight(0xfff1d6,1);scene.add(sunL);scene.add(new T.AmbientLight(0x31405e,.38));
const sunSprite=new T.Sprite(new T.SpriteMaterial({map:glowTex('#fffbe8','rgba(255,200,120,.5)'),depthWrite:false,blending:T.AdditiveBlending}));sunSprite.scale.set(2.2e5,2.2e5,1);sky.add(sunSprite);
const jumpStar=new T.Sprite(new T.SpriteMaterial({map:glowTex('#ffffff','rgba(120,170,255,.7)'),depthWrite:false,blending:T.AdditiveBlending}));jumpStar.scale.set(5e4,5e4,1);sky.add(jumpStar);

// Järjestelmät
const WORLD={
  kestrel:{sun:new T.Vector3(-.35,.4,.85),jumpDir:new T.Vector3(.7,.15,-.7),arrive:new T.Vector3(9000,3000,27000),
    planet:{pos:new T.Vector3(-30000,9000,-115000),r:15000,tex:[11,'#5f8fa3','#3c6f6a','rgba(150,130,80,']},
    stations:{kestrel:{pos:new T.Vector3(0,0,0),face:new T.Vector3(0,0,1),tint:0xb9c3d3},
      cinder:{pos:new T.Vector3(62000,-4000,-48000),face:new T.Vector3(-.95,0,.3),tint:0xc9a27a}},
    rocks:{around:'cinder',n:80,min:1300,max:5500}},
  vela:{sun:new T.Vector3(-.45,.5,.75),jumpDir:new T.Vector3(-.6,.2,.75),arrive:new T.Vector3(-7000,2500,26000),
    planet:{pos:new T.Vector3(26000,-6000,-78000),r:22000,tex:[29,'#3f5fa8','#1f3b7a','rgba(90,140,220,']},
    stations:{vela:{pos:new T.Vector3(0,0,0),face:new T.Vector3(0,.15,1),tint:0x9fb8e0}},
    rocks:{around:'vela',n:40,min:1600,max:4500}}
};
for(const w of Object.values(WORLD)){w.sun.normalize();w.jumpDir.normalize();for(const s of Object.values(w.stations))s.face.normalize();}
const sysGroups={},stationObj={},rocks={};
const hullM=tint=>new T.MeshStandardMaterial({color:tint,metalness:.55,roughness:.45});
const darkM=new T.MeshStandardMaterial({color:0x1a2233,metalness:.3,roughness:.7});
const lightG=new T.MeshBasicMaterial({color:0x58ff9a}),lightW=new T.MeshBasicMaterial({color:0xffffff}),winM=new T.MeshBasicMaterial({color:0xffd58a});
function makeStation(tint){
  const g=new T.Group(),m=hullM(tint);
  const hub=new T.Mesh(new T.CylinderGeometry(70,70,400,40,1,true),m);hub.rotation.x=Math.PI/2;g.add(hub);
  const back=new T.Mesh(new T.CircleGeometry(70,40),m);back.position.z=-200;back.rotation.y=Math.PI;g.add(back);
  const face=new T.Mesh(new T.RingGeometry(46,70,40),m);face.position.z=200;g.add(face);
  const tunnel=new T.Mesh(new T.CylinderGeometry(46,46,90,40,1,true),new T.MeshStandardMaterial({color:0x2a3550,side:T.BackSide,roughness:.8}));tunnel.rotation.x=Math.PI/2;tunnel.position.z=155;g.add(tunnel);
  const end=new T.Mesh(new T.CircleGeometry(46,40),darkM);end.position.z=110;g.add(end);
  const dot=new T.SphereGeometry(4,8,6);
  for(let i=0;i<16;i++){const a=i/16*Math.PI*2,l=new T.Mesh(dot,i%2?lightG:lightW);l.position.set(Math.cos(a)*52,Math.sin(a)*52,203);g.add(l);}
  const tor=new T.TorusGeometry(46,1.5,6,40);for(let k=0;k<6;k++){const l=new T.Mesh(tor,lightG);l.position.z=120+k*15;g.add(l);}
  const ant=new T.Mesh(new T.CylinderGeometry(3,3,220,8),m);ant.rotation.x=Math.PI/2;ant.position.z=-310;g.add(ant);
  const ring=new T.Group();g.add(ring);g.userData.ring=ring;
  ring.add(new T.Mesh(new T.TorusGeometry(420,48,20,80),m));
  for(let i=0;i<4;i++){const sp=new T.Mesh(new T.BoxGeometry(350,18,18),darkM);sp.position.set(Math.cos(i*Math.PI/2)*210,Math.sin(i*Math.PI/2)*210,0);sp.rotation.z=i*Math.PI/2;ring.add(sp);}
  const wb=new T.BoxGeometry(10,6,30);for(let i=0;i<40;i++){const a=i/40*Math.PI*2,w=new T.Mesh(wb,winM);w.position.set(Math.cos(a)*468,Math.sin(a)*468,0);w.rotation.z=a;ring.add(w);}
  return g;
}
const Z=new T.Vector3(0,0,1);
for(const [sid,w] of Object.entries(WORLD)){
  const grp=new T.Group();grp.visible=false;scene.add(grp);sysGroups[sid]=grp;
  const P=w.planet,pl=new T.Mesh(new T.SphereGeometry(P.r,64,48),new T.MeshStandardMaterial({map:planetTex(...P.tex),roughness:.9}));pl.position.copy(P.pos);grp.add(pl);
  const at=new T.Mesh(new T.SphereGeometry(P.r*1.045,64,48),new T.MeshBasicMaterial({color:0x6fb4ff,transparent:true,opacity:.16,side:T.BackSide,blending:T.AdditiveBlending,depthWrite:false}));at.position.copy(P.pos);grp.add(at);
  for(const [id,s] of Object.entries(w.stations)){const g=makeStation(s.tint);g.position.copy(s.pos);g.quaternion.setFromUnitVectors(Z,s.face);grp.add(g);g.updateMatrixWorld(true);
    stationObj[id]={group:g,bay:s.pos.clone().addScaledVector(s.face,240),inv:new T.Matrix4().copy(g.matrixWorld).invert(),q:g.quaternion.clone()};}
  const R=w.rocks,center=w.stations[R.around].pos,r=rng(sid.length*97+5),geo=new T.DodecahedronGeometry(1,0),mat=new T.MeshStandardMaterial({color:0x6b6458,roughness:1,flatShading:true});
  rocks[sid]=[];
  for(let i=0;i<R.n;i++){const m=new T.Mesh(geo,mat),sc=10+r()*45;m.scale.set(sc,sc*(.6+r()*.6),sc*(.7+r()*.5));const d=R.min+r()*(R.max-R.min),a=r()*6.283,b=(r()-.5)*1.4;
    m.position.set(center.x+Math.cos(a)*d,center.y+Math.sin(b)*d*.5,center.z+Math.sin(a)*d);m.rotation.set(r()*6,r()*6,r()*6);m.userData.r=sc;m.userData.spin=(r()-.5)*.4;grp.add(m);rocks[sid].push(m);}
}

// Valmiit listat pelisilmukkaa varten: ei Object.entries/values-kutsuja ruuduittain.
const STATION_LIST=Object.entries(stationObj).map(([id,o])=>({id,o,sys:G.station(id).system}));
const SYS_STATIONS={};for(const k of Object.keys(WORLD))SYS_STATIONS[k]=Object.values(WORLD[k].stations);
// ---------- Lennon tila ----------
const MAXV=250,REV=60;
const ship={pos:new T.Vector3(),vel:new T.Vector3(),q:new T.Quaternion(),rate:new T.Vector3(),throttle:0,cruise:'off',charge:0,cv:0,t:0,shake:0,
  jump:'off',jcharge:0,inter:null,cool:20,note:'',noteT:0};
let cargoVal=0,sys='kestrel',target=null,targetIdx=0,mode='intro',invert=false;
const input={sx:0,sy:0,roll:0,keys:{}};
// Väliaikaiset vektorit: ei varauksia pelisilmukassa
const v1=new T.Vector3(),v2=new T.Vector3(),v3=new T.Vector3(),fw=new T.Vector3(),q1=new T.Quaternion(),e1=new T.Euler();
function forward(out){return out.set(0,0,-1).applyQuaternion(ship.q);}
function note(t){ship.note=t;ship.noteT=3.5;}

function setSystem(id){sys=id;for(const [k,g] of Object.entries(sysGroups))g.visible=k===id;const w=WORLD[id];
  sunL.position.copy(w.sun);sunSprite.position.copy(w.sun).multiplyScalar(9e5);jumpStar.position.copy(w.jumpDir).multiplyScalar(1.2e6);}
const otherSystem=()=>G.SYSTEMS.find(s=>s.id!==sys).id;
function targetList(){
  const list=[];const want=state.contracts.map(c=>c.to);
  const here=G.STATIONS.filter(s=>s.system===sys).sort((a,b)=>want.includes(b.id)-want.includes(a.id));
  for(const s of here)list.push({kind:'station',id:s.id,name:s.name,pos:stationObj[s.id].bay});
  list.push({kind:'jump',sys:otherSystem(),name:'Hyppy → '+G.systemOf(otherSystem()).name});
  return list;
}
function pickTarget(){
  const list=targetList(),c=state.contracts[0];
  let i=0;
  if(c){const st=G.station(c.to);i=st.system===sys?list.findIndex(t=>t.id===c.to):list.findIndex(t=>t.kind==='jump');}
  else{i=list.findIndex(t=>t.kind==='station'&&t.id!==state.last);}
  targetIdx=Math.max(0,i);target=list[targetIdx];
}
function cycleTarget(){const list=targetList();targetIdx=(targetIdx+1)%list.length;target=list[targetIdx];}
function targetPoint(out){return target.kind==='jump'?out.copy(WORLD[sys].jumpDir).multiplyScalar(1e6).add(ship.pos):out.copy(target.pos);}

function nearest(){let d=1e12;const w=WORLD[sys];d=Math.min(d,ship.pos.distanceTo(w.planet.pos)-w.planet.r);
  for(const s of SYS_STATIONS[sys])d=Math.min(d,ship.pos.distanceTo(s.pos));
  if(target&&target.kind==='station')d=Math.min(d,ship.pos.distanceTo(target.pos));return d;}
function stationDist(){let d=1e12;for(const s of SYS_STATIONS[sys])d=Math.min(d,ship.pos.distanceTo(s.pos));return d;}

function launch(){
  const st=state.at;state=G.undock(state);setSystem(G.station(st).system);
  const S=WORLD[sys].stations[st];
  // Kamera katsoo -z-suuntaan: nokka osoittaa ulos telakasta.
  ship.pos.copy(S.pos).addScaledVector(S.face,330);ship.q.setFromUnitVectors(v1.set(0,0,-1),S.face);
  ship.vel.copy(S.face).multiplyScalar(40);ship.rate.set(0,0,0);ship.throttle=.15;ship.cruise='off';ship.jump='off';ship.inter=null;ship.t=0;ship.cool=20;
  cargoVal=G.cargoValue(state);ship.cv=0;pickTarget();mode='fly';$('dock').hidden=true;document.body.className='';hudTick=0;
  note(target.kind==='jump'?'Lennä ulos ja hyppää: käänny kohteeseen ja paina HYPPY.':'Käänny kohdenuolen suuntaan ja aktivoi matkalento.');
}
function setCruise(){
  if(mode!=='fly'||ship.inter)return;
  if(ship.cruise==='off'){if(stationDist()<1200){note('Liian lähellä asemaa matkalennolle (alle 1,2 km).');return;}ship.cruise='charge';ship.charge=0;}
  else if(ship.cruise==='charge'){ship.cruise='off';}
  else{const fast=ship.cv>6000;ship.cruise='off';ship.vel.copy(forward(v1)).multiplyScalar(Math.min(MAXV,ship.cv));
    ship.cv=0;if(fast){hurt(8);note('Liian nopea pudotus! Runko otti iskua.');}}
}
function setJump(){
  if(mode!=='fly'||!target||target.kind!=='jump'||ship.inter)return;
  if(ship.jump!=='off'){ship.jump='off';return;}
  if(state.fuel<1){note('Polttoaine loppu. Tankkaa asemalla.');return;}
  if(stationDist()<5000){note('Hyppyyn pitää olla yli 5 km asemasta.');return;}
  ship.jump='charge';ship.jcharge=0;
}
function hurt(n){state=G.damage(state,n);ship.shake=1;}
function doJump(){
  const to=target.sys;state=G.jump(state,to);setSystem(to);
  const w=WORLD[to],main=Object.values(w.stations)[0];
  ship.pos.copy(main.pos).add(w.arrive);v1.copy(main.pos).sub(ship.pos).normalize();ship.q.setFromUnitVectors(v2.set(0,0,-1),v1);
  ship.vel.copy(v1).multiplyScalar(200);ship.cruise='off';ship.jump='off';ship.cool=10;pickTarget();
  note('Saavuit '+G.systemOf(to).name+'-järjestelmään. Polttoainetta '+state.fuel+'/'+G.TANK+'.');
}
function startInterdiction(){
  forward(fw);v1.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).cross(fw).normalize();
  const ang=.7+Math.random()*.5;ship.inter={dir:fw.clone().multiplyScalar(Math.cos(ang)).addScaledVector(v1,Math.sin(ang)).normalize(),drift:new T.Vector3(),esc:0,pir:0};
  note('Merirosvo keskeyttää! Pidä vihreä pakosuunta tähtäimessä.');ship.shake=1;
}
function step(dt){
  const k=input.keys;
  const sx=Math.max(-1,Math.min(1,input.sx+(k.a?-1:0)+(k.d?1:0))),sy=Math.max(-1,Math.min(1,input.sy+(k.w?1:0)+(k.s?-1:0))),roll=input.roll+(k.q?-1:0)+(k.e?1:0);
  if(k.r)ship.throttle=Math.min(1,ship.throttle+dt*.6);if(k.f)ship.throttle=Math.max(-.25,ship.throttle-dt*.6);
  v1.set((invert?-sy:sy)*1.15,-sx*.85,-roll*1.8-sx*.25);ship.rate.lerp(v1,Math.min(1,dt*4));
  q1.setFromEuler(e1.set(ship.rate.x*dt,ship.rate.y*dt,ship.rate.z*dt,'XYZ'));ship.q.multiply(q1).normalize();
  forward(fw);
  ship.cool=Math.max(0,ship.cool-dt);
  if(ship.cruise==='charge'){ship.charge+=dt;if(ship.charge>=2){ship.cruise='on';ship.cv=Math.max(ship.vel.length(),400);}}
  if(ship.cruise==='on'){
    const tgt=Math.max(.15,ship.throttle)*Math.min(60000,Math.max(900,nearest()*.38))*G.driveFactor(state);
    ship.cv+=(tgt-ship.cv)*Math.min(1,dt*1.1);
    if(ship.inter){const I=ship.inter;ship.cv=Math.min(ship.cv,2500);
      I.drift.x+=(Math.random()-.5)*dt*1.2;I.drift.y+=(Math.random()-.5)*dt*1.2;I.drift.z+=(Math.random()-.5)*dt*1.2;I.drift.multiplyScalar(.98);
      I.dir.addScaledVector(I.drift,dt*.35).normalize();
      if(fw.angleTo(I.dir)<.15)I.esc+=dt/4;
      I.pir+=dt/9*(.6+.4*G.shieldFactor(state));
      if(I.esc>=1){ship.inter=null;ship.cool=25;state=G.escaped(state);note('Pakenit merirosvolta!');}
      else if(I.pir>=1){ship.inter=null;ship.cool=40;const before=G.used(state);state=G.pirateLoss(state);cargoVal=G.cargoValue(state);ship.cruise='off';ship.vel.copy(fw).multiplyScalar(150);ship.shake=1;
        note(before>G.used(state)?'Merirosvo vei osan lastista ja vaurioitti runkoa.':'Merirosvo vaurioitti runkoa.');}
    }else if(ship.cool<=0&&Math.random()<G.pirateChance(state,sys,dt,cargoVal))startInterdiction();
    if(ship.cruise==='on')ship.vel.copy(fw).multiplyScalar(ship.cv);
    const ds=stationDist(),dp=ship.pos.distanceTo(WORLD[sys].planet.pos)-WORLD[sys].planet.r;
    if(dp<1800||ds<900){ship.cruise='off';ship.inter=null;ship.vel.copy(fw).multiplyScalar(MAXV*.6);hurt(12);note('Hätäpudotus matkalennosta liian läheltä!');}
  }else{
    const want=ship.throttle>=0?ship.throttle*MAXV:ship.throttle/.25*REV;
    v1.copy(fw).multiplyScalar(want);ship.vel.lerp(v1,Math.min(1,dt*1.2));
  }
  if(ship.jump==='charge'){
    if(target.kind!=='jump'||ship.inter){ship.jump='off';}
    else{const ang=fw.angleTo(WORLD[sys].jumpDir);if(ang<.26){ship.jcharge+=dt;if(ship.jcharge>=4){doJump();}}else ship.jcharge=Math.max(0,ship.jcharge-dt*2);}
  }
  ship.pos.addScaledVector(ship.vel,dt);ship.t+=dt;
  ship.shake=Math.max(0,ship.shake-dt*2);ship.noteT=Math.max(0,ship.noteT-dt);
  collide();
  // Telakointi
  for(const S of STATION_LIST){if(S.sys!==sys)continue;const o=S.o,id=S.id;
    v1.copy(ship.pos).applyMatrix4(o.inv);const rad=Math.hypot(v1.x,v1.y);
    if(rad<44&&v1.z<200&&v1.z>110){const sp=ship.vel.length();
      if(sp<40){arrive(id);return;}
      ship.vel.multiplyScalar(-.4);hurt(15);note('Liian kova vauhti telakkaan!');}}
  if(state.hull<=0){state=G.wreck(G.tick(state,ship.t));save();showDock('Alus hajosi. Se hinattiin asemalle, ja oma lasti menetettiin. Tehtävälasti säilyi.');}
}
function bounce(nx,ny,nz,depth,scale){
  v3.set(nx,ny,nz);ship.pos.addScaledVector(v3,depth+1);const v=ship.vel.dot(v3);
  if(v<0){ship.vel.addScaledVector(v3,-1.6*v);hurt(Math.min(35,3+Math.abs(v)*scale));if(ship.cruise!=='off'){ship.cruise='off';ship.inter=null;}}
}
function collide(){
  const R=12;
  for(const S of STATION_LIST){if(S.sys!==sys)continue;const o=S.o;
    if(ship.pos.distanceToSquared(o.group.position)>9e5)continue;
    const p=v1.copy(ship.pos).applyMatrix4(o.inv),rad=Math.hypot(p.x,p.y);
    if(Math.abs(p.z)<200+R&&rad<70+R&&!(rad<46-R*.4&&p.z>110)){
      if(p.z>110&&p.z<200&&rad<46)continue;
      const outZ=200+R-Math.abs(p.z),outR=70+R-rad;
      if(outZ<outR)v2.set(0,0,Math.sign(p.z)||1);else v2.set(p.x,p.y,0).normalize();
      v2.applyQuaternion(o.q);bounce(v2.x,v2.y,v2.z,Math.min(outZ,outR),.12);continue;}
    v2.set(p.x,p.y,0).setLength(420);v2.subVectors(p,v2);const dl=v2.length();
    if(dl<48+R){v2.normalize().applyQuaternion(o.q);bounce(v2.x,v2.y,v2.z,48+R-dl,.15);}
  }
  for(const r of rocks[sys]){const rr=r.userData.r*1.1+R;if(Math.abs(ship.pos.x-r.position.x)>rr)continue;
    v2.subVectors(ship.pos,r.position);const l=v2.length();if(l<rr){v2.normalize();bounce(v2.x,v2.y,v2.z,rr-l,.2);}}
  const P=WORLD[sys].planet;v2.subVectors(ship.pos,P.pos);const dp=v2.length()-P.r;
  if(dp<40){v2.normalize();bounce(v2.x,v2.y,v2.z,40-dp,.3);}
}
function arrive(id){
  const t=ship.t,{state:s,paid}=G.dock(G.tick(state,t),id,t);state=s;save();
  const lines=paid.map(c=>'Toimitettu: '+G.good(c.good).name+' '+c.qty+' → +'+c.pay+' cr'+(c.pay>c.reward?' (aikabonus)':''));
  showDock(lines.join('\n')||('Telakoitu ajassa '+fmt(t)+'.'));
}

// ---------- Asemanäkymä ----------
let tab='jobs';
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
function btn(text,fn,cls,dis){const b=el('button',cls,text);b.type='button';b.disabled=!!dis;b.addEventListener('click',fn);return b;}
function change(next,msg){if(next!==state){state=next;save();}if(msg)$('report').textContent=msg;renderDock();}
function showDock(report){mode='dock';const S=G.station(state.at);setSystem(S.system);
  const st=WORLD[sys].stations[state.at];ship.pos.copy(st.pos).addScaledVector(st.face,150);ship.q.setFromUnitVectors(v1.set(0,0,-1),st.face);ship.vel.set(0,0,0);
  ship.cruise='off';ship.jump='off';ship.inter=null;
  $('report').textContent=report||'';$('dock').hidden=false;document.body.className='docked';$('msg').classList.add('hide');renderDock();}
function renderDock(){
  const S=G.station(state.at);$('stName').textContent=S.name;$('stType').textContent=S.type+' · '+G.systemOf(S.system).name;
  $('stRes').textContent=state.credits+' cr\nruuma '+G.used(state)+'/'+G.holdSize(state)+'\n⛽ '+state.fuel+'/'+G.TANK+' · ⛨ '+Math.round(state.hull)+' %';
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  const pane=$('pane');pane.replaceChildren();
  if(tab==='jobs'){
    pane.append(el('h2','','Kyydissä'));
    if(!state.contracts.length)pane.append(el('p','sub','Ei tehtäviä. Ota enintään kolme kerrallaan.'));
    for(const c of state.contracts){const card=el('div','card'),to=G.station(c.to);
      card.append(el('strong','',G.good(c.good).name+' '+c.qty+' → '+to.name));
      const left=c.limit-c.elapsed;card.append(el('div','sub',(left>0?'Bonusaikaa '+fmt(left)+' lentoa':'Bonusaika mennyt')+' · '+c.reward+' cr'+(left>0?' (+50 %)':'')));
      const a=el('div','act');a.append(btn('Peru',()=>change(G.abandon(state,c.id),'Tehtävä peruttu.')));card.append(a);pane.append(card);}
    pane.append(el('h2','','Tehtävätaulu'));
    for(const c of G.board(state)){const card=el('div','card'),to=G.station(c.to),taken=state.contracts.some(x=>x.id===c.id);
      const t=el('strong','',G.good(c.good).name+' '+c.qty+' → '+to.name);card.append(t);
      const sub=el('div','sub');sub.append((to.system!==S.system?'Hyppy '+G.systemOf(to.system).name+'an · ':'')+'bonus alle '+fmt(c.limit)+' · ');
      const pay=el('span','pay',c.reward+' cr');sub.append(pay);if(c.danger){sub.append(' · ');sub.append(el('span','danger','merirosvoja'));}card.append(sub);
      const a=el('div','act');a.append(btn(taken?'Otettu':'Ota',()=>change(G.accept(state,c.id),'Lasti ladattu: '+G.good(c.good).name+' '+c.qty+'.'),'go',taken||c.qty>G.free(state)||state.contracts.length>=3));card.append(a);pane.append(card);}
  }else if(tab==='market'){
    const h=el('div','mk mkhead');h.append(el('span','','Tavara'),el('span','q','Kpl'),el('span','','Osta'),el('span','','Myy'));pane.append(h);
    for(const g of G.GOODS){const row=el('div','mk'),n=el('div','n',g.name),f=S.factors[g.id];
      n.append(el('small','',f<1?'tuotetaan täällä':f>1?'kysyntää':'tavallinen'));
      const have=state.cargo[g.id]||0,bp=G.buyPrice(state,S.id,g.id),sp=G.sellPrice(state,S.id,g.id);
      row.append(n,el('span','q',String(have)),
        btn(bp+' cr',()=>change(G.buy(state,g.id,1)),'buy',G.free(state)<1||state.credits<bp),
        btn(sp+' cr',()=>change(G.sell(state,g.id,1)),'sell',!have));pane.append(row);}
    pane.append(el('p','sub','Osta halvalla siellä, missä tavaraa tuotetaan, ja myy siellä, missä sille on kysyntää. Myyminen samaan paikkaan laskee hintaa hetkeksi.'));
  }else{
    const card=(title,sub,label,fn,dis)=>{const c=el('div','card');c.append(el('strong','',title),el('div','sub',sub));const a=el('div','act');a.append(btn(label,fn,'go',dis));c.append(a);pane.append(c);};
    card('Polttoaine '+state.fuel+'/'+G.TANK,'Yksi hyppy järjestelmien välillä vie yhden yksikön. '+G.FUEL_PRICE+' cr/yksikkö.','Tankkaa',()=>change(G.refuel(state),'Tankattu.'),state.fuel>=G.TANK);
    card('Runko '+Math.round(state.hull)+' %',G.REPAIR_PRICE+' cr per prosentti.','Korjaa',()=>change(G.repair(state),'Runko korjattu.'),state.hull>=100);
    for(const [k,U] of Object.entries(G.UPGRADES)){const l=state.up[k],max=l>=U.values.length-1;
      const desc=k==='hold'?'Ruuma '+U.values[l]+(max?'':' → '+U.values[l+1])+' yksikköä':k==='shield'?'Vahinko '+Math.round(U.values[l]*100)+' %'+(max?'':' → '+Math.round(U.values[l+1]*100)+' %')+', merirosvo hitaampi':'Matkalento ×'+U.values[l]+(max?'':' → ×'+U.values[l+1]);
      card(U.name+' '+(l+1)+'/'+U.values.length,desc,max?'Maksimi':U.costs[l+1]+' cr',()=>change(G.upgrade(state,k),U.name+' päivitetty.'),max||state.credits<U.costs[l+1]);}
    pane.append(el('p','sub','Toimitetut tehtävät: '+state.stats.delivered+' · merirosvot: '+state.stats.pirates+', pakoja '+state.stats.escaped+(state.stats.best!=null?' · nopein toimituslento '+fmt(state.stats.best):'')+' · varallisuus '+G.worth(state)+' cr'));
  }
}
document.querySelectorAll('#tabs button').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab;renderDock();}));
$('launch').addEventListener('click',launch);

// ---------- HUD ----------
const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const dist=d=>d>=1000?(d/1000).toFixed(d>=1e5?0:1)+' km':Math.round(d)+' m';
const speed=v=>v>=1000?(v/1000).toFixed(1)+' km/s':Math.round(v)+' m/s';
let hudTick=0;
function drawHud(){
  hx.clearRect(0,0,W,H);if(mode!=='fly')return;
  const cx=W/2,cy=H/2;
  hx.strokeStyle='#ffb02e33';hx.lineWidth=2;hx.beginPath();hx.moveTo(0,H*.06);hx.lineTo(W*.18,H*.13);hx.moveTo(W,H*.06);hx.lineTo(W*.82,H*.13);hx.stroke();
  hx.strokeStyle='#ffcf73';hx.lineWidth=1.5;hx.beginPath();hx.arc(cx,cy,14,0,7);hx.moveTo(cx-26,cy);hx.lineTo(cx-18,cy);hx.moveTo(cx+18,cy);hx.lineTo(cx+26,cy);hx.moveTo(cx,cy-26);hx.lineTo(cx,cy-18);hx.stroke();
  hx.font='600 11px ui-monospace,monospace';hx.textAlign='center';
  marker(targetPoint(v1),target.kind==='jump'?'#ffcf73':'#4aa3ff',target.name,target.kind==='jump'?'⛽ '+state.fuel+'/'+G.TANK:dist(ship.pos.distanceTo(v1)));
  if(ship.inter){const I=ship.inter;v2.copy(ship.pos).addScaledVector(I.dir,1e5);marker(v2,'#58ff9a','PAKO','',.62);
    bar(cx-80,cy+50,160,'PAKO',I.esc,'#58ff9a');bar(cx-80,cy+72,160,'MERIROSVO',I.pir,'#ff7a6b');}
  if(ship.cruise==='charge')txt('MATKALENTO LATAUTUU '+Math.round(ship.charge/2*100)+' %','#4aa3ff',cy-46);
  if(ship.jump==='charge')txt(fw.angleTo(WORLD[sys].jumpDir)<.26?'HYPPY LATAUTUU '+Math.round(ship.jcharge/4*100)+' %':'KÄÄNNY HYPPYKOHTEESEEN','#ffcf73',cy-62);
  if(ship.cruise==='on'){txt('MATKALENTO · '+speed(ship.cv),'#4aa3ff',cy-46);
    if(target.kind==='station'&&ship.pos.distanceTo(target.pos)<9000)txt('KOHDE LÄHELLÄ: PUDOTA MATKALENNOSTA','#58ff9a',cy+100);
    hx.strokeStyle='#ffffff22';hx.lineWidth=1;for(let i=0;i<24;i++){const a=i/24*6.283+ship.t,r1=60+((ship.t*300+i*47)%(Math.max(W,H)*.6));hx.beginPath();hx.moveTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1);hx.lineTo(cx+Math.cos(a)*(r1+30),cy+Math.sin(a)*(r1+30));hx.stroke();}}
  if(ship.noteT>0){hx.font='600 13px system-ui';txt(ship.note,'#ffcf73',H*.64);}
  if(target.kind==='station'&&ship.cruise==='off'&&ship.pos.distanceTo(target.pos)<1500){const sp=ship.vel.length();hx.font='600 13px ui-monospace,monospace';txt('TELAKOINTI '+Math.round(sp)+' m/s (raja 40)',sp<40?'#58ff9a':'#ff7a6b',H*.64+20);}
}
function txt(t,c,y){hx.fillStyle=c;hx.fillText(t,W/2,y);}
function bar(x,y,w,label,f,c){hx.fillStyle='#0008';hx.fillRect(x,y,w,14);hx.fillStyle=c;hx.fillRect(x,y,w*Math.min(1,f),14);hx.fillStyle='#fff';hx.font='600 10px ui-monospace,monospace';hx.fillText(label,x+w/2,y+11);}
function marker(p,color,name,sub,rf=1){
  const cx=W/2,cy=H/2;v3.copy(p).project(cam);v2.subVectors(p,ship.pos);const behind=v2.dot(fw)<0;
  const sx=(v3.x*.5+.5)*W,sy=(-v3.y*.5+.5)*H,on=!behind&&sx>30&&sx<W-30&&sy>90&&sy<H-200;
  hx.fillStyle=hx.strokeStyle=color;hx.font='600 11px ui-monospace,monospace';
  if(on){hx.lineWidth=2;const s=16;hx.beginPath();for(const [a,b] of CORNERS){hx.moveTo(sx+a*s,sy+b*s*.4);hx.lineTo(sx+a*s,sy+b*s);hx.lineTo(sx+a*s*.4,sy+b*s);}hx.stroke();hx.fillText(name,sx,sy-24);if(sub)hx.fillText(sub,sx,sy+32);}
  else{let ax=sx-cx,ay=sy-cy;if(behind){ax=-ax;ay=-ay;if(Math.hypot(ax,ay)<1)ay=1;}const a=Math.atan2(ay,ax),R=Math.min(W*.42,H*.28)*rf,px=cx+Math.cos(a)*R,py=cy+Math.sin(a)*R;
    hx.save();hx.translate(px,py);hx.rotate(a);hx.beginPath();hx.moveTo(14,0);hx.lineTo(-6,-9);hx.lineTo(-6,9);hx.fill();hx.restore();hx.fillText(sub||name,px,py+(Math.sin(a)>0?-16:24));}
}
const CORNERS=[[-1,-1],[1,-1],[1,1],[-1,1]];
function hudText(){
  if(mode!=='fly')return;if((hudTick=(hudTick+1)%6))return;
  const sp=ship.cruise==='on'?ship.cv:ship.vel.length();
  $('stats').textContent=speed(sp)+'\nkaasu '+Math.round(ship.throttle*100)+' %\nrunko '+Math.round(state.hull)+' %\n'+fmt(ship.t);
  $('goal').textContent=state.contracts.length?state.contracts.map(c=>{const l=c.limit-c.elapsed-ship.t;return G.good(c.good).name+' '+c.qty+' → '+G.station(c.to).name+(l>0?' · bonus '+fmt(l):'');}).join('\n')
    :'Ei tehtävää. Lennä asemalle ja ota rahtia tai käy kauppaa.';
  $('target').textContent='KOHDE ▸ '+target.name;
  const z=.25/1.25,tf=$('thrFill');$('thrZero').style.bottom=(z*100)+'%';
  if(ship.throttle>=0){tf.style.bottom=(z*100)+'%';tf.style.height=(ship.throttle/1.25*100)+'%';tf.style.background='#ffb02e88';}
  else{tf.style.bottom=((z+ship.throttle/1.25)*100)+'%';tf.style.height=(-ship.throttle/1.25*100)+'%';tf.style.background='#ff7a6b88';}
  const c=$('cruise');c.classList.toggle('on',ship.cruise!=='off');c.textContent=ship.cruise==='off'?'MATKALENTO':ship.cruise==='charge'?'LATAUTUU…':'PUDOTA';
  const j=$('jump');j.hidden=target.kind!=='jump';j.classList.toggle('on',ship.jump!=='off');j.textContent=ship.jump==='off'?'HYPPY ⛽'+state.fuel:'PERU HYPPY';
}

// ---------- Silmukka ----------
let last=0;
function frame(now){const dt=Math.min(.05,(now-last)/1000||0);last=now;
  if(mode==='fly')step(dt);
  for(const S of STATION_LIST)S.o.group.userData.ring.rotation.z+=dt*.12;
  for(const r of rocks[sys])r.rotation.y+=r.userData.spin*dt;
  cam.position.copy(ship.pos);cam.quaternion.copy(ship.q);
  if(ship.shake>0){cam.position.x+=(Math.random()-.5)*ship.shake*3;cam.position.y+=(Math.random()-.5)*ship.shake*3;}
  sky.position.copy(cam.position);forward(fw);
  renderer.render(scene,cam);drawHud();hudText();
  requestAnimationFrame(frame);}

// ---------- Ohjaimet ----------
const stick=$('stick'),knob=$('knob');
function stickMove(e){const r=stick.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/(r.width/2),y=(e.clientY-r.top-r.height/2)/(r.height/2);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}const k=r.width*.31;knob.style.transform='translate('+x*k+'px,'+y*k+'px)';const dz=v=>Math.abs(v)<.08?0:v;input.sx=dz(x);input.sy=dz(y);}
stick.addEventListener('pointerdown',e=>{e.preventDefault();stick.setPointerCapture(e.pointerId);stickMove(e);});
stick.addEventListener('pointermove',e=>{if(stick.hasPointerCapture(e.pointerId))stickMove(e);});
for(const ev of ['pointerup','pointercancel'])stick.addEventListener(ev,()=>{input.sx=input.sy=0;knob.style.transform='';});
const thr=$('thr');function thrMove(e){const r=thr.getBoundingClientRect(),f=1-(e.clientY-r.top)/r.height;let t=f*1.25-.25;if(Math.abs(t)<.04)t=0;ship.throttle=Math.max(-.25,Math.min(1,t));}
thr.addEventListener('pointerdown',e=>{e.preventDefault();thr.setPointerCapture(e.pointerId);thrMove(e);});
thr.addEventListener('pointermove',e=>{if(thr.hasPointerCapture(e.pointerId))thrMove(e);});
for(const [id,v] of [['rl',-1],['rr',1]]){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();input.roll=v;b.setPointerCapture(e.pointerId);});for(const ev of ['pointerup','pointercancel'])b.addEventListener(ev,()=>input.roll=0);}
$('cruise').addEventListener('click',setCruise);$('jump').addEventListener('click',setJump);
$('target').addEventListener('click',()=>{if(mode==='fly'){cycleTarget();ship.jump='off';}});
$('inv').addEventListener('click',()=>{invert=!invert;$('inv').textContent=invert?'Työntö = nokka ylös':'Veto = nokka ylös';});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();input.keys[k]=true;if(k==='c')setCruise();if(k==='j')setJump();if(k==='t'&&mode==='fly'){cycleTarget();ship.jump='off';}});
addEventListener('keyup',e=>{input.keys[e.key.toLowerCase()]=false;});
$('go').addEventListener('click',()=>showDock(state.stats.delivered?'Tervetuloa takaisin.':'Tervetuloa! Ota ensimmäinen rahtitehtävä tehtävätaulusta.'));
setSystem(G.station(state.at).system);
{const st=WORLD[sys].stations[state.at];ship.pos.copy(st.pos).addScaledVector(st.face,900).add(v1.set(300,200,0));ship.q.setFromUnitVectors(v2.set(0,0,-1),v3.copy(st.pos).sub(ship.pos).normalize());}
$('load').textContent='';
window.__rahti={ship,get state(){return state;},set state(v){state=v;},get sys(){return sys;},get target(){return target;},T,WORLD,stationObj,arrive,launch,startInterdiction,setJump,cycleTarget};
requestAnimationFrame(frame);
