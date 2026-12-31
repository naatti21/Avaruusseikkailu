// Avaruusseikkailu 0.4: resources, bases and upgrades. Pure rules (no DOM, no three.js).
import * as T from './terrain.mjs';

export const KINDS = ['metalli', 'vesi', 'kide', 'energia'];
export const KIND = {
  metalli: {name: 'Metalli', col: '#ff9a52'}, vesi: {name: 'Vesi', col: '#5cc8ff'},
  kide: {name: 'Kide', col: '#c79bff'}, energia: {name: 'Energia', col: '#ffe066'},
  osa: {name: 'Osat', col: '#7affd0'},      // ship parts: only missions give them, so they are not in KINDS
};
export const MINE = [null, {rate: 20, cap: 100}, {rate: 40, cap: 220}, {rate: 80, cap: 450}, {rate: 140, cap: 900}, {rate: 240, cap: 1800}];   // per minute
export const HAND = 15;              // digging from the ship without a mine, per minute
export const PAD_RANGE = 22000;      // cargo drones fetch from mines within this distance
export const PAD_REACH = [0, PAD_RANGE, 45000, 300000];     // by level
export const RADAR_RANGE = 30000;    // a finished radar reveals deposits within this distance
export const RADAR_REACH = [0, RADAR_RANGE, 60000, 300000];
// Highest building levels by stage: before the first mast, after it, and once a mine stands on Louhi or Tuonela.
export const CAPS = [{mine: 3, radar: 1, lab: 1, pad: 1, mast: 1}, {mine: 4, radar: 2, lab: 2, pad: 2, mast: 1}, {mine: 5, radar: 3, lab: 3, pad: 3, mast: 1}, {mine: 5, radar: 3, lab: 3, pad: 3, mast: 1}];
export const STAGE_TEXT = ['Lisää tasoja signaalimaston jälkeen', 'Lisää tasoja, kun Louhella on kaivos', 'Lisää tasoja, kun Tuonelassa on kaivos', ''];
export const SHIP_PARTS = ['hull', 'engines', 'wings', 'cabin', 'drive'];      // of the new ship, see story.mjs
export const OFFLINE = 4 * 3600;     // seconds of production counted while the game was closed
export const SCAN_ALT = 20000;

export const MODULES = {
  mine:  {name: 'Kaivos', what: 'Louhii esiintymää. Hae tuotanto lentämällä matalalta yli.',
          cost: [{metalli: 30}, {metalli: 60, vesi: 40}, {metalli: 140, kide: 90, energia: 60}, {metalli: 400, kide: 250, energia: 200}, {metalli: 900, vesi: 500, kide: 600, energia: 500}]},
  radar: {name: 'Tutka', what: 'Paljastaa esiintymät 30 km säteellä.', next: ['', '60 km', 'koko planeetta'], cost: [{metalli: 60, vesi: 30}, {metalli: 250, kide: 150, energia: 150}, {metalli: 600, kide: 500, energia: 500}]},
  lab:   {name: 'Laboratorio', what: 'Aluksen parannukset.', next: ['', 'aluksen haarat ja tasot 4', 'mestaruudet ja tasot 5'], cost: [{metalli: 90, vesi: 60, kide: 40}, {metalli: 300, vesi: 300, kide: 250}, {metalli: 800, vesi: 700, kide: 700, energia: 600}]},
  pad:   {name: 'Rahtikenttä', what: 'Lennokit hakevat tuotannon 22 km säteeltä itse.', next: ['', '45 km', 'koko planeetta'], cost: [{metalli: 120, kide: 60, energia: 60}, {metalli: 350, kide: 200, energia: 300}, {metalli: 900, kide: 600, energia: 900}]},
  mast:  {name: 'Signaalimasto', what: 'Avaa reitin seuraavaan maailmaan.', cost: [{metalli: 400, vesi: 300, kide: 400, energia: 400}]},
};
export const UPGRADES = {
  scan:   {name: 'Skanneri', what: 'Kantama', unit: v => v / 1000 + ' km', val: [12000, 18000, 26000, 40000, 65000, 130000, 200000, 300000],
           cost: [{kide: 50, energia: 30}, {kide: 120, energia: 80}, {kide: 260, energia: 200}, {kide: 500, energia: 400}, {kide: 900, energia: 800}, {kide: 1600, energia: 1200, osa: 8}, {kide: 2600, energia: 2000, osa: 14}]},
  engine: {name: 'Moottori', what: 'Nopeus', unit: v => '+' + Math.round((v - 1) * 100) + ' %', val: [1, 1.2, 1.45, 1.75, 1.95, 2.15, 2.3, 2.45],
           cost: [{metalli: 60, energia: 50}, {metalli: 150, energia: 120}, {metalli: 300, energia: 280}, {metalli: 600, energia: 550}, {metalli: 1100, energia: 1000}, {metalli: 1800, energia: 1600, osa: 8}, {metalli: 2800, energia: 2600, osa: 14}]},
  crane:  {name: 'Nosturi', what: 'Noutoetäisyys', unit: v => v + ' m', val: [500, 800, 1200, 1800, 2600, 3600, 4800, 6400],
           cost: [{metalli: 50, vesi: 30}, {metalli: 120, vesi: 90}, {metalli: 240, vesi: 200}, {metalli: 500, vesi: 450}, {metalli: 900, vesi: 850}, {metalli: 1500, vesi: 1400, osa: 8}, {metalli: 2400, vesi: 2200, osa: 14}]},
  shield: {name: 'Lämpökilpi', what: 'Taso', unit: v => String(v), val: [0, 1],
           cost: [{metalli: 150, vesi: 100, kide: 100}]},
  turret: {name: 'Tykkitorni', what: 'Ampuu itse avaruudessa', unit: v => ['ei tykkejä', '750 m', '850 m, toinen torni', '1 km, neljä piippua'][v], val: [0, 1, 2, 3],
           cost: [{metalli: 200, energia: 150}, {metalli: 600, kide: 400, energia: 400, osa: 6}, {metalli: 1500, kide: 1000, energia: 1200, osa: 12}]},
};

// One speciality for every base, open after the first signal mast. It can be changed by paying again.
export const FOCUS = {
  refinery: {name: 'Jalostamo', what: 'Tämän tukikohdan kaivos tuottaa 60 % enemmän.'},
  market: {name: 'Kauppa-asema', what: 'Vaihda täällä raaka-ainetta toiseen: 100 antaa 60.'},
  hangar: {name: 'Telakka', what: 'Täällä rakennetaan Sampo. Aluksen parannukset 25 % halvemmalla. Yksi riittää.'},
  school: {name: 'Lentokoulu', what: 'Tehtävien palkkiot +30 %. Yksi riittää.'},
};
export const FOCUS_COST = {metalli: 200, vesi: 150, kide: 150, energia: 150};
// Ship speciality: three branches of three steps. The first two steps of every branch can be owned at once,
// the third is a mastery and only one of them is active.
export const BRANCH = {
  fast: {name: 'Kiitäjä', what: 'Nopeus ja ketteryys'}, haul: {name: 'Rahtaaja', what: 'Raaka-aineet ja tuotanto'}, scout: {name: 'Tiedustelija', what: 'Skannaus ja tehtävät'},
};
export const PERKS = {
  fast: [{name: 'Etusiivekkeet', what: 'Alus kääntyy 25 % jyrkemmin.', cost: {metalli: 250, energia: 200}}, {name: 'Jälkipoltin', what: 'TEHO antaa 25 % enemmän vauhtia.', cost: {metalli: 450, energia: 500}}, {name: 'Mestari: raketti', what: 'Huippunopeus +20 % ja kiihtyvyys kaksinkertainen.', cost: {metalli: 1200, vesi: 500, energia: 1300}}],
  haul: [{name: 'Lisäruuma', what: 'Ylilennolla haettu lasti +30 %.', cost: {metalli: 300, vesi: 150}}, {name: 'Magneettikoura', what: 'Noutoetäisyys +60 %, ja meteorit tarttuvat 1,2 kilometristä.', cost: {metalli: 550, vesi: 350, energia: 200}}, {name: 'Mestari: laivue', what: 'Kaikki kaivokset tuottavat 40 % enemmän.', cost: {metalli: 1500, vesi: 900, kide: 700}}],
  scout: [{name: 'Syväskanneri', what: 'Kantama +50 %, ja skanneri latautuu puolessa ajassa.', cost: {kide: 300, energia: 150}}, {name: 'Vakaimet', what: 'Tuuli tarttuu kolme kertaa heikommin, ja ensimmäinen kolhu tehtävässä on ilmainen.', cost: {metalli: 200, kide: 550}}, {name: 'Mestari: kilta', what: 'Tehtävien palkkiot +50 %.', cost: {vesi: 800, kide: 1400, energia: 700}}],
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
export function fresh() { return {stock: {metalli: 60, vesi: 0, kide: 0, energia: 0, osa: 0}, up: {scan: 0, engine: 0, crane: 0, shield: 0, turret: 0}, belt: {}, sites: {}, perks: {fast: 0, haul: 0, scout: 0}, master: '', at: 0, story: {crew: {}, parts: {}, sampo: false, end: false, seen: 1}}; }
const blank = () => ({mine: 0, radar: 0, lab: 0, pad: 0, mast: 0, focus: '', s: 0});
export const known = (e, id) => !!e.sites[id];
export const at = (e, id) => e.sites[id] || null;
export const isBase = q => !!q && (q.mine > 0 || q.radar > 0 || q.lab > 0 || q.pad > 0 || q.mast > 0);
export const upVal = (e, k) => UPGRADES[k].val[e.up[k]];

// Branch step owned? The third step counts only in the branch chosen as the mastery.
export const perk = (e, branch, step) => step < 3 ? e.perks[branch] >= step : e.master === branch;
export const advanced = e => hasOnPlanet(e, 0, 'mast');
export const minedOn = (e, planet) => hasOnPlanet(e, planet, 'mine');
export const stage = e => minedOn(e, 2) ? 3 : minedOn(e, 1) ? 2 : advanced(e) ? 1 : 0;
export const capped = (e, id, mod) => e.sites[id][mod] >= CAPS[stage(e)][mod];
export const sampoReady = e => SHIP_PARTS.every(k => e.story.parts[k]);
// The new ship is a little faster, carries half as much again and turns more slowly.
export const sampo = e => e.story.sampo;
export const topLab = e => { let n = 0; for (const id in e.sites) n = Math.max(n, e.sites[id].lab); return n; };
export const hasFocus = (e, f) => { for (const id in e.sites) if (e.sites[id].focus === f) return true; return false; };
export const missionPay = e => (hasFocus(e, 'school') ? 1.3 : 1) * (perk(e, 'scout', 3) ? 1.5 : 1);
export const engine = e => upVal(e, 'engine') * (sampo(e) ? 1.1 : 1) * (perk(e, 'fast', 3) ? 1.2 : 1);
export const craneReach = e => upVal(e, 'crane') * (perk(e, 'haul', 2) ? 1.6 : 1);
export const scanReach = e => upVal(e, 'scan') * (perk(e, 'scout', 1) ? 1.5 : 1);
export const rate = (e, q) => MINE[q.mine].rate * (q.focus === 'refinery' ? 1.6 : 1) * (perk(e, 'haul', 3) ? 1.4 : 1);
export function blockedFocus(e, id, f) { const q = e.sites[id]; if (!q || !q.mine) return 'Rakenna ensin kaivos'; if (!advanced(e)) return 'Avautuu ensimmäisen signaalimaston jälkeen'; if (q.focus === f) return 'Valittu'; return canPay(e, FOCUS_COST) ? '' : 'Raaka-aineet eivät riitä'; }
export function setFocus(e, id, f) { if (!FOCUS[f] || blockedFocus(e, id, f)) return false; pay(e, FOCUS_COST); e.sites[id].focus = f; return true; }
export function trade(e, from, to, n = 100) { if (from === to || !(e.stock[from] >= n) || !hasFocus(e, 'market')) return false; e.stock[from] -= n; e.stock[to] += n * .6; return true; }
const cheaper = (e, c) => { if (!c || !hasFocus(e, 'hangar')) return c; const o = {}; for (const k in c) o[k] = Math.round(c[k] * .75); return o; };
export const perkCost = (e, b, step) => cheaper(e, PERKS[b][step - 1].cost);
export function blockedPerk(e, b, step) {
  if (step < 3 ? e.perks[b] >= step : e.master === b) return 'Käytössä'; if (!advanced(e)) return 'Avautuu ensimmäisen signaalimaston jälkeen'; if (e.perks[b] < step - 1) return 'Edellinen askel puuttuu';
  if (topLab(e) < (step < 3 ? 2 : 3)) return 'Vaatii laboratorion tason ' + (step < 3 ? 2 : 3); return canPay(e, perkCost(e, b, step)) ? '' : 'Raaka-aineet eivät riitä';
}
export function buyPerk(e, b, step) { if (!PERKS[b] || !PERKS[b][step - 1] || blockedPerk(e, b, step)) return false; pay(e, perkCost(e, b, step)); if (step < 3) e.perks[b] = step; else e.master = b; return true; }

export function reveal(e, list, x, z, range) {
  const found = [];
  for (const s of list) if (!e.sites[s.id] && Math.hypot(s.x - x, s.z - z) <= range) { e.sites[s.id] = blank(); found.push(s); }
  return found;
}
export const canPay = (e, cost) => Object.keys(cost).every(k => Math.floor(e.stock[k]) >= cost[k]);
export const pay = (e, cost) => { for (const k in cost) e.stock[k] -= cost[k]; };
export function nextCost(e, id, mod) { const q = e.sites[id]; return q ? MODULES[mod].cost[q[mod]] || null : null; }
// Why a module cannot be built, or '' when it can. ctx.plans: the tower of this planet has been found.
export function blocked(e, id, mod, ctx = {}) {
  const q = e.sites[id]; if (!q) return 'Tuntematon paikka';
  const cost = nextCost(e, id, mod); if (!cost) return 'Valmis';
  if (mod !== 'mine' && !q.mine) return 'Rakenna ensin kaivos';
  if (capped(e, id, mod)) return STAGE_TEXT[stage(e)];
  if (mod === 'mast' && !ctx.plans) return 'Piirustukset puuttuvat: etsi torni';
  if (mod === 'mast' && hasOnPlanet(e, id.split(':')[0], 'mast')) return 'Masto on jo rakennettu';
  return canPay(e, cost) ? '' : 'Raaka-aineet eivät riitä';
}
export function build(e, id, mod, ctx) {
  if (blocked(e, id, mod, ctx)) return false;
  pay(e, nextCost(e, id, mod)); e.sites[id][mod]++; return true;
}
export const upCost = (e, k) => cheaper(e, UPGRADES[k].cost[e.up[k]] || null);
// Why the next level is not on sale yet, or ''. The turrets open with the first mast, their last level on Louhi.
export const laterUp = (e, k) => { const n = e.up[k], s = stage(e); return k === 'turret' ? s < 1 ? STAGE_TEXT[0] : n >= 2 && s < 2 ? STAGE_TEXT[1] : '' : n >= 5 && s < 3 ? STAGE_TEXT[2] : ''; };
export function blockedUp(e, k) { const n = e.up[k], c = upCost(e, k); if (!c) return 'Valmis'; const later = laterUp(e, k); if (later) return later; if (k !== 'turret' && n >= 3 && n < 5 && topLab(e) < n - 1) return 'Vaatii laboratorion tason ' + (n - 1); return canPay(e, c) ? '' : 'Raaka-aineet eivät riitä'; }
export function upgrade(e, k) { const c = upCost(e, k); if (blockedUp(e, k)) return false; pay(e, c); e.up[k]++; return true; }
export const hasOnPlanet = (e, planet, mod) => Object.keys(e.sites).some(id => id.split(':')[0] === String(planet) && e.sites[id][mod] > 0);

// Mines served by cargo drones. Compute after a load or a build, not every frame. lists[planet] = sites(planet).
export function links(e, lists) {
  const out = new Set();
  for (const list of lists) if (list) for (const p of list) if (e.sites[p.id] && e.sites[p.id].pad)
    for (const s of list) if (e.sites[s.id] && e.sites[s.id].mine && Math.hypot(s.x - p.x, s.z - p.z) <= PAD_REACH[e.sites[p.id].pad]) out.add(s.id);
  return out;
}
// Production. Mutates e (called every frame, so no copies).
export function tick(e, dt, linked) {
  for (const id in e.sites) {
    const q = e.sites[id]; if (!q.mine) continue;
    const m = MINE[q.mine], n = rate(e, q) / 60 * dt, kind = idKind(id);
    if (linked.has(id)) { e.stock[kind] += n + q.s; q.s = 0; } else q.s = Math.max(q.s, Math.min(m.cap, q.s + n));
  }
}
export function collect(e, id) {
  const q = e.sites[id]; if (!q || q.s < 1) return 0;
  let n = Math.floor(q.s); q.s -= n; if (perk(e, 'haul', 1)) n = Math.floor(n * 1.3); if (sampo(e)) n = Math.floor(n * 1.5); e.stock[siteKind(+id.split(':')[1])] += n; return n;
}
export function offline(e, now, linked, boost = 1) { const s = e.at ? Math.min(OFFLINE, Math.max(0, (now - e.at) / 1000)) : 0; tick(e, s * boost, linked); return s; }

// Louhi needs a heat shield, Tuonela the jump drive of the new ship.
export const reachable = (e, planet) => planet === 0 || hasOnPlanet(e, planet - 1, 'mast') && e.up.shield >= 1 && (planet < 2 || sampoReady(e));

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
  if (ctx.planet > 0 && advanced(e)) { if (topLab(e) < 2) return {id: 'lab2', text: 'Nosta laboratorio tasolle 2: aluksen haarat aukeavat'}; if (!Object.keys(e.sites).some(i => e.sites[i].focus)) return {id: 'focus', text: 'Valitse tukikohdalle erikoistuminen'}; }
  if (!ctx.plans) return {id: 'tower', text: 'Etsi torni: siellä ovat maston piirustukset'};
  if (!has('mast')) return {id: 'mast', text: 'Rakenna signaalimasto'};
  if (ctx.last) return {id: 'done', text: e.master ? 'Signaali on lähetetty. Laajenna vapaasti' : 'Signaali on lähetetty. Seuraavaksi aluksen mestaruus'};
  if (e.up.shield < 1) return {id: 'shield', text: 'Hanki lämpökilpi laboratoriosta'};
  return {id: 'travel', text: 'Matka on auki: avaa Kartta ja lähde'};
}

// ---------- Save ----------
export function pack(e, now) { return {stock: e.stock, up: e.up, sites: e.sites, perks: e.perks, master: e.master, story: e.story, belt: e.belt, at: now}; }
export function unpack(d) {
  const e = fresh(); if (!d || typeof d !== 'object') return e;
  const num = (v, hi, def = 0) => Number.isFinite(v) ? Math.min(hi, Math.max(0, v)) : def, int = (v, hi) => Math.floor(num(v, hi));
  for (const k of KINDS) e.stock[k] = num(d.stock && d.stock[k], 1e7, e.stock[k]);
  for (const k in UPGRADES) e.up[k] = int(d.up && d.up[k], UPGRADES[k].cost.length);
  if (d.sites && typeof d.sites === 'object') for (let p = 0; p < T.PLANETS.length; p++) for (let i = 0; i < SITES; i++) {
    const q = d.sites[p + ':' + i]; if (!q || typeof q !== 'object') continue; const o = blank();
    for (const m in MODULES) o[m] = int(q[m], MODULES[m].cost.length);
    if (!o.mine) o.radar = o.lab = o.pad = o.mast = 0;
    if (o.mine && typeof q.focus === 'string' && Object.hasOwn(FOCUS, q.focus)) o.focus = q.focus;
    o.s = o.mine ? num(q.s, MINE[o.mine].cap) : 0; e.sites[p + ':' + i] = o;
  }
  for (const b in PERKS) e.perks[b] = int(d.perks && d.perks[b], 2); if (typeof d.master === 'string' && Object.hasOwn(PERKS, d.master) && e.perks[d.master] === 2) e.master = d.master;
  e.stock.osa = Math.floor(num(d.stock && d.stock.osa, 1e6));
  const y = d.story; if (y && typeof y === 'object') {
    if (y.crew && typeof y.crew === 'object') for (const k in y.crew) if (/^[a-z]{2,12}$/.test(k)) e.story.crew[k] = int(y.crew[k], 9);
    for (const k of SHIP_PARTS) if (y.parts && y.parts[k]) e.story.parts[k] = 1;
    e.story.sampo = y.sampo === true && sampoReady(e); e.story.end = y.end === true && sampoReady(e); e.story.seen = Math.max(1, int(y.seen, 9));
  }
  if (d.belt && typeof d.belt === 'object') for (const k in d.belt) if (/^[0-9]:[01]$/.test(k)) e.belt[k] = num(d.belt[k], 1e15);
  e.at = num(d.at, 1e15); return e;
}
