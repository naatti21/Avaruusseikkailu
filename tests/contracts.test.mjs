import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,restore,jump,dock,launch,acceptMission,board,acceptContract,abandonContract,hops,
  rank,deliveries,refuel,refuelFull,upgradeTank,fuelMax,SCHEMA} from '../game-core.mjs';

const afterTutorial=()=>dock(jump(acceptMission(initialState()),'vela'));

test('alpha 0.1 (schema 1) saves migrate without losing progress',()=>{
  const old={schema:1,system:'vela',scene:'station',credits:390,fuel:5,mission:'delivered',scanner:2,
    discoveries:{orion:{found:true,customName:'Uusi Maa'}},distance:110,yaw:0,pitch:0,flights:3};
  const s=restore(JSON.stringify(old));
  assert.equal(s.schema,SCHEMA);assert.equal(s.credits,390);assert.equal(s.scanner,2);
  assert.equal(s.discoveries.orion.customName,'Uusi Maa');assert.equal(s.flights,3);
  assert.equal(s.contract,null);assert.equal(s.contractsDone,0);assert.equal(s.tank,1);
});
test('route length is the shortest hop count',()=>{
  assert.equal(hops('kestrel','vela'),1);assert.equal(hops('cinder','vela'),2);assert.equal(hops('cinder','nyx'),2);assert.equal(hops('kestrel','nyx'),2);
});
test('board opens after the tutorial and is deterministic',()=>{
  assert.deepEqual(board(initialState(),'kestrel'),[]);
  const s=afterTutorial();
  const b=board(s,'vela');
  assert.equal(b.length,3);assert.deepEqual(board(restore(JSON.stringify(s)),'vela'),b);
  for(const c of b){assert.equal(c.from,'vela');assert.notEqual(c.to,'vela');assert.ok(c.reward>c.hops*12,'reward beats fuel cost');}
  assert.deepEqual(board(s,'orion'),[]);
});
test('a contract pays once at its destination and refreshes the board',()=>{
  let s=afterTutorial();
  const c=board(s,'vela')[0];
  s=acceptContract(s,c.id);assert.deepEqual(s.contract,c);
  assert.equal(acceptContract(s,board(s,'vela')[1].id),s,'only one contract at a time');
  const credits=s.credits;
  s=launch(s);
  // Fly the route.
  const path={kestrel:['kestrel'],cinder:['kestrel','cinder']}[c.to];
  for(const id of path)s=jump(s,id);
  s=dock(s);
  assert.equal(s.credits,credits+c.reward);assert.equal(s.contract,null);assert.equal(s.contractsDone,1);
  assert.equal(dock(launch(s)).credits,s.credits,'no double pay');
  assert.notDeepEqual(board(s,'vela'),board({...s,contractsDone:0},'vela'));
});
test('a delivery survives reload mid-route',()=>{
  let s=afterTutorial();const c=board(s,'vela')[0];
  s=jump(launch(acceptContract(s,c.id)),'kestrel');
  const r=restore(JSON.stringify(s));assert.deepEqual(r.contract,c);
});
test('tampered contracts are dropped on load',()=>{
  const s={...afterTutorial(),contract:{id:'x',from:'vela',to:'nyx',cargo:'ore',reward:100}};
  assert.equal(restore(JSON.stringify(s)).contract,null);
  const s2={...afterTutorial(),contract:{id:'x',from:'vela',to:'kestrel',cargo:'ore',reward:999999}};
  assert.equal(restore(JSON.stringify(s2)).contract,null);
});
test('abandoning a contract frees the hold without pay',()=>{
  let s=afterTutorial();s=acceptContract(s,board(s,'vela')[0].id);
  const a=abandonContract(s);assert.equal(a.contract,null);assert.equal(a.credits,s.credits);
});
test('rank grows with deliveries',()=>{
  assert.equal(rank(initialState()).name,'Harjoittelija');
  const s={...afterTutorial(),contractsDone:1};
  assert.equal(deliveries(s),2);assert.equal(rank(s).name,'Kuriiri');
});
test('big tank raises fuel cap and refuel-full stops at cap or money',()=>{
  let s={...afterTutorial(),credits:400,fuel:0};
  s=upgradeTank(s);assert.equal(s.credits,220);assert.equal(fuelMax(s),9);
  const full=refuelFull(s);assert.equal(full.fuel,9);assert.equal(full.credits,220-9*12);
  assert.equal(refuel(full),full);
  const poor=refuelFull({...s,credits:30});assert.equal(poor.fuel,2);assert.equal(poor.credits,6);
  assert.equal(restore(JSON.stringify(full)).fuel,9);
});
