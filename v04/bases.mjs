// Avaruusseikkailu 0.4: resources, bases and upgrades. Pure rules (no DOM, no three.js).
import * as T from './terrain.mjs';

export const KINDS = ['metalli', 'vesi', 'kide', 'energia'];
export const KIND = {
  metalli: {name: 'Metalli', col: '#ff9a52'}, vesi: {name: 'Vesi', col: '#5cc8ff'},
  kide: {name: 'Kide', col: '#c79bff'}, energia: {name: 'Energia', col: '#ffe066'},
};
export const MINE = [null, {rate: 20, cap: 100}, {rate: 40, cap: 220}, {rate: 80, cap: 450}];   // per minute
export const HAND = 15;              // digging from the ship without a mine, per minute
export const PAD_RANGE = 22000;      // cargo drones fetch from mines within this distance
export const RADAR_RANGE = 30000;    // a finished radar reveals deposits within this distance
export const OFFLINE = 4 * 3600;     // seconds of production counted while the game was closed
export const SCAN_ALT = 20000;

export const MODULES = {
  mine:  {name: 'Kaivos', what: 'Louhii esiintymää. Hae tuotanto lentämällä matalalta yli.',
          cost: [{metalli: 30}, {metalli: 60, vesi: 40}, {metalli: 140, kide: 90, energia: 60}]},
  radar: {name: 'Tutka', what: 'Paljastaa esiintymät 30 km säteellä.', cost: [{metalli: 60, vesi: 30}]},
  lab:   {name: 'Laboratorio', what: 'Aluksen parannukset.', cost: [{metalli: 90, vesi: 60, kide: 40}]},
  pad:   {name: 'Rahtikenttä', what: 'Lennokit hakevat tuotannon 22 km säteeltä itse.', cost: [{metalli: 120, kide: 60, energia: 60}]},
  mast:  {name: 'Signaalimasto', what: 'Avaa reitin seuraavaan maailmaan.', cost: [{metalli: 400, vesi: 300, kide: 400, energia: 400}]},
};
export const UPGRADES = {
  scan:   {name: 'Skanneri', what: 'Kantama', unit: v => v / 1000 + ' km', val: [12000, 18000, 26000, 40000],
           cost: [{kide: 50, energia: 30}, {kide: 120, energia: 80}, {kide: 260, energia: 200}]},
  engine: {name: 'Moottori', what: 'Nopeus', unit: v => '+' + Math.round((v - 1) * 100) + ' %', val: [1, 1.2, 1.45, 1.75],
           cost: [{metalli: 60, energia: 50}, {metalli: 150, energia: 120}, {metalli: 300, energia: 280}]},
  crane:  {name: 'Nosturi', what: 'Noutoetäisyys', unit: v => v + ' m', val: [500, 800, 1200, 1800],
           cost: [{metalli: 50, vesi: 30}, {metalli: 120, vesi: 90}, {metalli: 240, vesi: 200}]},
  shield: {name: 'Lämpökilpi', what: 'Taso', unit: v => String(v), val: [0, 1],
           cost: [{metalli: 150, vesi: 100, kide: 100}]},
};

// ---------- Deposits ----------
export const SITES = 16;             // per planet, kind = index % 4
const HOME = {metalli: ['canyon', 'volcano'], vesi: ['ice'], kide: ['crystal'], energia: ['geyser', 'volcano']};
const rnd = (a, b) => T.hash(a * 13.7 + 3, b * 7.3 + 11);
const memo = [];
export const siteKind = i => KINDS[i % 4];
// Kind from a site id such as '0:12' without making strings (used every frame).
export function idKind(id) { let n = 0; for (let k = id.indexOf(':') + 1; k < id.length; k++) n = n * 10 + id.charCodeAt(k) - 48; return KINDS[n % 4]; }
// Deterministic positions: flat, dry ground near the biome of the kind. T must be on the same planet.
// avoid: [{x, z}] landmarks to keep clear of.
export function sites(planet, avoid = []) {
  if (memo[planet]) return memo[planet];
  const out = [], tmp = {};
  for (let i = 0; i < SITES; i++) {
    const kind = siteKind(i), homes = HOME[kind], round = i >> 2;
    // The first metal deposit is on the way in from orbit, so the first scan always finds something.
    const c = i === 0 ? [T.BIOME.geyser[0] - 1000, T.BIOME.geyser[1] + 13000] : T.BIOME[homes[round % homes.length]];
    const r0 = i === 0 ? 0 : 2200, r1 = i === 0 ? 3500 : 7000 + round * 2500;
    let best = null, bs = Infinity;
    for (let k = 0; k < 60; k++) {
      const a = rnd(i * 71 + k, planet * 17 + 5) * Math.PI * 2, r = r0 + (r1 - r0) * rnd(k * 3 + 1, i * 29 + planet * 101);
      const x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r;
      if (avoid.some(l => Math.hypot(l.x - x, l.z - z) < 1500) || out.some(o => Math.hypot(o.x - x, o.z - z) < 2600)) continue;
      const s = T.sample(x, z, tmp), h = s.h; if (h < 15 || s.lava > .02 || s.land < .95) continue;
      let v = 0; for (const [dx, dz] of [[60, 0], [-60, 0], [0, 60], [0, -60], [40, 40], [-40, 40]]) { const q = T.sample(x + dx, z + dz, tmp); v = Math.max(v, Math.abs(q.h - h)); if (q.lava > .02) v = 1e3; }
      if (v < bs) { bs = v; best = {i, id: planet + ':' + i, kind, x, z, h, rough: v}; }
    }
    if (best) out.push(best);
  }
  return memo[planet] = out;
}
export const siteName = s => KIND[s.kind].name + 'esiintymä ' + ((s.i >> 2) + 1);
export const baseName = s => 'Tukikohta ' + KIND[s.kind].name + ' ' + ((s.i >> 2) + 1);

// ---------- State ----------
export function fresh() { return {stock: {metalli: 60, vesi: 0, kide: 0, energia: 0}, up: {scan: 0, engine: 0, crane: 0, shield: 0}, sites: {}, at: 0}; }
const blank = () => ({mine: 0, radar: 0, lab: 0, pad: 0, mast: 0, s: 0});
export const known = (e, id) => !!e.sites[id];
export const at = (e, id) => e.sites[id] || null;
export const isBase = q => !!q && (q.mine > 0 || q.radar > 0 || q.lab > 0 || q.pad > 0 || q.mast > 0);
export const upVal = (e, k) => UPGRADES[k].val[e.up[k]];

export function reveal(e, list, x, z, range) {
  const found = [];
  for (const s of list) if (!e.sites[s.id] && Math.hypot(s.x - x, s.z - z) <= range) { e.sites[s.id] = blank(); found.push(s); }
  return found;
}
export const canPay = (e, cost) => Object.keys(cost).every(k => Math.floor(e.stock[k]) >= cost[k]);
const pay = (e, cost) => { for (const k in cost) e.stock[k] -= cost[k]; };
export function nextCost(e, id, mod) { const q = e.sites[id]; return q ? MODULES[mod].cost[q[mod]] || null : null; }
// Why a module cannot be built, or '' when it can. ctx.plans: the tower of this planet has been found.
export function blocked(e, id, mod, ctx = {}) {
  const q = e.sites[id]; if (!q) return 'Tuntematon paikka';
  const cost = nextCost(e, id, mod); if (!cost) return 'Valmis';
  if (mod !== 'mine' && !q.mine) return 'Rakenna ensin kaivos';
  if (mod === 'mast' && !ctx.plans) return 'Piirustukset puuttuvat: etsi torni';
  if (mod === 'mast' && hasOnPlanet(e, id.split(':')[0], 'mast')) return 'Masto on jo rakennettu';
  return canPay(e, cost) ? '' : 'Raaka-aineet eivät riitä';
}
export function build(e, id, mod, ctx) {
  if (blocked(e, id, mod, ctx)) return false;
  pay(e, nextCost(e, id, mod)); e.sites[id][mod]++; return true;
}
export const upCost = (e, k) => UPGRADES[k].cost[e.up[k]] || null;
export function upgrade(e, k) { const c = upCost(e, k); if (!c || !canPay(e, c)) return false; pay(e, c); e.up[k]++; return true; }
export const hasOnPlanet = (e, planet, mod) => Object.keys(e.sites).some(id => id.split(':')[0] === String(planet) && e.sites[id][mod] > 0);

// Mines served by cargo drones. Compute after a load or a build, not every frame. lists[planet] = sites(planet).
export function links(e, lists) {
  const out = new Set();
  for (const list of lists) if (list) for (const p of list) if (e.sites[p.id] && e.sites[p.id].pad)
    for (const s of list) if (e.sites[s.id] && e.sites[s.id].mine && Math.hypot(s.x - p.x, s.z - p.z) <= PAD_RANGE) out.add(s.id);
  return out;
}
// Production. Mutates e (called every frame, so no copies).
export function tick(e, dt, linked) {
  for (const id in e.sites) {
    const q = e.sites[id]; if (!q.mine) continue;
    const m = MINE[q.mine], n = m.rate / 60 * dt, kind = idKind(id);
    if (linked.has(id)) { e.stock[kind] += n + q.s; q.s = 0; } else q.s = Math.max(q.s, Math.min(m.cap, q.s + n));
  }
}
export function collect(e, id) {
  const q = e.sites[id]; if (!q || q.s < 1) return 0;
  const n = Math.floor(q.s); q.s -= n; e.stock[siteKind(+id.split(':')[1])] += n; return n;
}
export function offline(e, now, linked, boost = 1) { const s = e.at ? Math.min(OFFLINE, Math.max(0, (now - e.at) / 1000)) : 0; tick(e, s * boost, linked); return s; }

export const reachable = (e, planet) => planet === 0 || (hasOnPlanet(e, planet - 1, 'mast') && e.up.shield >= 1);

// The next thing to do, as one short line. ctx: {planet, plans, last}
export function objective(e, ctx) {
  const pre = ctx.planet + ':', ids = Object.keys(e.sites).filter(i => i.startsWith(pre));
  const kinds = new Set(ids.filter(i => e.sites[i].mine).map(i => siteKind(+i.split(':')[1])));
  const has = m => ids.some(i => e.sites[i][m] > 0);
  if (!ids.length) return {id: 'scan', text: 'Laskeudu alle 20 km:n ja paina SKANNAA'};
  if (!kinds.size) return {id: 'mine', text: 'Laskeudu esiintymälle ja rakenna kaivos'};
  if (kinds.size < 4) return {id: 'kinds', text: 'Louhi kaikkia neljää raaka-ainetta (' + kinds.size + '/4)'};
  if (!has('lab') && !hasOnPlanet(e, 0, 'lab')) return {id: 'lab', text: 'Rakenna laboratorio ja paranna alusta'};
  if (!has('pad')) return {id: 'pad', text: 'Rakenna rahtikenttä: lennokit hakevat lastin'};
  if (!ctx.plans) return {id: 'tower', text: 'Etsi torni: siellä ovat maston piirustukset'};
  if (!has('mast')) return {id: 'mast', text: 'Rakenna signaalimasto'};
  if (ctx.last) return {id: 'done', text: 'Signaali on lähetetty. Laajenna vapaasti'};
  if (e.up.shield < 1) return {id: 'shield', text: 'Hanki lämpökilpi laboratoriosta'};
  return {id: 'travel', text: 'Matka on auki: avaa Kartta ja lähde'};
}

// ---------- Save ----------
export function pack(e, now) { return {stock: e.stock, up: e.up, sites: e.sites, at: now}; }
export function unpack(d) {
  const e = fresh(); if (!d || typeof d !== 'object') return e;
  const num = (v, hi, def = 0) => Number.isFinite(v) ? Math.min(hi, Math.max(0, v)) : def, int = (v, hi) => Math.floor(num(v, hi));
  for (const k of KINDS) e.stock[k] = num(d.stock && d.stock[k], 1e7, e.stock[k]);
  for (const k in UPGRADES) e.up[k] = int(d.up && d.up[k], UPGRADES[k].cost.length);
  if (d.sites && typeof d.sites === 'object') for (let p = 0; p < T.PLANETS.length; p++) for (let i = 0; i < SITES; i++) {
    const q = d.sites[p + ':' + i]; if (!q || typeof q !== 'object') continue; const o = blank();
    for (const m in MODULES) o[m] = int(q[m], MODULES[m].cost.length);
    if (!o.mine) o.radar = o.lab = o.pad = o.mast = 0;
    o.s = o.mine ? num(q.s, MINE[o.mine].cap) : 0; e.sites[p + ':' + i] = o;
  }
  e.at = num(d.at, 1e15); return e;
}
