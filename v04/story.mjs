// Avaruusseikkailu 0.4: the story. Kuura's six lost crew members are searched for one planet at a time,
// and a new ship, Sampo, is built part by part to bring them home. Pure rules (no DOM, no three.js).
import * as T from './terrain.mjs';
import * as B from './bases.mjs';
import * as Y from './missions.mjs';

// Each member is found through a chain of flights. A leg is a mission kind (missions.mjs) at a place: a biome and an offset from it (m).
export const CREW = [
  {id: 'veikko', name: 'Veikko Routa', gen: 'Veikko Roudan', job: 'konemestari', planet: 0, legs: [
    {type: 'search', at: 'geyser', dx: -5000, dz: -15500, name: 'Veikon hätälähetin', say: 'Masto kuulee heikon piippauksen vanhan laskeutujan läheltä. Tunnus on Kuuran.'},
    {type: 'rescue', at: 'ice', dx: 8500, dz: 5500, name: 'Veikko jäätikön reunalla', say: 'Lähettimessä oli viesti: "Jäin korjaamaan majakkaa. Kävelen jäätikölle, siellä on suojaa."'}],
   thanks: '"Kaksi vuotta puhuin vain tälle jakoavaimelle. Muut lähtivät tornin kautta Louhelle. Heitä ei haeta tuolla pikkualuksella, mutta minulla on Sampon piirustukset. Aloitetaan rungosta."'},
  {id: 'kaisa', name: 'Kaisa Halla', gen: 'Kaisa Hallan', job: 'geologi', planet: 1, legs: [
    {type: 'trail', at: 'crystal', dx: 6000, dz: -5000, name: 'Kaisan valomerkit', say: 'Kristallilaakson yllä leijuu valojen jono. Joku on ripustanut ne sinne merkiksi.'},
    {type: 'photo', at: 'canyon', dx: 6500, dz: 6500, name: 'Kaisan reitti', say: 'Valot osoittavat kanjoniin. Kaisa on merkinnyt kiviin, minne hän kulki. Kuvaa merkit.'},
    {type: 'rescue', at: 'canyon', dx: -6000, dz: 4500, name: 'Kaisa kanjonissa', say: 'Merkit päättyvät luolalle. Sisältä vilkutetaan lampulla.'}],
   thanks: '"Tulit kuvien perässä! Louhen metalli kestää mitä vain. Piirsin siitä Sampolle moottorit, tässä. Otso etsi meille ulospääsyä tuliseudulta, eikä palannut."'},
  {id: 'otso', name: 'Otso Virma', gen: 'Otso Virman', job: 'lentäjä', planet: 1, legs: [
    {type: 'chase', at: 'volcano', dx: -9000, dz: 7000, name: 'Otson luotain', say: 'Otson tiedusteluluotain kiertää yhä tuliseudun laidalla. Sen muistissa on hänen reittinsä.'},
    {type: 'low', at: 'volcano', dx: -6000, dz: 9000, name: 'Vanhojen koneiden ohi', say: 'Ahjon koneet seuraavat kaikkea, mikä lentää korkealla. Pysy matalana, niin ne eivät herää.'},
    {type: 'rescue', at: 'volcano', dx: 7500, dz: 6500, name: 'Otso laavan takana', say: 'Reitti päättyy tähän. Hätäpuku lähettää yhä pulssia.'}],
   thanks: '"Kuka lensi noin matalalta? Hyvin tehty. Tässä Sampon siivet ja ohjaamo, suunnittelin ne odotellessa. Loput kolme menivät seuraavasta tornista. Sen paikan nimi on Tuonela."'},
  {id: 'ilona', name: 'Ilona Rimpi', gen: 'Ilona Rimmen', job: 'lääkäri', planet: 2, legs: [
    {type: 'catch', at: 'geyser', dx: 6000, dz: 5000, name: 'Ilonan kapselit', say: 'Taivaalta putoaa kapseleita, joissa on punainen risti. Ilona ampuu niitä ylös, jotta joku huomaisi.'},
    {type: 'courier', at: 'geyser', dx: -6500, dz: 6000, name: 'Lääkkeet Ilonalle', say: 'Kapselissa luki: "Lääkkeet loppuvat. Varasto on leirillä, en pääse sinne." Nouda ja vie, varovasti.'},
    {type: 'rescue', at: 'ice', dx: 8000, dz: -5500, name: 'Ilonan sairasteltta', say: 'Teltan katolla palaa valo. Ilona on valmis lähtemään.'}],
   thanks: '"Kaikki kolme elämme. Martti istuu radionsa ääressä eikä suostu lähtemään ennen kuin joku vastaa hänelle oikealla taajuudella."'},
  {id: 'martti', name: 'Martti Kaamos', gen: 'Martti Kaamoksen', job: 'radisti', planet: 2, legs: [
    {type: 'search', at: 'crystal', dx: -7000, dz: 6500, name: 'Martin taajuus', say: 'Kristallilaaksosta kuuluu sama kolmen äänen sävel yhä uudelleen. Etsi lähde.'},
    {type: 'gates', at: 'canyon', dx: -8000, dz: 6000, name: 'Martin radioportit', say: 'Martti ohjaa sinut portilta portille. Hän haluaa nähdä, että ohjaimissa on ihminen.'},
    {type: 'rescue', at: 'canyon', dx: 6000, dz: 6500, name: 'Martin radioasema', say: '"Kuittaan. Näen sinut. Laskeudu antennin viereen."'}],
   thanks: '"Vastasit! Kapteeni lentää yhä joka ilta sukkulalla mantereen ympäri. Hän ei usko radioon. Pystytä masto, niin hän ei voi olla kuulematta."'},
  {id: 'elsa', name: 'Elsa Hyrsky', gen: 'Elsa Hyrskyn', job: 'kapteeni', planet: 2, legs: [
    {type: 'whale', at: 'volcano', dx: -8000, dz: -6000, name: 'Kapteenin valas', say: 'Elsa seuraa taivasvalasta, koska se tietää, missä tuuli on heikoin. Kiinnitä valaaseen lähettimet, niin löydämme molemmat.'},
    {type: 'race', at: 'volcano', dx: -6500, dz: 8000, name: 'Kapteenin haaste', say: '"Tuonelassa näkee kaikenlaista. Todista, että olet totta: pysy mukanani."'}],
   thanks: '"Hyvä on, sinä olet totta. Kuuran miehistö, kaikki kuusi, Sampoon. Viedään meidät kotiin."'},
];
export const member = id => CREW.find(c => c.id === id);

// The new ship. plan: whose blueprint it takes, or 'mast' for the signal mast of Louhi.
export const PARTS = {
  hull: {name: 'Runko', what: 'Kaksi runkoa ja kantava palkki. Kaikki muu kiinnitetään siihen.', plan: 'veikko', cost: {metalli: 900, kide: 300, osa: 8}},
  engines: {name: 'Moottorit', what: 'Louhen metallista valettu moottoripari.', plan: 'kaisa', cost: {metalli: 1000, energia: 1000, osa: 10}},
  wings: {name: 'Siivet', what: 'Leveät siivet kantavat ohuessakin ilmassa.', plan: 'otso', cost: {metalli: 900, vesi: 600, osa: 10}},
  cabin: {name: 'Ohjaamo', what: 'Paikat seitsemälle: sinulle ja Kuuran miehistölle.', plan: 'otso', cost: {metalli: 500, vesi: 800, kide: 700, osa: 10}},
  drive: {name: 'Hyppyajuri', what: 'Pyörivä kehä, joka vie aluksen Tuonelaan.', plan: 'mast', cost: {kide: 1400, energia: 1200, osa: 14}},
};
export const SHIPS = {
  kiuru: {name: 'Kiuru', what: 'Kevyt ja ketterä retkialus.'},
  sampo: {name: 'Sampo', what: 'Nopeampi, ja ylilennolla haettu lasti +50 %. TEHO on yli 12 kilometrissä lähes kaksinkertainen. Kestää tehtävässä yhden kolhun enemmän, mutta kääntyy hitaammin.'},
};

export const CHAPTERS = [null,
  {name: 'Kuuran jäljet', intro: ''},
  {name: 'Ensimmäinen ääni', intro: 'Masto herää, ja siihen vastataan. Joku Kuuran miehistöstä on yhä täällä, Ilmattarella. Etsi hänet. Mastosta aukesivat myös tukikohtien erikoistuminen, aluksen haarat ja rakennusten uudet tasot.'},
  {name: 'Louhen vangit', intro: 'Sampon runko seisoo telakalla. Seuraavat kaksi jäsentä ovat Louhella. Siellä on kuuma kaasukehä, joten alus tarvitsee lämpökilven.'},
  {name: 'Sampo', intro: 'Louhi on tyhjä Kuuran väestä. Kolme on yhä Tuonelassa, jonne vain Sampo pääsee. Rakenna se valmiiksi.'},
  {name: 'Tuonela', intro: 'Sampo on valmis ja lentää. Kukaan ei ole palannut Tuonelasta, mutta kukaan ei ole mennyt sinne tällä aluksella.'},
  {name: 'Kotimatka', intro: 'Kaikki kuusi ovat Sampossa. Enää pitää nousta: aja yli 100 kilometrin korkeuteen, niin hyppyajuri tekee loput.'},
  {name: 'Vapaa taivas', intro: ''},
];
export const LAST = CHAPTERS.length - 1;
export const ENDING = 'Kehä pyörähtää, ja Tuonela kutistuu pisteeksi. Kuusi ihmistä, joita kukaan ei enää odottanut, katsoo ikkunasta kotitähteä. Tähtikartalle jää kolme maailmaa, joissa palaa valo sinun jäljiltäsi.';

const legOf = (e, id) => e.story.crew[id] || 0;
export const isSafe = (e, id) => legOf(e, id) >= member(id).legs.length;
export const safeCount = e => { let n = 0; for (const c of CREW) if (isSafe(e, c.id)) n++; return n; };
// Can this member be searched for now? The one before must be safe, and a base has to stand on the planet.
export function open(e, id) {
  if (isSafe(e, id)) return false; const i = CREW.findIndex(c => c.id === id), c = CREW[i];
  if (i && !isSafe(e, CREW[i - 1].id)) return false;
  return id === 'veikko' ? B.advanced(e) : id === 'elsa' ? B.hasOnPlanet(e, 2, 'mast') : B.minedOn(e, c.planet);
}
export const seek = (e, planet) => CREW.find(c => c.planet === planet && open(e, c.id)) || null;

export const hasPlan = (e, k) => PARTS[k].plan === 'mast' ? B.hasOnPlanet(e, 1, 'mast') : isSafe(e, PARTS[k].plan);
export function blockedPart(e, k) {
  if (e.story.parts[k]) return 'Valmis';
  if (!hasPlan(e, k)) return PARTS[k].plan === 'mast' ? 'Piirustukset tulevat Louhen mastosta' : 'Piirustukset puuttuvat: pelasta ' + member(PARTS[k].plan).name;
  if (k !== 'hull' && !e.story.parts.hull) return 'Rakenna ensin runko';
  if (e.stock.osa < PARTS[k].cost.osa) return 'Osia puuttuu ' + (PARTS[k].cost.osa - e.stock.osa) + ': tee tehtäviä';
  return B.canPay(e, PARTS[k].cost) ? '' : 'Raaka-aineet eivät riitä';
}
export function buildPart(e, k) {
  if (!PARTS[k] || !B.hasFocus(e, 'hangar') || blockedPart(e, k)) return false;
  B.pay(e, PARTS[k].cost); e.story.parts[k] = 1; return true;
}
export function choose(e, ship) { if (ship === 'sampo' && !B.sampoReady(e)) return false; e.story.sampo = ship === 'sampo'; return true; }

// The first chapter that is not finished yet.
export function chapter(e) {
  const p = e.story.parts;
  if (!B.advanced(e)) return 1;
  if (!isSafe(e, 'veikko') || !p.hull) return 2;
  if (!isSafe(e, 'kaisa') || !isSafe(e, 'otso') || !B.hasOnPlanet(e, 1, 'mast')) return 3;
  if (!B.sampoReady(e)) return 4;
  if (safeCount(e) < CREW.length) return 5;
  return e.story.end ? 7 : 6;
}

// The next thing to do. ctx is the same as in bases.mjs. Returns {ch, id, text, who, part}; the ids of B.objective pass through.
const go = (ctx, planet) => ({id: 'travel', text: 'Lähde: ' + T.PLANETS[planet].name + '. Avaa Kartta ja Tukikohdat'});
function crewStep(e, planet) { const c = seek(e, planet); return c && {id: 'crew', who: c.id, text: c.legs[legOf(e, c.id)].name + ' (' + (legOf(e, c.id) + 1) + '/' + c.legs.length + ')'}; }
function partStep(e, list) {
  const k = list.find(q => !e.story.parts[q] && hasPlan(e, q)); if (!k) return null;
  if (!B.hasFocus(e, 'hangar')) return {id: 'hangar', text: 'Valitse yhden tukikohdan erikoistumiseksi Telakka'};
  const P = PARTS[k], have = Math.floor(e.stock.osa);
  return have < P.cost.osa ? {id: 'osa', part: k, text: P.name + ': osia tehtävistä ja hylyistä ' + have + '/' + P.cost.osa} : {id: 'part', part: k, text: (B.canPay(e, P.cost) ? 'Rakenna telakalla: ' : 'Kerää raaka-aineet telakalle: ') + P.name.toLowerCase()};
}
export function goal(e, ctx) {
  const ch = chapter(e), base = B.objective(e, ctx), early = base.id === 'scan' || base.id === 'mine', settle = base.id === 'kinds' || base.id === 'pad' || base.id === 'lab' || base.id === 'lab2';
  let g = null;
  if (ch === 1) g = ctx.planet === 0 ? base : go(ctx, 0);
  else if (ch === 2) g = !isSafe(e, 'veikko') ? (ctx.planet === 0 ? crewStep(e, 0) : go(ctx, 0)) : partStep(e, ['hull']);
  else if (ch === 3) {
    if (e.up.shield < 1) g = {id: 'shield', text: 'Hanki lämpökilpi laboratoriosta'};
    else if (ctx.planet !== 1) g = go(ctx, 1);
    else if (early) g = base;
    else if (!isSafe(e, 'kaisa')) g = crewStep(e, 1);
    else if (settle) g = base;
    else g = crewStep(e, 1) || (B.hasOnPlanet(e, 1, 'mast') ? null : ctx.plans ? {id: 'mast', text: 'Rakenna signaalimasto'} : {id: 'tower', text: 'Etsi torni: siellä ovat maston piirustukset'});
  } else if (ch === 4) g = partStep(e, B.SHIP_PARTS);
  else if (ch === 5) {
    if (ctx.planet !== 2) g = go(ctx, 2);
    else if (early) g = base;
    else if (!isSafe(e, 'ilona')) g = crewStep(e, 2);
    else if (settle) g = base;
    else g = crewStep(e, 2) || (ctx.plans ? {id: 'mast', text: 'Rakenna signaalimasto'} : {id: 'tower', text: 'Etsi torni: siellä ovat maston piirustukset'});
  } else if (ch === 6) g = e.story.sampo ? {id: 'home', text: 'Nouse Sampolla yli 100 km korkeuteen'} : {id: 'swap', text: 'Vaihda Sampoon telakalla'};
  else g = {id: 'free', text: e.master ? 'Kuura on kotona. Lennä vapaasti' : 'Kuura on kotona. Seuraavaksi aluksen mestaruus'};
  g = g || base; return {ch, who: '', part: '', ...g};
}

// The next flight for a member as a mission offer, or null. env as in missions.mjs.
export function offer(e, id, env) {
  if (!open(e, id)) return null; const c = member(id), leg = legOf(e, id), l = c.legs[leg], b = T.PLANETS[c.planet].biome[l.at], x = b[0] + l.dx, z = b[1] + l.dz, q = Y.findLand(env, x, z, 2600) || {x, z};
  return {type: l.type, seed: 1000 + CREW.indexOf(c) * 10 + leg, x: q.x, z: q.z, course: l.type === 'race' ? 'eight' : l.type === 'gates' ? 'snake' : '', mod: '', name: l.name, col: '#ffd27a', brief: l.say, story: id};
}
// A story flight went well: the next leg opens. Returns the member when that was the last one.
export function advance(e, id) { if (!member(id) || !open(e, id)) return null; e.story.crew[id] = legOf(e, id) + 1; return isSafe(e, id) ? member(id) : null; }
export function finish(e) { if (chapter(e) !== 6 || !e.story.sampo) return false; e.story.end = true; return true; }
export const status = (e, c) => isSafe(e, c.id) ? 'Turvassa' : open(e, c.id) ? 'Jäljillä ' + legOf(e, c.id) + '/' + c.legs.length : 'Kadonnut';
