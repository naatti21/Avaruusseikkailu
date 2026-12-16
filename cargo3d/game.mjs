// Rahtikierros: deterministic economy, contracts, upgrades and save rules.
// Dependency-free so that Node tests and the browser run the same code.
export const SCHEMA = 1;
export const STORE = 'avaruus-rahti-v1';

export const GOODS = Object.freeze([
  {id:'food', name:'Ruoka', base:20},
  {id:'ore', name:'Malmi', base:30},
  {id:'parts', name:'Varaosat', base:60},
  {id:'meds', name:'Lääkkeet', base:90},
  {id:'tech', name:'Elektroniikka', base:120}
]);
export const SYSTEMS = Object.freeze([
  {id:'kestrel', name:'Kestrel', danger:.006, star:0xfff1d6},
  {id:'vela', name:'Vela', danger:.02, star:0xbfd6ff}
]);
// factor < 1 = produced here (cheap), > 1 = in demand (expensive).
export const STATIONS = Object.freeze([
  {id:'kestrel', name:'Kestrel Port', system:'kestrel', type:'Maatalousasema',
    factors:{food:.6, meds:.9, parts:1.3, tech:1.35}},
  {id:'cinder', name:'Cinder Outpost', system:'kestrel', type:'Kaivosasema',
    factors:{ore:.55, food:1.4, meds:1.35}},
  {id:'vela', name:'Vela Junction', system:'vela', type:'Teollisuusasema',
    factors:{parts:.6, tech:.7, ore:1.5, food:1.25}}
]);
export const UPGRADES = Object.freeze({
  hold:  {name:'Ruuma', values:[8,16,24], costs:[0,600,1500], unit:'yksikköä'},
  shield:{name:'Kilpi', values:[1,.7,.45], costs:[0,500,1200], unit:'vahinko'},
  drive: {name:'Matkalentomoottori', values:[1,1.3,1.6], costs:[0,400,1000], unit:'nopeus'}
});
export const TANK = 3, FUEL_PRICE = 25, REPAIR_PRICE = 4, START_CREDITS = 300;

export function hash(text){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return h>>>0;}
export const station = id => STATIONS.find(s=>s.id===id);
export const good = id => GOODS.find(g=>g.id===id);
export const systemOf = id => SYSTEMS.find(s=>s.id===id);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export function initialState(){
  return {schema:SCHEMA, credits:START_CREDITS, at:'kestrel', day:0, hull:100, fuel:TANK,
    cargo:{}, contracts:[], sat:{}, up:{hold:0, shield:0, drive:0}, stats:{delivered:0, pirates:0, escaped:0, best:null}};
}
export const holdSize = s => UPGRADES.hold.values[s.up.hold];
export const used = s => Object.values(s.cargo).reduce((a,b)=>a+b,0)+s.contracts.reduce((a,c)=>a+c.qty,0);
export const free = s => holdSize(s)-used(s);

function satOf(s,st,g){return s.sat?.[st]?.[g]||0;}
function withSat(s,st,g,delta){
  const row={...(s.sat[st]||{})};row[g]=(row[g]||0)+delta;
  return {...s.sat,[st]:row};
}
// Mid price drifts a little each day; trading the same good moves it.
export function midPrice(s,st,g){
  const S=station(st),G=good(g),f=S.factors[g]??1;
  const drift=1+.1*Math.sin(s.day*.9+hash(st+':'+g)%628/100);
  return G.base*f*drift;
}
export function buyPrice(s,st,g){return Math.max(1,Math.round(midPrice(s,st,g)*1.06*(1+.02*Math.max(0,-satOf(s,st,g)))));}
export function sellPrice(s,st,g){return Math.max(1,Math.round(midPrice(s,st,g)*.94*Math.max(.6,1-.03*Math.max(0,satOf(s,st,g)))));}

export function buy(s,g,n=1){
  if(!s.at||!good(g)||n<1)return s;
  n=Math.min(n,free(s));const p=buyPrice(s,s.at,g);
  n=Math.min(n,Math.floor(s.credits/p));if(n<1)return s;
  return {...s,credits:s.credits-p*n,cargo:{...s.cargo,[g]:(s.cargo[g]||0)+n},sat:withSat(s,s.at,g,-n)};
}
export function sell(s,g,n=1){
  if(!s.at||!(s.cargo[g]>0))return s;
  n=Math.min(n,s.cargo[g]);let credits=s.credits,next=s;
  for(let i=0;i<n;i++){credits+=sellPrice(next,s.at,g);next={...next,sat:withSat(next,s.at,g,1)};}
  const cargo={...s.cargo,[g]:s.cargo[g]-n};if(!cargo[g])delete cargo[g];
  return {...next,credits,cargo};
}

// Contract board: changes only when the day changes (one day per docking).
export function board(s,st=s.at){
  if(!station(st))return [];
  const others=STATIONS.filter(x=>x.id!==st);
  return [0,1,2].map(i=>{
    const h=hash('C:'+st+':'+s.day+':'+i),to=others[(h+i)%others.length],G=GOODS[(h>>>5)%GOODS.length];
    const cross=station(st).system!==to.system,qty=2+((h>>>9)%5);
    const danger=cross||to.system==='vela';
    const reward=Math.round((qty*G.base*.25+(cross?200:70))*(danger?1.4:1)/5)*5;
    return {id:st+'-'+s.day+'-'+i,from:st,to:to.id,good:G.id,qty,reward,limit:cross?300:150,danger,elapsed:0};
  });
}
export function accept(s,id){
  if(!s.at||s.contracts.some(c=>c.id===id))return s;
  const c=board(s).find(x=>x.id===id);
  if(!c||c.qty>free(s)||s.contracts.length>=3)return s;
  return {...s,contracts:[...s.contracts,c]};
}
export function abandon(s,id){return {...s,contracts:s.contracts.filter(c=>c.id!==id)};}
// Called once per flight (at docking or wreck), not per frame.
export function tick(s,dt){
  if(s.at||!s.contracts.length)return s;
  return {...s,contracts:s.contracts.map(c=>({...c,elapsed:c.elapsed+dt}))};
}
export const contractPay = c => c.elapsed<=c.limit?Math.round(c.reward*1.5):c.reward;

// Docking: deliver contracts for this station, advance the day, decay trade pressure.
export function dock(s,st,flightTime=0){
  if(!station(st)||s.at)return {state:s,paid:[]};
  const paid=s.contracts.filter(c=>c.to===st).map(c=>({...c,pay:contractPay(c)}));
  const sat={};
  for(const [k,row] of Object.entries(s.sat)){sat[k]={};for(const [g,v] of Object.entries(row)){const n=Math.round(v*.6*10)/10;if(Math.abs(n)>=.5)sat[k][g]=n;}}
  const best=flightTime>0&&paid.length?(s.stats.best==null?flightTime:Math.min(s.stats.best,flightTime)):s.stats.best;
  return {state:{...s,at:st,day:s.day+1,sat,
    credits:s.credits+paid.reduce((a,c)=>a+c.pay,0),
    contracts:s.contracts.filter(c=>c.to!==st),
    stats:{...s.stats,delivered:s.stats.delivered+paid.length,best}},paid};
}
export function undock(s){return s.at?{...s,at:null,last:s.at}:s;}
export function jump(s,toSystem){
  if(s.at||!systemOf(toSystem)||s.fuel<1)return s;
  return {...s,fuel:s.fuel-1,system:toSystem};
}
export function refuel(s){
  if(!s.at||s.fuel>=TANK)return s;
  // Emergency fuel: a broke pilot with an empty tank always gets one jump home.
  if(s.fuel===0&&s.credits<FUEL_PRICE)return {...s,fuel:1};
  const n=Math.min(TANK-s.fuel,Math.floor(s.credits/FUEL_PRICE));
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
export const shieldFactor = s => UPGRADES.shield.values[s.up.shield];
export const driveFactor = s => UPGRADES.drive.values[s.up.drive];
export function damage(s,amount){return {...s,hull:Math.max(0,s.hull-amount*shieldFactor(s))};}

export const cargoValue = (s,st) => Object.entries(s.cargo).reduce((a,[g,n])=>a+n*good(g).base,0)+s.contracts.reduce((a,c)=>a+c.qty*good(c.good).base,0);
// value can be passed in so the flight loop does not rebuild it every frame.
export function pirateChance(s,system,dt,value=cargoValue(s)){return systemOf(system).danger*(value>0?1:.2)*dt;}
// Pirates take a third (rounded up) of each owned good; contract cargo is spared.
export function pirateLoss(s){
  const cargo={};let lost=0;
  for(const [g,n] of Object.entries(s.cargo)){const take=Math.ceil(n/3);lost+=take;if(n-take>0)cargo[g]=n-take;}
  const hit=damage(s,lost?15:25);
  return {...hit,cargo,stats:{...s.stats,pirates:s.stats.pirates+1}};
}
export function escaped(s){return {...s,stats:{...s.stats,escaped:s.stats.escaped+1}};}
// Wreck: towed to the last station, cargo lost, contracts kept, repair is free but costs a day.
export function wreck(s){return {...s,at:s.last||'kestrel',hull:60,cargo:{},day:s.day+1};}
export const worth = s => s.credits+cargoValue(s)+Object.entries(s.up).reduce((a,[k,l])=>a+UPGRADES[k].costs.slice(0,l+1).reduce((x,y)=>x+y,0),0);

export function restore(raw){
  try{
    const s=typeof raw==='string'?JSON.parse(raw):raw;
    if(!s||s.schema!==SCHEMA)return initialState();
    const d=initialState();
    const at=station(s.at)?s.at:station(s.last)?s.last:'kestrel';
    const up={};for(const k of Object.keys(UPGRADES)){const l=s.up?.[k];up[k]=Number.isInteger(l)&&l>=0&&l<UPGRADES[k].values.length?l:0;}
    const cargo={};for(const [g,n] of Object.entries(s.cargo||{}))if(good(g)&&Number.isInteger(n)&&n>0)cargo[g]=n;
    const contracts=(Array.isArray(s.contracts)?s.contracts:[]).filter(c=>c&&station(c.from)&&station(c.to)&&good(c.good)&&Number.isInteger(c.qty)&&c.qty>0&&Number.isFinite(c.reward)&&c.reward>0&&c.reward<5000)
      .slice(0,3).map(c=>({id:String(c.id).slice(0,40),from:c.from,to:c.to,good:c.good,qty:c.qty,reward:Math.round(c.reward),limit:c.limit===300?300:150,danger:!!c.danger,elapsed:Number.isFinite(c.elapsed)?Math.max(0,c.elapsed):0}));
    let next={...d,credits:Number.isFinite(s.credits)&&s.credits>=0?Math.floor(s.credits):d.credits,at,
      day:Number.isInteger(s.day)&&s.day>=0?s.day:0,hull:Number.isFinite(s.hull)?clamp(s.hull,1,100):100,
      fuel:Number.isInteger(s.fuel)?clamp(s.fuel,0,TANK):TANK,cargo,contracts,up,
      sat:typeof s.sat==='object'&&s.sat?s.sat:{},stats:{...d.stats,...(s.stats||{})}};
    // Too much cargo for the hold (tampered save): drop owned cargo first.
    while(free(next)<0){const g=Object.keys(next.cargo)[0];if(!g){next={...next,contracts:next.contracts.slice(0,-1)};continue;}
      const c={...next.cargo};c[g]--;if(!c[g])delete c[g];next={...next,cargo:c};}
    return next;
  }catch{return initialState();}
}
