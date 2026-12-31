// Avaruusseikkailu 0.4: short missions that give flying a reason. Pure rules (no DOM, no three.js).
// Twelve kinds, each asking for a different skill, with a course, a goal and often an extra condition drawn by lot.
// No fighting, and failing costs nothing but the reward.
export const TYPES = {
  rescue: {name: 'Pelastus', what: 'Laskeudu hätäpaikalle, ota lentäjä kyytiin ja vie hänet tukikohtaan ennen kuin happi loppuu.', col: '#ff8a7a'},
  gates: {name: 'Porttirata', what: 'Lennä porttien läpi järjestyksessä. Aika käynnistyy ensimmäisestä portista, ja ohi lennetystä tulee 4 sekuntia lisää.', col: '#7ad4ff'},
  catch: {name: 'Putoavat kapselit', what: 'Satelliitti hajosi. Nappaa kapselit ilmasta ennen kuin ne osuvat maahan.', col: '#ffd27a'},
  drop: {name: 'Tarkkuuspudotus', what: 'Pudota laatikko maaleihin lennosta. Valorengas maassa näyttää, mihin se osuisi nyt.', col: '#b7f07a'},
  whale: {name: 'Taivasvalas', what: 'Kiinnitä lähettimet valaan hehkuviin kohtiin lentämällä aivan vierestä. Kun valas hehkuu, väistä kauemmas: paineaalto heittää aluksen sivuun.', col: '#c9a4ff'},
  race: {name: 'Kaksintaistelu', what: 'Kilpailija lähtee, kun lennät ensimmäisestä portista. Ohi mennyt portti antaa hänelle 4 sekuntia.', col: '#ff9ad0'},
  chase: {name: 'Karannut luotain', what: 'Luotain ei tottele. Pysy alle 350 metrin päässä, kunnes yhteys on 100 %.', col: '#8affc4'},
  trail: {name: 'Valonauha', what: 'Lennä valojen läpi. Nauha nousee, laskee ja mutkittelee, joten katso eteenpäin.', col: '#9affea'},
  search: {name: 'Kadonnut lähetin', what: 'Tarkkaa paikkaa ei tiedetä. Seuraa signaalin voimakkuutta: se kasvaa, kun lennät oikeaan suuntaan.', col: '#ffe38a'},
  low: {name: 'Tutkan alla', what: 'Pysy alle 140 metrissä ja lennä merkkien yli. Ylempänä tutka alkaa täyttyä.', col: '#ffb27a'},
  photo: {name: 'Kartoituslento', what: 'Kuvaa kohteet lentämällä niiden yli alle 260 metrissä. Järjestyksen saat valita.', col: '#a8c8ff'},
  courier: {name: 'Hauras lasti', what: 'Nouda lasti ja vie se perille. Lasti ei kestä kolhuja: jokainen vie yhden tähden.', col: '#e8b0ff'},
};
export const ORDER = Object.keys(TYPES);
// Extra conditions. mul: how much more the mission pays.
export const MODS = {
  wind: {name: 'Puuskatuuli', what: 'Tuuli työntää alusta sivuun.', mul: 1.4},
  rush: {name: 'Kiire', what: 'Aikaa on neljännes vähemmän.', mul: 1.5},
  fragile: {name: 'Herkkä kuorma', what: 'Jokainen kolhu vie yhden tähden.', mul: 1.3},
  noboost: {name: 'Ei tehoa', what: 'TEHO on pois käytöstä.', mul: 1.5},
  moving: {name: 'Liikkuvat portit', what: 'Portit liukuvat sivulta toiselle.', mul: 1.5},
  gold: {name: 'Tuplapalkkio', what: 'Tilaaja maksaa kaksinkertaisesti.', mul: 2},
};
const FITS = {rescue: ['rush', 'wind'], gates: ['wind', 'fragile', 'noboost', 'moving', 'moving'], catch: ['wind', 'fragile'], drop: ['wind', 'rush'], whale: [], race: ['wind', 'moving'], chase: ['wind', 'fragile'], trail: ['wind', 'rush'], search: ['rush', 'wind'], low: ['wind', 'rush', 'noboost'], photo: ['rush', 'noboost', 'wind'], courier: ['rush', 'wind']};
const COURSES = {snake: 'Mutkarata', helix: 'Kierretorni', dive: 'Syöksyrata', hop: 'Aallokko', sprint: 'Suora', eight: 'Kahdeksikko'};
const WHY = {
  rescue: ['Moottori sammui kesken kartoituslennon.', 'Mönkijä jäi jumiin, ja happi vähenee.', 'Laskuteline petti kaukana kaikesta.'],
  gates: ['Rata on viritetty, ja ennätys odottaa.', 'Uusi reitti pitää koelentää.', 'Miehistö löi vetoa, ettet ehdi.'],
  catch: ['Kapseleissa on kuukausien mittaustulokset.', 'Rahtiraketti petti yläilmoissa.', 'Vanha asema putoaa palasina.'],
  drop: ['Leirit odottavat ruokaa ja lääkkeitä.', 'Varaosia tarvitaan paikkaan, johon ei voi laskeutua.', 'Tutkijat tarvitsevat akkuja ennen iltaa.'],
  whale: ['Valas vaeltaa taas, ja reitti halutaan tietää.', 'Edellinen lähetin irtosi myrskyssä.'],
  race: ['Naapuriaseman lentäjä väittää olevansa nopeampi.', 'Voittaja saa valita lastinsa ensin.', 'Vanha tuttu haastaa uusintaan.'],
  chase: ['Ohjelmistovirhe: luotain luulee olevansa lintu.', 'Luotain pakenee huoltoa jo kolmatta päivää.'],
  trail: ['Revontuli jätti jälkeensä hehkuvan nauhan.', 'Varautunut pöly kannattaa kerätä ennen kuin se haalistuu.'],
  search: ['Retkikunnan majakka vaikeni eilen.', 'Hätälähetin piippaa, mutta sijainti puuttuu.', 'Musta laatikko on jossain täällä.'],
  low: ['Harjoitus: miten matalalta uskallat?', 'Tutkan katvealue pitää kartoittaa alhaalta.', 'Tuulimittaus tehdään aivan maan pinnassa.'],
  photo: ['Kartta on vanhentunut, ja maisema on muuttunut.', 'Geologit haluavat kuvat samasta valosta.', 'Uuden aseman paikka on vielä auki.'],
  courier: ['Paketissa on eläviä näytteitä.', 'Linssit hiottiin puoli vuotta.', 'Älä kysy, mitä laatikossa on.'],
};
export const RANKS = [{at: 0, name: 'Lentäjä'}, {at: 5, name: 'Luotsi'}, {at: 14, name: 'Tiedustelija'}, {at: 28, name: 'Kapteeni'}, {at: 48, name: 'Legenda'}];
export const PAINTS = [{name: 'Kuura', main: null, acc: [1, .245, .014], sec: [.011, .2, .283]}, {name: 'Revontuli', main: [.05, .10, .12], acc: [.05, .95, .45], sec: [.02, .35, .30]}, {name: 'Aurinko', main: [.85, .50, .06], acc: [.10, .10, .12], sec: [.75, .72, .66]}, {name: 'Karpalo', main: [.45, .015, .03], acc: [.9, .85, .8], sec: [.12, .01, .015]}, {name: 'Legenda', main: [.62, .42, .12], acc: [.04, .04, .05], sec: [.95, .8, .45]}];
const NAMES = ['Aino, geologi', 'Eero, mekaanikko', 'Saimi, lääkäri', 'Onni, kartoittaja', 'Lempi, biologi', 'Väinö, kaivosmies', 'Helmi, tähtitieteilijä', 'Toivo, radisti', 'Impi, kemisti', 'Urho, rakentaja', 'Kerttu, säätutkija', 'Arvo, lennokkimies'];
export const CREW_MAX = NAMES.length;
export const CREW_BONUS = .05;
// Tag places on the whale: right, up, back from its centre (m). The body is about 190 m long.
export const TAGS = [[31, 8, -44], [-31, 6, -8], [0, 30, -24], [27, 4, 22]];
export const crewName = i => NAMES[i % NAMES.length];
export const R_GATE = 52;
export const R_CATCH = 120;
export const R_TAG = 48;
export const R_PULSE = 270;
export const WHALE_CHARGE = 1.5;
export const FALL = 58;
export const GRAV = 22;
export const R_BOARD = 95;
export const R_BASE = 260;
export const R_LINK = 350;
export const LINK_TIME = 9;
export const R_ORB = 75;
export const R_OVER = 220;
export const LOW_ALT = 140;
export const PHOTO_ALT = 260;
export const ORBS = 36;

// ---------- Progress (saved) ----------
export const fresh = () => ({xp: 0, crew: 0, seed: 1, paint: 0, done: {}, best: {}, last: []});
const MEMORY = 4;      // a kind does not come back before this many others
// Missions of the asteroid belt (belt.mjs) share the stars and the best results, but not the memory of kinds.
export const SPACE = ['dig', 'escort', 'wreck', 'hunt'];
export function remember(p, type) { if (!SPACE.includes(type)) p.last.push(type); while (p.last.length > MEMORY) p.last.shift(); p.seed = p.seed % 1e6 + 1; }
// Called once when the game opens, so that two evenings never start with the same missions.
export function shuffle(p, r) { p.seed = 1 + Math.floor(r * 999999); }
export const rank = p => { let r = 0; for (let i = 0; i < RANKS.length; i++) if (p.xp >= RANKS[i].at) r = i; return r; };
export const boost = p => 1 + p.crew * CREW_BONUS;      // production of every mine
export function unpack(d) {
  const p = fresh(); if (!d || typeof d !== 'object') return p; const n = (v, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0;
  p.xp = n(d.xp, 1e6); p.crew = n(d.crew, CREW_MAX); p.seed = n(d.seed, 1e9) || 1; p.paint = Math.min(n(d.paint, PAINTS.length - 1), rank(p));
  for (const t of [...ORDER, ...SPACE]) { const a = n(d.done && d.done[t], 1e6), b = n(d.best && d.best[t], 3); if (a) p.done[t] = a; if (b) p.best[t] = b; }
  if (Array.isArray(d.last)) p.last = d.last.filter(t => ORDER.includes(t)).slice(-MEMORY); return p;
}
function rng(seed) { let s = seed * 2654435761 >>> 0; return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- Offers ----------
// env: {sample(x,z) -> {h, lava}, ground(x,z), bases: [{x,z}], free(x,z) -> bool}
// Nearest level, dry, lava-free ground to a point, or null.
export function findLand(env, x0, z0, reach = 1500) {
  for (let i = 0; i < 120; i++) { const a = i * 2.4, r = Math.sqrt(i / 120) * reach, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, s = env.sample(x, z), h = s.h; if (h < 6 || s.lava > .02 || !env.free(x, z)) continue;
    if (Math.max(Math.abs(env.sample(x + 10, z).h - h), Math.abs(env.sample(x - 10, z).h - h), Math.abs(env.sample(x, z + 10).h - h), Math.abs(env.sample(x, z - 10).h - h)) < 2.6) return {x, z}; }
  return null;
}
// Missions start far enough from the edge of the flying area (180 km) for the longest course, 13 legs of 1 060 m, to fit in any direction.
export const START_MAX = 164000;
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
// Three missions of different kinds around the ship, none of them flown lately. A rescue needs a base to bring the pilot to.
export function offers(p, env, x, z, yaw, world = START_MAX) {
  const out = [], base = env.bases.length > 0, rnd = rng(p.seed), pool = ORDER.filter(t => !p.last.includes(t) && (t !== 'rescue' || base));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  for (let k = 0; k < pool.length && out.length < 3; k++) {
    const type = pool[k], seed = p.seed * 13 + k;
    for (let t = 0; t < 14; t++) {
      const a = yaw + (rnd() - .5) * (2.2 + t * .4), d = 2200 + rnd() * 3400 + (type === 'rescue' ? 2500 : 0) + t * 200, q = findLand(env, x - Math.sin(a) * d, z - Math.cos(a) * d, 900);
      if (!q || Math.hypot(q.x, q.z) > world) continue; if (type === 'rescue' && env.bases.some(b => Math.hypot(b.x - q.x, b.z - q.z) < 1200)) continue;
      const course = type === 'gates' || type === 'race' ? pick(rnd, Object.keys(COURSES)) : '', fits = FITS[type], r = rnd(), mod = r < .12 ? 'gold' : r < .62 && fits.length ? pick(rnd, fits) : '';
      out.push({type, seed, x: q.x, z: q.z, course, mod, name: TYPES[type].name + (course ? ': ' + COURSES[course].toLowerCase() : ''), col: TYPES[type].col, brief: pick(rnd, NAMES).split(',')[0] + ': ”' + pick(rnd, WHY[type]) + '”'}); break;
    }
  }
  return out;
}
export const modText = o => o.mod ? MODS[o.mod].name + ': ' + MODS[o.mod].what : '';

// A line of gates in one of the course shapes, each gate facing along the way.
function course(env, S, o, cnt, rk, rnd) {
  const g = [], kind = o.course || 'snake', side = rnd() < .5 ? 1 : -1; let x = o.x, z = o.z, h = Math.atan2(-(o.x - S.x), -(o.z - S.z)), len = 0;
  for (let i = 0; i < cnt; i++) {
    const lift = kind === 'helix' ? 40 + i * 95 : kind === 'dive' ? 90 + (cnt - 1 - i) * 175 : kind === 'hop' ? (i % 2 ? 260 : 60) : kind === 'sprint' ? 60 + rnd() * 30 : 60 + rnd() * 90;
    g.push({x, z, y: env.ground(x, z) + lift, nx: 0, ny: 0, nz: 0, state: 0, d: 0, bx: 0, bz: 0, ph: rnd() * 6.283});
    h += kind === 'helix' ? side * (.62 + rnd() * .1) : kind === 'eight' ? (i < cnt / 2 ? side : -side) * (.70 + rnd() * .1) : kind === 'sprint' ? (rnd() - .5) * .35 : (rnd() - .5) * (kind === 'snake' ? 1.15 + rk * .12 : .6);
    const L = (kind === 'sprint' ? 820 : kind === 'helix' || kind === 'eight' ? 600 : 640) + rnd() * 240, mx = x - Math.sin(h) * L, mz = z - Math.cos(h) * L; g[i].y = Math.max(g[i].y, env.ground((x + mx) / 2, (z + mz) / 2) + 60); x = mx; z = mz;
  }
  // No steeper than a ship can follow: raise the low neighbours.
  for (let i = 1; i < cnt; i++) g[i].y = Math.max(g[i].y, g[i - 1].y - 230); for (let i = cnt - 2; i >= 0; i--) g[i].y = Math.max(g[i].y, g[i + 1].y - 230);
  for (let i = 0; i < cnt; i++) { const a = g[Math.max(0, i - 1)], b = g[Math.min(cnt - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); g[i].nx = dx / l; g[i].ny = dy / l; g[i].nz = dz / l; g[i].bx = g[i].x; g[i].bz = g[i].z; if (i) len += Math.hypot(g[i].x - g[i - 1].x, g[i].y - g[i - 1].y, g[i].z - g[i - 1].z); g[i].d = len; }
  return g;
}

// ---------- A mission in progress ----------
export function start(o, p, env, S) {
  const rk = rank(p), rnd = rng(o.seed + 77), quick = 1 + ((env.engine || 1) - 1) * .5, m = {type: o.type, name: o.name, col: o.col, t: 0, limit: 0, phase: 0, n: 0, total: 0, ok: 0, stars: 0, over: false, tx: o.x, ty: 0, tz: o.z, label: o.name, score: 0, pen: 0, mod: o.mod || '', cap: 3 + (env.spare || 0), clock: 0, wx: 0, wz: 0, dents: 0, mul: o.mod ? MODS[o.mod].mul : 1, story: o.story || '', rnd};
  if (o.type === 'gates') {
    const g = m.gates = course(env, S, o, 9 + Math.floor(rnd() * 4) + Math.min(2, rk), rk, rnd), len = g[g.length - 1].d, slow = o.mod === 'noboost' ? 1.4 : o.mod === 'moving' ? 1.1 : 1;
    m.total = g.length; m.gold = len / 560 * slow / quick; m.silver = len / 400 * slow / quick; m.limit = len / 170;
  } else if (o.type === 'race') {
    const g = m.gates = course(env, S, o, 9 + Math.floor(rnd() * 4), rk, rnd); m.total = g.length; m.limit = g[g.length - 1].d / 150;
    m.rival = {x: g[0].x, y: g[0].y, z: g[0].z, s: 0, k: 0, v: 0, pace: (405 + rk * 22 + rnd() * 30) * quick, h: Math.atan2(-g[0].nx, -g[0].nz), pitch: 0, bank: 0, t: 0};
  } else if (o.type === 'chase') {
    m.probe = {x: o.x, z: o.z, y: env.ground(o.x, o.z) + 260, h: rnd() * 6.283, v: 200, turn: 0, up: 220, next: 2, pitch: 0, bank: 0, fast: 385 * quick}; m.total = 1; m.limit = 85; m.label = 'Tavoita luotain';
  } else if (o.type === 'trail') {
    const c = m.orbs = [], w = .5 + rnd() * .5, a = 60 + rnd() * 90, f = .35 + rnd() * .35; let x = o.x, z = o.z, h = Math.atan2(-(o.x - S.x), -(o.z - S.z)), y = 0;
    for (let i = 0; i < ORBS; i++) { const top = env.ground(x, z) + 70 + a * (1 + Math.sin(i * f)); y = i ? Math.max(env.ground(x, z) + 45, y + Math.max(-48, Math.min(48, top - y))) : top; c.push({x, z, y, state: 0, nx: -Math.sin(h), nz: -Math.cos(h)}); h += Math.sin(i * w * .55 + o.seed) * .30 + (rnd() - .5) * .16; x -= Math.sin(h) * 125; z -= Math.cos(h) * 125; }
    m.total = ORBS; m.limit = 60;
  } else if (o.type === 'search') {
    let q = null; for (let i = 0; i < 8 && !q; i++) { const a = rnd() * 6.283, r = 1800 + rnd() * 1500; q = findLand(env, o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, 500); } q = q || o;
    m.lost = {x: q.x, z: q.z, y: env.ground(q.x, q.z)}; m.total = 1; m.limit = 130; m.label = 'Lennä hakualueelle';
  } else if (o.type === 'low' || o.type === 'photo') {
    const c = m.spots = [], cnt = o.type === 'low' ? 5 : 4 + Math.floor(rnd() * 3); let x = o.x, z = o.z, h = Math.atan2(-(o.x - S.x), -(o.z - S.z)), len = 0;
    for (let i = 0; i < cnt; i++) {
      if (o.type === 'photo' && i) { const a = i * 2.4 + rnd() * .8, r = 900 + i * 380 + rnd() * 500; x = o.x + Math.cos(a) * r; z = o.z + Math.sin(a) * r; }
      const q = findLand(env, x, z, 700) || {x, z}; c.push({x: q.x, z: q.z, y: env.ground(q.x, q.z), pts: 0, state: 0}); if (i) len += Math.hypot(c[i].x - c[i - 1].x, c[i].z - c[i - 1].z);
      if (o.type === 'low') { h += (rnd() - .5) * 1.5; const L = 1500 + rnd() * 900; x = q.x - Math.sin(h) * L; z = q.z - Math.cos(h) * L; }
    }
    m.total = cnt; m.alarm = 0; m.seen = 0; m.limit = 25 + len / (o.type === 'low' ? 210 : 175);
  } else if (o.type === 'catch') {
    const c = m.caps = [], cnt = 3 + Math.floor(rnd() * 3) + (rk > 1 ? 1 : 0); for (let i = 0; i < cnt; i++) { const a = rnd() * 6.283, r = 500 + rnd() * 1500, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; c.push({x, z, y: env.ground(x, z) + 1900 + i * 620 + rnd() * 300, state: 0, ph: rnd() * 6.283}); } m.total = cnt; m.limit = 400;
  } else if (o.type === 'drop') {
    const c = m.spots = []; let x = o.x, z = o.z, h = Math.atan2(-(o.x - S.x), -(o.z - S.z)); const cnt = 2 + Math.floor(rnd() * 3); for (let i = 0; i < cnt; i++) { const q = findLand(env, x, z, 1000) || {x, z}; c.push({x: q.x, z: q.z, y: env.ground(q.x, q.z), pts: 0, state: 0}); h += (rnd() - .5) * 1.7; const L = 1700 + rnd() * 900; x = q.x - Math.sin(h) * L; z = q.z - Math.cos(h) * L; }
    m.total = cnt; m.limit = 70 * cnt; m.crate = {on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0};
  } else if (o.type === 'whale') { m.whale = {x: o.x, z: o.z, y: env.ground(o.x, o.z) + 420, h: Math.atan2(-(S.x - o.x), -(S.z - o.z)), v: 230, pitch: 0, t: rnd() * 60, dash: 0, turn: rnd() < .5 ? 1 : -1, dive: 0, next: 5, charge: 0, wave: -1, struck: false}; m.total = rk > 1 ? 4 : 3; m.limit = 75; m.label = 'Lähesty valasta'; }
  else if (o.type === 'courier') {
    let q = null; for (let i = 0; i < 10 && !q; i++) { const a = rnd() * 6.283, r = 3000 + rnd() * 3000; q = findLand(env, o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, 800); } q = q || findLand(env, o.x + 700, o.z, 600) || o;
    m.site = {x: o.x, z: o.z, y: env.ground(o.x, o.z)}; m.base = {x: q.x, z: q.z, y: env.ground(q.x, q.z)}; m.total = 2; m.limit = 80 + (Math.hypot(o.x - S.x, o.z - S.z) + Math.hypot(q.x - o.x, q.z - o.z)) / 130;
  } else {
    let b = env.bases[0]; for (const q of env.bases) if (Math.hypot(q.x - o.x, q.z - o.z) < Math.hypot(b.x - o.x, b.z - o.z)) b = q; m.site = {x: o.x, z: o.z, y: env.ground(o.x, o.z)}; m.base = {x: b.x, z: b.z, y: env.ground(b.x, b.z)};
    const d = Math.hypot(o.x - S.x, o.z - S.z) + Math.hypot(b.x - o.x, b.z - o.z); m.limit = 75 + d / (150 + rk * 12); m.total = 2;
  }
  if (o.mod === 'rush') m.limit *= .75; if (o.mod === 'wind') { const a = rnd() * 6.283, w = 26 + rnd() * 16; m.wx = Math.cos(a) * w; m.wz = Math.sin(a) * w; }
  if (m.story) m.limit *= 1.4;      // a story flight is about the story
  aim(m); return m;
}
// How hard the wind blows right now, 0.4..1.6.
export const gust = m => 1 + .4 * Math.sin(m.clock * .9) + .2 * Math.sin(m.clock * 2.3 + 1);
// The ship hit something. Returns '' or 'dent' or 'fail'.
export function knock(m) { if (m.over || m.mod !== 'fragile' && m.type !== 'courier' || m.type === 'courier' && !m.phase) return ''; m.dents++; if (--m.cap < 1) return finish(m, 0); return 'dent'; }
// What the marker points at.
function aim(m) {
  if (m.gates) { const g = m.gates[Math.min(m.n, m.total - 1)]; m.tx = g.x; m.ty = g.y; m.tz = g.z; m.label = 'Portti ' + (m.n + 1) + '/' + m.total; }
  else if (m.type === 'drop' || m.type === 'low') { const g = m.spots[Math.min(m.n, m.total - 1)]; m.tx = g.x; m.ty = g.y + 10; m.tz = g.z; m.label = (m.type === 'low' ? 'Merkki ' : 'Maali ') + (m.n + 1) + '/' + m.total; }
  else if (m.type === 'photo') m.label = 'Kuvattu ' + m.ok + '/' + m.total;
  else if (m.type === 'trail') { const g = m.orbs[Math.min(m.n, m.total - 1)]; m.tx = g.x; m.ty = g.y; m.tz = g.z; }
  else if (m.site) { const g = m.phase ? m.base : m.site; m.tx = g.x; m.ty = g.y + 25; m.tz = g.z; m.label = m.type === 'courier' ? (m.phase ? 'Vie perille' : 'Nouda lasti') : m.phase ? 'Vie tukikohtaan' : 'Hätäpaikka'; }
}
function finish(m, stars) { m.over = true; m.stars = stars = Math.min(stars, m.cap); return stars ? 'done' : 'fail'; }
export const timeLeft = m => Math.max(0, m.limit - m.t);
const fallY = (y0, v0, t) => y0 + v0 * t - GRAV * t * t / 2;
// Where a crate dropped now would first touch the ground. Writes [x, z] to out, or returns null if it stays up too long to tell. Walks the same path as the crate,
// in strides that shorten near the ground so that a ridge on the way is not jumped over.
export function impact(S, ground, out) {
  const vx = S.f[0] * S.speed, vz = S.f[2] * S.speed, v0 = S.f[1] * S.speed, y0 = S.y - 3;
  let t = 0, h = y0 - ground(S.x, S.z), last = 0;
  for (let i = 0; i < 240 && h > 0; i++) { last = t; t += Math.max(.06, h / (3 * (S.speed + GRAV * t + 40))); h = fallY(y0, v0, t) - ground(S.x + vx * t, S.z + vz * t); }
  if (h > 0) return null;      // still in the air: no guess
  for (let i = 0; i < 9 && h <= 0; i++) { const m = (last + t) / 2; if (fallY(y0, v0, m) - ground(S.x + vx * m, S.z + vz * m) > 0) last = m; else t = m; }
  out[0] = S.x + vx * t; out[1] = S.z + vz * t; return out;
}
export function release(m, S) { const c = m.crate; if (m.type !== 'drop' || c.on || m.over || m.n >= m.total) return false; c.on = true; c.x = S.x; c.y = S.y - 3; c.z = S.z; c.vx = S.f[0] * S.speed; c.vy = S.f[1] * S.speed; c.vz = S.f[2] * S.speed; return true; }

// One frame. px, py, pz: where the ship was a frame ago. Returns '' or what happened. No allocations except when a label changes.
export function step(m, S, px, py, pz, ground, dt) {
  if (m.over) return '';
  m.clock += dt; if (m.gates || m.type === 'trail' ? m.n > 0 : true) m.t += dt;
  if (m.gates) {
    if (m.mod === 'moving') for (let i = m.n; i < m.total && i < m.n + 5; i++) { const q = m.gates[i], a = Math.sin(m.clock * .9 + q.ph) * 75; q.x = q.bx - q.nz * a; q.z = q.bz + q.nx * a; if (i === m.n) { m.tx = q.x; m.tz = q.z; } }
    if (m.rival) rivalStep(m, dt);
    const g = m.gates[m.n], d0 = (px - g.x) * g.nx + (py - g.y) * g.ny + (pz - g.z) * g.nz, d1 = (S.x - g.x) * g.nx + (S.y - g.y) * g.ny + (S.z - g.z) * g.nz; let ev = '';
    if (d0 < 0 && d1 >= 0) {
      const k = d0 / (d0 - d1), x = px + (S.x - px) * k - g.x, y = py + (S.y - py) * k - g.y, z = pz + (S.z - pz) * k - g.z, r2 = x * x + y * y + z * z;
      if (r2 < R_GATE * R_GATE) { g.state = 1; m.ok++; ev = 'gate'; } else if (m.n > 0 && r2 < 900 * 900) { g.state = 2; m.pen += 4; ev = 'miss'; }
      if (ev === 'miss' && m.rival) m.rival.s += 4 * m.rival.pace;
      if (ev) { m.n++; if (m.n >= m.total && m.rival) { const q = m.rival, last = m.gates[m.total - 1].d, lead = q.t ? q.t - m.t : (last - q.s) / q.pace; m.score = lead; return finish(m, m.ok < m.total / 2 || lead < -12 ? 0 : lead > 3 ? 3 : lead >= 0 ? 2 : 1); } if (m.n >= m.total) { const t = m.score = m.t + m.pen; return finish(m, m.ok < m.total / 2 ? 0 : t <= m.gold ? 3 : t <= m.silver ? 2 : 1); } aim(m); }
    }
    return m.t + m.pen > m.limit || m.rival && m.rival.t && m.t > m.rival.t + 14 ? finish(m, 0) : ev;
  }
  if (m.type === 'catch') {
    let near = null, nd = 1e18, ev = ''; for (let i = 0; i < m.total; i++) { const c = m.caps[i]; if (c.state) continue; c.y -= FALL * dt; c.x += Math.sin(m.t * .7 + c.ph) * 9 * dt; const d = (c.x - S.x) ** 2 + (c.y - S.y) ** 2 + (c.z - S.z) ** 2;
      if (d < R_CATCH * R_CATCH) { c.state = 1; m.ok++; m.n++; ev = 'caught'; continue; } if (c.y < ground(c.x, c.z) + 2) { c.state = 2; m.n++; ev = 'lost'; continue; } if (d < nd) { nd = d; near = c; } }
    if (near) { m.tx = near.x; m.ty = near.y; m.tz = near.z; return ev; } const miss = m.total - m.ok; return finish(m, !m.ok ? 0 : !miss ? 3 : miss === 1 ? 2 : 1);
  }
  if (m.type === 'drop') {
    const c = m.crate; if (c.on) { c.vy -= GRAV * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const h = ground(c.x, c.z); if (c.y <= h) { c.y = h; c.on = false; const g = m.spots[m.n], d = Math.hypot(c.x - g.x, c.z - g.z); m.score = d; g.pts = d < 40 ? 3 : d < 100 ? 2 : d < 220 ? 1 : 0; g.state = 1; m.ok += g.pts; m.n++; if (m.n >= m.total) return finish(m, m.ok >= m.total * 3 - 1 ? 3 : m.ok >= m.total * 1.7 ? 2 : m.ok >= 1 ? 1 : 0); aim(m); return g.pts ? 'hit' : 'off'; } }
    return m.t > m.limit ? finish(m, m.ok >= m.total * 1.7 ? 2 : m.ok >= 1 ? 1 : 0) : '';
  }
  if (m.type === 'whale') {
    const w = m.whale; w.t += dt; const dx = S.x - w.x, dy = S.y - w.y, dz = S.z - w.z, d = Math.hypot(dx, dy, dz); let ev = '';
    if (!m.phase) { m.t = 0; if (d < 800) { m.phase = 1; m.label = 'Lähetin 1/' + m.total; } }
    w.dash = Math.max(0, w.dash - dt); w.v += ((w.dash ? 345 : d > 1300 ? 130 : 215) - w.v) * Math.min(1, dt * 1.4);
    // Comes to meet the ship, then swims its own way; a tag makes it bolt, turn and dive or climb.
    if (!m.phase) { let e = Math.atan2(-dx, -dz) - w.h; e = Math.atan2(Math.sin(e), Math.cos(e)); w.h += Math.max(-.3 * dt, Math.min(.3 * dt, e)); } else w.h += (Math.sin(w.t * .4) * .16 + (w.dash ? .42 * w.turn : 0)) * dt;
    if (w.x * w.x + w.z * w.z > 165000 ** 2) w.h = Math.atan2(w.x, w.z);
    const sh = Math.sin(w.h), ch = Math.cos(w.h), vx = -sh * w.v, vz = -ch * w.v, want = Math.max(ground(w.x, w.z), ground(w.x + vx * 2.5, w.z + vz * 2.5)) + 330 + 90 * Math.sin(w.t * .5) + (w.dash ? w.dive : 0), vy = Math.max(-110, Math.min(120, (want - w.y) * .7)); w.x += vx * dt; w.z += vz * dt; w.y += vy * dt; w.pitch += (Math.atan2(vy, w.v) - w.pitch) * Math.min(1, dt * 2.5);
    const g = TAGS[m.n]; m.tx = w.x + ch * g[0] + sh * g[2]; m.ty = w.y + g[1] - Math.sin(w.pitch) * g[2]; m.tz = w.z - sh * g[0] + ch * g[2]; m.near = d < R_PULSE;
    if (!m.phase) return '';
    // The shock wave: a glow that grows for WHALE_CHARGE seconds, then a front that throws the ship aside.
    if (w.wave >= 0) { const before = w.wave; w.wave += 620 * dt; if (!w.struck && d < R_PULSE && w.wave >= d && before <= d + 40) { w.struck = true; m.hits = (m.hits || 0) + 1; ev = 'shock'; } if (w.wave > R_PULSE + 60) w.wave = -1; }
    else if (w.charge > 0) { w.charge += dt / WHALE_CHARGE; if (w.charge >= 1) { w.charge = 0; w.wave = 0; w.struck = false; w.next = 4.2; return 'burst'; } }
    else if ((w.next -= dt) < 0 && d < R_PULSE * 1.5) { w.charge = 1e-3; return 'charge'; }
    if (!ev && !w.dash && (S.x - m.tx) ** 2 + (S.y - m.ty) ** 2 + (S.z - m.tz) ** 2 < R_TAG * R_TAG) { m.n++; m.ok++; if (m.n >= m.total) return finish(m, m.t < 24 + (m.total - 3) * 9 ? 3 : m.t < 44 + (m.total - 3) * 9 ? 2 : 1); w.dash = 2.8; w.turn = -w.turn; w.dive = m.n % 2 ? -170 : 190; m.label = 'Lähetin ' + (m.n + 1) + '/' + m.total; return 'tag'; }
    return m.t > m.limit ? finish(m, 0) : ev;
  }
  if (m.type === 'chase') {
    const w = m.probe, d = Math.hypot(S.x - w.x, S.y - w.y, S.z - w.z); if (!m.phase) { m.t = 0; if (d < 900) { m.phase = 1; m.label = 'Pysy lähellä'; } }
    if ((w.next -= dt) < 0) { w.next = 1.8 + m.rnd() * 2.2; w.turn = m.rnd() < .25 ? 0 : (m.rnd() < .5 ? 1 : -1) * (.25 + m.rnd() * .45); w.up = 130 + m.rnd() * 420; }
    w.v += ((!m.phase ? 200 : d > 1500 ? 210 : w.fast) - w.v) * Math.min(1, dt); w.h += w.turn * dt; w.bank += (-w.turn * 1.6 - w.bank) * Math.min(1, dt * 3); if (w.x * w.x + w.z * w.z > 165000 ** 2) w.h = Math.atan2(w.x, w.z);
    const vx = -Math.sin(w.h) * w.v, vz = -Math.cos(w.h) * w.v, vy = Math.max(-130, Math.min(170, (Math.max(ground(w.x, w.z), ground(w.x + vx * 1.6, w.z + vz * 1.6)) + w.up - w.y) * .9)); w.x += vx * dt; w.z += vz * dt; w.y += vy * dt; w.pitch += (Math.atan2(vy, w.v) - w.pitch) * Math.min(1, dt * 3); m.tx = w.x; m.ty = w.y; m.tz = w.z; m.near = m.phase > 0 && d < R_LINK;
    if (!m.phase) return ''; m.score = Math.max(0, m.score + (m.near ? dt / LINK_TIME : -dt * .05)); if (m.score >= 1) return finish(m, m.t < 24 ? 3 : m.t < 42 ? 2 : 1);
    return m.t > m.limit ? finish(m, 0) : '';
  }
  if (m.type === 'trail') {
    let ev = ''; for (let i = 0; i < 4 && m.n < m.total; i++) { const g = m.orbs[m.n], d0 = (px - g.x) * g.nx + (pz - g.z) * g.nz, d1 = (S.x - g.x) * g.nx + (S.z - g.z) * g.nz; if (d1 < 0 || !(d0 < 0 || m.n > 0)) break;
      const k = d0 < 0 ? d0 / (d0 - d1) : 1, x = px + (S.x - px) * k - g.x, y = py + (S.y - py) * k - g.y, z = pz + (S.z - pz) * k - g.z, r2 = x * x + y * y + z * z; if (!m.n && r2 > R_ORB * R_ORB) break; if (r2 < R_ORB * R_ORB) { m.ok++; g.state = 1; ev = 'orb'; } else g.state = 2; m.n++; }
    if (m.n < m.total) aim(m); if (m.n < m.total && m.t <= m.limit) return ev; const q = m.ok / m.total; return finish(m, q >= .9 ? 3 : q >= .7 ? 2 : q >= .4 ? 1 : 0);
  }
  if (m.type === 'search') {
    const q = m.lost, d = Math.hypot(S.x - q.x, S.y - q.y, S.z - q.z); if (!m.phase) { m.t = 0; if (Math.hypot(S.x - m.tx, S.z - m.tz) < 2200) { m.phase = 1; m.label = 'Signaali'; return 'signal'; } return ''; }
    m.score = Math.max(.02, 1 - d / 4600); m.hide = d > 500; m.tx = q.x; m.ty = q.y + 20; m.tz = q.z; if (d < 240) return finish(m, m.t < m.limit * .35 ? 3 : m.t < m.limit * .65 ? 2 : 1); return m.t > m.limit ? finish(m, 0) : '';
  }
  if (m.type === 'low') {
    const g = m.spots[m.n], h = S.y - ground(S.x, S.z); if (!m.phase) { m.t = 0; if (Math.hypot(S.x - g.x, S.z - g.z) > 1500) return ''; m.phase = 1; }
    const over = h > LOW_ALT, was = m.alarm; m.alarm = Math.max(0, m.alarm + (over ? dt * (.22 + Math.min(1, (h - LOW_ALT) / 300) * .4) : -dt * .12)); if (over) m.seen += dt; if (m.alarm >= 1) return finish(m, 0);
    if (Math.hypot(S.x - g.x, S.z - g.z) < R_OVER) { g.state = 1; m.n++; m.ok++; if (m.n >= m.total) return finish(m, m.seen < 1.5 && m.t < m.limit * .75 ? 3 : m.seen < 5 ? 2 : 1); aim(m); return 'mark'; }
    return m.t > m.limit ? finish(m, 0) : was < .5 && m.alarm >= .5 ? 'seen' : '';
  }
  if (m.type === 'photo') {
    let b = null, bd = 1e18, ev = ''; for (let i = 0; i < m.total; i++) { const g = m.spots[i]; if (g.state) continue; const d = (S.x - g.x) ** 2 + (S.z - g.z) ** 2; if (d < R_OVER * R_OVER && S.y - g.y < PHOTO_ALT) { g.state = 1; m.ok++; m.n++; ev = 'photo'; continue; } if (d < bd) { bd = d; b = g; } }
    if (!b) return finish(m, m.t < m.limit * .5 ? 3 : m.t < m.limit * .75 ? 2 : 1); if (ev) aim(m); if (!m.phase) { m.t = 0; if (m.ok) m.phase = 1; } m.tx = b.x; m.ty = b.y + 40; m.tz = b.z; return m.t > m.limit ? finish(m, m.ok >= m.total - 1 ? 1 : 0) : ev;
  }
  const g = m.phase ? m.base : m.site;
  if (S.landed && Math.hypot(S.x - g.x, S.z - g.z) < (m.phase ? R_BASE : R_BOARD)) {
    if (m.phase) return finish(m, m.t < m.limit * .6 ? 3 : m.t < m.limit * .8 ? 2 : 1);
    m.score += dt; if (m.score > 1.6) { m.phase = 1; m.n = 1; aim(m); return 'board'; }
  }
  return m.t > m.limit ? finish(m, 0) : '';
}
const spline = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// The rival flies a smooth line through the gates, a little harder when behind and a little easier when ahead.
function rivalStep(m, dt) {
  const r = m.rival, g = m.gates, e = m.total - 1; if (!m.n || r.t) { if (r.t) { r.x -= Math.sin(r.h) * r.v * dt; r.z -= Math.cos(r.h) * r.v * dt; r.y += 40 * dt; } return; }
  const gap = g[Math.min(m.n, e)].d - 350 - r.s, want = r.pace * (1 + Math.max(-.14, Math.min(.16, gap / 4500))); r.v += (want - r.v) * Math.min(1, dt * 1.3); r.s += r.v * dt; if (r.s >= g[e].d) { r.t = m.t; r.s = g[e].d; }
  while (r.k < e - 1 && g[r.k + 1].d < r.s) r.k++; const k = r.k, a = g[Math.max(0, k - 1)], b = g[k], c = g[k + 1], d = g[Math.min(e, k + 2)], t = Math.min(1, (r.s - b.d) / Math.max(1, c.d - b.d)), x = spline(a.bx, b.bx, c.bx, d.bx, t), y = spline(a.y, b.y, c.y, d.y, t), z = spline(a.bz, b.bz, c.bz, d.bz, t), dx = x - r.x, dz = z - r.z;
  if (dx * dx + dz * dz > .01) { let q = Math.atan2(-dx, -dz) - r.h; q = Math.atan2(Math.sin(q), Math.cos(q)); r.h += q * Math.min(1, dt * 6); r.bank += (Math.max(-1, Math.min(1, q * 5)) - r.bank) * Math.min(1, dt * 4); r.pitch += (Math.atan2(y - r.y, Math.hypot(dx, dz)) - r.pitch) * Math.min(1, dt * 6); } r.x = x; r.y = y; r.z = z;
}

// Books the result into the progress. Returns {kind, n, parts, rankUp, crew}. Parts are for the new ship: one for a star, one more for an extra condition.
export function reward(p, m, kinds, mul = 1) {
  const before = rank(p), out = {kind: kinds[p.seed % kinds.length], n: 0, parts: 0, rankUp: false, crew: ''}; remember(p, m.type); if (!m.stars) return out;
  out.n = Math.round(m.stars * (30 + before * 12) * m.mul * mul); out.parts = m.stars + (m.mod ? 1 : 0) + (m.story ? 2 : 0); p.xp += m.stars; p.done[m.type] = (p.done[m.type] || 0) + 1; p.best[m.type] = Math.max(p.best[m.type] || 0, m.stars);
  if (m.type === 'rescue' && !m.story && p.crew < CREW_MAX) out.crew = crewName(p.crew++); out.rankUp = rank(p) > before; return out;
}
export const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const starText = n => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
