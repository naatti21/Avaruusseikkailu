// Avaruusseikkailu 0.3: pure game rules (economy, missions, ships, ranks, events, saves).
// Dependency-free so that the Node tests and the browser run the same code.
// Built on the cargo3d prototype (PR #24); this folder is independent of it.
export const SCHEMA = 1;
export const STORE = 'avaruus-v03';

export const GOODS = Object.freeze([
  {id:'food', name:'Ruoka', base:20},
  {id:'ore', name:'Malmi', base:30},
  {id:'parts', name:'Varaosat', base:60},
  {id:'meds', name:'Lääkkeet', base:90},
  {id:'tech', name:'Elektroniikka', base:120},
  {id:'crystal', name:'Kristallit', base:170, mined:true},
  {id:'contra', name:'Salakuljetustavara', base:80, illegal:true}
]);
// law: high = police scan contraband often, mid = sometimes, none = no police.
export const SYSTEMS = Object.freeze([
  {id:'kestrel', name:'Kestrel', danger:.006, law:'high', links:['vela','nyx'], desc:'Rauhallinen kotijärjestelmä: maatalousplaneetta ja kaivosasema.'},
  {id:'vela', name:'Vela', danger:.02, law:'mid', links:['kestrel','aurora'], desc:'Teollisuuden solmukohta sinisen tähden luona. Telakka myy aluksia.'},
  {id:'nyx', name:'Nyx', danger:.035, law:'none', links:['kestrel','aurora'], desc:'Laiton vapaasatama asteroidivyöhykkeessä. Kristalleja ja merirosvoja.'},
  {id:'aurora', name:'Aurora', danger:.01, law:'high', links:['vela','nyx'], desc:'Jäinen tutkimusjärjestelmä. Maksaa hyvin tutkimusdatasta.'}
]);
// factor < 1 = produced here (cheap), > 1 = in demand. A good without a factor
// trades at base price, except illegal goods, which trade only where listed.
export const STATIONS = Object.freeze([
  {id:'kestrel', name:'Kestrel Port', system:'kestrel', type:'Maatalousasema', style:'ring',
    factors:{food:.6, meds:.9, parts:1.3, tech:1.35, crystal:1.1}},
  {id:'cinder', name:'Cinder Outpost', system:'kestrel', type:'Kaivosasema', style:'industrial',
    factors:{ore:.55, food:1.4, meds:1.35, crystal:.95}},
  {id:'vela', name:'Vela Junction', system:'vela', type:'Teollisuusasema · telakka', style:'ring', yard:true,
    factors:{parts:.6, tech:.7, ore:1.5, food:1.25, crystal:1.3, contra:1.9}},
  {id:'nyx', name:'Nyx Haven', system:'nyx', type:'Vapaasatama', style:'rock',
    factors:{contra:.5, ore:.8, meds:1.6, food:1.35, tech:1.25, parts:1.2}},
  {id:'aurora', name:'Aurora Spire', system:'aurora', type:'Tutkimusasema · telakka', style:'spire', yard:true, dataBonus:1.5,
    factors:{tech:.55, meds:.65, food:1.5, parts:1.4, crystal:1.6, contra:2.4}}
]);
// One unexplored point of interest per system: scan it once for data.
export const POIS = Object.freeze([
  {id:'probe', system:'kestrel', name:'Vanha luotain', value:180},
  {id:'pulsar', system:'vela', name:'Pulsarin jäänne', value:320},
  {id:'hulk', system:'nyx', name:'Risteilijän hylky', value:420},
  {id:'comet', system:'aurora', name:'Jääkomeetta', value:380}
]);
export const SHIPS = Object.freeze({
  kiuru: {name:'Kiuru', role:'Monitoimialus', hold:8, hull:100, agility:1, speed:1, laser:1, tank:3, scan:1, cost:0, rank:0},
  muuli: {name:'Muuli', role:'Rahtialus', hold:20, hull:150, agility:.72, speed:.85, laser:.8, tank:3, scan:1, cost:2400, rank:1},
  haukka:{name:'Haukka', role:'Hävittäjä', hold:6, hull:130, agility:1.35, speed:1.15, laser:1.8, tank:3, scan:1, cost:2800, rank:1},
  kotka: {name:'Kotka', role:'Tutkimusalus', hold:12, hull:110, agility:1.1, speed:1.4, laser:1, tank:5, scan:2, cost:3600, rank:2}
});
export const UPGRADES = Object.freeze({
  hold:  {name:'Lisäruuma', values:[0,6,12], costs:[0,600,1500]},
  shield:{name:'Kilpi', values:[1,.7,.45], costs:[0,500,1200]},
  drive: {name:'Matkalentomoottori', values:[1,1.25,1.5], costs:[0,400,1000]},
  laser: {name:'Laser', values:[1,1.4,1.9], costs:[0,450,1100]}
});
export const RANKS = Object.freeze([
  {name:'Kadetti', xp:0}, {name:'Lentäjä', xp:250}, {name:'Kapteeni', xp:900}, {name:'Ässä', xp:2200}, {name:'Legenda', xp:5000}
]);
export const MISSION_TYPES = Object.freeze({
  cargo:  {name:'Rahti', icon:'▣'},
  express:{name:'Pikalähetys', icon:'⚡'},
  rescue: {name:'Pelastus', icon:'✚'},
  scan:   {name:'Tutkimus', icon:'◎'},
  bounty: {name:'Palkkio', icon:'✕'},
  smuggle:{name:'Salakuljetus', icon:'◆'}
});
export const FUEL_PRICE = 25;
export const REPAIR_PRICE = 4;
export const START_CREDITS = 300;
export const POD_REWARD = 120;
export const MAX_CONTRACTS = 4;

export function hash(text){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  // Final avalanche so that similar texts give unrelated low bits.
  h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;return h>>>0;}
export const station = id => STATIONS.find(s=>s.id===id);
export const good = id => GOODS.find(g=>g.id===id);
export const systemOf = id => SYSTEMS.find(s=>s.id===id);
export const poi = id => POIS.find(p=>p.id===id);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const round5=n=>Math.max(5,Math.round(n/5)*5);

// Jumps between two systems (breadth-first over the link graph).
export function hops(a,b){
  if(a===b)return 0;const seen=new Set([a]);let front=[a],d=0;
  while(front.length){d++;const next=[];for(const x of front)for(const y of systemOf(x).links){if(y===b)return d;if(!seen.has(y)){seen.add(y);next.push(y);}}front=next;}
  return 99;
}

export function initialState(){
  return {schema:SCHEMA, credits:START_CREDITS, at:'kestrel', last:'kestrel', system:'kestrel', day:0, hull:100, fuel:3,
    ship:'kiuru', cargo:{}, pods:0, contracts:[], data:[], found:[], sat:{}, xp:0,
    up:{hold:0, shield:0, drive:0, laser:0},
    stats:{delivered:0, pirates:0, escaped:0, kills:0, scans:0, rescued:0, mined:0, smuggled:0, caught:0, best:null}};
}
export const shipOf = s => SHIPS[s.ship]||SHIPS.kiuru;
export const holdSize = s => shipOf(s).hold+UPGRADES.hold.values[s.up.hold];
export const tank = s => shipOf(s).tank;
export const used = s => Object.values(s.cargo).reduce((a,b)=>a+b,0)+s.pods+s.contracts.reduce((a,c)=>a+c.qty,0);
export const free = s => holdSize(s)-used(s);
export const rankOf = s => {let r=0;for(let i=0;i<RANKS.length;i++)if(s.xp>=RANKS[i].xp)r=i;return r;};
export const rankName = s => RANKS[rankOf(s)].name;
const rankMult = s => 1+.1*rankOf(s);
export const shieldFactor = s => UPGRADES.shield.values[s.up.shield];
export const driveFactor = s => UPGRADES.drive.values[s.up.drive]*shipOf(s).speed;
export const laserFactor = s => UPGRADES.laser.values[s.up.laser]*shipOf(s).laser;
export const agility = s => shipOf(s).agility;
export const scanRate = s => shipOf(s).scan;

// ---------- Daily events ("uutiset") ----------
const EVENT_KINDS=['shortage','glut','pirates','shortage','rush'];
export function events(day){
  const out=[];
  for(let i=0;i<2;i++){
    const h=hash('E:'+day+':'+i),kind=EVENT_KINDS[h%EVENT_KINDS.length];
    if(kind==='pirates'){const sy=SYSTEMS[(h>>>4)%SYSTEMS.length];if(sy.law==='none'&&i===0){out.push({kind:'rush',station:'aurora',good:'crystal',f:1.4,text:'Aurora Spire ostaa kristalleja tutkimukseen: hinta +40 %.'});continue;}
      out.push({kind,system:sy.id,f:2,text:'Merirosvoparvi '+sy.name+'-järjestelmässä: riski kaksinkertainen.'});continue;}
    if(kind==='rush'){out.push({kind,station:'aurora',good:'crystal',f:1.4,text:'Aurora Spire ostaa kristalleja tutkimukseen: hinta +40 %.'});continue;}
    const st=STATIONS[(h>>>4)%STATIONS.length],legal=GOODS.filter(g=>!g.illegal&&!g.mined),g=legal[(h>>>8)%legal.length];
    if(kind==='shortage')out.push({kind,station:st.id,good:g.id,f:1.5,text:'Pula: '+st.name+' maksaa tavarasta '+g.name+' 50 % enemmän.'});
    else out.push({kind,station:st.id,good:g.id,f:.65,text:'Ylitarjonta: '+g.name+' on 35 % halvempaa asemalla '+st.name+'.'});
  }
  return out;
}
function eventFactor(day,st,g){let f=1;for(const e of events(day))if(e.station===st&&e.good===g)f*=e.f;return f;}
export function danger(s,sys){let d=systemOf(sys).danger;for(const e of events(s.day))if(e.kind==='pirates'&&e.system===sys)d*=e.f;return d;}

// ---------- Market ----------
export function tradable(st,g){const S=station(st),G=good(g);if(!S||!G)return false;return G.illegal?S.factors[g]!=null:true;}
export const canBuy = (st,g) => tradable(st,g)&&!good(g).mined;
function satOf(s,st,g){return s.sat?.[st]?.[g]||0;}
function withSat(s,st,g,delta){const row={...(s.sat[st]||{})};row[g]=(row[g]||0)+delta;return {...s.sat,[st]:row};}
export function midPrice(s,st,g){
  const S=station(st),G=good(g),f=S.factors[g]??1;
  const drift=1+.1*Math.sin(s.day*.9+hash(st+':'+g)%628/100);
  return G.base*f*drift*eventFactor(s.day,st,g);
}
export function buyPrice(s,st,g){return Math.max(1,Math.round(midPrice(s,st,g)*1.06*(1+.02*Math.max(0,-satOf(s,st,g)))));}
export function sellPrice(s,st,g){return Math.max(1,Math.round(midPrice(s,st,g)*.94*Math.max(.6,1-.03*Math.max(0,satOf(s,st,g)))));}
export function buy(s,g,n=1){
  if(!s.at||!canBuy(s.at,g)||n<1)return s;
  n=Math.min(n,free(s));const p=buyPrice(s,s.at,g);
  n=Math.min(n,Math.floor(s.credits/p));if(n<1)return s;
  return {...s,credits:s.credits-p*n,cargo:{...s.cargo,[g]:(s.cargo[g]||0)+n},sat:withSat(s,s.at,g,-n)};
}
export function sell(s,g,n=1){
  if(!s.at||!(s.cargo[g]>0)||!tradable(s.at,g))return s;
  n=Math.min(n,s.cargo[g]);let credits=s.credits,next=s;
  for(let i=0;i<n;i++){credits+=sellPrice(next,s.at,g);next={...next,sat:withSat(next,s.at,g,1)};}
  const cargo={...s.cargo,[g]:s.cargo[g]-n};if(!cargo[g])delete cargo[g];
  const stats=good(g).illegal?{...s.stats,smuggled:s.stats.smuggled+n}:s.stats;
  return {...next,credits,cargo,stats};
}

// ---------- Mission board ----------
// Deterministic per station and day. Site missions point to a spot in a system.
export function sitePos(seed){
  const a=(seed%6283)/1000,b=((seed>>>13)%1000)/1000-.5,d=16000+((seed>>>3)%30000);
  return [Math.cos(a)*d, b*d*.5, Math.sin(a)*d];
}
const near=(st,maxHops,filter=()=>true)=>SYSTEMS.filter(x=>hops(station(st).system,x.id)<=maxHops&&filter(x));
export function board(s,st=s.at){
  const S=station(st);if(!S)return [];
  const pool=['cargo','cargo','express','rescue','scan','bounty'];
  if(S.system==='nyx')pool.push('smuggle','smuggle','bounty');
  const others=STATIONS.filter(x=>x.id!==st),legal=GOODS.filter(g=>!g.illegal&&!g.mined);
  const rm=rankMult(s),out=[];
  // Deterministic shuffle so one board mixes several mission types.
  const order=pool.map((t,i)=>[hash('O:'+st+':'+s.day+':'+i),t]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  for(let i=0;i<4;i++){
    const h=hash('C:'+st+':'+s.day+':'+i),type=order[i],id=st+'-'+s.day+'-'+i;
    const base={id,type,from:st,to:st,good:null,qty:0,reward:0,limit:null,elapsed:0,site:null,done:true};
    if(type==='cargo'||type==='express'){
      const to=others[(h>>>3)%others.length],n=hops(S.system,to.system),dm=danger(s,to.system)>=.02?1.35:1;
      if(type==='cargo'){const G=legal[(h>>>6)%legal.length],qty=2+((h>>>9)%5);
        out.push({...base,to:to.id,good:G.id,qty,reward:round5((qty*G.base*.25+70+160*n)*dm*rm),limit:150+170*n});}
      else{const G=(h>>>6)%2?good('meds'):good('tech');
        out.push({...base,to:to.id,good:G.id,qty:1,reward:round5((150+190*n)*dm*rm),limit:80+130*n});}
    }else if(type==='smuggle'){
      const to=station((h>>>3)%2?'vela':'aurora'),n=hops(S.system,to.system),qty=2+((h>>>9)%4);
      out.push({...base,to:to.id,good:'contra',qty,reward:round5((qty*50+260*n)*(to.id==='aurora'?1.5:1)*rm),limit:200+170*n});
    }else{
      const cands=type==='bounty'?near(st,2,x=>x.danger>=.02):near(st,1),sy=cands[(h>>>5)%cands.length],n=hops(S.system,sy.id);
      const site={sys:sy.id,seed:h>>>1};
      if(type==='rescue')out.push({...base,qty:1,site,done:false,reward:round5((180+150*n)*rm),limit:260+200*n});
      else if(type==='scan')out.push({...base,site,done:false,reward:round5((140+150*n)*rm)});
      else out.push({...base,site,done:false,reward:round5((300+130*n)*(sy.danger>=.03?1.25:1)*rm)});
    }
  }
  return out;
}
export function accept(s,id){
  if(!s.at||s.contracts.some(c=>c.id===id)||s.contracts.length>=MAX_CONTRACTS)return s;
  const c=board(s).find(x=>x.id===id);
  if(!c||c.qty>free(s))return s;
  return {...s,contracts:[...s.contracts,c]};
}
export function abandon(s,id){return {...s,contracts:s.contracts.filter(c=>c.id!==id)};}
export function completeSite(s,id){
  const c=s.contracts.find(x=>x.id===id);if(!c||c.done)return s;
  const stats=c.type==='scan'?{...s.stats,scans:s.stats.scans+1}:c.type==='bounty'?s.stats:c.type==='rescue'?{...s.stats,rescued:s.stats.rescued+1}:s.stats;
  return {...s,stats,contracts:s.contracts.map(x=>x.id===id?{...x,done:true}:x)};
}
// Called once per flight (at docking or wreck), not per frame.
export function tick(s,dt){
  if(s.at||!s.contracts.length)return s;
  return {...s,contracts:s.contracts.map(c=>({...c,elapsed:c.elapsed+dt}))};
}
export function contractPay(c){
  if(c.limit==null)return c.reward;
  const inTime=c.elapsed<=c.limit;
  if(c.type==='express')return inTime?c.reward:Math.round(c.reward*.4);
  return inTime?Math.round(c.reward*1.5):c.reward;
}

// ---------- Docking and flight services ----------
export function dock(s,st,flightTime=0){
  if(!station(st)||s.at)return {state:s,paid:[],pods:0};
  const paid=s.contracts.filter(c=>c.to===st&&c.done).map(c=>({...c,pay:contractPay(c)}));
  const sat={};
  for(const [k,row] of Object.entries(s.sat)){sat[k]={};for(const [g,v] of Object.entries(row)){const n=Math.round(v*.6*10)/10;if(Math.abs(n)>=.5)sat[k][g]=n;}}
  const best=flightTime>0&&paid.length?(s.stats.best==null?flightTime:Math.min(s.stats.best,flightTime)):s.stats.best;
  const pods=s.pods,earned=paid.reduce((a,c)=>a+c.pay,0)+pods*POD_REWARD;
  return {state:{...s,at:st,last:st,system:station(st).system,day:s.day+1,sat,pods:0,
    credits:s.credits+earned,xp:s.xp+Math.round(earned/10)+pods*5,
    contracts:s.contracts.filter(c=>!(c.to===st&&c.done)),
    stats:{...s.stats,delivered:s.stats.delivered+paid.length,rescued:s.stats.rescued+pods,best}},paid,pods};
}
export function undock(s){return s.at?{...s,at:null,last:s.at}:s;}
export function jump(s,toSystem){
  if(s.at||!systemOf(toSystem)||s.fuel<1||!systemOf(s.system).links.includes(toSystem))return s;
  return {...s,fuel:s.fuel-1,system:toSystem};
}
export function refuel(s){
  if(!s.at||s.fuel>=tank(s))return s;
  // Emergency fuel: a broke pilot with an empty tank always gets one jump.
  if(s.fuel===0&&s.credits<FUEL_PRICE)return {...s,fuel:1};
  const n=Math.min(tank(s)-s.fuel,Math.floor(s.credits/FUEL_PRICE));
  return n<1?s:{...s,fuel:s.fuel+n,credits:s.credits-n*FUEL_PRICE};
}
export function repair(s){
  if(!s.at||s.hull>=100)return s;
  const n=Math.min(Math.ceil(100-s.hull),Math.floor(s.credits/REPAIR_PRICE));
  return n<1?s:{...s,hull:Math.min(100,s.hull+n),credits:s.credits-n*REPAIR_PRICE};
}
export function upgrade(s,key){
  const U=UPGRADES[key],lvl=s.up[key];
  if(!s.at||!U||lvl>=U.values.length-1||s.credits<U.costs[lvl+1])return s;
  return {...s,credits:s.credits-U.costs[lvl+1],up:{...s.up,[key]:lvl+1}};
}
export const tradeIn = s => Math.round(shipOf(s).cost*.6);
export function canBuyShip(s,id){
  const N=SHIPS[id];if(!N||!s.at||!station(s.at).yard||id===s.ship)return false;
  if(rankOf(s)<N.rank||s.credits+tradeIn(s)<N.cost)return false;
  return used(s)<=N.hold+UPGRADES.hold.values[s.up.hold];
}
export function buyShip(s,id){
  if(!canBuyShip(s,id))return s;
  const N=SHIPS[id];
  return {...s,ship:id,credits:s.credits+tradeIn(s)-N.cost,hull:100,fuel:Math.min(s.fuel,N.tank)};
}
// Damage is scaled by the ship's hull strength; hull is stored as a percentage.
export function damage(s,amount){return {...s,hull:Math.max(0,s.hull-amount*shieldFactor(s)*100/shipOf(s).hull)};}

// ---------- Space events ----------
export const cargoValue = s => Object.entries(s.cargo).reduce((a,[g,n])=>a+n*good(g).base,0)+s.contracts.reduce((a,c)=>a+(c.good?c.qty*good(c.good).base:0),0);
// value and risk can be passed in so the flight loop does not rebuild them every frame.
export function pirateChance(s,system,dt,value=cargoValue(s),risk=danger(s,system)){return risk*(value>0?1:.2)*dt;}
// Pirates take a third (rounded up) of each owned good; contract cargo is spared.
export function pirateLoss(s,hit=true){
  const cargo={};let lost=0;
  for(const [g,n] of Object.entries(s.cargo)){const take=Math.ceil(n/3);lost+=take;if(n-take>0)cargo[g]=n-take;}
  const next=hit?damage(s,lost?15:25):s;
  return {...next,cargo,stats:{...s.stats,pirates:s.stats.pirates+1}};
}
export function escaped(s){return {...s,xp:s.xp+5,stats:{...s.stats,escaped:s.stats.escaped+1}};}
// Fight lifecycle (used by the flight loop): short fights, a calm period after each,
// and a wanted pirate that got away returns to its site later.
export const COMBAT = Object.freeze({giveUp:70, calm:150, jumpCalm:10, bountyReturn:120, retreatHull:35});
export function enemyLeaves(age,hull){return hull<COMBAT.retreatHull?'loot':age>COMBAT.giveUp?'giveup':null;}
export const calmAfterFight = cool => Math.max(cool,COMBAT.calm);
export const calmAfterJump = cool => Math.max(cool,COMBAT.jumpCalm);
export function bountyReturnAt(s,id,now){return s.contracts.some(c=>c.id===id&&c.type==='bounty'&&!c.done)?now+COMBAT.bountyReturn:null;}
export const killReward = sys => 90+Math.round(systemOf(sys).danger*4000);
export function kill(s,sys,bountyId){
  let next={...s,credits:s.credits+killReward(sys),xp:s.xp+25,stats:{...s.stats,kills:s.stats.kills+1}};
  if(bountyId)next=completeSite(next,bountyId);
  return next;
}
// Unknown signals found during cruise.
export function signalType(seed,sys){
  const d=systemOf(sys).danger,r=(seed%1000)/1000,amb=.12+d*6;
  if(r<amb)return 'ambush';
  const k=(r-amb)/(1-amb);
  return k<.45?'salvage':k<.75?'derelict':'pod';
}
export function salvageGood(seed,sys){
  if(sys==='nyx'&&seed%4===0)return 'contra';
  const legal=GOODS.filter(g=>!g.illegal&&!g.mined);return legal[(seed>>>3)%legal.length].id;
}
export function mineYield(seed,sys){
  const rich=sys==='nyx'?.3:.12;
  return {good:(seed%1000)/1000<rich?'crystal':'ore',n:1+((seed>>>5)%3)};
}
export function pickup(s,g,n=1){
  if(!good(g))return s;n=Math.min(n,free(s));if(n<1)return s;
  const stats=good(g).mined?{...s.stats,mined:s.stats.mined+n}:s.stats;
  return {...s,cargo:{...s.cargo,[g]:(s.cargo[g]||0)+n},stats};
}
export function pickupPod(s){return free(s)<1?s:{...s,pods:s.pods+1,xp:s.xp+10};}
export function addData(s,id,value){
  if(s.data.some(d=>d.id===id))return s;
  return {...s,data:[...s.data,{id:String(id).slice(0,40),value:Math.round(value)}],xp:s.xp+15,stats:{...s.stats,scans:s.stats.scans+1}};
}
export function discover(s,id){
  const P=poi(id);if(!P||s.found.includes(id))return s;
  return addData({...s,found:[...s.found,id]},'poi-'+id,P.value);
}
export const dataValue = (s,st=s.at) => Math.round(s.data.reduce((a,d)=>a+d.value,0)*(station(st)?.dataBonus||1));
export function sellData(s){
  if(!s.at||!s.data.length)return s;
  const v=dataValue(s);return {...s,credits:s.credits+v,xp:s.xp+Math.round(v/20),data:[]};
}
// Police scans in lawful systems when carrying contraband.
export const contraband = s => (s.cargo.contra||0)+s.contracts.filter(c=>c.type==='smuggle').reduce((a,c)=>a+c.qty,0);
export function scanRisk(s,sys){if(!contraband(s))return 0;const l=systemOf(sys).law;return l==='high'?.7:l==='mid'?.35:0;}
export function confiscate(s){
  const value=contraband(s)*good('contra').base,fine=Math.min(s.credits,value*2);
  const cargo={...s.cargo};delete cargo.contra;
  return {...s,cargo,credits:s.credits-fine,contracts:s.contracts.filter(c=>c.type!=='smuggle'),stats:{...s.stats,caught:s.stats.caught+1}};
}
export function evaded(s){return {...s,xp:s.xp+10};}
// Wreck: towed to the last station, owned cargo and pods lost, contracts kept.
export function wreck(s){const at=s.last||'kestrel';return {...s,at,system:station(at).system,hull:60,cargo:{},pods:0,day:s.day+1};}
export const worth = s => s.credits+cargoValue(s)+tradeIn(s)+Object.entries(s.up).reduce((a,[k,l])=>a+UPGRADES[k].costs.slice(0,l+1).reduce((x,y)=>x+y,0),0);

// ---------- Save validation ----------
const TYPES=Object.keys(MISSION_TYPES);
function cleanContract(c){
  if(!c||!TYPES.includes(c.type)||!station(c.from)||!station(c.to))return null;
  const qty=Number.isInteger(c.qty)&&c.qty>=0&&c.qty<=30?c.qty:null;if(qty==null)return null;
  if(c.good!=null&&!good(c.good))return null;
  if(!Number.isFinite(c.reward)||c.reward<=0||c.reward>20000)return null;
  const site=c.site&&systemOf(c.site.sys)&&Number.isInteger(c.site.seed)?{sys:c.site.sys,seed:c.site.seed}:null;
  if(['rescue','scan','bounty'].includes(c.type)&&!site)return null;
  return {id:String(c.id).slice(0,40),type:c.type,from:c.from,to:c.to,good:c.good??null,qty,reward:Math.round(c.reward),
    limit:Number.isFinite(c.limit)&&c.limit>0?c.limit:null,elapsed:Number.isFinite(c.elapsed)?Math.max(0,c.elapsed):0,site,done:site?!!c.done:true};
}
export function restore(raw){
  try{
    const s=typeof raw==='string'?JSON.parse(raw):raw;
    if(!s||s.schema!==SCHEMA)return initialState();
    const d=initialState();
    const at=station(s.at)?s.at:station(s.last)?s.last:'kestrel';
    const up={};for(const k of Object.keys(UPGRADES)){const l=s.up?.[k];up[k]=Number.isInteger(l)&&l>=0&&l<UPGRADES[k].values.length?l:0;}
    const ship=SHIPS[s.ship]?s.ship:'kiuru';
    const cargo={};for(const [g,n] of Object.entries(s.cargo||{}))if(good(g)&&Number.isInteger(n)&&n>0)cargo[g]=n;
    const contracts=(Array.isArray(s.contracts)?s.contracts:[]).map(cleanContract).filter(Boolean).slice(0,MAX_CONTRACTS);
    const data=(Array.isArray(s.data)?s.data:[]).filter(x=>x&&Number.isFinite(x.value)&&x.value>0&&x.value<5000).map(x=>({id:String(x.id).slice(0,40),value:Math.round(x.value)}));
    const found=(Array.isArray(s.found)?s.found:[]).filter(id=>poi(id));
    let next={...d,credits:Number.isFinite(s.credits)&&s.credits>=0?Math.floor(s.credits):d.credits,at,last:at,system:station(at).system,
      day:Number.isInteger(s.day)&&s.day>=0?s.day:0,hull:Number.isFinite(s.hull)?clamp(s.hull,1,100):100,ship,
      fuel:Number.isInteger(s.fuel)?clamp(s.fuel,0,SHIPS[ship].tank):SHIPS[ship].tank,cargo,contracts,up,data,found:[...new Set(found)],
      pods:Number.isInteger(s.pods)&&s.pods>0&&s.pods<=100?s.pods:0,xp:Number.isFinite(s.xp)&&s.xp>0?Math.floor(s.xp):0,
      sat:typeof s.sat==='object'&&s.sat?s.sat:{},stats:{...d.stats,...(s.stats||{})}};
    // Too much cargo for the hold (tampered save): drop pods, owned cargo, then contracts.
    while(free(next)<0){
      if(next.pods){next={...next,pods:next.pods-1};continue;}
      const g=Object.keys(next.cargo)[0];if(!g){next={...next,contracts:next.contracts.slice(0,-1)};continue;}
      const c={...next.cargo};c[g]--;if(!c[g])delete c[g];next={...next,cargo:c};}
    return next;
  }catch{return initialState();}
}
