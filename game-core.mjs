// Deterministic game rules: dependency-free so that Node and the browser run the same tests.
export const SCHEMA = 2;
export const MAX_FUEL = 6;
export const BIG_TANK_FUEL = 9;
export const TANK_PRICE = 180;
export const SYSTEMS = Object.freeze([
  {id:'kestrel',name:'Kestrel Port',x:17,y:72,station:true,body:false},
  {id:'vela',name:'Vela Junction',x:48,y:43,station:true,body:false},
  {id:'orion',name:'Orion Reach',x:81,y:22,station:false,body:true},
  {id:'nyx',name:'Nyx Drift',x:76,y:78,station:false,body:true},
  {id:'cinder',name:'Cinder Outpost',x:18,y:22,station:true,body:false}
]);
export const LINKS = Object.freeze([['kestrel','vela'],['vela','orion'],['vela','nyx'],['orion','nyx'],['kestrel','cinder'],['cinder','orion']]);
export const STATIONS = Object.freeze(SYSTEMS.filter(s=>s.station).map(s=>s.id));
export const CARGO = Object.freeze([
  {id:'med',name:'Lääkintätarvikkeet',bonus:30},
  {id:'parts',name:'Varaosat',bonus:15},
  {id:'ore',name:'Malminäytteet',bonus:0},
  {id:'seeds',name:'Siemenpankki',bonus:40},
  {id:'mail',name:'Postisäkit',bonus:5}
]);
export const RANKS = Object.freeze([
  {at:0,name:'Harjoittelija'},{at:2,name:'Kuriiri'},{at:5,name:'Luotettu kuriiri'},{at:9,name:'Tähtikuriiri'}
]);
export const BOARD_SIZE = 3;
const starts=['Astra','Vey','Lumi','Kora','Tari','Nera','Elo','Oryn','Mira','Sela'];
const ends=['-7',' Prime',' IX','-42',' Minor',' V','-12',' Delta'];
export function hash(text) {
  let h=2166136261;
  for (let i=0;i<text.length;i++) {h=Math.imul(h^text.charCodeAt(i),16777619);}
  return h>>>0;
}
export function generatedName(id) {
  const s=hash('AVARUUS-2026:'+id);
  return starts[s%starts.length]+ends[Math.floor(s/starts.length)%ends.length];
}
export function system(id){return SYSTEMS.find(s=>s.id===id);}
export function targetAngles(id){return id==='orion'?{yaw:.24,pitch:-.08}:{yaw:-.22,pitch:.12};}
export function linked(a,b){return LINKS.some(e=>(e[0]===a&&e[1]===b)||(e[0]===b&&e[1]===a));}
export function initialState(){
  return {schema:SCHEMA,system:'kestrel',scene:'station',credits:150,fuel:MAX_FUEL,
    mission:'available',scanner:1,discoveries:{},distance:110,yaw:0,pitch:0,flights:0,
    tank:1,contract:null,contractsDone:0};
}
export function restore(raw){
  try{
    const s=typeof raw==='string'?JSON.parse(raw):raw;
    if(!s||(s.schema!==1&&s.schema!==SCHEMA)||!system(s.system)||!['station','flight'].includes(s.scene))return initialState();
    if(!Number.isFinite(s.credits)||s.credits<0||!Number.isInteger(s.fuel)||s.fuel<0||s.fuel>(s.tank===2?BIG_TANK_FUEL:MAX_FUEL))return initialState();
    if(!['available','accepted','delivered'].includes(s.mission))return initialState();
    const defaults=initialState();
    const discoveries={};
    for(const id of ['orion','nyx']){
      const d=s.discoveries?.[id];
      if(d?.found===true)discoveries[id]={found:true,customName:typeof d.customName==='string'&&validName(d.customName)?d.customName:null};
    }
    // Schema 1 saves (alpha 0.1) have no contracts or tank: they migrate to the defaults.
    return {...defaults,...s,schema:SCHEMA,discoveries,scanner:s.scanner===2?2:1,tank:s.tank===2?2:1,
      contract:validContract(s.contract),
      contractsDone:Number.isInteger(s.contractsDone)&&s.contractsDone>=0?s.contractsDone:0,
      yaw:clamp(Number(s.yaw)||0,-.8,.8),pitch:clamp(Number(s.pitch)||0,-.8,.8),
      distance:clamp(Number(s.distance)||110,18,110),
      flights:Number.isInteger(s.flights)&&s.flights>=0?s.flights:0};
  }catch{return initialState();}
}
function validContract(c){
  if(!c||typeof c!=='object')return null;
  if(!STATIONS.includes(c.from)||!STATIONS.includes(c.to)||c.from===c.to)return null;
  const cargo=CARGO.find(x=>x.id===c.cargo);
  if(!cargo||!Number.isInteger(c.reward)||c.reward<1||c.reward>2000||typeof c.id!=='string')return null;
  return {id:c.id.slice(0,40),from:c.from,to:c.to,cargo:cargo.id,hops:hops(c.from,c.to),reward:c.reward};
}
export function clamp(n,a,b){return Math.max(a,Math.min(b,n));}
export function acceptMission(s){
  if(s.scene!=='station'||s.system!=='kestrel'||s.mission!=='available')return s;
  return {...s,mission:'accepted'};
}
export function fuelMax(s){return s.tank===2?BIG_TANK_FUEL:MAX_FUEL;}
export function hops(a,b){
  if(a===b)return 0;
  const seen=new Set([a]);let frontier=[a],n=0;
  while(frontier.length){
    n++;const next=[];
    for(const id of frontier)for(const [x,y] of LINKS){
      const other=x===id?y:y===id?x:null;
      if(!other||seen.has(other))continue;
      if(other===b)return n;
      seen.add(other);next.push(other);
    }
    frontier=next;
  }
  return Infinity;
}
export function deliveries(s){return s.contractsDone+(s.mission==='delivered'?1:0);}
export function rank(s){
  const d=deliveries(s);let r=RANKS[0],i=0;
  RANKS.forEach((x,j)=>{if(d>=x.at){r=x;i=j;}});
  const next=RANKS[i+1];
  return {level:i,name:r.name,next:next?next.at-d:null,nextName:next?.name||null};
}
export function cargoName(id){return CARGO.find(c=>c.id===id)?.name||id;}
// Deterministic contract board: it changes only after a delivery, so reloading cannot reroll it.
export function board(s,station){
  if(!STATIONS.includes(station)||s.mission!=='delivered')return [];
  const others=STATIONS.filter(id=>id!==station),bonus=rank(s).level*10;
  const base=hash('BOARD:'+station+':'+s.contractsDone);
  return Array.from({length:BOARD_SIZE},(_,i)=>{
    const h=hash('BOARD:'+station+':'+s.contractsDone+':'+i);
    const to=others[(base+i)%others.length],cargo=CARGO[(h>>>4)%CARGO.length],n=hops(station,to);
    return {id:station+'-'+s.contractsDone+'-'+i,from:station,to,cargo:cargo.id,hops:n,
      reward:40+n*50+cargo.bonus+((h>>>9)%4)*5+bonus};
  });
}
export function acceptContract(s,id){
  if(s.scene!=='station'||s.contract)return s;
  const c=board(s,s.system).find(x=>x.id===id);
  return c?{...s,contract:c}:s;
}
export function abandonContract(s){
  if(s.scene!=='station'||!s.contract)return s;
  return {...s,contract:null};
}
export function launch(s){
  if(s.scene!=='station')return s;
  return {...s,scene:'flight',distance:110,yaw:0,pitch:0};
}
export function jump(s,to){
  if(!system(to)||to===s.system||!linked(s.system,to)||s.fuel<1)return s;
  return {...s,system:to,scene:'flight',fuel:s.fuel-1,flights:s.flights+1,
    distance:110,yaw:0,pitch:0};
}
export function dock(s){
  if(s.scene!=='flight'||!system(s.system).station)return s;
  if(s.system==='vela'&&s.mission==='accepted')
    return {...s,scene:'station',mission:'delivered',credits:s.credits+240};
  if(s.contract?.to===s.system)
    return {...s,scene:'station',credits:s.credits+s.contract.reward,contract:null,contractsDone:s.contractsDone+1};
  return {...s,scene:'station'};
}
// Safe fallback after fuel runs out in an uninhabited system.
export function emergencyTow(s){
  if(s.fuel!==0||s.scene!=='flight')return s;
  return {...s,system:'kestrel',scene:'station',distance:110,yaw:0,pitch:0,
    fuel:1,credits:Math.max(0,s.credits-35)};
}
export function refuel(s){
  if(s.scene!=='station'||s.fuel>=fuelMax(s))return s;
  const cost=s.credits>=12?12:0; // emergency fuel prevents a stranded player
  if(cost===0&&s.fuel>0)return s;
  return {...s,credits:s.credits-cost,fuel:s.fuel+1};
}
export function refuelFull(s){
  let next=s;
  for(let i=0;i<BIG_TANK_FUEL;i++){const r=refuel(next);if(r===next)break;next=r;if(next.credits<12)break;}
  return next;
}
export function upgradeTank(s){
  if(s.scene!=='station'||s.tank===2||s.credits<TANK_PRICE)return s;
  return {...s,credits:s.credits-TANK_PRICE,tank:2};
}
export function upgradeScanner(s){
  if(s.scene!=='station'||s.scanner===2||s.credits<120)return s;
  return {...s,credits:s.credits-120,scanner:2};
}
export function scanReady(s){
  if(s.scene!=='flight'||!system(s.system).body||s.discoveries[s.system]?.found)return false;
  const a=targetAngles(s.system);
  return s.distance<=(s.scanner===2?68:40)&&
    Math.abs(s.yaw-a.yaw)<=(s.scanner===2?.23:.15)&&
    Math.abs(s.pitch-a.pitch)<=(s.scanner===2?.23:.15);
}
export function scan(s){
  if(!scanReady(s))return s;
  return {...s,credits:s.credits+70,discoveries:{...s.discoveries,
    [s.system]:{found:true,customName:null}}};
}
export function validName(name){
  return typeof name==='string'&&name.trim().length>=3&&name.trim().length<=26&&
    /^[\p{L}\p{N} -]+$/u.test(name.trim())&&!/  /.test(name.trim());
}
export function nameDiscovery(s,id,name){
  const d=s.discoveries?.[id];
  if(!d?.found||d.customName||!validName(name))return s;
  return {...s,discoveries:{...s.discoveries,[id]:{found:true,customName:name.trim()}}};
}
export function bodyName(s,id){return s.discoveries?.[id]?.customName||generatedName(id);}