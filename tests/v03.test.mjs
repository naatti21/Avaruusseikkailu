import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import * as G from '../v03/game.mjs';

const docked=(over={})=>({...G.initialState(),...over});
const fly=s=>G.undock(s);

test('start: docked at Kestrel in a Kiuru with an 8-unit hold and a full 3-jump tank',()=>{
  const s=G.initialState();
  assert.equal(s.at,'kestrel');assert.equal(s.ship,'kiuru');assert.equal(G.holdSize(s),8);assert.equal(s.fuel,G.tank(s));assert.equal(G.rankName(s),'Kadetti');
});
test('system graph: every link goes both ways and every system is reachable',()=>{
  for(const s of G.SYSTEMS)for(const l of s.links)assert.ok(G.systemOf(l).links.includes(s.id),s.id+'↔'+l);
  for(const a of G.SYSTEMS)for(const b of G.SYSTEMS)assert.ok(G.hops(a.id,b.id)<=2,a.id+'→'+b.id);
  assert.equal(G.hops('kestrel','aurora'),2);
});
test('there is a profitable route for every legal good group and no same-station profit',()=>{
  const s=G.initialState();
  assert.ok(G.buyPrice(s,'kestrel','food')<G.sellPrice(s,'cinder','food'));
  assert.ok(G.buyPrice(s,'cinder','ore')<G.sellPrice(s,'vela','ore'));
  assert.ok(G.buyPrice(s,'aurora','tech')<G.sellPrice(s,'kestrel','tech'));
  for(const st of G.STATIONS)for(const g of G.GOODS)if(G.canBuy(st.id,g.id))assert.ok(G.buyPrice(s,st.id,g.id)>G.sellPrice(s,st.id,g.id),st.id+g.id);
});
test('contraband trades only where listed, crystals can only be sold',()=>{
  assert.equal(G.tradable('kestrel','contra'),false);assert.equal(G.tradable('nyx','contra'),true);
  assert.equal(G.canBuy('aurora','crystal'),false);assert.equal(G.tradable('aurora','crystal'),true);
  const s=docked({at:'kestrel',cargo:{contra:2}});assert.equal(G.sell(s,'contra',1),s);
  const sold=G.sell(docked({at:'aurora',cargo:{crystal:2}}),'crystal',2);assert.ok(sold.credits>300);assert.equal(sold.cargo.crystal,undefined);
});
test('daily events change prices and pirate danger deterministically',()=>{
  assert.deepEqual(G.events(5),G.events(5));
  let found=false;
  for(let d=0;d<40&&!found;d++)for(const e of G.events(d))if(e.station&&e.good){
    const s=docked({day:d}),base=G.GOODS.find(g=>g.id===e.good).base*(G.station(e.station).factors[e.good]??1);
    const mid=G.midPrice(s,e.station,e.good);assert.ok(e.f>1?mid>base*.9*1.2:mid<base*1.1*.8);found=true;break;}
  assert.ok(found);
  for(let d=0;d<60;d++){const e=G.events(d).find(x=>x.kind==='pirates');if(e){assert.ok(G.danger(docked({day:d}),e.system)>G.systemOf(e.system).danger);return;}}
  assert.fail('no pirate event in 60 days');
});
test('boards mix several mission types; smuggling only at Nyx; ids are unique',()=>{
  const types=new Set();
  for(let d=0;d<10;d++)for(const st of G.STATIONS){const b=G.board(docked({day:d}),st.id);assert.equal(b.length,4);
    assert.equal(new Set(b.map(c=>c.id)).size,4);assert.ok(new Set(b.map(c=>c.type)).size>=2,'variety '+st.id+d);
    for(const c of b){types.add(c.type);assert.ok(c.reward>0);if(c.type==='smuggle')assert.equal(st.id,'nyx');
      if(c.site){assert.ok(G.systemOf(c.site.sys));assert.equal(c.done,false);}else assert.equal(c.done,true);}}
  for(const t of Object.keys(G.MISSION_TYPES))assert.ok(types.has(t),'type '+t);
});
test('rank raises mission rewards',()=>{
  const a=G.board(docked({day:3}),'vela'),b=G.board(docked({day:3,xp:2500}),'vela');
  for(let i=0;i<4;i++)assert.ok(b[i].reward>=a[i].reward);assert.ok(b.some((c,i)=>c.reward>a[i].reward));
});
test('cargo contract: accept, deliver, time bonus',()=>{
  let s=docked({at:'kestrel'});
  let day=0,c;for(;day<30;day++){c=G.board(docked({day}),'kestrel').find(x=>x.type==='cargo'&&x.to==='cinder');if(c)break;}
  s=docked({day});s=G.accept(s,c.id);assert.equal(G.used(s),c.qty);
  s=G.tick(fly(s),10);const r=G.dock(s,'cinder',10);
  assert.equal(r.paid.length,1);assert.equal(r.paid[0].pay,Math.round(c.reward*1.5));assert.equal(r.state.contracts.length,0);assert.ok(r.state.xp>0);
});
test('express contract pays only 40 % when late',()=>{
  const c={type:'express',reward:500,limit:100,elapsed:150};assert.equal(G.contractPay(c),200);assert.equal(G.contractPay({...c,elapsed:50}),500);
});
test('site missions pay only after the site is done',()=>{
  const c={id:'x',type:'scan',from:'kestrel',to:'kestrel',good:null,qty:0,reward:300,limit:null,elapsed:0,site:{sys:'vela',seed:5},done:false};
  let s=fly(docked({contracts:[c]}));
  assert.equal(G.dock(s,'kestrel').paid.length,0);
  s=G.completeSite(s,'x');assert.equal(s.contracts[0].done,true);
  const r=G.dock(s,'kestrel');assert.equal(r.paid[0].pay,300);assert.equal(r.state.credits,600);
});
test('rescue reserves one hold slot; loose pods pay at any station',()=>{
  const c={id:'r',type:'rescue',from:'kestrel',to:'kestrel',good:null,qty:1,reward:200,limit:300,elapsed:0,site:{sys:'kestrel',seed:9},done:false};
  let s=docked({contracts:[c]});assert.equal(G.free(s),7);
  s=G.pickupPod(fly(s));assert.equal(s.pods,1);assert.equal(G.free(s),6);
  const r=G.dock(s,'cinder');assert.equal(r.pods,1);assert.equal(r.state.credits,300+G.POD_REWARD);assert.equal(r.state.pods,0);
});
test('bounty kill pays reward and completes the bounty contract',()=>{
  const c={id:'b',type:'bounty',from:'nyx',to:'nyx',good:null,qty:0,reward:500,limit:null,elapsed:0,site:{sys:'nyx',seed:1},done:false};
  const s=G.kill(fly(docked({contracts:[c]})),'nyx','b');
  assert.equal(s.credits,300+G.killReward('nyx'));assert.equal(s.contracts[0].done,true);assert.equal(s.stats.kills,1);
});
test('police: risk only with contraband; confiscation fines and removes smuggling',()=>{
  const s=docked();assert.equal(G.scanRisk(s,'aurora'),0);
  const c={id:'s',type:'smuggle',from:'nyx',to:'aurora',good:'contra',qty:2,reward:600,limit:400,elapsed:0,site:null,done:true};
  const hot=docked({cargo:{contra:1},contracts:[c],credits:1000});
  assert.equal(G.scanRisk(hot,'aurora'),.7);assert.equal(G.scanRisk(hot,'vela'),.35);assert.equal(G.scanRisk(hot,'nyx'),0);
  const caught=G.confiscate(hot);assert.equal(caught.cargo.contra,undefined);assert.equal(caught.contracts.length,0);assert.equal(caught.credits,1000-3*80*2);
  assert.equal(G.confiscate(docked({cargo:{contra:5},credits:50})).credits,0);
});
test('mining yields ore or crystals and fills the hold up to its size',()=>{
  const y=G.mineYield(123,'nyx');assert.ok(['ore','crystal'].includes(y.good));assert.ok(y.n>=1&&y.n<=3);
  let crystals=0;for(let i=0;i<400;i++)if(G.mineYield(i*7919,'nyx').good==='crystal')crystals++;assert.ok(crystals>40&&crystals<200);
  let s=docked({cargo:{food:7}});s=G.pickup(s,'crystal',3);assert.equal(s.cargo.crystal,1);assert.equal(G.free(s),0);assert.equal(s.stats.mined,1);
});
test('exploration: a point of interest gives data once; Aurora pays +50 %',()=>{
  let s=G.discover(docked(),'hulk');assert.equal(s.data.length,1);assert.equal(G.discover(s,'hulk'),s);
  s=G.addData(s,'sig-1',100);assert.equal(G.dataValue(s,'kestrel'),520);assert.equal(G.dataValue(s,'aurora'),780);
  const sold=G.sellData({...s,at:'aurora'});assert.equal(sold.credits,300+780);assert.equal(sold.data.length,0);
});
test('signals: all four kinds occur; dangerous systems ambush more',()=>{
  const count=sys=>{const c={};for(let i=0;i<1000;i++){const t=G.signalType(i*37,sys);c[t]=(c[t]||0)+1;}return c;};
  const k=count('kestrel'),n=count('nyx');for(const t of ['salvage','derelict','pod','ambush'])assert.ok(k[t]>0,t);
  assert.ok(n.ambush>k.ambush);
});
test('ships: rank and credits gate purchases; trade-in; hold must fit',()=>{
  let s=docked({at:'vela',credits:5000});
  assert.equal(G.canBuyShip(s,'muuli'),false,'rank');
  s={...s,xp:300};assert.equal(G.canBuyShip(s,'muuli'),true);
  assert.equal(G.canBuyShip({...s,at:'kestrel'},'muuli'),false,'no yard');
  const m=G.buyShip(s,'muuli');assert.equal(m.ship,'muuli');assert.equal(G.holdSize(m),20);assert.equal(m.credits,5000-2400);
  const back=G.buyShip({...m,xp:300,credits:0,cargo:{ore:10}},'haukka');assert.equal(back.ship,'muuli','cargo does not fit and too poor');
  const k=G.buyShip({...m,xp:1000,credits:3000},'kotka');assert.equal(k.ship,'kotka');assert.equal(k.credits,3000+Math.round(2400*.6)-3600);assert.equal(G.tank(k),5);
});
test('damage scales with shield and hull strength',()=>{
  const a=G.damage(docked(),20),b=G.damage(docked({ship:'muuli'}),20),c=G.damage(docked({up:{hold:0,shield:2,drive:0,laser:0}}),20);
  assert.equal(a.hull,80);assert.ok(b.hull>a.hull);assert.equal(Math.round(c.hull),91);
});
test('jumps need a link and fuel; refuel has an emergency unit',()=>{
  let s=fly(docked());assert.equal(G.jump(s,'aurora'),s);s=G.jump(s,'nyx');assert.equal(s.system,'nyx');assert.equal(s.fuel,2);
  const broke=docked({fuel:0,credits:10});assert.equal(G.refuel(broke).fuel,1);
});
test('pirate loss spares contract cargo; wreck keeps contracts and loses pods',()=>{
  const c={id:'c',type:'cargo',from:'kestrel',to:'vela',good:'food',qty:2,reward:100,limit:200,elapsed:0,site:null,done:true};
  const s=fly(docked({cargo:{ore:3},contracts:[c],pods:1}));
  const l=G.pirateLoss(s,false);assert.equal(l.cargo.ore,2);assert.equal(l.contracts.length,1);assert.equal(l.hull,100);
  const w=G.wreck(s);assert.equal(w.at,'kestrel');assert.equal(w.pods,0);assert.deepEqual(w.cargo,{});assert.equal(w.contracts.length,1);
});
test('restore: round trip, bad data cleaned, foreign schema resets, hold overflow trimmed',()=>{
  const s={...G.initialState(),credits:1234,ship:'haukka',xp:400,found:['probe','nope'],data:[{id:'a',value:100},{id:'b',value:-5}],
    contracts:[{id:'x',type:'scan',from:'vela',to:'vela',good:null,qty:0,reward:300,limit:null,elapsed:5,site:{sys:'nyx',seed:3},done:false},{id:'y',type:'scan',from:'vela',to:'vela',qty:0,reward:300}]};
  const r=G.restore(JSON.stringify(s));
  assert.equal(r.credits,1234);assert.equal(r.ship,'haukka');assert.deepEqual(r.found,['probe']);assert.equal(r.data.length,1);assert.equal(r.contracts.length,1);
  assert.deepEqual(G.restore('{"schema":99}'),G.initialState());assert.deepEqual(G.restore('not json'),G.initialState());
  const over=G.restore({...G.initialState(),cargo:{ore:30},pods:3});assert.equal(G.free(over),0);assert.equal(over.pods,0);
  const many=G.restore({...G.initialState(),data:Array.from({length:60},(_,i)=>({id:'d'+i,value:100}))});assert.equal(many.data.length,60);
  const pods=G.restore({...G.initialState(),ship:'muuli',pods:14});assert.equal(pods.pods,14);
  const mid=G.restore({...G.initialState(),at:null,last:'vela'});assert.equal(mid.at,'vela');assert.equal(mid.system,'vela');
});
test('v03 page is self-contained: local three.js, no CDN, own storage key',()=>{
  const html=readFileSync('v03/index.html','utf8');
  assert.ok(html.includes('./vendor/three.min.js'));assert.ok(!/https?:\/\//.test(html.replace(/<!--[\s\S]*?-->/g,'')));
  assert.ok(existsSync('v03/vendor/three.min.js'));assert.notEqual(G.STORE,'avaruus-rahti-v1');
  for(const id of ['gl','hud','stick','thr','fire','cruise','jump','target','camb','dock','tabs','pane','launch','go'])assert.ok(html.includes('id="'+id+'"'),id);
});
test('game loop code avoids per-frame Object.entries/values and new vectors',()=>{
  const src=readFileSync('v03/app.mjs','utf8');
  const body=src.slice(src.indexOf('// ---------- Main step'),src.indexOf('// ---------- Station screens'));
  assert.ok(!/Object\.(entries|values)\(/.test(body),'no Object.entries/values in step');
  assert.ok(!/new T\.Vector3\(/.test(body.replace(/signal=\{pos:new T\.Vector3\(\)/,'')),'no new vectors in step');
});
test('pirate chance accepts a cached risk value',()=>{
  const s=docked();assert.equal(G.pirateChance(s,'nyx',1),G.pirateChance(s,'nyx',1,G.cargoValue(s),G.danger(s,'nyx')));
  assert.equal(G.pirateChance(s,'nyx',1,100,.5),.5);
});
test('fight lifecycle: give up after 70 s, retreat under 35 % hull, calm periods survive jumps',()=>{
  assert.equal(G.enemyLeaves(10,80),null);assert.equal(G.enemyLeaves(71,80),'giveup');assert.equal(G.enemyLeaves(5,30),'loot');
  assert.equal(G.calmAfterFight(0),150);assert.equal(G.calmAfterFight(200),200);
  assert.equal(G.calmAfterJump(140),140,'a jump keeps the remaining calm');assert.equal(G.calmAfterJump(0),10);
});
test('a wanted pirate that escaped returns only while its bounty is unfinished',()=>{
  const c={id:'b',type:'bounty',from:'nyx',to:'nyx',good:null,qty:0,reward:500,limit:null,elapsed:0,site:{sys:'nyx',seed:1},done:false};
  const s=docked({contracts:[c]});assert.equal(G.bountyReturnAt(s,'b',30),150);
  assert.equal(G.bountyReturnAt(G.completeSite(s,'b'),'b',30),null);assert.equal(G.bountyReturnAt(s,'nope',30),null);
});
