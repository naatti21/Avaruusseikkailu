// Avaruusseikkailu 0.3: flight, combat, scanning, HUD and station screens.
// Rules live in game.mjs and scenery in world.mjs.
import * as G from './game.mjs';
import {buildWorld} from './world.mjs';

const $=id=>document.getElementById(id);
const T=window.THREE;
if(!T){$('load').textContent='3D-kirjasto ei latautunut. Lataa sivu uudelleen.';throw new Error('three.js missing');}
const params=new URLSearchParams(location.search);
const LOW=params.get('q')==='low',SHOW_FPS=params.has('fps');

// ---------- Save ----------
let state;try{state=G.restore(localStorage.getItem(G.STORE));}catch{state=G.initialState();}
function save(){try{localStorage.setItem(G.STORE,JSON.stringify(state));}catch{}}

// ---------- Rendering ----------
const renderer=new T.WebGLRenderer({canvas:$('gl'),antialias:!LOW,logarithmicDepthBuffer:true,powerPreference:'high-performance'});
const MAX_PR=Math.min(devicePixelRatio||1,LOW?1:2);let pr=MAX_PR;renderer.setPixelRatio(pr);
const world=buildWorld(T,G,{low:LOW}),scene=world.scene,WORLD=world.WORLD,stationObj=world.stationObj;
const cam=new T.PerspectiveCamera(70,1,.5,3e6);
const hud=$('hud'),hx=hud.getContext('2d');
let W=0,H=0;
function resize(){W=innerWidth;H=innerHeight;const d=Math.min(devicePixelRatio||1,2);renderer.setSize(W,H,false);cam.aspect=W/H;cam.fov=W<H?80:65;cam.updateProjectionMatrix();hud.width=W*d;hud.height=H*d;hx.setTransform(d,0,0,d,0,0);}
addEventListener('resize',resize);resize();

// ---------- Scratch objects: nothing is allocated in the game loop ----------
const v1=new T.Vector3(),v2=new T.Vector3(),v3=new T.Vector3(),v4=new T.Vector3(),fw=new T.Vector3(),up=new T.Vector3(),q1=new T.Quaternion(),e1=new T.Euler(),m4=new T.Matrix4();
const NEG_Z=new T.Vector3(0,0,-1),Y=new T.Vector3(0,1,0);

// ---------- Flight state ----------
const MAXV=250,REV=60,LASER_RANGE=1600;
const ship={pos:new T.Vector3(),vel:new T.Vector3(),q:new T.Quaternion(),rate:new T.Vector3(),throttle:0,cruise:'off',charge:0,cv:0,t:0,shake:0,
  jump:'off',jcharge:0,inter:null,cool:20,note:'',noteT:0,heat:0,hot:false,firing:false,hitT:0,scan:0,sigCool:30,turn:0};
let cargoVal=0,risk=0,sys=state.system||'kestrel',target=null,targetIdx=0,targets=[],mode='intro',invert=false,chase=false,orbitA=0;
const input={sx:0,sy:0,roll:0,fire:false,keys:{}};
const forward=out=>out.copy(NEG_Z).applyQuaternion(ship.q);
function note(t,sec=3.5){ship.note=t;ship.noteT=sec;}
function hurt(n){state=G.damage(state,n);ship.shake=Math.min(1,ship.shake+.6);}

// Player ship model (shown in the outside camera).
let myModel=null;
function buildMyModel(){if(myModel)scene.remove(myModel);myModel=world.shipModel(state.ship);myModel.visible=false;scene.add(myModel);}
buildMyModel();

// Speed dust around the camera: gives a sense of motion at normal speed.
const DUST=LOW?120:220,dustPos=new Float32Array(DUST*3);
{for(let i=0;i<DUST*3;i++)dustPos[i]=(Math.random()-.5)*400;}
const dustGeo=new T.BufferGeometry();dustGeo.setAttribute('position',new T.BufferAttribute(dustPos,3));
const dust=new T.Points(dustGeo,new T.PointsMaterial({color:0x9fb3d6,size:1.6,sizeAttenuation:false,transparent:true,opacity:.6,depthWrite:false}));dust.frustumCulled=false;scene.add(dust);
function updateDust(){
  const p=cam.position;for(let i=0;i<DUST;i++){for(let k=0;k<3;k++){const j=i*3+k,c=k===0?p.x:k===1?p.y:p.z;let d=dustPos[j]-c;if(d>200)dustPos[j]-=400;else if(d<-200)dustPos[j]+=400;}}
  dustGeo.attributes.position.needsUpdate=true;
}

// ---------- Pools: enemies, canisters, beams, explosions ----------
const enemies=[];
for(const kind of ['pirate','pirate','pirate','police']){const m=world.shipModel(kind);m.visible=false;scene.add(m);
  enemies.push({kind,base:kind,mesh:m,active:false,pos:m.position,q:m.quaternion,hp:0,max:0,fireT:0,side:new T.Vector3(),sideT:0,flee:0,contract:null,firing:false,looted:false});}
function spawnEnemy(kind,at,contract=null){
  const e=enemies.find(x=>!x.active&&(kind==='police'?x.base==='police':x.base==='pirate'));if(!e)return null;
  e.kind=kind;e.active=true;e.mesh.visible=true;e.pos.copy(at);e.max=e.hp=kind==='bounty'?130:kind==='police'?999:70;e.age=0;e.fireT=Math.random()*2;e.flee=0;e.contract=contract;e.firing=false;e.looted=false;e.scan=0;
  e.mesh.scale.setScalar(kind==='bounty'?1.35:1);
  v1.subVectors(ship.pos,at).normalize();m4.lookAt(at,v2.copy(at).add(v1),Y);e.q.setFromRotationMatrix(m4);
  return e;
}
function despawn(e){if(e.kind!=='police')ship.cool=G.calmAfterFight(ship.cool);
  // A wanted pirate that got away comes back to its site after two minutes.
  const back=e.kind==='bounty'&&e.contract?G.bountyReturnAt(state,e.contract,ship.t):null;if(back!=null){siteDone.delete(e.contract);siteRetry.set(e.contract,back);}
  e.active=false;e.mesh.visible=false;e.firing=false;enemyBeams[enemies.indexOf(e)].visible=false;}
const hostileNear=r=>enemies.some(e=>e.active&&e.kind!=='police'&&!e.flee&&e.pos.distanceTo(ship.pos)<r);

const canGeo=new T.OctahedronGeometry(6,0),canM={good:new T.MeshStandardMaterial({color:0x58ff9a,emissive:0x1a8040,metalness:.4,roughness:.4}),pod:new T.MeshStandardMaterial({color:0xffb02e,emissive:0x804010,metalness:.4,roughness:.4})};
const cans=[];
for(let i=0;i<14;i++){const m=new T.Mesh(canGeo,canM.good);m.visible=false;scene.add(m);cans.push({mesh:m,active:false,kind:'good',good:null,vel:new T.Vector3(),life:0,contract:null});}
function spawnCan(kind,at,good=null,contract=null){
  const c=cans.find(x=>!x.active);if(!c)return false;c.active=true;c.kind=kind;c.good=good;c.contract=contract;c.life=150;c.mesh.material=canM[kind];c.mesh.visible=true;
  c.mesh.position.copy(at).add(v1.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(60));c.vel.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(14);
  return true;
}
const beamGeo=new T.BoxGeometry(1,1,1);beamGeo.translate(0,0,-.5);
const mkBeam=color=>{const m=new T.Mesh(beamGeo,new T.MeshBasicMaterial({color,transparent:true,opacity:.9,blending:T.AdditiveBlending,depthWrite:false}));m.visible=false;m.frustumCulled=false;scene.add(m);return m;};
const myBeams=[mkBeam(0xffa23a),mkBeam(0xffa23a)],enemyBeams=enemies.map(e=>mkBeam(e.base==='police'?0x4aa3ff:0xff3a2a));
const spark=world.sprite(world.GLOW.orange,40);spark.visible=false;scene.add(spark);
function aimBeam(b,from,to,width){b.position.copy(from);b.lookAt(to);b.rotateY(Math.PI);const l=from.distanceTo(to);b.scale.set(width,width,l);b.visible=true;}
const booms=[];
for(let i=0;i<4;i++){const s=world.sprite(world.GLOW.orange,10);s.visible=false;scene.add(s);
  const n=40,pos=new Float32Array(n*3),vel=new Float32Array(n*3),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));
  const pts=new T.Points(g,new T.PointsMaterial({color:0xffc070,size:3,sizeAttenuation:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));pts.visible=false;pts.frustumCulled=false;scene.add(pts);
  booms.push({s,pts,pos,vel,t:9,size:0});}
function boom(at,size){
  const b=booms.reduce((a,x)=>x.t>a.t?x:a,booms[0]);b.t=0;b.size=size;b.s.position.copy(at);b.s.visible=b.pts.visible=true;
  for(let i=0;i<40;i++){b.pos[i*3]=at.x;b.pos[i*3+1]=at.y;b.pos[i*3+2]=at.z;b.vel[i*3]=(Math.random()-.5)*size*2;b.vel[i*3+1]=(Math.random()-.5)*size*2;b.vel[i*3+2]=(Math.random()-.5)*size*2;}
  b.pts.geometry.attributes.position.needsUpdate=true;ship.shake=Math.max(ship.shake,Math.min(1,size/150*Math.max(0,1-ship.pos.distanceTo(at)/2500)));
}
function updateBooms(dt){for(const b of booms){if(b.t>3)continue;b.t+=dt;const k=b.t;
  const s=b.size*(1+k*6)*Math.max(0,1-k/1.2);b.s.scale.set(s,s,1);b.s.visible=k<1.2;
  for(let i=0;i<120;i++)b.pos[i]+=b.vel[i]*dt;b.pts.geometry.attributes.position.needsUpdate=true;b.pts.material.opacity=Math.max(0,1-k/3);if(k>3)b.pts.visible=false;}}

// Station traffic: small ships flying in and out of each bay.
const traffic=[];
for(const id in stationObj){for(let i=0;i<2;i++){const m=world.shipModel(i?'muuli':'kiuru');m.visible=false;scene.add(m);traffic.push({id,m,t:i*25+Math.random()*10,dir:i?1:-1});}}
function updateTraffic(dt){for(const tr of traffic){const o=stationObj[tr.id];tr.m.visible=o.sys===sys;if(!tr.m.visible)continue;
  tr.t=(tr.t+dt)%50;const k=tr.t/50,d=tr.dir>0?300+k*4000:4300-k*4000;
  tr.m.position.copy(o.pos).addScaledVector(o.face,d);v1.copy(o.face).multiplyScalar(tr.dir);m4.lookAt(tr.m.position,v2.copy(tr.m.position).add(v1),Y);tr.m.quaternion.setFromRotationMatrix(m4);
  for(const e of tr.m.userData.engines)e.scale.setScalar(8);}}

// Scan beacon and derelict used by missions and signals.
const beacon=world.sprite(world.GLOW.blue,160);beacon.visible=false;scene.add(beacon);
const derelict=new T.Group();
{const m=new T.MeshStandardMaterial({color:0x6a6f78,metalness:.6,roughness:.7});const a=new T.Mesh(new T.BoxGeometry(30,18,70),m);a.rotation.set(.4,.2,.8);derelict.add(a);
 const b=new T.Mesh(new T.BoxGeometry(16,12,40),m);b.position.set(30,10,-30);b.rotation.set(1,.3,0);derelict.add(b);const l=world.sprite(world.GLOW.blue,40);l.position.set(0,12,0);derelict.add(l);}
derelict.visible=false;scene.add(derelict);
let signal=null;// {pos,life,seed,type,resolved}
const siteVec=new Map(),siteDone=new Set(),siteRetry=new Map();
function sitePoint(c){
  let v=siteVec.get(c.id);if(v)return v;const p=G.sitePos(c.site.seed),w=WORLD[c.site.sys];v=new T.Vector3(p[0],p[1],p[2]);
  const d=v.distanceTo(w.planet.pos);if(d<w.planet.r+8000)v.sub(w.planet.pos).setLength(w.planet.r+8000).add(w.planet.pos);
  siteVec.set(c.id,v);return v;
}

// ---------- Targets ----------
function nextHop(from,to){if(from===to)return null;const n=G.hops(from,to);return G.systemOf(from).links.find(l=>G.hops(l,to)===n-1)||null;}
function needSystem(){
  for(const c of state.contracts){if(c.site&&!c.done)return {sys:c.site.sys,c};}
  for(const c of state.contracts){if(c.done){const s=G.station(c.to).system;return {sys:s,c};}}
  return null;
}
function buildTargets(){
  const list=[];
  for(const c of state.contracts)if(c.site&&!c.done&&c.site.sys===sys)list.push({kind:'site',id:c.id,c,name:G.MISSION_TYPES[c.type].icon+' '+G.MISSION_TYPES[c.type].name,pos:sitePoint(c)});
  if(signal)list.push({kind:'signal',id:'signal',name:signal.resolved==='derelict'?'Hylky':'Tuntematon signaali',pos:signal.pos});
  const want=state.contracts.filter(c=>c.done).map(c=>c.to);
  const here=G.STATIONS.filter(s=>s.system===sys).sort((a,b)=>want.includes(b.id)-want.includes(a.id));
  for(const s of here)list.push({kind:'station',id:s.id,name:s.name,pos:stationObj[s.id].bay});
  for(const p of G.POIS)if(p.system===sys)list.push({kind:'poi',id:p.id,name:state.found.includes(p.id)?p.name+' ✓':'? Tuntematon kohde',pos:WORLD[sys].pois[p.id]});
  for(const to of G.systemOf(sys).links)list.push({kind:'jump',id:'jump-'+to,to,name:'Hyppy → '+G.systemOf(to).name});
  return list;
}
function pickTarget(keep){
  targets=buildTargets();let i=-1;
  if(keep&&target)i=targets.findIndex(t=>t.id===target.id);
  if(i<0){const need=needSystem();
    if(need&&need.sys!==sys){const hop=nextHop(sys,need.sys);i=targets.findIndex(t=>t.kind==='jump'&&t.to===hop);}
    else if(need&&need.c.site&&!need.c.done)i=targets.findIndex(t=>t.id===need.c.id);
    else if(need)i=targets.findIndex(t=>t.id===need.c.to);
    if(i<0)i=targets.findIndex(t=>t.kind==='station'&&t.id!==state.last);}
  targetIdx=Math.max(0,i);target=targets[targetIdx];ship.scan=0;
}
function cycleTarget(){targets=buildTargets();targetIdx=(targets.findIndex(t=>t.id===target?.id)+1)%targets.length;target=targets[targetIdx];ship.scan=0;ship.jump='off';}
function targetPoint(out){return target.kind==='jump'?out.copy(WORLD[sys].jumps[target.to]).multiplyScalar(1e6).add(ship.pos):out.copy(target.pos);}

function nearest(){const w=WORLD[sys];let d=ship.pos.distanceTo(w.planet.pos)-w.planet.r;
  for(const id in w.stations)d=Math.min(d,ship.pos.distanceTo(w.stations[id].pos));
  if(target&&target.kind!=='jump')d=Math.min(d,ship.pos.distanceTo(target.pos));return d;}
function stationDist(){let d=1e12;const w=WORLD[sys];for(const id in w.stations)d=Math.min(d,ship.pos.distanceTo(w.stations[id].pos));return d;}

// ---------- System changes, launch, jump ----------
function resetLocal(){for(const e of enemies)if(e.active)despawn(e);for(const c of cans){c.active=false;c.mesh.visible=false;}signal=null;derelict.visible=false;beacon.visible=false;siteDone.clear();siteRetry.clear();police.rolled=false;police.e=null;}
function setSystem(id){sys=id;world.setSystem(id);resetLocal();risk=G.danger(state,id);}
function launch(){
  const st=state.at;state=G.undock(state);setSystem(G.station(st).system);
  const o=stationObj[st];
  ship.pos.copy(o.pos).addScaledVector(o.face,330);ship.q.setFromUnitVectors(NEG_Z,o.face);
  ship.vel.copy(o.face).multiplyScalar(40);ship.rate.set(0,0,0);ship.throttle=.15;ship.cruise='off';ship.jump='off';ship.inter=null;ship.t=0;ship.cool=20;ship.heat=0;ship.hot=false;ship.sigCool=25;
  cargoVal=G.cargoValue(state);ship.cv=0;pickTarget();mode='fly';$('dock').hidden=true;document.body.className='';hudTick=0;
  note(target.kind==='jump'?'Lennä ulos ja hyppää: käänny kohteeseen ja paina HYPPY.':'Käänny kohdenuolen suuntaan ja aktivoi matkalento.');
}
function setCruise(){
  if(mode!=='fly'||ship.inter)return;
  if(ship.cruise==='off'){if(stationDist()<1200){note('Liian lähellä asemaa matkalennolle (alle 1,2 km).');return;}
    if(hostileNear(3000)){note('Vihollinen lähellä: matkalento estetty. Taistele tai lennä yli 3 km päähän.');return;}
    ship.cruise='charge';ship.charge=0;}
  else if(ship.cruise==='charge'){ship.cruise='off';}
  else{const fast=ship.cv>6000;ship.cruise='off';ship.vel.copy(forward(v1)).multiplyScalar(Math.min(MAXV,ship.cv));
    ship.cv=0;if(fast){hurt(8);note('Liian nopea pudotus! Runko otti iskua.');}}
}
function setJump(){
  if(mode!=='fly'||!target||target.kind!=='jump'||ship.inter)return;
  if(ship.jump!=='off'){ship.jump='off';return;}
  if(state.fuel<1){note('Polttoaine loppu. Tankkaa asemalla.');return;}
  if(stationDist()<5000){note('Hyppyyn pitää olla yli 5 km asemasta.');return;}
  if(hostileNear(3000)){note('Vihollinen lähellä: hyppy estetty.');return;}
  ship.jump='charge';ship.jcharge=0;
}
function doJump(){
  const to=target.to,cool0=ship.cool;state=G.jump(state,to);setSystem(to);
  const w=WORLD[to],main=Object.values(w.stations)[0];
  ship.pos.copy(main.pos).add(w.arrive);v1.copy(main.pos).sub(ship.pos).normalize();ship.q.setFromUnitVectors(NEG_Z,v1);
  ship.vel.copy(v1).multiplyScalar(200);ship.cruise='off';ship.jump='off';ship.cool=G.calmAfterJump(cool0);ship.sigCool=20;pickTarget();boom(v2.copy(ship.pos).addScaledVector(v1,400),120);
  note('Saavuit '+G.systemOf(to).name+'-järjestelmään. '+G.systemOf(to).desc,5);
}
function startInterdiction(){
  forward(fw);v1.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).cross(fw).normalize();
  const ang=.7+Math.random()*.5;ship.inter={dir:fw.clone().multiplyScalar(Math.cos(ang)).addScaledVector(v1,Math.sin(ang)).normalize(),drift:new T.Vector3(),esc:0,pir:0};
  note('Merirosvo keskeyttää! Pidä vihreä pakosuunta tähtäimessä.');ship.shake=1;
}

// ---------- Police scans (lawful systems, contraband aboard) ----------
const police={rolled:false,e:null,p:0,st:null};
function updatePolice(dt){
  // A patrol is only called in while approaching the selected station; once it is
  // scanning, it keeps scanning whatever the player selects.
  if(!police.e&&target&&target.kind==='station'){
    const d=ship.pos.distanceTo(stationObj[target.id].pos);
    if(d>14000)police.rolled=false;
    else if(!police.rolled&&d<8000&&ship.cruise==='off'){police.rolled=true;
      if(Math.random()<G.scanRisk(state,sys)){police.st=target.id;v1.copy(stationObj[target.id].pos).lerp(ship.pos,.4).add(v2.set(300,200,0));police.e=spawnEnemy('police',v1);police.p=0;if(police.e)note('Tullipartio lähestyy skannaamaan. Telakoidu ennen kuin skannaus valmistuu!',4);}}}
  if(police.e&&ship.pos.distanceTo(stationObj[police.st].pos)>14000){despawn(police.e);police.e=null;police.rolled=false;return;}
  const e=police.e;if(!e||!e.active)return;
  if(e.pos.distanceTo(ship.pos)<2500){police.p+=dt/11;e.firing=true;
    if(police.p>=1){const fine=Math.min(state.credits,G.contraband(state)*G.good('contra').base*2);state=G.confiscate(state);cargoVal=G.cargoValue(state);save();note('Tulli takavarikoi salakuljetuslastin. Sakko '+fine+' cr.',5);e.flee=8;police.e=null;pickTarget(true);}}
  else e.firing=false;
}

// ---------- Main step ----------
function step(dt){
  const k=input.keys,ag=G.agility(state);
  const sx=Math.max(-1,Math.min(1,input.sx+(k.a?-1:0)+(k.d?1:0))),sy=Math.max(-1,Math.min(1,input.sy+(k.w?1:0)+(k.s?-1:0))),roll=input.roll+(k.q?-1:0)+(k.e?1:0);
  if(k.r)ship.throttle=Math.min(1,ship.throttle+dt*.6);if(k.f)ship.throttle=Math.max(-.25,ship.throttle-dt*.6);
  v1.set((invert?-sy:sy)*1.15*ag,-sx*.85*ag,(-roll*1.8-sx*.25)*ag);ship.rate.lerp(v1,Math.min(1,dt*4));ship.turn=ship.rate.length();
  q1.setFromEuler(e1.set(ship.rate.x*dt,ship.rate.y*dt,ship.rate.z*dt,'XYZ'));ship.q.multiply(q1).normalize();
  forward(fw);
  ship.cool=Math.max(0,ship.cool-dt);ship.sigCool=Math.max(0,ship.sigCool-dt);
  if(ship.cruise==='charge'){ship.charge+=dt;if(hostileNear(3000)){ship.cruise='off';note('Vihollinen lähellä: matkalento keskeytyi.');}else if(ship.charge>=2){ship.cruise='on';ship.cv=Math.max(ship.vel.length(),400);}}
  if(ship.cruise==='on'){
    const tgt=Math.max(.15,ship.throttle)*Math.min(60000,Math.max(900,nearest()*.38))*G.driveFactor(state);
    ship.cv+=(tgt-ship.cv)*Math.min(1,dt*1.1);
    if(ship.inter){const I=ship.inter;ship.cv=Math.min(ship.cv,2500);
      I.drift.x+=(Math.random()-.5)*dt*1.2;I.drift.y+=(Math.random()-.5)*dt*1.2;I.drift.z+=(Math.random()-.5)*dt*1.2;I.drift.multiplyScalar(.98);
      I.dir.addScaledVector(I.drift,dt*.35).normalize();
      if(fw.angleTo(I.dir)<.15)I.esc+=dt/4;
      I.pir+=dt/9*(.6+.4*G.shieldFactor(state));
      if(I.esc>=1){ship.inter=null;ship.cool=25;state=G.escaped(state);note('Pakenit merirosvolta!');}
      else if(I.pir>=1){ship.inter=null;ship.cool=40;ship.cruise='off';ship.vel.copy(fw).multiplyScalar(150);ship.shake=1;
        if(!hostileNear(1e9))spawnEnemy('pirate',v1.copy(ship.pos).addScaledVector(fw,900).add(v2.set(Math.random()-.5,Math.random()-.5,0).multiplyScalar(300)));
        note('Merirosvo pudotti sinut matkalennosta! Ammu se tai lennä yli 3 km päähän.',5);}
    }else if(ship.cool<=0&&Math.random()<G.pirateChance(state,sys,dt,cargoVal,risk))startInterdiction();
    // Unknown signals appear now and then during cruise.
    if(!signal&&ship.sigCool<=0&&Math.random()<dt*.012){const seed=(Math.random()*1e9)>>>0;
      signal={pos:new T.Vector3().copy(ship.pos).addScaledVector(fw,14000).add(v1.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(8000)),life:150,seed,resolved:null};
      const w=WORLD[sys];if(signal.pos.distanceTo(w.planet.pos)<w.planet.r+5000)signal=null;else{targets=buildTargets();note('Tuntematon signaali havaittu. Valitse se KOHDE-napista.',4);}}
    if(ship.cruise==='on')ship.vel.copy(fw).multiplyScalar(ship.cv);
    const ds=stationDist(),dp=ship.pos.distanceTo(WORLD[sys].planet.pos)-WORLD[sys].planet.r;
    if(dp<1800||ds<900){ship.cruise='off';ship.inter=null;ship.vel.copy(fw).multiplyScalar(MAXV*.6);hurt(12);note('Hätäpudotus matkalennosta liian läheltä!');}
  }else{
    const want=ship.throttle>=0?ship.throttle*MAXV:ship.throttle/.25*REV;
    v1.copy(fw).multiplyScalar(want);ship.vel.lerp(v1,Math.min(1,dt*1.2));
  }
  if(ship.jump==='charge'){
    if(target.kind!=='jump'||ship.inter){ship.jump='off';}
    else{const ang=fw.angleTo(WORLD[sys].jumps[target.to]);if(ang<.26){ship.jcharge+=dt;if(ship.jcharge>=4){doJump();return;}}else ship.jcharge=Math.max(0,ship.jcharge-dt*2);}
  }
  ship.pos.addScaledVector(ship.vel,dt);ship.t+=dt;
  ship.shake=Math.max(0,ship.shake-dt*2);ship.noteT=Math.max(0,ship.noteT-dt);
  collide();
  weapons(dt);updateEnemies(dt);updateCans(dt);updateSites(dt);updateSignal(dt);updatePolice(dt);scanning(dt);
  // Docking
  for(const id in stationObj){const o=stationObj[id];if(o.sys!==sys)continue;
    v1.copy(ship.pos).applyMatrix4(o.inv);const rad=Math.hypot(v1.x,v1.y);
    if(rad<44&&v1.z<200&&v1.z>110){const sp=ship.vel.length();
      if(sp<40){arrive(id);return;}
      ship.vel.multiplyScalar(-.4);hurt(15);note('Liian kova vauhti telakkaan!');}}
  if(state.hull<=0){boom(ship.pos,200);state=G.wreck(G.tick(state,ship.t));save();showDock('Alus hajosi. Se hinattiin asemalle, ja oma lasti menetettiin. Tehtävät säilyivät.');}
}

// ---------- Weapons ----------
// Aim assist: the hit cone widens by about 3 degrees so phone players can land hits.
function rayHit(c,r){v2.subVectors(c,ship.pos);const t=v2.dot(fw);if(t<0||t>LASER_RANGE)return -1;const rr=r+t*.05,d2=v2.lengthSq()-t*t;return d2<rr*rr?t:-1;}
function weapons(dt){
  const want=input.fire||input.keys[' '];
  if(ship.hot&&ship.heat<.3)ship.hot=false;
  ship.firing=want&&!ship.hot&&ship.cruise==='off'&&!ship.inter;
  if(!ship.firing){ship.heat=Math.max(0,ship.heat-dt*.35);myBeams[0].visible=myBeams[1].visible=spark.visible=false;return;}
  ship.heat+=dt*.4;if(ship.heat>=1){ship.hot=true;note('Laser ylikuumeni. Odota hetki.',2);}
  let best=LASER_RANGE,hitE=null,hitM=null;
  for(const e of enemies){if(!e.active||e.kind==='police')continue;const t=rayHit(e.pos,e.mesh.userData.radius*1.6*e.mesh.scale.x);if(t>=0&&t<best){best=t;hitE=e;}}
  for(const m of world.mines[sys]){if(!m.userData.alive)continue;const t=rayHit(m.position,m.userData.r);if(t>=0&&t<best){best=t;hitE=null;hitM=m;}}
  const dps=34*G.laserFactor(state);
  if(hitE){hitE.hp-=dps*dt;if(hitE.hp<=0)killEnemy(hitE);}
  if(hitM){hitM.userData.hp-=dps*dt*1.3;if(hitM.userData.hp<=0)breakRock(hitM);}
  v4.copy(ship.pos).addScaledVector(fw,best);
  up.set(0,1,0).applyQuaternion(ship.q);v3.set(1,0,0).applyQuaternion(ship.q);
  for(let i=0;i<2;i++){v1.copy(ship.pos).addScaledVector(v3,(i?1:-1)*(chase?7:3)).addScaledVector(up,chase?0:-2.2).addScaledVector(fw,chase?-4:14);aimBeam(myBeams[i],v1,v4,chase?.9:.28+Math.random()*.1);}
  spark.visible=!!(hitE||hitM);if(spark.visible){spark.position.copy(v4);const s=30+Math.random()*30;spark.scale.set(s,s,1);}
}
function killEnemy(e){
  boom(e.pos,e.kind==='bounty'?140:100);
  const bountyId=e.kind==='bounty'?e.contract:null;state=G.kill(state,sys,bountyId);
  note((bountyId?'Etsintäkuulutettu tuhottu! Palaa hakemaan palkkio. ':'Merirosvo tuhottu! ')+'+'+G.killReward(sys)+' cr',4);
  if(Math.random()<.7)spawnCan('good',e.pos,G.salvageGood((Math.random()*1e6)>>>0,sys));
  despawn(e);save();if(bountyId)pickTarget();
}
function breakRock(m){
  m.userData.alive=false;m.visible=false;boom(m.position,m.userData.r*1.5);
  const y=G.mineYield((m.userData.seed+state.day*131)>>>0,sys);for(let i=0;i<y.n;i++)spawnCan('good',m.position,y.good);
  note('Asteroidi murtui: '+y.n+' × '+G.good(y.good).name.toLowerCase()+'. Kerää ne lentämällä läheltä.',3);
}

// ---------- Enemies ----------
function updateEnemies(dt){
  for(let i=0;i<enemies.length;i++){const e=enemies[i],beam=enemyBeams[i];if(!e.active){beam.visible=false;continue;}
    v1.subVectors(ship.pos,e.pos);const d=v1.length();
    if(e.flee){e.flee-=dt;v1.negate();if(e.flee<=0||d>6000){despawn(e);continue;}}
    else if(e.kind==='police'){v1.addScaledVector(v2.set(0,1,0),-300);if(d<500)v1.multiplyScalar(-.2);}
    else{// Attack run straight at the player, then break away to the side and come back.
      e.sideT-=dt;if(d<240&&e.sideT<=0){e.sideT=1.8;e.side.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(900);}
      if(e.sideT>0)v1.add(e.side);}
    v1.normalize();m4.lookAt(e.pos,v2.copy(e.pos).add(v1),Y);q1.setFromRotationMatrix(m4);e.q.slerp(q1,Math.min(1,dt*(e.kind==='bounty'?2.8:2.4)));
    v3.copy(NEG_Z).applyQuaternion(e.q);
    const spd=e.flee?320:e.kind==='police'?(d>600?260:120):(d>2000?320:e.kind==='bounty'?240:215);
    e.pos.addScaledVector(v3,spd*dt);
    for(const en of e.mesh.userData.engines)en.scale.setScalar(spd/12);
    // Fire in bursts when the nose points at the player.
    if(e.kind!=='police'&&!e.flee){e.fireT=(e.fireT+dt)%2.4;v2.subVectors(ship.pos,e.pos).normalize();
      e.firing=d<1300&&e.fireT<1.5&&v3.angleTo(v2)<.14;
      if(e.firing){const hit=Math.max(.35,1-ship.turn*.45)*(ship.vel.length()>200?.8:1);hurt((e.kind==='bounty'?8:6)*hit*dt);}
      // No endless dogfights: after 70 s the pirate gives up and leaves.
      e.age+=dt;
      const leave=G.enemyLeaves(e.age,state.hull);
      if(leave==='giveup'){e.flee=10;note('Merirosvo luovutti ja pakeni.',3);}
      else if(leave==='loot'&&!e.looted){e.looted=true;const before=G.used(state);state=G.pirateLoss(state,false);cargoVal=G.cargoValue(state);e.flee=10;
        note(before>G.used(state)?'Merirosvo ryösti osan lastista ja häipyi.':'Merirosvo ei löytänyt saalista ja häipyi.',4);}}
    if(e.firing){v2.copy(ship.pos).add(v4.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(e.kind==='police'?0:18));aimBeam(beam,e.pos,v2,e.kind==='police'?2:1.2);beam.material.opacity=e.kind==='police'?.25:.9;}else beam.visible=false;
  }
}

// ---------- Canisters ----------
function updateCans(dt){
  for(const c of cans){if(!c.active)continue;if(!c.contract)c.life-=dt;// mission pods never expirec.mesh.position.addScaledVector(c.vel,dt);c.mesh.rotation.x+=dt;c.mesh.rotation.y+=dt*.7;
    if(c.life<=0){c.active=false;c.mesh.visible=false;continue;}
    if(c.mesh.position.distanceTo(ship.pos)<55){
      if(c.kind==='pod'){
        if(c.contract){state=G.completeSite(state,c.contract);note('Pelastuskapseli kyydissä! Vie se takaisin asemalle.',4);pickTarget();}
        else{if(G.free(state)<1){note('Ruuma täynnä: kapseli jäi.',2);continue;}state=G.pickupPod(state);note('Pelastuskapseli kyydissä: +'+G.POD_REWARD+' cr asemalla.',3);}
      }else{if(G.free(state)<1){note('Ruuma täynnä.',2);continue;}state=G.pickup(state,c.good);cargoVal=G.cargoValue(state);note('+1 '+G.good(c.good).name.toLowerCase(),2);}
      c.active=false;c.mesh.visible=false;}
  }
}

// ---------- Mission sites, signals, scanning ----------
function updateSites(){
  beacon.visible=false;
  for(const c of state.contracts){if(!c.site||c.done||c.site.sys!==sys)continue;const p=sitePoint(c),d=ship.pos.distanceTo(p);
    if(c.type==='scan'){beacon.visible=true;beacon.position.copy(p);}
    // Mark the site as spawned only when spawning worked; a full pool retries next frame.
    if(d<5000&&!siteDone.has(c.id)&&!(siteRetry.get(c.id)>ship.t)){
      if(c.type==='rescue'){if(spawnCan('pod',p,null,c.id)){siteDone.add(c.id);note('Hätämajakka löytyi. Lennä kapselin luo.',3);}}
      else if(c.type==='bounty'){if(spawnEnemy('bounty',v1.copy(p).add(v2.set(200,100,0)),c.id)){siteDone.add(c.id);note('Etsintäkuulutettu merirosvo havaittu! Tuhoa se.',4);}}}}
}
function updateSignal(dt){
  if(!signal)return;signal.life-=dt;
  if(signal.life<=0){signal=null;derelict.visible=false;if(target?.kind==='signal')pickTarget();else targets=buildTargets();return;}
  if(!signal.resolved&&ship.cruise==='off'&&ship.pos.distanceTo(signal.pos)<3000){
    const type=G.signalType(signal.seed,sys);signal.resolved=type;
    if(type==='salvage'){for(let i=0;i<3;i++)spawnCan('good',signal.pos,G.salvageGood(signal.seed+i*17,sys));note('Signaali: kelluvaa rahtia! Kerää laatikot.',4);signal=null;}
    else if(type==='pod'){spawnCan('pod',signal.pos);note('Signaali: pelastuskapseli. Poimi se kyytiin.',4);signal=null;}
    else if(type==='ambush'){if(!hostileNear(1e9))spawnEnemy('pirate',signal.pos);note('Ansa! Merirosvo signaalin luona.',4);signal=null;}
    else{derelict.position.copy(signal.pos);derelict.visible=true;signal.life=120;note('Signaali: vanha hylky. Skannaa se: pidä tähtäin siinä.',4);}
    pickTarget(true);
  }
}
function scanning(dt){
  if(!target||ship.cruise!=='off'){ship.scan=0;return;}
  const k=target.kind,scannable=(k==='site'&&target.c.type==='scan')||(k==='poi'&&!state.found.includes(target.id))||(k==='signal'&&signal&&signal.resolved==='derelict');
  if(!scannable){ship.scan=0;return;}
  v1.subVectors(target.pos,ship.pos);const d=v1.length();
  if(d<2500&&fw.angleTo(v1)<.14){ship.scan+=dt*G.scanRate(state)/4;
    if(ship.scan>=1){ship.scan=0;
      if(k==='site'){state=G.completeSite(state,target.id);note('Tutkimus valmis! Palaa asemalle hakemaan palkkio.',4);}
      else if(k==='poi'){const P=G.poi(target.id);state=G.discover(state,target.id);note('Löytö: '+P.name+'! Data '+P.value+' cr, myy asemalla.',5);}
      else{state=G.addData(state,'sig-'+signal.seed,120+signal.seed%180);signal=null;derelict.visible=false;note('Hylyn data tallennettu. Myy se asemalla.',4);}
      save();pickTarget();}}
  else ship.scan=Math.max(0,ship.scan-dt*.3);
}

// ---------- Collisions ----------
const R=12;
function bounce(nx,ny,nz,depth,scale){
  v3.set(nx,ny,nz);ship.pos.addScaledVector(v3,depth+1);const v=ship.vel.dot(v3);
  if(v<0){ship.vel.addScaledVector(v3,-1.6*v);hurt(Math.min(35,3+Math.abs(v)*scale));if(ship.cruise!=='off'){ship.cruise='off';ship.inter=null;}}
}
function sphereHit(cx,cy,cz,r,scale){const dx=ship.pos.x-cx;if(Math.abs(dx)>r+R)return;v2.set(dx,ship.pos.y-cy,ship.pos.z-cz);const l=v2.length();if(l<r+R&&l>0){v2.multiplyScalar(1/l);bounce(v2.x,v2.y,v2.z,r+R-l,scale);}}
function collide(){
  for(const id in stationObj){const o=stationObj[id];if(o.sys!==sys)continue;
    if(ship.pos.distanceToSquared(o.pos)>4e6)continue;
    const p=v1.copy(ship.pos).applyMatrix4(o.inv),rad=Math.hypot(p.x,p.y);
    if(Math.abs(p.z)<200+R&&rad<70+R&&!(rad<46-R*.4&&p.z>110)){
      if(!(p.z>110&&p.z<200&&rad<46)){
        const outZ=200+R-Math.abs(p.z),outR=70+R-rad;
        if(outZ<outR)v2.set(0,0,Math.sign(p.z)||1);else v2.set(p.x,p.y,0).normalize();
        v2.applyQuaternion(o.q);bounce(v2.x,v2.y,v2.z,Math.min(outZ,outR),.12);continue;}}
    for(const c of o.coll){
      if(c.t==='sphere'){v2.subVectors(p,c.c);const l=v2.length();if(l<c.r+R&&l>0){v2.normalize().applyQuaternion(o.q);bounce(v2.x,v2.y,v2.z,c.r+R-l,.15);break;}}
      else{if(rad<1)continue;v2.set(p.x,p.y,0).setLength(c.R);v2.z=c.z;v2.subVectors(p,v2);const l=v2.length();if(l<c.r+R){v2.normalize().applyQuaternion(o.q);bounce(v2.x,v2.y,v2.z,c.r+R-l,.15);break;}}}
  }
  for(const r of world.rocks[sys])sphereHit(r.x,r.y,r.z,r.r,.2);
  for(const m of world.mines[sys])if(m.userData.alive)sphereHit(m.position.x,m.position.y,m.position.z,m.userData.r,.2);
  for(const id in WORLD[sys].pois){const o=world.poiObj[id],gp=o.group.position;for(const c of o.coll)sphereHit(gp.x+c.c.x,gp.y+c.c.y,gp.z+c.c.z,c.r,.2);}
  const P=WORLD[sys].planet;v2.subVectors(ship.pos,P.pos);const dp=v2.length()-P.r;
  if(dp<40){v2.normalize();bounce(v2.x,v2.y,v2.z,40-dp,.3);}
}
function arrive(id){
  const t=ship.t;let extra='';
  if(police.e){state=G.evaded(state);extra='\nVältit tullitarkastuksen.';}
  const {state:s,paid,pods}=G.dock(G.tick(state,t),id,t);state=s;save();
  const lines=paid.map(c=>G.MISSION_TYPES[c.type].icon+' '+G.MISSION_TYPES[c.type].name+' valmis → +'+c.pay+' cr'+(c.type!=='express'&&c.limit!=null&&c.pay>c.reward?' (aikabonus)':c.type==='express'&&c.pay<c.reward?' (myöhässä)':''));
  if(pods)lines.push('Pelastetut kapselit '+pods+' → +'+pods*G.POD_REWARD+' cr');
  showDock((lines.join('\n')||('Telakoitu ajassa '+fmt(t)+'.'))+extra);
}

// ---------- Station screens ----------
let tab='jobs';
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
function btn(text,fn,cls,dis){const b=el('button',cls,text);b.type='button';b.disabled=!!dis;b.addEventListener('click',fn);return b;}
function change(next,msg){if(next!==state){state=next;save();}if(msg)$('report').textContent=msg;renderDock();}
function showDock(report){mode='dock';const S=G.station(state.at);setSystem(S.system);
  ship.cruise='off';ship.jump='off';ship.inter=null;input.fire=false;for(const b of myBeams)b.visible=false;spark.visible=false;
  if(myModel)myModel.visible=false;
  $('report').textContent=report||'';$('dock').hidden=false;document.body.className='docked';$('msg').classList.add('hide');renderDock();}
function missionTitle(c){
  const M=G.MISSION_TYPES[c.type],to=G.station(c.to);
  if(c.type==='cargo'||c.type==='express')return M.icon+' '+M.name+': '+G.good(c.good).name+' '+c.qty+' → '+to.name;
  if(c.type==='smuggle')return M.icon+' '+M.name+': '+c.qty+' laatikkoa → '+to.name;
  const where=G.systemOf(c.site.sys).name;
  if(c.type==='rescue')return M.icon+' '+M.name+': hätämajakka, '+where;
  if(c.type==='scan')return M.icon+' '+M.name+': outo signaali, '+where;
  return M.icon+' '+M.name+': etsintäkuulutettu merirosvo, '+where;
}
function missionSub(c,taken){
  const n=G.hops(G.station(c.from).system,c.site?c.site.sys:G.station(c.to).system),route=n?n+' hyppy'+(n>1?'ä':'')+' · ':'';
  if(c.type==='cargo')return route+'bonus alle '+fmt(c.limit);
  if(c.type==='express')return route+'ehdi alle '+fmt(c.limit)+', myöhässä vain 40 %';
  if(c.type==='smuggle')return route+'tulli skannaa Velassa ja Aurorassa';
  if(c.type==='rescue')return route+(taken&&c.done?'kapseli kyydissä, vie ':'poimi kapseli ja tuo ')+G.station(c.to).name+'iin · 1 ruumapaikka';
  if(c.type==='scan')return route+(taken&&c.done?'skannattu, palaa ':'skannaa signaali ja palaa ')+G.station(c.to).name+'iin';
  return route+(taken&&c.done?'kohde tuhottu, palaa ':'tuhoa kohde ja palaa ')+G.station(c.to).name+'iin';
}
function renderDock(){
  const S=G.station(state.at);$('stName').textContent=S.name;$('stType').textContent=S.type+' · '+G.systemOf(S.system).name;
  $('stRes').textContent=state.credits+' cr\nruuma '+G.used(state)+'/'+G.holdSize(state)+'\n⛽ '+state.fuel+'/'+G.tank(state)+' · ⛨ '+Math.round(state.hull)+' %';
  $('dock').dataset.style=S.style;
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  const pane=$('pane');pane.replaceChildren();
  if(tab==='jobs'){
    pane.append(el('h2','','Aktiiviset tehtävät '+state.contracts.length+'/'+G.MAX_CONTRACTS));
    if(!state.contracts.length)pane.append(el('p','sub','Ei tehtäviä. Ota tehtävätaululta, ja kokeile eri tyyppejä: rahti, pikalähetys, pelastus, tutkimus, palkkio.'));
    for(const c of state.contracts){const card=el('div','card m-'+c.type);
      card.append(el('strong','',missionTitle(c)));
      const left=c.limit!=null?c.limit-c.elapsed:null;
      card.append(el('div','sub',missionSub(c,true)+' · '+c.reward+' cr'+(left!=null?(left>0?' · aikaa '+fmt(left):' · aika meni'):'')));
      const a=el('div','act');a.append(btn('Peru',()=>change(G.abandon(state,c.id),'Tehtävä peruttu.')));card.append(a);pane.append(card);}
    pane.append(el('h2','','Tehtävätaulu · päivä '+(state.day+1)));
    for(const c of G.board(state)){const card=el('div','card m-'+c.type),taken=state.contracts.some(x=>x.id===c.id);
      card.append(el('strong','',missionTitle(c)));
      const sub=el('div','sub');sub.append(missionSub(c,false)+' · ');sub.append(el('span','pay',c.reward+' cr'));
      const risk=c.type==='bounty'||c.type==='smuggle'||(c.site&&G.systemOf(c.site.sys).danger>=.02)||(!c.site&&G.systemOf(G.station(c.to).system).danger>=.02);
      if(risk){sub.append(' · ');sub.append(el('span','danger',c.type==='bounty'?'taistelu':c.type==='smuggle'?'laiton':'merirosvoja'));}card.append(sub);
      const a=el('div','act');a.append(btn(taken?'Otettu':'Ota',()=>change(G.accept(state,c.id),'Tehtävä otettu: '+G.MISSION_TYPES[c.type].name+'.'),'go',taken||c.qty>G.free(state)||state.contracts.length>=G.MAX_CONTRACTS));card.append(a);pane.append(card);}
  }else if(tab==='market'){
    const h=el('div','mk mkhead');h.append(el('span','','Tavara'),el('span','q','Kpl'),el('span','','Osta'),el('span','','Myy'));pane.append(h);
    for(const g of G.GOODS){if(!G.tradable(S.id,g.id)&&!state.cargo[g.id])continue;
      const row=el('div','mk'+(g.illegal?' illegal':'')),n=el('div','n',g.name),f=S.factors[g.id];
      n.append(el('small','',g.illegal?'laiton · '+(f<1?'halpaa täällä':'kova kysyntä'):g.mined?'vain louhimalla · '+(f>1?'kysyntää':'tavallinen'):f<1?'tuotetaan täällä':f>1?'kysyntää':'tavallinen'));
      const have=state.cargo[g.id]||0,ok=G.tradable(S.id,g.id),bp=G.buyPrice(state,S.id,g.id),sp=G.sellPrice(state,S.id,g.id);
      row.append(n,el('span','q',String(have)),
        G.canBuy(S.id,g.id)?btn(bp+' cr',()=>change(G.buy(state,g.id,1)),'buy',G.free(state)<1||state.credits<bp):el('span','na','–'),
        ok?btn(sp+' cr',()=>change(G.sell(state,g.id,1)),'sell',!have):el('span','na','ei täällä'));pane.append(row);}
    pane.append(el('p','sub','Osta halvalla siellä, missä tavaraa tuotetaan, ja myy siellä, missä sille on kysyntää. Uutiset (Asema-välilehti) muuttavat hintoja päivittäin. Kristalleja saa vain louhimalla asteroideista laserilla.'));
  }else if(tab==='yard'){
    const card=(title,sub,label,fn,dis,cls='')=>{const c=el('div','card '+cls);c.append(el('strong','',title),el('div','sub',sub));const a=el('div','act');a.append(btn(label,fn,'go',dis));c.append(a);pane.append(c);};
    card('Polttoaine '+state.fuel+'/'+G.tank(state),'Yksi hyppy vie yhden yksikön. '+G.FUEL_PRICE+' cr/yksikkö.','Tankkaa',()=>change(G.refuel(state),'Tankattu.'),state.fuel>=G.tank(state));
    card('Runko '+Math.round(state.hull)+' %',G.REPAIR_PRICE+' cr per prosentti.','Korjaa',()=>change(G.repair(state),'Runko korjattu.'),state.hull>=100);
    pane.append(el('h2','','Päivitykset'));
    for(const [k,U] of Object.entries(G.UPGRADES)){const l=state.up[k],max=l>=U.values.length-1,v=U.values;
      const desc=k==='hold'?'+'+v[l]+(max?'':' → +'+v[l+1])+' ruumapaikkaa':k==='shield'?'Vahinko '+Math.round(v[l]*100)+' %'+(max?'':' → '+Math.round(v[l+1]*100)+' %'):k==='drive'?'Matkalento ×'+v[l]+(max?'':' → ×'+v[l+1]):'Teho ×'+v[l]+(max?'':' → ×'+v[l+1]);
      card(U.name+' '+(l+1)+'/'+v.length,desc,max?'Maksimi':U.costs[l+1]+' cr',()=>change(G.upgrade(state,k),U.name+' päivitetty.'),max||state.credits<U.costs[l+1]);}
    pane.append(el('h2','','Alukset'));
    const cur=G.shipOf(state);
    for(const [id,N] of Object.entries(G.SHIPS)){const mine=id===state.ship;
      const sub=N.role+' · ruuma '+N.hold+' · runko '+N.hull+' · ketteryys '+N.agility+' · laser ×'+N.laser+' · tankki '+N.tank+(N.scan>1?' · nopea skanneri':'')+(N.rank?' · vaatii arvon '+G.RANKS[N.rank].name:'');
      if(mine){card(N.name+' (sinun)',sub,'Käytössä',()=>{},true,'ship');continue;}
      if(!S.yard){const c=el('div','card ship');c.append(el('strong','',N.name+' · '+N.cost+' cr'),el('div','sub',sub));pane.append(c);continue;}
      const net=N.cost-G.tradeIn(state);
      card(N.name+' · '+N.cost+' cr',sub+' · vaihdossa '+cur.name+' '+G.tradeIn(state)+' cr','Osta '+Math.max(0,net)+' cr',()=>{change(G.buyShip(state,id),'Uusi alus: '+N.name+'!');buildMyModel();},!G.canBuyShip(state,id),'ship');}
    if(!S.yard)pane.append(el('p','sub','Aluksia myydään Vela Junctionissa ja Aurora Spiressä.'));
  }else{
    pane.append(el('h2','','Uutiset'));
    for(const e of G.events(state.day))pane.append(el('p','news',e.text));
    const r=G.rankOf(state),next=G.RANKS[r+1];
    pane.append(el('h2','','Lentäjä'));
    const rc=el('div','card');rc.append(el('strong','',G.RANKS[r].name+' · '+state.xp+' kp'));
    const bar=el('div','xp');const fill=el('i');fill.style.width=(next?Math.min(100,(state.xp-G.RANKS[r].xp)/(next.xp-G.RANKS[r].xp)*100):100)+'%';bar.append(fill);rc.append(bar);
    rc.append(el('div','sub',next?'Seuraava arvo '+next.name+' '+next.xp+' kp. Arvo nostaa tehtävien palkkioita ja avaa aluksia.':'Korkein arvo saavutettu.'));pane.append(rc);
    const dv=G.dataValue(state);
    const dc=el('div','card');dc.append(el('strong','','Tutkimusdata '+state.data.length+' kpl'),el('div','sub',state.data.length?'Arvo täällä '+dv+' cr'+(S.dataBonus?' (Aurora maksaa +50 %)':''):'Skannaa tuntemattomia kohteita ja hylkyjä, niin saat dataa myytäväksi.'));
    const a=el('div','act');a.append(btn('Myy',()=>change(G.sellData(state),'Data myyty: +'+dv+' cr.'),'go',!state.data.length));dc.append(a);pane.append(dc);
    pane.append(el('h2','','Kartta'));pane.append(galaxyMap());
    const st=state.stats;
    pane.append(el('p','sub','Löydöt '+state.found.length+'/'+G.POIS.length+' · toimitukset '+st.delivered+' · tuhotut merirosvot '+st.kills+' · pelastetut '+st.rescued+' · louhittu '+st.mined+' · skannaukset '+st.scans+' · salakuljetettu '+st.smuggled+' (kiinni '+st.caught+') · varallisuus '+G.worth(state)+' cr'));
  }
}
const MAP_POS={kestrel:[60,110],vela:[190,40],nyx:[190,180],aurora:[310,110]};
function galaxyMap(){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 370 220');svg.setAttribute('class','map');
  const mk=(t,a)=>{const n=document.createElementNS(ns,t);for(const k in a)n.setAttribute(k,a[k]);svg.append(n);return n;};
  const here=G.station(state.at).system,want=new Set(state.contracts.map(c=>c.site&&!c.done?c.site.sys:G.station(c.to).system));
  for(const s of G.SYSTEMS)for(const l of s.links)if(s.id<l){const [a,b]=[MAP_POS[s.id],MAP_POS[l]];mk('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:'#3b5c94','stroke-width':2,'stroke-dasharray':'5 5'});}
  for(const s of G.SYSTEMS){const [x,y]=MAP_POS[s.id],col='#'+(world.WORLD[s.id].star).toString(16).padStart(6,'0');
    if(s.id===here)mk('circle',{cx:x,cy:y,r:22,fill:'none',stroke:'#ffb02e','stroke-width':2});
    if(want.has(s.id))mk('circle',{cx:x,cy:y,r:28,fill:'none',stroke:'#58ff9a','stroke-width':1.5,'stroke-dasharray':'3 4'});
    mk('circle',{cx:x,cy:y,r:12,fill:col});
    const t=mk('text',{x,y:y+(y>150?-34:40),'text-anchor':'middle',fill:'#e8f1ff','font-size':14,'font-weight':600});t.textContent=s.name;
    const d=mk('text',{x,y:y+(y>150?-20:54),'text-anchor':'middle',fill:s.law==='none'?'#ff7a6b':'#9fb3d6','font-size':11});d.textContent=s.law==='none'?'laiton':s.law==='high'?'tiukka laki':'laki';}
  return svg;
}
document.querySelectorAll('#tabs button').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab;renderDock();}));
$('launch').addEventListener('click',launch);

// ---------- HUD ----------
const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const dist=d=>d>=1000?(d/1000).toFixed(d>=1e5?0:1)+' km':Math.round(d)+' m';
const speed=v=>v>=1000?(v/1000).toFixed(1)+' km/s':Math.round(v)+' m/s';
const CORNERS=[[-1,-1],[1,-1],[1,1],[-1,1]];
let hudTick=0;
function project(p,out){out.copy(p).project(cam);v2.subVectors(p,cam.position);const behind=v2.dot(fw)<0;return {x:(out.x*.5+.5)*W,y:(-out.y*.5+.5)*H,behind};}
function drawHud(){
  hx.clearRect(0,0,W,H);if(mode!=='fly')return;
  const cx=W/2,cy=H/2;
  if(!chase){hx.strokeStyle='#ffb02e30';hx.lineWidth=3;hx.beginPath();hx.moveTo(0,H*.05);hx.lineTo(W*.2,H*.12);hx.lineTo(W*.8,H*.12);hx.lineTo(W,H*.05);hx.stroke();
    hx.lineWidth=2;hx.beginPath();hx.moveTo(0,H*.45);hx.lineTo(W*.06,H*.12);hx.moveTo(W,H*.45);hx.lineTo(W*.94,H*.12);hx.stroke();}
  hx.strokeStyle=ship.firing?'#ffa23a':'#ffcf73';hx.lineWidth=1.5;hx.beginPath();hx.arc(cx,cy,14,0,7);hx.moveTo(cx-26,cy);hx.lineTo(cx-18,cy);hx.moveTo(cx+18,cy);hx.lineTo(cx+26,cy);hx.moveTo(cx,cy-26);hx.lineTo(cx,cy-18);hx.stroke();
  // Heat arc on the left of the reticle, scan ring around it
  if(ship.heat>0){hx.strokeStyle=ship.hot?'#ff4b3a':'#ffa23a';hx.lineWidth=4;hx.beginPath();hx.arc(cx,cy,34,Math.PI*.75,Math.PI*.75+Math.PI*.5*Math.min(1,ship.heat));hx.stroke();}
  if(ship.scan>0){hx.strokeStyle='#4aa3ff';hx.lineWidth=4;hx.beginPath();hx.arc(cx,cy,42,-Math.PI/2,-Math.PI/2+Math.PI*2*ship.scan);hx.stroke();hx.font='600 11px ui-monospace,monospace';hx.textAlign='center';txt('SKANNAUS '+Math.round(ship.scan*100)+' %','#4aa3ff',cy+62);}
  hx.font='600 11px ui-monospace,monospace';hx.textAlign='center';
  // Contacts
  for(const e of enemies){if(!e.active)continue;const col=e.kind==='police'?'#4aa3ff':'#ff5a4b';
    const p=project(e.pos,v3);if(!p.behind&&p.x>0&&p.x<W&&p.y>0&&p.y<H){const s=Math.max(10,Math.min(26,4000/Math.max(1,e.pos.distanceTo(ship.pos))*4));
      hx.strokeStyle=col;hx.lineWidth=2;hx.strokeRect(p.x-s,p.y-s,s*2,s*2);
      if(e.kind!=='police'){hx.fillStyle='#0008';hx.fillRect(p.x-20,p.y-s-9,40,4);hx.fillStyle=col;hx.fillRect(p.x-20,p.y-s-9,40*Math.max(0,e.hp/e.max),4);}
      hx.fillStyle=col;hx.fillText((e.kind==='bounty'?'KOHDE ':e.kind==='police'?'TULLI ':'')+dist(e.pos.distanceTo(ship.pos)),p.x,p.y+s+13);}
    else edgeArrow(p,col,.5);}
  for(const c of cans){if(!c.active)continue;const p=project(c.mesh.position,v3);if(p.behind||p.x<0||p.x>W||p.y<0||p.y>H)continue;
    hx.strokeStyle=c.kind==='pod'?'#ffb02e':'#58ff9a';hx.lineWidth=1.5;hx.beginPath();hx.moveTo(p.x,p.y-7);hx.lineTo(p.x+7,p.y);hx.lineTo(p.x,p.y+7);hx.lineTo(p.x-7,p.y);hx.closePath();hx.stroke();}
  for(const m of world.mines[sys]){if(!m.userData.alive)continue;const d=m.position.distanceTo(ship.pos);if(d>3000)continue;const p=project(m.position,v3);if(p.behind||p.x<0||p.x>W||p.y<0||p.y>H)continue;
    hx.fillStyle='#ffae3a';hx.fillText('◇',p.x,p.y-m.userData.r*600/Math.max(d,1)-6);}
  const tcol={jump:'#ffcf73',site:'#58ff9a',signal:'#c38bff',poi:'#4aa3ff',station:'#4aa3ff'}[target.kind];
  marker(targetPoint(v1),tcol,target.name,target.kind==='jump'?'⛽ '+state.fuel+'/'+G.tank(state):dist(ship.pos.distanceTo(v1)));
  if(ship.inter){const I=ship.inter;v2.copy(ship.pos).addScaledVector(I.dir,1e5);marker(v2,'#58ff9a','PAKO','',.62);
    bar(cx-80,cy+50,160,'PAKO',I.esc,'#58ff9a');bar(cx-80,cy+72,160,'MERIROSVO',I.pir,'#ff7a6b');}
  if(police.e&&police.e.active)bar(cx-80,cy+(ship.inter?94:50),160,'TULLISKANNAUS',police.p,'#4aa3ff');
  if(ship.cruise==='charge')txt('MATKALENTO LATAUTUU '+Math.round(ship.charge/2*100)+' %','#4aa3ff',cy-46);
  if(ship.jump==='charge')txt(fw.angleTo(WORLD[sys].jumps[target.to])<.26?'HYPPY LATAUTUU '+Math.round(ship.jcharge/4*100)+' %':'KÄÄNNY HYPPYKOHTEESEEN','#ffcf73',cy-62);
  if(ship.cruise==='on'){txt('MATKALENTO · '+speed(ship.cv),'#4aa3ff',cy-46);
    if(target.kind!=='jump'&&ship.pos.distanceTo(target.pos)<9000)txt('KOHDE LÄHELLÄ: PUDOTA MATKALENNOSTA','#58ff9a',cy+100);
    hx.strokeStyle='#ffffff22';hx.lineWidth=1;for(let i=0;i<24;i++){const a=i/24*6.283+ship.t,r1=60+((ship.t*300+i*47)%(Math.max(W,H)*.6));hx.beginPath();hx.moveTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1);hx.lineTo(cx+Math.cos(a)*(r1+30),cy+Math.sin(a)*(r1+30));hx.stroke();}}
  if(ship.noteT>0){hx.font='600 13px system-ui';wrapTxt(ship.note,'#ffcf73',H*(chase?.7:.62));}
  if(target.kind==='station'&&ship.cruise==='off'&&ship.pos.distanceTo(target.pos)<1500){const s=ship.vel.length();hx.font='600 13px ui-monospace,monospace';txt('TELAKOINTI '+Math.round(s)+' m/s (raja 40)',s<40?'#58ff9a':'#ff7a6b',H*.62+40);}
}
function txt(t,c,y){hx.fillStyle=c;hx.fillText(t,W/2,y);}
function wrapTxt(t,c,y){const max=W-40;if(hx.measureText(t).width<=max){txt(t,c,y);return;}const words=t.split(' ');let line='',yy=y;
  for(const w of words){const test=line?line+' '+w:w;if(hx.measureText(test).width>max&&line){txt(line,c,yy);line=w;yy+=17;}else line=test;}txt(line,c,yy);}
function bar(x,y,w,label,f,c){hx.fillStyle='#0008';hx.fillRect(x,y,w,14);hx.fillStyle=c;hx.fillRect(x,y,w*Math.min(1,f),14);hx.fillStyle='#fff';hx.font='600 10px ui-monospace,monospace';hx.fillText(label,x+w/2,y+11);}
function edgeArrow(p,color,rf){const cx=W/2,cy=H/2;let ax=p.x-cx,ay=p.y-cy;if(p.behind){ax=-ax;ay=-ay;if(Math.hypot(ax,ay)<1)ay=1;}const a=Math.atan2(ay,ax),R=Math.min(W*.42,H*.28)*rf,px=cx+Math.cos(a)*R,py=cy+Math.sin(a)*R;
  hx.fillStyle=color;hx.save();hx.translate(px,py);hx.rotate(a);hx.beginPath();hx.moveTo(10,0);hx.lineTo(-5,-7);hx.lineTo(-5,7);hx.fill();hx.restore();}
function marker(p,color,name,sub,rf=1){
  const cx=W/2,cy=H/2,P=project(p,v3),sx=P.x,sy=P.y,on=!P.behind&&sx>30&&sx<W-30&&sy>90&&sy<H-200;
  hx.fillStyle=hx.strokeStyle=color;hx.font='600 11px ui-monospace,monospace';
  if(on){hx.lineWidth=2;const s=16;hx.beginPath();for(const [a,b] of CORNERS){hx.moveTo(sx+a*s,sy+b*s*.4);hx.lineTo(sx+a*s,sy+b*s);hx.lineTo(sx+a*s*.4,sy+b*s);}hx.stroke();hx.fillText(name,sx,sy-24);if(sub)hx.fillText(sub,sx,sy+32);}
  else{let ax=sx-cx,ay=sy-cy;if(P.behind){ax=-ax;ay=-ay;if(Math.hypot(ax,ay)<1)ay=1;}const a=Math.atan2(ay,ax),R=Math.min(W*.42,H*.28)*rf,px=cx+Math.cos(a)*R,py=cy+Math.sin(a)*R;
    hx.save();hx.translate(px,py);hx.rotate(a);hx.beginPath();hx.moveTo(14,0);hx.lineTo(-6,-9);hx.lineTo(-6,9);hx.fill();hx.restore();hx.fillText(sub||name,px,py+(Math.sin(a)>0?-16:24));}
}
function hudText(){
  if(mode!=='fly')return;if((hudTick=(hudTick+1)%6))return;
  const sp=ship.cruise==='on'?ship.cv:ship.vel.length();
  $('stats').textContent=speed(sp)+'\nkaasu '+Math.round(ship.throttle*100)+' %\nrunko '+Math.round(state.hull)+' %\nruuma '+G.used(state)+'/'+G.holdSize(state);
  $('goal').textContent=state.contracts.length?state.contracts.map(c=>{const M=G.MISSION_TYPES[c.type];const l=c.limit!=null?c.limit-c.elapsed-ship.t:null;
    const where=c.site&&!c.done?G.systemOf(c.site.sys).name:G.station(c.to).name;return M.icon+' '+M.name+' → '+where+(c.site&&!c.done?'':' ✓')+(l!=null&&l>0?' · '+fmt(l):'');}).join('\n')
    :'Ei tehtävää. Lennä asemalle, louhi tai tutki.';
  $('target').textContent='KOHDE ▸ '+target.name;
  const z=.25/1.25,tf=$('thrFill');$('thrZero').style.bottom=(z*100)+'%';
  if(ship.throttle>=0){tf.style.bottom=(z*100)+'%';tf.style.height=(ship.throttle/1.25*100)+'%';tf.style.background='#ffb02e88';}
  else{tf.style.bottom=((z+ship.throttle/1.25)*100)+'%';tf.style.height=(-ship.throttle/1.25*100)+'%';tf.style.background='#ff7a6b88';}
  const c=$('cruise');c.classList.toggle('on',ship.cruise!=='off');c.textContent=ship.cruise==='off'?'MATKALENTO':ship.cruise==='charge'?'LATAUTUU…':'PUDOTA';
  const j=$('jump');j.hidden=target.kind!=='jump';j.classList.toggle('on',ship.jump!=='off');j.textContent=ship.jump==='off'?'HYPPY ⛽'+state.fuel:'PERU HYPPY';
  $('fire').classList.toggle('hot',ship.hot);
}

// ---------- Adaptive quality ----------
let ftSum=0,ftN=0,qT=0,fpsShown=0;
function adapt(dt){
  ftSum+=dt;ftN++;qT+=dt;if(qT<2)return;
  const avg=ftSum/ftN;fpsShown=Math.round(1/avg);ftSum=ftN=qT=0;
  if(avg>1/40&&pr>.75){pr=Math.max(.75,pr-.25);renderer.setPixelRatio(pr);resize();}
  else if(avg<1/57&&pr<MAX_PR){pr=Math.min(MAX_PR,pr+.25);renderer.setPixelRatio(pr);resize();}
  if(SHOW_FPS)$('fps').textContent=fpsShown+' FPS · '+pr.toFixed(2)+'x';
}

// ---------- Loop ----------
let last=0,paused=false;
function frame(now){const raw=(now-last)/1000||0,dt=Math.min(.05,raw);last=now;
  if(paused){requestAnimationFrame(frame);return;}
  if(mode==='fly')step(dt);
  world.animate(dt);updateTraffic(dt);updateBooms(dt);
  forward(fw);
  if(mode==='fly'){
    if(chase){up.set(0,1,0).applyQuaternion(ship.q);cam.position.copy(ship.pos).addScaledVector(fw,-62).addScaledVector(up,13);cam.quaternion.copy(ship.q);cam.rotateX(-.07);
      myModel.visible=true;myModel.position.copy(ship.pos);myModel.quaternion.copy(ship.q);const th=ship.cruise==='on'?1.6:Math.max(.15,ship.throttle);for(const e of myModel.userData.engines)e.scale.setScalar(4+th*10);}
    else{cam.position.copy(ship.pos);cam.quaternion.copy(ship.q);myModel.visible=false;}
    if(ship.shake>0){cam.position.x+=(Math.random()-.5)*ship.shake*3;cam.position.y+=(Math.random()-.5)*ship.shake*3;}
    dust.visible=ship.cruise!=='on';if(dust.visible)updateDust();
  }else{
    // Docked or intro: slow orbit around the station as a backdrop.
    const o=stationObj[state.at]||stationObj.kestrel;orbitA+=dt*.05;
    v1.set(Math.cos(orbitA),.25,Math.sin(orbitA)).multiplyScalar(1500);cam.position.copy(o.pos).addScaledVector(o.face,500).add(v1);cam.lookAt(o.pos);dust.visible=false;
  }
  world.sky.position.copy(cam.position);
  renderer.render(scene,cam);drawHud();hudText();adapt(raw||dt);
  requestAnimationFrame(frame);}
document.addEventListener('visibilitychange',()=>{paused=document.hidden;if(document.hidden&&mode==='fly')save();});

// ---------- Controls ----------
const stick=$('stick'),knob=$('knob');
function stickMove(e){const r=stick.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/(r.width/2),y=(e.clientY-r.top-r.height/2)/(r.height/2);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}const k=r.width*.31;knob.style.transform='translate('+x*k+'px,'+y*k+'px)';const dz=v=>Math.abs(v)<.08?0:v;input.sx=dz(x);input.sy=dz(y);}
stick.addEventListener('pointerdown',e=>{e.preventDefault();stick.setPointerCapture(e.pointerId);stickMove(e);});
stick.addEventListener('pointermove',e=>{if(stick.hasPointerCapture(e.pointerId))stickMove(e);});
for(const ev of ['pointerup','pointercancel'])stick.addEventListener(ev,()=>{input.sx=input.sy=0;knob.style.transform='';});
const thr=$('thr');function thrMove(e){const r=thr.getBoundingClientRect(),f=1-(e.clientY-r.top)/r.height;let t=f*1.25-.25;if(Math.abs(t)<.04)t=0;ship.throttle=Math.max(-.25,Math.min(1,t));}
thr.addEventListener('pointerdown',e=>{e.preventDefault();thr.setPointerCapture(e.pointerId);thrMove(e);});
thr.addEventListener('pointermove',e=>{if(thr.hasPointerCapture(e.pointerId))thrMove(e);});
const hold=(id,on,off)=>{const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);on();});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,off);};
hold('rl',()=>input.roll=-1,()=>input.roll=0);hold('rr',()=>input.roll=1,()=>input.roll=0);
hold('fire',()=>input.fire=true,()=>input.fire=false);
$('cruise').addEventListener('click',setCruise);$('jump').addEventListener('click',setJump);
$('target').addEventListener('click',()=>{if(mode==='fly')cycleTarget();});
$('inv').addEventListener('click',()=>{invert=!invert;$('inv').textContent=invert?'Työntö ↑':'Veto ↑';});
$('camb').addEventListener('click',()=>{chase=!chase;$('camb').textContent=chase?'Ohjaamo':'Kamera';});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();input.keys[k]=true;if(e.repeat)return;if(k==='c')setCruise();if(k==='j')setJump();if(k==='t'&&mode==='fly')cycleTarget();if(k==='v')$('camb').click();if(k===' ')e.preventDefault();});
addEventListener('keyup',e=>{input.keys[e.key.toLowerCase()]=false;});
$('go').addEventListener('click',()=>showDock(state.stats.delivered?'Tervetuloa takaisin.':'Tervetuloa! Valitse tehtävä taululta. Kokeile myös louhintaa, tutkimusta ja palkkiometsästystä.'));
setSystem(G.station(state.at).system);
$('load').textContent='';if(SHOW_FPS)$('fps').hidden=false;
window.__space={ship,get state(){return state;},set state(v){state=v;},get sys(){return sys;},get target(){return target;},get mode(){return mode;},
  T,world,WORLD,stationObj,enemies,cans,arrive,launch,setJump,cycleTarget,startInterdiction,spawnEnemy,pickTarget,rebuildShip:buildMyModel,renderer,
  setTarget(id){targets=buildTargets();const i=targets.findIndex(t=>t.id===id);if(i>=0){targetIdx=i;target=targets[i];}return target;},
  get signal(){return signal;},set signal(v){signal=v;},get pr(){return pr;},get fps(){return fpsShown;},set chase(v){chase=v;},get police(){return police;}};
requestAnimationFrame(frame);
