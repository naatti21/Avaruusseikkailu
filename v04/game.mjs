// Avaruusseikkailu 0.4 "Löytöretki": pure rules (no DOM, no three.js).
// Exploration of planet Ilmatar: find landmarks, read the lost expedition's log, try small feats.
import {BIOME, TOWER} from './terrain.mjs';

export const SCHEMA = 1;
export const STORE = 'avaruus-v04';
export const WORLD = 180000;       // flight area radius (m) around the continent
export const SCAN_TIME = 3;          // seconds inside a landmark's radius to record it
export const START = {x: 0, y: 90000, z: 62000, yaw: 0, pitch: -0.5};

// Each landmark: flat position (x, z), height above ground for the marker (y), scan radius r (m).
export const LANDMARKS = [
  {id: 'beacon', name: 'Kuuran majakka', where: 'Kiertoradalla mantereen eteläpuolella', x: 0, z: 30000, alt: 82000, r: 4000,
   log: 'Retkikunnan viestimajakka kiertää yhä. Viimeinen lähetys: "Laskeudumme Ilmattarelle. Pinnalla on jotain, mikä ei ole luonnon tekemää."'},
  {id: 'geyser', name: 'Höyrylähteet', where: 'Mantereen keskellä', x: BIOME.geyser[0] + 600, z: BIOME.geyser[1] - 400, r: 700,
   log: 'Leiri 1. Kuumat lähteet purkautuvat tasaisin välein, kuin hengittäen. Mittarit näyttävät heikkoa sykettä syvältä maan alta.'},
  {id: 'lander', name: 'Vanha laskeutuja', where: 'Tasangolla Höyrylähteiden pohjoispuolella', x: -2000, z: -21000, r: 600,
   log: 'Retkikunnan laskeutuja on puoliksi hiekan peitossa. Polttoainetta oli jäljellä. Miehistö lähti jalan kohti jäätikköä eikä palannut.'},
  {id: 'ice', name: 'Jäätynyt silmä', where: 'Luoteen jäätikkö', x: BIOME.ice[0], z: BIOME.ice[1], r: 900,
   log: 'Järven jäässä on tasainen kuvio, kuin pupilli. Sen keskellä seisoo jääpiikki, joka hehkuu yöllä sinisenä. Syke voimistuu.'},
  {id: 'crystal', name: 'Kristallikatedraali', where: 'Koillisen kristallilaakso', x: BIOME.crystal[0], z: BIOME.crystal[1], r: 900,
   log: 'Kristallit kasvavat samaan suuntaan, kohti etelää. Joku on kaivertanut niihin merkkejä: nuolia ja ympyröitä.'},
  {id: 'arch', name: 'Kanjonin kaari', where: 'Kaakon punainen kanjonimaa', x: BIOME.canyon[0] - 1500, z: BIOME.canyon[1] + 800, r: 900,
   log: 'Kivikaari on liian sileä ollakseen tuulen tekemä. Kaaren alla on retkikunnan merkki: "Lensimme läpi. Torni näkyy idässä."'},
  {id: 'volcano', name: 'Ahjo', where: 'Lounaan tulirannikko', x: BIOME.volcano[0], z: BIOME.volcano[1], r: 1400,
   log: 'Tulivuoren kraatterissa kuohuu laava. Lämpö peittää sykkeen hetkeksi. Kuuran lentäjä kirjoitti: "Laava valuu merta kohti kuin se tietäisi minne."'},
  {id: 'tower', name: 'Saaren torni', where: 'Meren saarella idässä', x: TOWER[0], z: TOWER[1], r: 900,
   log: 'Torni on tummaa metallia ja kaikki merkit osoittavat tänne. Sen huipulta lähtee signaali taivaalle. Kuuran miehistö ei kadonnut: he lähtivät tornin kutsun mukana.'},
];
export const FINALE = 'Kaikki kahdeksan merkkiä on löydetty. Tornin signaali kertoo koordinaatit seuraavaan maailmaan. Retkikunnan tarina jatkuu.';

export const FEATS = [
  {id: 'land', name: 'Ensiaskeleet', how: 'Laskeudu pinnalle: kaasu nollaan lähellä maata.'},
  {id: 'clouds', name: 'Pilvien läpi', how: 'Lennä pilvikerroksen läpi.'},
  {id: 'low', name: 'Pintalento', how: 'Lennä 5 sekuntia alle 40 metrissä yli 250 m/s.'},
  {id: 'lava', name: 'Laavan yllä', how: 'Lennä laavavirran yli alle 150 metrissä.'},
  {id: 'arch', name: 'Pujottelija', how: 'Lennä Kanjonin kaaren alta.'},
  {id: 'orbit', name: 'Takaisin avaruuteen', how: 'Nouse pinnalta yli 100 km korkeuteen.'},
];

export function initialState() {
  return {schema: SCHEMA, found: [], feats: [], pos: {...START}, target: null, landed: false, finaleShown: false};
}
export const landmark = id => LANDMARKS.find(l => l.id === id);
export const isFound = (s, id) => s.found.includes(id);
export const hasFeat = (s, id) => s.feats.includes(id);

export function discover(s, id) {
  if (!landmark(id) || isFound(s, id)) return s;
  const found = [...s.found, id];
  return {...s, found, target: s.target === id ? null : s.target};
}
export function earn(s, id) {
  if (!FEATS.some(f => f.id === id) || hasFeat(s, id)) return s;
  return {...s, feats: [...s.feats, id]};
}
export const complete = s => s.found.length === LANDMARKS.length;
export function setTarget(s, id) { return landmark(id) && !isFound(s, id) ? {...s, target: id} : s; }

// Ground height of a landmark is supplied by the caller (terrain is not a rule).
export function markerY(l, groundH) { return l.alt != null ? l.alt : Math.max(groundH, 0) + 60; }

// The landmark the HUD points at: the chosen one, else the nearest unfound.
export function nextTarget(s, x, z) {
  if (s.target && !isFound(s, s.target)) return landmark(s.target);
  let best = null, bd = Infinity;
  for (const l of LANDMARKS) { if (isFound(s, l.id)) continue; const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = l; } }
  return best;
}
// Scanning: progress (0..1) grows while inside the radius and drains slowly outside.
export function scanStep(progress, inside, dt) {
  return inside ? Math.min(1, progress + dt / SCAN_TIME) : Math.max(0, progress - dt / (SCAN_TIME * 2));
}
export function inScanRange(l, x, y, z, groundH) {
  const dy = y - markerY(l, groundH);
  return Math.hypot(l.x - x, l.z - z) < l.r && Math.abs(dy) < Math.max(l.r, 1200);
}

// Flight speed limits grow with altitude so orbit is reachable in about half a minute.
export function maxSpeed(alt, boost) {
  const t = Math.min(1, Math.max(0, (alt - 6000) / 54000)), k = t * t * (3 - 2 * t);
  return (420 + 4080 * k) * (boost ? 2.2 : 1);
}

// Keeps a point inside the flight area (the same rule is used in flight and when loading).
export function inWorld(x, z) { const d = Math.hypot(x, z); return d > WORLD ? [x * WORLD / d, z * WORLD / d] : [x, z]; }

// Re-entry heating: only while diving into the atmosphere faster than its local speed limit.
export function heating(alt, speed, pitch, boost) {
  if (alt > 70000 || alt < 9000 || pitch > -.08) return 0;
  return Math.min(1, Math.max(0, (speed - maxSpeed(alt, boost) * 1.05) / 700));
}

// Feat trackers that need memory between frames.
export function lowFlight(timer, agl, speed, dt) { return agl < 40 && speed > 250 ? timer + dt : 0; }

export function bearing(fromX, fromZ, toX, toZ) {   // 0 = north (−z), clockwise, degrees
  const a = Math.atan2(toX - fromX, -(toZ - fromZ)) * 180 / Math.PI;
  return (a + 360) % 360;
}
export function distLabel(m) { return m >= 10000 ? Math.round(m / 1000) + ' km' : m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m'; }

export function save(s) { return JSON.stringify({schema: SCHEMA, found: s.found, feats: s.feats, pos: s.pos, target: s.target, finaleShown: !!s.finaleShown}); }
export function restore(raw) {
  try {
    const d = JSON.parse(raw); if (!d || d.schema !== SCHEMA) return initialState();
    const ids = new Set(LANDMARKS.map(l => l.id)), fids = new Set(FEATS.map(f => f.id));
    const found = Array.isArray(d.found) ? [...new Set(d.found.filter(i => ids.has(i)))] : [];
    const feats = Array.isArray(d.feats) ? [...new Set(d.feats.filter(i => fids.has(i)))] : [];
    const p = d.pos || {}, num = (v, lo, hi, def) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
    const [cx, cz] = inWorld(num(p.x, -1e9, 1e9, START.x), num(p.z, -1e9, 1e9, START.z));
    const pos = {x: cx, y: num(p.y, 0, 150000, START.y), z: cz, yaw: num(p.yaw, -1e3, 1e3, 0), pitch: num(p.pitch, -1.5, 1.5, 0)};
    return {...initialState(), found, feats, pos, finaleShown: d.finaleShown === true && found.length === LANDMARKS.length, target: ids.has(d.target) && !found.includes(d.target) ? d.target : null};
  } catch { return initialState(); }
}
