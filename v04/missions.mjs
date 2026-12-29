// Avaruusseikkailu 0.4: short missions that give flying a reason. Pure rules (no DOM, no three.js).
// Five kinds, each asking for a different skill. No fighting, and failing costs nothing but the reward.
export const TYPES = {
  rescue: {name: 'Pelastus', what: 'Laskeudu hätäpaikalle, ota lentäjä kyytiin ja vie hänet tukikohtaan ennen kuin happi loppuu.', col: '#ff8a7a'},
  gates: {name: 'Porttirata', what: 'Lennä porttien läpi järjestyksessä. Aika käynnistyy ensimmäisestä portista. Ohi lennetystä portista tulee 4 sekuntia lisää.', col: '#7ad4ff'},
  catch: {name: 'Putoavat kapselit', what: 'Satelliitti hajosi. Nappaa kapselit ilmasta ennen kuin ne osuvat maahan.', col: '#ffd27a'},
  drop: {name: 'Tarkkuuspudotus', what: 'Pudota tarvikelaatikko kolmeen maaliin lennosta. Valorengas maassa näyttää, mihin laatikko osuisi nyt.', col: '#b7f07a'},
  whale: {name: 'Taivasvalas', what: 'Kiinnitä lähettimet valaan hehkuviin kohtiin lentämällä aivan vierestä. Kun valas alkaa hehkua, väistä kauemmas: paineaalto heittää aluksen sivuun.', col: '#c9a4ff'},
};
export const ORDER = ['gates', 'catch', 'rescue', 'drop', 'whale'];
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

// ---------- Progress (saved) ----------
export const fresh = () => ({xp: 0, crew: 0, seed: 1, paint: 0, done: {}, best: {}});
export const rank = p => { let r = 0; for (let i = 0; i < RANKS.length; i++) if (p.xp >= RANKS[i].at) r = i; return r; };
export const boost = p => 1 + p.crew * CREW_BONUS;      // production of every mine
export function unpack(d) {
  const p = fresh(); if (!d || typeof d !== 'object') return p; const n = (v, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0;
  p.xp = n(d.xp, 1e6); p.crew = n(d.crew, CREW_MAX); p.seed = n(d.seed, 1e9) || 1; p.paint = Math.min(n(d.paint, PAINTS.length - 1), rank(p));
  for (const t of ORDER) { const a = n(d.done && d.done[t], 1e6), b = n(d.best && d.best[t], 3); if (a) p.done[t] = a; if (b) p.best[t] = b; } return p;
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
// Three missions of different kinds around the ship. A rescue needs a base to bring the pilot to.
export function offers(p, env, x, z, yaw, world = 170000) {
  const out = [], base = env.bases.length > 0;
  for (let k = 0; k < ORDER.length && out.length < 3; k++) {
    const n = p.seed + k, type = ORDER[n % ORDER.length]; if (type === 'rescue' && !base) continue; const rnd = rng(n);
    for (let t = 0; t < 14; t++) {
      const a = yaw + (rnd() - .5) * (1.6 + t * .4), d = 2600 + rnd() * 2600 + (type === 'rescue' ? 2500 : 0) + t * 200, q = findLand(env, x - Math.sin(a) * d, z - Math.cos(a) * d, 900);
      if (!q || Math.hypot(q.x, q.z) > world) continue; if (type === 'rescue' && env.bases.some(b => Math.hypot(b.x - q.x, b.z - q.z) < 1200)) continue;
      out.push({type, seed: n, x: q.x, z: q.z, name: TYPES[type].name, col: TYPES[type].col}); break;
    }
  }
  return out;
}

// ---------- A mission in progress ----------
export function start(o, p, env, S) {
  const rk = rank(p), rnd = rng(o.seed + 77), m = {type: o.type, name: o.name, col: o.col, t: 0, limit: 0, phase: 0, n: 0, total: 0, ok: 0, stars: 0, over: false, tx: o.x, ty: 0, tz: o.z, label: o.name, score: 0, pen: 0};
  if (o.type === 'gates') {
    const g = m.gates = [], cnt = 10 + Math.min(4, rk); let x = o.x, z = o.z, h = Math.atan2(-(o.x - S.x), -(o.z - S.z)), len = 0;
    for (let i = 0; i < cnt; i++) { g.push({x, z, y: env.ground(x, z) + 60 + rnd() * 90, nx: 0, ny: 0, nz: 0, state: 0}); h += (rnd() - .5) * (1 + rk * .12); const L = 640 + rnd() * 280, mx = x - Math.sin(h) * L, mz = z - Math.cos(h) * L; g[i].y = Math.max(g[i].y, env.ground((x + mx) / 2, (z + mz) / 2) + 60); x = mx; z = mz; }
    // No steeper than a ship can follow: raise the low neighbours.
    for (let i = 1; i < cnt; i++) g[i].y = Math.max(g[i].y, g[i - 1].y - 230); for (let i = cnt - 2; i >= 0; i--) g[i].y = Math.max(g[i].y, g[i + 1].y - 230);
    for (let i = 0; i < cnt; i++) { const a = g[Math.max(0, i - 1)], b = g[Math.min(cnt - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); g[i].nx = dx / l; g[i].ny = dy / l; g[i].nz = dz / l; if (i) len += Math.hypot(g[i].x - g[i - 1].x, g[i].y - g[i - 1].y, g[i].z - g[i - 1].z); }
    m.total = cnt; m.gold = len / 560; m.silver = len / 400; m.limit = len / 170;
  } else if (o.type === 'catch') {
    const c = m.caps = [], cnt = 4 + Math.min(3, rk); for (let i = 0; i < cnt; i++) { const a = rnd() * 6.283, r = 500 + rnd() * 1500, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; c.push({x, z, y: env.ground(x, z) + 1900 + i * 620 + rnd() * 300, state: 0, ph: rnd() * 6.283}); } m.total = cnt; m.limit = 400;
  } else if (o.type === 'drop') {
    const c = m.spots = []; let x = o.x, z = o.z, h = Math.atan2(-(o.x - S.x), -(o.z - S.z)); for (let i = 0; i < 3; i++) { const q = findLand(env, x, z, 1000) || {x, z}; c.push({x: q.x, z: q.z, y: env.ground(q.x, q.z), pts: 0, state: 0}); h += (rnd() - .5) * 1.7; const L = 1700 + rnd() * 900; x = q.x - Math.sin(h) * L; z = q.z - Math.cos(h) * L; }
    m.total = 3; m.limit = 210; m.crate = {on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0};
  } else if (o.type === 'whale') { m.whale = {x: o.x, z: o.z, y: env.ground(o.x, o.z) + 420, h: Math.atan2(-(S.x - o.x), -(S.z - o.z)), v: 230, pitch: 0, t: rnd() * 60, dash: 0, turn: rnd() < .5 ? 1 : -1, dive: 0, next: 5, charge: 0, wave: -1, struck: false}; m.total = rk > 1 ? 4 : 3; m.limit = 75; m.label = 'Lähesty valasta'; }
  else {
    let b = env.bases[0]; for (const q of env.bases) if (Math.hypot(q.x - o.x, q.z - o.z) < Math.hypot(b.x - o.x, b.z - o.z)) b = q; m.site = {x: o.x, z: o.z, y: env.ground(o.x, o.z)}; m.base = {x: b.x, z: b.z, y: env.ground(b.x, b.z)};
    const d = Math.hypot(o.x - S.x, o.z - S.z) + Math.hypot(b.x - o.x, b.z - o.z); m.limit = 75 + d / (150 + rk * 12); m.total = 2;
  }
  aim(m); return m;
}
// What the marker points at.
function aim(m) {
  if (m.type === 'gates') { const g = m.gates[Math.min(m.n, m.total - 1)]; m.tx = g.x; m.ty = g.y; m.tz = g.z; m.label = 'Portti ' + (m.n + 1) + '/' + m.total; }
  else if (m.type === 'drop') { const g = m.spots[Math.min(m.n, 2)]; m.tx = g.x; m.ty = g.y + 10; m.tz = g.z; m.label = 'Maali ' + (m.n + 1) + '/3'; }
  else if (m.type === 'rescue') { const g = m.phase ? m.base : m.site; m.tx = g.x; m.ty = g.y + 25; m.tz = g.z; m.label = m.phase ? 'Vie tukikohtaan' : 'Hätäpaikka'; }
}
function finish(m, stars) { m.over = true; m.stars = stars; return stars ? 'done' : 'fail'; }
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
export function release(m, S) { const c = m.crate; if (m.type !== 'drop' || c.on || m.over || m.n >= 3) return false; c.on = true; c.x = S.x; c.y = S.y - 3; c.z = S.z; c.vx = S.f[0] * S.speed; c.vy = S.f[1] * S.speed; c.vz = S.f[2] * S.speed; return true; }

// One frame. px, py, pz: where the ship was a frame ago. Returns '' or what happened. No allocations except when a label changes.
export function step(m, S, px, py, pz, ground, dt) {
  if (m.over) return '';
  if (m.type !== 'gates' || m.n > 0) m.t += dt;
  if (m.type === 'gates') {
    const g = m.gates[m.n], d0 = (px - g.x) * g.nx + (py - g.y) * g.ny + (pz - g.z) * g.nz, d1 = (S.x - g.x) * g.nx + (S.y - g.y) * g.ny + (S.z - g.z) * g.nz; let ev = '';
    if (d0 < 0 && d1 >= 0) {
      const k = d0 / (d0 - d1), x = px + (S.x - px) * k - g.x, y = py + (S.y - py) * k - g.y, z = pz + (S.z - pz) * k - g.z, r2 = x * x + y * y + z * z;
      if (r2 < R_GATE * R_GATE) { g.state = 1; m.ok++; ev = 'gate'; } else if (m.n > 0 && r2 < 900 * 900) { g.state = 2; m.pen += 4; ev = 'miss'; }
      if (ev) { m.n++; if (m.n >= m.total) { const t = m.score = m.t + m.pen; return finish(m, m.ok < m.total / 2 ? 0 : t <= m.gold ? 3 : t <= m.silver ? 2 : 1); } aim(m); }
    }
    return m.t + m.pen > m.limit ? finish(m, 0) : ev;
  }
  if (m.type === 'catch') {
    let near = null, nd = 1e18, ev = ''; for (let i = 0; i < m.total; i++) { const c = m.caps[i]; if (c.state) continue; c.y -= FALL * dt; c.x += Math.sin(m.t * .7 + c.ph) * 9 * dt; const d = (c.x - S.x) ** 2 + (c.y - S.y) ** 2 + (c.z - S.z) ** 2;
      if (d < R_CATCH * R_CATCH) { c.state = 1; m.ok++; m.n++; ev = 'caught'; continue; } if (c.y < ground(c.x, c.z) + 2) { c.state = 2; m.n++; ev = 'lost'; continue; } if (d < nd) { nd = d; near = c; } }
    if (near) { m.tx = near.x; m.ty = near.y; m.tz = near.z; return ev; } const miss = m.total - m.ok; return finish(m, !m.ok ? 0 : !miss ? 3 : miss === 1 ? 2 : 1);
  }
  if (m.type === 'drop') {
    const c = m.crate; if (c.on) { c.vy -= GRAV * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const h = ground(c.x, c.z); if (c.y <= h) { c.y = h; c.on = false; const g = m.spots[m.n], d = Math.hypot(c.x - g.x, c.z - g.z); m.score = d; g.pts = d < 40 ? 3 : d < 100 ? 2 : d < 220 ? 1 : 0; g.state = 1; m.ok += g.pts; m.n++; if (m.n >= 3) return finish(m, m.ok >= 8 ? 3 : m.ok >= 5 ? 2 : m.ok >= 1 ? 1 : 0); aim(m); return g.pts ? 'hit' : 'off'; } }
    return m.t > m.limit ? finish(m, m.ok >= 5 ? 2 : m.ok >= 1 ? 1 : 0) : '';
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
  const g = m.phase ? m.base : m.site;
  if (S.landed && Math.hypot(S.x - g.x, S.z - g.z) < (m.phase ? R_BASE : R_BOARD)) {
    if (m.phase) return finish(m, m.t < m.limit * .6 ? 3 : m.t < m.limit * .8 ? 2 : 1);
    m.score += dt; if (m.score > 1.6) { m.phase = 1; m.n = 1; aim(m); return 'board'; }
  }
  return m.t > m.limit ? finish(m, 0) : '';
}

// Books the result into the progress. Returns {kind, n, rankUp, crew}.
export function reward(p, m, kinds) {
  const before = rank(p), out = {kind: kinds[p.seed % kinds.length], n: 0, rankUp: false, crew: ''}; p.seed++; if (!m.stars) return out;
  out.n = m.stars * (30 + before * 12); p.xp += m.stars; p.done[m.type] = (p.done[m.type] || 0) + 1; p.best[m.type] = Math.max(p.best[m.type] || 0, m.stars);
  if (m.type === 'rescue' && p.crew < CREW_MAX) out.crew = crewName(p.crew++); out.rankUp = rank(p) > before; return out;
}
export const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const starText = n => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
