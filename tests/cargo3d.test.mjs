import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../cargo3d/game.mjs';

const at=(s,st)=>({...s,at:st});
test('starting state is docked at Kestrel with an 8-unit hold',()=>{
  const s=G.initialState();assert.equal(s.at,'kestrel');assert.equal(G.holdSize(s),8);assert.equal(G.free(s),8);
});
test('produced goods are cheap and wanted goods expensive; there is a profitable route',()=>{
  const s=G.initialState();
  assert.ok(G.buyPrice(s,'kestrel','food')<G.sellPrice(s,'cinder','food'));
  assert.ok(G.buyPrice(s,'cinder','ore')<G.sellPrice(s,'vela','ore'));
  assert.ok(G.buyPrice(s,'vela','tech')<G.sellPrice(s,'kestrel','tech'));
  for(const st of G.STATIONS)for(const g of G.GOODS)assert.ok(G.buyPrice(s,st.id,g.id)>G.sellPrice(s,st.id,g.id),'no same-station profit '+st.id+g.id);
});
test('buying respects hold space and credits; selling pays and pushes price down',()=>{
  let s=G.buy(G.initialState(),'food',99);
  assert.equal(s.cargo.food,8);assert.equal(G.free(s),0);
  assert.equal(G.buy(s,'ore',1),s);
  const fresh={...G.initialState(),cargo:{food:8}};
  const before=G.sellPrice(fresh,'kestrel','food');
  const sold=G.sell(fresh,'food',8);
  assert.equal(sold.cargo.food,undefined);assert.ok(sold.credits>fresh.credits);
  assert.ok(G.sellPrice(sold,'kestrel','food')<before);
  const poor={...G.initialState(),credits:5};assert.equal(G.buy(poor,'tech',1),poor);
});
test('trade pressure fades after docking',()=>{
  let s=G.sell({...G.initialState(),cargo:{food:8}},'food',8);
  const low=G.sellPrice(s,'kestrel','food');
  for(let i=0;i<6;i++)s=G.dock(G.undock(s),'kestrel').state;
  assert.ok(G.sellPrice({...s,day:0},'kestrel','food')>low);
});
test('contract board is deterministic per station and day',()=>{
  const s=G.initialState();
  assert.deepEqual(G.board(s),G.board(G.restore(JSON.stringify(s))));
  assert.notDeepEqual(G.board(s),G.board({...s,day:1}));
  for(const c of G.board(s)){assert.notEqual(c.to,'kestrel');assert.ok(c.qty>=2&&c.qty<=6);}
});
test('contract cargo takes hold space and pays once, with time bonus',()=>{
  let s=G.initialState();const c=G.board(s)[0];
  s=G.accept(s,c.id);assert.equal(G.used(s),c.qty);assert.equal(G.accept(s,c.id),s);
  s=G.undock(s);s=G.tick(s,10);
  const {state,paid}=G.dock(s,c.to,10);
  assert.equal(paid.length,1);assert.equal(state.credits,G.START_CREDITS+Math.round(c.reward*1.5));
  assert.equal(state.contracts.length,0);assert.equal(state.stats.delivered,1);
  const late=G.tick(G.undock(G.accept(G.initialState(),c.id)),c.limit+1);
  assert.equal(G.dock(late,c.to).state.credits,G.START_CREDITS+c.reward);
});
test('docking at the wrong station keeps the contract',()=>{
  let s=G.initialState();const c=G.board(s)[0];s=G.undock(G.accept(s,c.id));
  const other=G.STATIONS.find(x=>x.id!==c.to).id;
  assert.equal(G.dock(s,other).state.contracts.length,1);
});
test('jumps cost fuel and need to be in flight',()=>{
  const s=G.initialState();assert.equal(G.jump(s,'vela'),s);
  const j=G.jump(G.undock(s),'vela');assert.equal(j.fuel,G.TANK-1);
  assert.equal(G.jump({...G.undock(s),fuel:0},'vela').fuel,0);
});
test('refuel, repair and upgrades cost credits and cap at max',()=>{
  let s={...G.initialState(),credits:5000,fuel:0,hull:50};
  s=G.refuel(s);assert.equal(s.fuel,G.TANK);assert.equal(s.credits,5000-3*G.FUEL_PRICE);
  s=G.repair(s);assert.equal(s.hull,100);
  s=G.upgrade(s,'hold');assert.equal(G.holdSize(s),16);
  s=G.upgrade(G.upgrade(s,'shield'),'shield');assert.equal(G.shieldFactor(s),.45);
  assert.equal(G.upgrade(s,'shield'),s);
});
test('repair reaches 100 % from a fractional hull',()=>{
  const s={...G.initialState(),hull:82.5,credits:1000};const r=G.repair(s);assert.equal(r.hull,100);assert.equal(r.credits,1000-18*G.REPAIR_PRICE);
});
test('a broke pilot with an empty tank gets emergency fuel',()=>{
  const s={...G.initialState(),fuel:0,credits:10};const r=G.refuel(s);
  assert.equal(r.fuel,1);assert.equal(r.credits,10);assert.equal(G.refuel(r),r);
});
test('pirates take a third of owned cargo but spare contract cargo; shield reduces damage',()=>{
  let s=G.buy(G.initialState(),'food',6);const c=G.board(s).find(x=>x.qty<=2)||G.board(s)[0];
  s={...s,contracts:[{...c,qty:2}]};
  const hit=G.pirateLoss(s);assert.equal(hit.cargo.food,4);assert.equal(hit.contracts.length,1);assert.equal(hit.hull,85);
  const shielded=G.pirateLoss({...s,up:{...s.up,shield:2}});assert.ok(shielded.hull>hit.hull);
  assert.ok(G.pirateChance(s,'vela',1)>G.pirateChance(s,'kestrel',1));
});
test('saves round-trip and tampered saves are cleaned',()=>{
  let s=G.buy(G.initialState(),'ore',3);s=G.accept(s,G.board(s)[0].id);
  assert.deepEqual(G.restore(JSON.stringify(s)),s);
  const flying=G.undock(s);assert.equal(G.restore(JSON.stringify(flying)).at,'kestrel');
  const bad=G.restore(JSON.stringify({...s,cargo:{food:500,gold:3},credits:-4,up:{hold:9}}));
  assert.ok(G.free(bad)>=0);assert.equal(bad.cargo.gold,undefined);assert.equal(bad.credits,G.START_CREDITS);
  assert.equal(G.restore('nonsense').at,'kestrel');
});
import {readFileSync,existsSync} from 'node:fs';
test('cargo3d page loads only local files',()=>{
  const html=readFileSync('cargo3d/index.html','utf8');
  assert.ok(!/https?:\/\//.test(html),'no remote scripts');
  for(const f of ['cargo3d/app.mjs','cargo3d/style.css','cargo3d/vendor/three.min.js'])assert.ok(existsSync(f),f);
});
