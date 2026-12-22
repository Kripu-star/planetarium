// Sky engine: calendar and time zones, positions for a place and moment, and drawing.
// Horizontal vectors are [north, west, up]. Time is `ut`: days since 2000-01-01 12:00 UT.
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sep = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) * R2D;
const unit = v => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
const eqVec = (ra, de) => [Math.cos(de * D2R) * Math.cos(ra * D2R), Math.cos(de * D2R) * Math.sin(ra * D2R), Math.sin(de * D2R)];
const horVec = (az, alt) => [Math.cos(alt * D2R) * Math.cos(az * D2R), -Math.cos(alt * D2R) * Math.sin(az * D2R), Math.sin(alt * D2R)];
const altOf = v => Math.asin(clamp(v[2], -1, 1)) * R2D;
const azOf = v => (Math.atan2(-v[1], v[0]) * R2D + 360) % 360;

/* ---------- calendar: Julian before 15 Oct 1582, Gregorian after; year 0 = 1 BC ---------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function toDays(y, m, d) {
  const greg = y * 10000 + m * 100 + d >= 15821015;
  if (m <= 2) { y--; m += 12; }
  const a = Math.floor(y / 100), b = greg ? 2 - a + Math.floor(a / 4) : 0;
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5 - 2451545;
}
function fromDays(t) {
  const jd = t + 2451545.5, z = Math.floor(jd); let a = z;
  if (z >= 2299161) { const al = Math.floor((z - 1867216.25) / 36524.25); a = z + 1 + al - Math.floor(al / 4); }
  const b = a + 1524, c = Math.floor((b - 122.1) / 365.25), d = Math.floor(365.25 * c), e = Math.floor((b - d) / 30.6001);
  const m = e < 14 ? e - 1 : e - 13;
  return { y: m > 2 ? c - 4716 : c - 4715, m, d: b - d - Math.floor(30.6001 * e), f: jd - z };
}
const MIN_UT = toDays(-2999, 1, 1), MAX_UT = toDays(3001, 1, 1);   // 3000 BC to AD 3000
const TZ_FROM = toDays(1900, 1, 1), fmts = {};
const usesClock = (ut, p) => !!p.tz && ut >= TZ_FROM;
function offset(ut, p) {                       // local minus UT, in days
  if (!usesClock(ut, p)) return p.lon / 360;   // local solar time
  const f = fmts[p.tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: p.tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const ms = Math.round((ut + 10957.5) * 864e5 / 1000) * 1000, o = {};
  for (const q of f.formatToParts(new Date(ms))) o[q.type] = +q.value;
  return (Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - ms) / 864e5;
}
const toLocal = (ut, p) => fromDays(ut + offset(ut, p));
function fromLocal(y, m, d, hours, p) {
  const l = toDays(y, m, d) + hours / 24; let u = l - offset(l, p);
  return l - offset(u, p);
}
const nowUT = () => Date.now() / 864e5 - 10957.5;
const hm = (ut, p) => { const l = toLocal(ut + 1 / 2880, p), t = Math.floor(l.f * 1440 + 1e-6); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const yearText = y => y > 0 ? (y < 1000 ? 'AD ' + y : String(y)) : (1 - y) + ' BC';
const dateText = (ut, p) => { const l = toLocal(ut + 1 / 2880, p); return l.d + ' ' + MONTHS[l.m - 1] + ' ' + yearText(l.y); };
const noonBefore = (ut, p) => { const l = ut + offset(ut, p), n = Math.floor(l); return n - offset(n - offset(n, p), p); };

/* ---------- catalogue ---------- */
const Cat = { stars: [], byHip: new Map(), cons: [], mw: [], land: [] };
const csv = t => t.trim().split('\n').slice(1).map(l => l.split(','));
function loadCatalogue(stars, mw, cons, land, borders = [], messier = '', details = '') {
  if (messier) loadMessier(messier);
  Cat.borders = borders.map(l => { const o = []; for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], da = (b[0] - a[0] + 540) % 360 - 180, n = Math.ceil(Math.max(Math.abs(da) * Math.cos(a[1] * D2R), Math.abs(b[1] - a[1])) / 2) || 1; for (let j = i > 1 ? 1 : 0; j <= n; j++) o.push(eqVec(a[0] + da * j / n, a[1] + (b[1] - a[1]) * j / n)); } return o; });
  Cat.stars = csv(stars).map(r => {
    const ra = +r[1], de = +r[2], a = ra * D2R, d = de * D2R, k = D2R / 3.6e6, pa = r[3] * k, pd = r[4] * k;
    return { k: 'star', hip: +r[0], v: eqVec(ra, de), mag: +r[5], bv: +r[6], plx: +r[7], perr: +r[8], name: r[9], des: r[10], con: '',
      pm: [-Math.sin(a) * pa - Math.sin(d) * Math.cos(a) * pd, Math.cos(a) * pa - Math.sin(d) * Math.sin(a) * pd, Math.cos(d) * pd] };
  });
  Cat.stars.forEach((s, i) => { s.i = i; Cat.byHip.set(s.hip, i); });
  for (const r of csv(details || 'x')) {
    const s = Cat.stars[Cat.byHip.get(+r[0])]; if (!s) continue; s.sp = r[1]; s.con = r[15] || '';
    if (r[2]) s.var = { id: r[2], type: r[3], max: +r[4], min: +r[5], period: +r[7] || 0 };
    if (r[8]) s.dbl = { wds: r[8], comp: r[9], sep: +r[10], pa: +r[11], mag: +r[12], year: +r[13], link: r[14] };
  }
  Cat.cons = cons.map(c => ({ ...c, k: 'con', lines: c.lines.map(l => l.map(p => Array.isArray(p) ? eqVec(p[0], p[1]) : Cat.byHip.get(p))) }));
  Cat.mw = csv(mw).map(r => ({ v: eqVec(+r[0], +r[1]), n: +r[2] }));
  Cat.land = land;
}
const DSO = [
  ['Pleiades', 'Star cluster', 56.75, 24.12, 1.2, 1.8, 444, 'Seven Sisters. Most people count six stars by eye. Binoculars show dozens, all born together about 100 million years ago.'],
  ['Andromeda Galaxy', 'Galaxy', 10.68, 41.27, 3.4, 3, 2.5e6, 'The farthest thing most people can see without a telescope. Its light set out about 2.5 million years ago, before our own species existed.'],
  ['Orion Nebula', 'Nebula', 83.82, -5.39, 4, 1, 1340, 'The fuzzy middle star of Orion’s sword is a cloud of gas where new stars are forming now.'],
  ['Beehive Cluster', 'Star cluster', 130.1, 19.67, 3.1, 1.5, 580, 'A misty patch in the middle of Cancer that breaks into a swarm of stars in binoculars.'],
  ['Hercules Cluster', 'Globular cluster', 250.42, 36.46, 5.8, .4, 23000, 'A ball of several hundred thousand old stars. It needs a dark sky or binoculars.'],
  ['Lagoon Nebula', 'Nebula', 270.92, -24.38, 5, 1.2, 4100, 'A glowing cloud above the spout of the Sagittarius teapot.'],
  ['Ptolemy Cluster', 'Star cluster', 268.46, -34.79, 3.3, 1.3, 980, 'Near the sting of Scorpius. The astronomer Ptolemy wrote it down about AD 130.'],
  ['Omega Centauri', 'Globular cluster', 201.7, -47.48, 3.9, .7, 17000, 'The largest globular cluster around our galaxy, with millions of stars.'],
  ['Large Magellanic Cloud', 'Galaxy', 80.89, -69.76, .4, 7, 160000, 'It looks like a torn-off piece of the Milky Way. It is a separate small galaxy that travels with ours.'],
  ['Small Magellanic Cloud', 'Galaxy', 13.19, -72.83, 2.3, 4, 200000, 'The fainter of the two small galaxies that southern observers can see by eye.'],
  ['Carina Nebula', 'Nebula', 161.26, -59.87, 1, 2, 8500, 'Larger and brighter than the Orion Nebula, but only well placed for the tropics and the south.'],
  ['Double Cluster', 'Star cluster', 34.9, 57.13, 3.7, 1, 7500, 'Two star clusters side by side, between Perseus and Cassiopeia.'],
].map((d, i) => ({ need: [2.5, 5, 4.7, 4.8, 6, 5.6, 4.3, 4.5, 4.8, 5.2, 4.5, 5][i], k: 'dso', i, name: d[0], type: d[1], v: eqVec(d[2], d[3]), mag: d[4], size: d[5], ly: d[6], text: d[7] }));
const MTYPE = { gc: 'Globular cluster', oc: 'Star cluster', s: 'Spiral galaxy', e: 'Elliptical or lenticular galaxy', i: 'Irregular galaxy', sfr: 'Nebula', pn: 'Planetary nebula', snr: 'Supernova remnant', rn: 'Reflection nebula' };
function loadMessier(text) {                   // fills in the ten or so objects above, then adds the rest of the 110
  for (const [m, desig, name, type, ra, de, mag, a, b] of csv(text)) {
    const old = DSO.find(d => d.name === name), n = +m, extra = { m: n, desig, major: +a, minor: +b, short: old ? name : 'M' + m };
    if (old) { Object.assign(old, extra, { name: `${name} (M${m})` }); continue; }
    const t = { 24: 'Star cloud', 40: 'Double star', 73: 'Group of four stars' }[n] || MTYPE[type];
    DSO.push({ k: 'dso', i: DSO.length, name: name ? `${name} (M${m})` : 'M' + m, type: t, v: eqVec(+ra, +de), mag: +mag, size: (+a || 1) / 60, need: +mag + (type === 'oc' ? .5 : 1), ...extra });
  }
}
const symbol = o => /galaxy/i.test(o.type) ? 'g' : /nebula|remnant/i.test(o.type) ? 'n' : 'c';
const JMOONS = [['Io', 'io', 5, 1821.6], ['Europa', 'europa', 5.3, 1560.8], ['Ganymede', 'ganymede', 4.6, 2631.2], ['Callisto', 'callisto', 5.7, 2410.3]].map(q => ({ k: 'jmoon', name: q[0], id: q[1], mag0: q[2], km: q[3] }));
const JM_FROM = toDays(1600, 1, 1), JM_TO = toDays(2200, 1, 1);   // the orbits of Jupiter's moons are only trusted between these years
const RKM = { Sun: 695700, Moon: 1737.4, Mercury: 2439.7, Venus: 6051.8, Mars: 3396.2, Jupiter: 71492, Saturn: 60268, Uranus: 25559, Neptune: 24764 }, AUKM = 149597870.7;
function jupiterMoons(s) {
  s.moons = {}; if (s.ut < JM_FROM || s.ut > JM_TO) return;
  const J = s.bodies.Jupiter, c = J.eq.map(q => q * J.dist), jm = Astronomy.JupiterMoons(s.time.AddDays(-J.dist / 173.1446)), h = Astronomy.HelioVector('Jupiter', s.time), hv = unit([h.x, h.y, h.z]), sd = Math.hypot(h.x, h.y, h.z), rj = RKM.Jupiter / AUKM;
  for (const o of JMOONS) {
    const q = jm[o.id], r = [q.x, q.y, q.z], p = c.map((x, i) => x + r[i]), dist = Math.hypot(...p), eq = unit(p), near = sep(eq, J.eq) * D2R * J.dist < rj, back = dot(r, J.eq) > 0, along = dot(r, hv), off = Math.hypot(...r.map((x, i) => x - along * hv[i]));
    const raw = rot(s.R, eq);
    s.moons[o.name] = { eq, raw, v: s.air ? refract(raw) : raw, dist, mag: o.mag0 + 5 * Math.log10(dist * sd / (4.2 * 5.2)), state: near && back ? 'behind' : along > 0 && off < rj ? 'shadow' : near ? 'front' : '', radii: Math.hypot(...r) / rj };
  }
}
const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].map(n => ({ k: 'body', name: n }));
const PCOL = { Mercury: '#d9cfc4', Venus: '#fffbe8', Mars: '#ff9466', Jupiter: '#ffe9c4', Saturn: '#f2d89a', Uranus: '#a9e3e6', Neptune: '#8fb2ff' };

/* ---------- meteor showers ---------- */
const SHOWER_FROM = toDays(1900, 1, 1), SHOWER_TO = toDays(2100, 12, 31);   // streams shift over centuries
function sunLon(ut) {                           // Sun's ecliptic longitude, J2000, as shower tables use
  const g = Astronomy.GeoVector('Sun', Astronomy.MakeTime(ut), true), e = 23.4392911 * D2R;
  return (Math.atan2(g.y * Math.cos(e) + g.z * Math.sin(e), g.x) * R2D + 360) % 360;
}
function peakNear(o, ut) { let t = ut; for (let i = 0; i < 6; i++) t += ((o.lon - sunLon(t) + 540) % 360 - 180) * 1.0146; return t; }
function activeShowers(ut) {
  if (ut < SHOWER_FROM || ut > SHOWER_TO) return [];
  const L = sunLon(ut); return SHOWERS.filter(o => { const d = ((L - o.lon + 540) % 360 - 180) * 1.0146; return d >= -o.pre && d <= o.post; });
}
function companionVec(q, yrs) {                 // where a double star's companion sits, from separation and position angle
  const v = starEq(q, yrs), a = Math.atan2(v[1], v[0]), d = Math.asin(v[2]), r = q.dbl.sep / 3600 * D2R, E = [-Math.sin(a), Math.cos(a), 0], N = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)], p = q.dbl.pa * D2R;
  return unit(v.map((x, i) => x + r * (Math.cos(p) * N[i] + Math.sin(p) * E[i])));
}

/* ---------- scene: everything's direction for one place and moment ---------- */
function rot(R, v) { return [R[0][0] * v[0] + R[1][0] * v[1] + R[2][0] * v[2], R[0][1] * v[0] + R[1][1] * v[1] + R[2][1] * v[2], R[0][2] * v[0] + R[1][2] * v[1] + R[2][2] * v[2]]; }
function refract(v) {                          // air lifts things near the horizon by up to half a degree
  if (v[2] < -.02 || v[2] > .35) return v;
  const a = altOf(v), n = (a + 1.02 / Math.tan((a + 10.3 / (a + 5.11)) * D2R) / 60) * D2R, h = Math.hypot(v[0], v[1]) || 1, c = Math.cos(n) / h;
  return [v[0] * c, v[1] * c, Math.sin(n)];
}
const starEq = (s, yrs) => unit([s.v[0] + s.pm[0] * yrs, s.v[1] + s.pm[1] * yrs, s.v[2] + s.pm[2] * yrs]);
function bodyEq(name, time, obs) { const e = Astronomy.Equator(name, time, obs, false, true); return { v: unit([e.vec.x, e.vec.y, e.vec.z]), dist: e.dist }; }
function makeScene(place, ut, air = true) {
  const time = Astronomy.MakeTime(ut), obs = new Astronomy.Observer(place.lat, place.lon, 0);
  const R = Astronomy.Rotation_EQJ_HOR(time, obs).rot, yrs = ut / 365.25, fix = air ? refract : v => v;
  const e0 = Astronomy.HelioState('Earth', time), ab = [e0.vx, e0.vy, e0.vz].map(q => q / 173.1446), abr = v => unit([v[0] + ab[0], v[1] + ab[1], v[2] + ab[2]]);   // aberration: Earth's own motion shifts stars by up to 20 arcseconds
  const s = { place, ut, time, obs, R, yrs, stars: Cat.stars.map(q => fix(rot(R, abr(starEq(q, yrs))))), bodies: {} };
  s.map = v => fix(rot(R, abr(v)));
  for (const b of BODIES) {
    const e = bodyEq(b.name, time, obs), o = s.bodies[b.name] = { eq: e.v, v: fix(rot(R, e.v)), raw: rot(R, e.v), dist: e.dist, mag: -26.7, lit: 1 };
    if (b.name !== 'Sun') { const i = Astronomy.Illumination(b.name, time); o.mag = i.mag; o.lit = i.phase_fraction; o.phase = i.phase_angle; o.ring = i.ring_tilt; }
  }
  s.sunAlt = altOf(s.bodies.Sun.raw);
  const d = sep(s.bodies.Sun.eq, s.bodies.Moon.eq);
  s.rs = 0.2666 / s.bodies.Sun.dist; s.rm = Math.asin(1737.4 / (s.bodies.Moon.dist * 149597870.7)) * R2D;
  s.covered = clamp((s.rs + s.rm - d) / (2 * s.rs), 0, 1); s.total = d < s.rm - s.rs;
  s.air = air; s.showers = activeShowers(ut); lunarShadow(s); moonGlow(s); jupiterMoons(s);
  s.glow = s.total ? -9 : s.sunAlt;            // how bright the sky is, as a Sun altitude
  return s;
}
function where(o, s) {                         // horizontal direction of any object
  if (o.k === 'star') return s.stars[o.i];
  if (o.k === 'body') return s.bodies[o.name].v;
  if (o.k === 'jmoon') return (s.moons[o.name] || s.bodies.Jupiter).v;
  if (o.k === 'dso' || o.k === 'shower') return s.map(o.v);
  if (o.k === 'dir') return horVec(o.az, o.alt);
  const m = [0, 0, 0]; for (const l of o.lines) for (const p of l) { const v = typeof p === 'number' ? s.stars[p] : s.map(p); m[0] += v[0]; m[1] += v[1]; m[2] += v[2]; }
  return unit(m);
}
function eqOf(o, s) {                          // J2000 direction, moved to the date
  if (o.k === 'star') return starEq(Cat.stars[o.i], s.yrs);
  if (o.k === 'body') return s.bodies[o.name].eq;
  if (o.k === 'jmoon') return (s.moons[o.name] || s.bodies.Jupiter).eq;
  if (o.k === 'dso' || o.k === 'shower') return o.v;
  const v = where(o, s), R = s.R; return [0, 1, 2].map(i => R[i][0] * v[0] + R[i][1] * v[1] + R[i][2] * v[2]);
}
// Earth's shadow at the Moon's distance. sep, ru, rp, sm are degrees seen from Earth's centre.
function lunarShadow(s) {
  const m = Astronomy.GeoVector('Moon', s.time, true), h = Astronomy.GeoVector('Sun', s.time, true), md = Math.hypot(m.x, m.y, m.z), sd = Math.hypot(h.x, h.y, h.z), mu = [m.x / md, m.y / md, m.z / md], au = [-h.x / sd, -h.y / sd, -h.z / sd];
  const AU = 149597870.7, pm = Math.asin(6378.14 / (md * AU)) * R2D, ps = Math.asin(6378.14 / (sd * AU)) * R2D, ss = Math.asin(695700 / (sd * AU)) * R2D, sm = Math.asin(1737.4 / (md * AU)) * R2D;
  const ru = 1.01 * pm + ps - ss, rp = 1.01 * pm + ps + ss, d = sep(mu, au);   // 1.01: Earth's air widens the shadow slightly
  s.shadow = { d, ru, rp, sm, dir: [0, 1, 2].map(i => au[i] - mu[i] * dot(au, mu)), umag: (ru + sm - d) / (2 * sm), pmag: (rp + sm - d) / (2 * sm) };
}
/* ---------- how dark the sky really is: moonlight, twilight, town light and the air ---------- */
const K = .25;                                   // extinction, magnitudes per airmass, for ordinary clear air
const airmass = a => 1 / (Math.sin(Math.max(a, 0) * D2R) + .50572 * Math.pow(Math.max(a, 0) + 6.07995, -1.6364));   // Kasten & Young 1989
const SITE = { 6.3: 21.7, 4.8: 19.05, 3.3: 17.2 }; // sky brightness for each darkness choice, mag per square arcsecond
const toNL = m => 34.08 * Math.exp(20.7233 - .92104 * m), nelm = b => 7.93 - 5 * Math.log10(Math.pow(10, 4.316 - (20.7233 - Math.log(b / 34.08)) / .92104 / 5) + 1);
function moonGlow(s) {                         // Krisciunas & Schaefer 1991
  const m = s.bodies.Moon, a = altOf(m.v); let I = 0;
  if (a > 0) { I = Math.pow(10, -.4 * (3.84 + .026 * m.phase + 4e-9 * Math.pow(m.phase, 4))); I *= Math.max(1e-4, 1 - clamp(s.shadow.umag, 0, 1)); I *= Math.pow(10, -.4 * K / Math.sqrt(1 - .96 * (1 - m.v[2] * m.v[2]))); }
  s.moonI = I;
}
function limitAt(s, v, dark, real) {           // faintest star visible in direction v, before the air dims it
  const tw = limitMag(s, dark); if (!real || !s.moonI) return tw;
  const c = clamp(dot(v, s.bodies.Moon.v), -1, 1), rho = Math.acos(c) * R2D, f = 229086.8 * (1.06 + c * c) + Math.pow(10, 6.15 - rho / 40), z = Math.max(v[2], 0);
  return Math.min(tw, nelm(toNL(SITE[dark] || 21.7) + f * s.moonI * (1 - Math.pow(10, -.4 * K / Math.sqrt(1 - .96 * (1 - z * z))))));
}
const dimming = (v, real) => real && v[2] > -.02 ? K * (airmass(altOf(v)) - 1) : 0;
const seen = (s, v, mag, dark, real) => mag + dimming(v, real) < limitAt(s, v, dark, real);

// Zooming in works like picking up binoculars (from a 25° field) and then a small telescope: magnitudes gained
function gainOf(fov, s) { const t = [[.5, 8], [2, 7], [8, 4], [25, 0]], n = clamp((-s.glow - 4) / 8, 0, 1); if (fov >= 25) return 0; if (fov <= .5) return 8 * n; let i = 1; while (t[i][0] < fov) i++; return n * lerp(t[i - 1][1], t[i][1], Math.log(fov / t[i - 1][0]) / Math.log(t[i][0] / t[i - 1][0])); }

/* ---------- coordinates ---------- */
const raDec = v => ({ ra: (Math.atan2(v[1], v[0]) * R2D + 360) % 360, de: Math.asin(clamp(v[2], -1, 1)) * R2D });
const ofDate = (v, time) => rot(Astronomy.Rotation_EQJ_EQD(time).rot, v);
const lstOf = s => ((Astronomy.SiderealTime(s.time) + s.place.lon / 15) % 24 + 24) % 24;
const posAngle = (a, b) => { const p = raDec(a), q = raDec(b), d = (q.ra - p.ra) * D2R, x = Math.sin(d), y = Math.cos(p.de * D2R) * Math.tan(q.de * D2R) - Math.sin(p.de * D2R) * Math.cos(d); return (Math.atan2(x, y) * R2D + 360) % 360; };
function toEQJ(s, v) { const R = s.R; return [0, 1, 2].map(i => R[i][0] * v[0] + R[i][1] * v[1] + R[i][2] * v[2]); }
// Dark plains of the Moon: longitude, latitude, radius (degrees on the lunar surface)
const MARIA = [[-16, 33, 18], [17, 28, 11], [31, 8.5, 13], [59, 17, 8], [51, -8, 12], [35, -15, 6], [-17, -21, 11], [-39, -24, 7], [-55, 20, 17], [-42, 2, 15], [-23, 7, 8], [-20, 56, 6], [5, 56, 6]];

function limitMag(s, dark) {                   // faintest star visible through twilight and town light
  const t = [[-18, 6.5], [-12, 5], [-6, 2], [-2, -1], [3, -3.6], [90, -4]], a = s.glow; let m = 6.5;
  for (let i = 1; i < t.length; i++) if (a >= t[i - 1][0] && a <= t[i][0]) m = lerp(t[i - 1][1], t[i][1], (a - t[i - 1][0]) / (t[i][0] - t[i - 1][0]));
  return Math.min(m, dark);
}
function poleStar(s, south) {                  // closest star of magnitude 4 or brighter to the pole
  const p = horVec(south ? 180 : 0, south ? -s.place.lat : s.place.lat), up = [p[0], p[1], p[2]]; let best = null, bd = 99;
  for (const q of Cat.stars) { if (q.mag > 4) break; const d = sep(rot(s.R, starEq(q, s.yrs)), up); if (d < bd) { bd = d; best = q; } }
  return { star: best, sep: bd };
}

function moonFace(s) {                         // sub-Earth point on the Moon, and which way its north pole points
  const l = Astronomy.Libration(s.time), n = Astronomy.RotationAxis('Moon', s.time).north, v = rot(s.R, [n.x, n.y, n.z]), m = s.bodies.Moon.v, d = dot(v, m);
  return { lon: l.elon, lat: l.elat, north: unit([0, 1, 2].map(i => v[i] - m[i] * d)) };
}

/* ---------- drawing ---------- */
const SKY = [[-18, [4, 13, 24], [13, 37, 48]], [-12, [6, 22, 40], [32, 62, 78]], [-6, [16, 46, 78], [128, 110, 112]], [-1, [42, 92, 138], [236, 158, 118]], [6, [58, 128, 186], [186, 216, 226]], [90, [48, 122, 188], [176, 214, 230]]];
function skyColours(a) {
  a = clamp(a, -18, 90); let i = 1; while (SKY[i][0] < a) i++;
  const p = SKY[i - 1], q = SKY[i], t = (a - p[0]) / (q[0] - p[0]), mix = k => p[k].map((c, j) => Math.round(lerp(c, q[k][j], t)));
  return [mix(1), mix(2)];
}
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const BV = [[-.4, [155, 185, 255]], [0, [200, 216, 255]], [.4, [248, 247, 255]], [.8, [255, 236, 205]], [1.4, [255, 200, 145]], [2, [255, 165, 105]]];
function bvColour(b) { b = clamp(b, -.4, 2); let i = 1; while (BV[i][0] < b) i++; const t = (b - BV[i - 1][0]) / (BV[i][0] - BV[i - 1][0]); return BV[i - 1][1].map((c, j) => Math.round(lerp(c, BV[i][1][j], t))); }
const sprites = new Map();
function sprite(c, soft) {
  const k = c + (soft ? 's' : ''); if (sprites.has(k)) return sprites.get(k);
  const n = document.createElement('canvas'); n.width = n.height = 64; const x = n.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (soft) { g.addColorStop(0, rgb(c, 1)); g.addColorStop(.5, rgb(c, .42)); g.addColorStop(1, rgb(c, 0)); }
  else { g.addColorStop(0, '#fff'); g.addColorStop(.17, '#fff'); g.addColorStop(.27, rgb(c, .75)); g.addColorStop(.5, rgb(c, .16)); g.addColorStop(1, rgb(c, 0)); }
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); sprites.set(k, n); return n;
}
const hill = az => { const a = az * D2R; return 1 + .55 * Math.sin(3 * a + 1) + .4 * Math.sin(7 * a + 2) + .22 * Math.sin(17 * a) + .12 * Math.sin(41 * a + 1); };
const near = az => { const a = az * D2R; return -.6 + .3 * Math.sin(5 * a + 4) + .2 * Math.sin(23 * a) + .22 * Math.abs(Math.sin(97 * a)) + .16 * Math.abs(Math.sin(151 * a + 1)); };

// view: {az, alt, fov}. opt: cx, cy, scale, dome, lines, names, mw, ground, grid, ecliptic, dark, focus
function drawSky(g, w, h, s, view, opt) {
  const c = horVec(view.az, view.alt), a = view.az * D2R, sa = Math.sin(view.alt * D2R);
  const r = [-Math.sin(a), -Math.cos(a), 0], u = [-sa * Math.cos(a), sa * Math.sin(a), Math.cos(view.alt * D2R)];
  const { cx, cy, scale: S } = opt, hits = [], boxes = [...(opt.avoid || [])], used = new Set();
  const P = v => { const d = dot(v, c); if (d < -.9999) return null; const k = 2 * S / (1 + d); return [cx + k * dot(v, r), cy - k * dot(v, u), d]; };
  const on = (p, m = 20) => p && p[2] > -.75 && p[0] > -m && p[0] < w + m && p[1] > -m && p[1] < h + m;
  const real = opt.real !== false, pxDeg = S * D2R, zoom = Math.pow(clamp(70 / view.fov, .7, 12), .32), gain = opt.dome ? 0 : gainOf(view.fov, s), lim = limitMag(s, opt.dark) + gain, LA = v => real ? limitAt(s, v, opt.dark, true) + gain : lim, below = !opt.ground && !opt.dome;
  const vis = v => below || v[2] > -.012, col = skyColours(s.glow), night = clamp((-s.glow - 4) / 10, 0, 1);
  const font = (n, wt = 400) => g.font = `${wt} ${n}px Jost, Futura, "Century Gothic", sans-serif`;

  // air
  g.globalCompositeOperation = 'source-over';
  let f;
  if (opt.dome) { f = g.createRadialGradient(cx, cy, 0, cx, cy, 2 * S); f.addColorStop(0, rgb(col[0])); f.addColorStop(.6, rgb(col[0])); f.addColorStop(1, rgb(col[1])); }
  else { const hy = P(horVec(view.az, 0)), ty = cy - 2 * S * Math.tan((62 - view.alt) * D2R / 2), y0 = hy ? hy[1] : h; f = g.createLinearGradient(0, clamp(y0, -1e6, 1e6), 0, clamp(Math.min(ty, y0 - 1), -1e6, 1e6)); f.addColorStop(0, rgb(col[1])); f.addColorStop(.28, rgb(col[0].map((q, i) => lerp(q, col[1][i], .38)))); f.addColorStop(1, rgb(col[0])); }
  g.fillStyle = f; g.fillRect(0, 0, w, h);
  const sun = s.bodies.Sun, sp = P(sun.v);
  if (sp && sp[2] > -.5 && s.sunAlt > -16 && !s.total) {   // glow around the Sun, or above it in twilight
    const q = P(horVec(azOf(sun.v), Math.max(altOf(sun.v), 0))), R = 55 * pxDeg, tw = clamp(1 - Math.abs(s.glow + 3) / 13, 0, 1);
    if (q) { f = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], R); f.addColorStop(0, `rgba(255,170,120,${.62 * tw + .1})`); f.addColorStop(.4, `rgba(240,130,110,${.24 * tw})`); f.addColorStop(1, 'rgba(240,130,110,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h); }
  }
  // Milky Way
  if (opt.mw && lim > 4.4) {
    g.globalCompositeOperation = 'lighter'; const im = sprite([150, 176, 196], true), al = clamp((lim - 4.4) / 2, 0, 1);
    for (const m of Cat.mw) { const v = rot(s.R, m.v); if (!vis(v)) continue; const p = P(v); if (!on(p, 90)) continue; const R = 5.4 * pxDeg * 2 / (1 + p[2]) * .5 * 2; const la = real ? clamp((limitAt(s, v, opt.dark, true) - dimming(v, true) * .6 - 5) / 1.2, 0, 1) : al; if (!la) continue; g.globalAlpha = la * [0, .035, .06, .085, .11, .14][m.n]; g.drawImage(im, p[0] - R / 2 * 1.3, p[1] - R / 2 * 1.3, R * 1.3, R * 1.3); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  const trace = (fn, a, b, st) => { g.beginPath(); let pen = false; for (let t = a; t <= b; t += st) { const p = P(fn(t)); if (!p || p[2] < -.8) { pen = false; continue; } pen ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); pen = true; } g.stroke(); };
  const text = (t, x, y, colr, force) => {      // skips a label that would cover another
    const q = g.measureText(t).width, n = 9, b = [x - (g.textAlign === 'center' ? q / 2 : 0) - 3, y - n, q + 6, 2 * n];
    if (b[0] + b[2] < 0 || b[0] > w || !force && boxes.some(o => b[0] < o[0] + o[2] && b[0] + b[2] > o[0] && b[1] < o[1] + o[3] && b[1] + b[3] > o[1])) return false;
    boxes.push(b); g.fillStyle = colr; g.fillText(t, x, y); return true;
  };
  if (opt.grid) {
    g.lineWidth = 1; g.strokeStyle = 'rgba(160,205,210,.24)';
    for (const e of [30, 60]) trace(t => horVec(t, e), 0, 360, 3);
    for (let z = 0; z < 360; z += 45) trace(t => horVec(z, t), 0, 90, 3);
  }
  if (opt.ecliptic) { g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,205,130,.5)'; g.setLineDash([5, 6]); const E = Astronomy.Rotation_ECT_EQJ(s.time).rot; trace(t => s.map(rot(E, [Math.cos(t * D2R), Math.sin(t * D2R), 0])), 0, 360, 3); g.setLineDash([]); }

  if (opt.eqgrid) {                              // right ascension and declination of date
    const back = Astronomy.Rotation_EQD_HOR(s.time, s.obs).rot, e = (ra, de) => rot(back, eqVec(ra, de)); g.lineWidth = 1; g.strokeStyle = 'rgba(150,190,255,.3)'; font(13); g.textBaseline = 'middle';
    for (const d of [-60, -30, 0, 30, 60]) { g.lineWidth = d ? 1 : 1.8; trace(t => e(t, d), 0, 360, 3); } g.lineWidth = 1;
    for (let a = 0; a < 360; a += 30) trace(t => e(a, t), -85, 85, 5);
    if (!opt.dome) for (let a = 0; a < 360; a += 30) for (const d of [-60, -30, 0, 30, 60]) { const v = e(a, d), p = P(v); if (vis(v) && on(p, 0)) { g.fillStyle = 'rgba(170,205,255,.85)'; g.textAlign = 'left'; g.fillText(`${a / 15}h ${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}°`, p[0] + 4, p[1] - 9); } }
  }
  if (opt.borders) { g.lineWidth = 1; g.strokeStyle = 'rgba(225,175,190,.38)'; g.setLineDash([2, 4]); for (const l of Cat.borders) trace(i => s.map(l[i]), 0, l.length - 1, 1); g.setLineDash([]); }

  // constellation figures
  const fc = opt.focus && opt.focus.k === 'con' ? opt.focus.id : null, showLines = opt.lines ? clamp((lim - 1) / 2, 0, 1) : 0;
  for (const q of Cat.cons) {
    const hot = q.id === fc; if (!hot && !showLines) continue;
    g.strokeStyle = hot ? 'rgba(255,158,128,.95)' : `rgba(130,190,200,${.36 * showLines})`; g.lineWidth = hot ? 2 : 1; g.beginPath();
    for (const l of q.lines) for (let i = 1; i < l.length; i++) {
      const A = typeof l[i - 1] === 'number' ? s.stars[l[i - 1]] : s.map(l[i - 1]), B = typeof l[i] === 'number' ? s.stars[l[i]] : s.map(l[i]);
      if (!vis(A) && !vis(B)) continue; const p = P(A), n = P(B); if (!on(p, 300) || !on(n, 300)) continue;
      const L = Math.hypot(n[0] - p[0], n[1] - p[1]), t = Math.min(.3, 4 / (L || 1));
      g.moveTo(lerp(p[0], n[0], t), lerp(p[1], n[1], t)); g.lineTo(lerp(n[0], p[0], t), lerp(n[1], p[1], t));
    }
    g.stroke();
  }
  // stars
  const small = opt.dome ? .62 * clamp(S / 110, .55, 1) : view.fov < 1.5 ? .4 : 1, named = [], nameLim = view.fov > 75 ? 1.7 : view.fov > 40 ? 2.8 : 4.5;
  for (const q of Cat.stars) {
    if (q.mag > lim) break; const v = s.stars[q.i]; if (!vis(v)) continue; const p = P(v); if (!on(p)) continue;
    const m = q.mag + dimming(v, real), lm = LA(v); if (m > lm) continue;
    const R = (.55 + .46 * Math.pow(Math.max(0, 5.2 - m), 1.12)) * zoom * small, al = clamp((lm - m) / 1.2 + .25, 0, 1) * clamp(1.25 - m * .12, .4, 1) * (v[2] < 0 ? .35 : 1);
    const cl = bvColour(Math.round(q.bv * 5) / 5); g.globalAlpha = al;
    if (R > 1.5) g.drawImage(sprite(cl), p[0] - R * 3.4, p[1] - R * 3.4, R * 6.8, R * 6.8);
    else { g.fillStyle = rgb(cl); g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fill(); }
    if (opt.marks && !opt.dome) {                // atlas symbols: ring for a variable, bar for a double
      const v1 = q.var && q.var.min - q.var.max >= .3, d1 = q.dbl && q.dbl.sep >= 2 && q.dbl.mag < 9; g.strokeStyle = 'rgba(190,215,160,.9)'; g.lineWidth = 1.2; g.beginPath(); if (v1) g.arc(p[0], p[1], R + 4.5, 0, 7); if (d1) { g.moveTo(p[0] - R - 9, p[1]); g.lineTo(p[0] - R - 2, p[1]); g.moveTo(p[0] + R + 2, p[1]); g.lineTo(p[0] + R + 9, p[1]); } g.stroke();
    }
    if (q.dbl && view.fov < 3 && !opt.dome && Math.abs(s.yrs) < 150 && q.dbl.sep / 3600 * pxDeg > 4 && q.dbl.mag < lim) {
      const c2 = companionVec(q, 0); q.twin ??= Cat.stars.some(z => z !== q && dot(z.v, c2) > Math.cos(4 / 3600 * D2R));
      if (!q.twin) { const p2 = P(s.map(companionVec(q, s.yrs))), r2 = Math.max(.9, (.55 + .46 * Math.pow(Math.max(0, 5.2 - q.dbl.mag), 1.12)) * zoom * small); g.globalAlpha = 1; g.drawImage(sprite([225, 230, 245]), p2[0] - r2 * 3.4, p2[1] - r2 * 3.4, r2 * 6.8, r2 * 6.8); if (q === opt.focus) named.push([{ name: 'Companion' }, p2, r2]); }
    }
    hits.push([p[0], p[1], q.mag, q]); if (q.name && q.mag < nameLim) named.push([q, p, R]);
  }
  g.globalAlpha = 1;
  // clusters, nebulae, galaxies
  for (const o of DSO) {
    const v = s.map(o.v); if (!vis(v)) continue; const hot = opt.focus === o, clear = LA(v) - dimming(v, real) >= o.need, mark = opt.messier && o.m && !opt.dome; if (!hot && !clear && !mark) continue; const p = P(v); if (!on(p, 80)) continue;
    const R = Math.max(5, o.size * pxDeg / 1.4) * small; g.globalAlpha = clear || hot ? (o.m === 45 ? .25 : .5) : 0; g.drawImage(sprite([170, 205, 215], true), p[0] - R, p[1] - R, 2 * R, 2 * R); g.globalAlpha = 1; hits.push([p[0], p[1], o.mag + 1, o]);
    if (mark) {                                  // chart symbols: ellipse for a galaxy, square for a nebula, circle for a cluster
      const q = Math.max(6, Math.min(R, 200)), y = symbol(o); g.strokeStyle = 'rgba(190,215,160,.8)'; g.lineWidth = 1.3; g.beginPath(); if (y === 'n') g.rect(p[0] - q, p[1] - q, 2 * q, 2 * q); else g.ellipse(p[0], p[1], q, y === 'g' ? q * .55 : q, 0, 0, 7); g.stroke();
    }
    if (hot || mark || opt.names && !opt.dome && view.fov < (o.text ? 65 : 40)) named.push([o, p, Math.min(R, 90) * (mark ? .8 : .5), view.fov > 20 && !hot ? o.short || o.name : o.name]);
  }
  // meteor shower radiants: where the streaks seem to come from
  if (opt.showers && !opt.dome && s.glow < -4) for (const o of s.showers.concat(opt.focus && opt.focus.k === 'shower' && !s.showers.includes(opt.focus) ? [opt.focus] : [])) {
    const v = s.map(o.v); if (!vis(v)) continue; const p = P(v); if (!on(p)) continue; g.strokeStyle = 'rgba(255,205,150,.85)'; g.lineWidth = 1.6; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .3, r1 = i % 2 ? 9 : 7, r2 = i % 2 ? 22 : 15; g.moveTo(p[0] + r1 * Math.cos(a), p[1] + r1 * Math.sin(a)); g.lineTo(p[0] + r2 * Math.cos(a), p[1] + r2 * Math.sin(a)); } g.stroke();
    hits.push([p[0], p[1], 0, o]); named.push([o, p, 14, o.name + ' meteors']);
  }
  // planets, then Sun and Moon
  g.textBaseline = 'middle'; g.textAlign = 'left'; const lab = [];
  for (const n of ['Neptune', 'Uranus', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
    const b = s.bodies[n], bm = b.mag + dimming(b.v, real); if (!vis(b.v) || bm > LA(b.v) + .4 && !(opt.focus && opt.focus.name === n)) continue; const p = P(b.v); if (!on(p)) continue;
    const R = (1.6 + .5 * Math.max(0, 3 - bm)) * Math.min(zoom, 1.4) * small, hex = PCOL[n], cl = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const true_ = Math.asin(RKM[n] / (b.dist * AUKM)) * S, close_ = view.fov < 1.5 ? .45 : 1;
    if (true_ < 3) { g.drawImage(sprite(cl), p[0] - R * 3.6 * close_, p[1] - R * 3.6 * close_, R * 7.2 * close_, R * 7.2 * close_); if (close_ === 1) { g.fillStyle = hex; g.beginPath(); g.arc(p[0], p[1], R * .8, 0, 7); g.fill(); } }
    else planetDisc(n, b, p, true_, hex);
    hits.push([p[0], p[1], b.mag - 3, BODIES.find(x => x.name === n)]); lab.push([n, p, Math.max(R * close_, true_ * (n === 'Saturn' ? 2.3 : 1))]);
    if (n === 'Jupiter' && view.fov < 6 && !opt.dome) for (const o of JMOONS) {
      const m = s.moons[o.name], hot = opt.focus === o; if (!m || !vis(m.v) || (m.state === 'behind' || m.state === 'shadow' || m.mag + dimming(m.v, real) > LA(m.v)) && !hot) continue; const q = P(m.v); if (!on(q)) continue;
      if (m.state === 'behind' || m.state === 'shadow') { g.strokeStyle = 'rgba(243,236,224,.6)'; g.setLineDash([2, 3]); g.beginPath(); g.arc(q[0], q[1], 5, 0, 7); g.stroke(); g.setLineDash([]); }
      else { const r = Math.max(1.7, Math.asin(o.km / (m.dist * AUKM)) * S); g.fillStyle = m.state === 'front' ? '#6b5a48' : '#fff4de'; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fill(); }
      hits.push([q[0], q[1], m.mag - 6, o]); if (view.fov < 2.5) lab.push([o.name, q, 3]);
    }
  }
  function planetDisc(n, b, p, R, hex) {        // true size, tilt and phase, once zoomed in far enough
    const nx = Astronomy.RotationAxis(n, s.time).north, a = rot(s.R, [nx.x, nx.y, nx.z]), t = P(unit(b.v.map((q, i) => q + 1e-4 * a[i]))), an = Math.atan2(t[1] - p[1], t[0] - p[0]) + Math.PI / 2, tilt = -dot([nx.x, nx.y, nx.z], b.eq);   // positive when we see the north side
    const ring = front => { g.fillStyle = 'rgba(226,204,158,.85)'; g.beginPath(); const A = front === tilt > 0 ? 0 : Math.PI, k = Math.abs(tilt); g.ellipse(0, 0, 2.27 * R, 2.27 * R * k, 0, A, A + Math.PI); g.ellipse(0, 0, 1.53 * R, 1.53 * R * k, 0, A + Math.PI, A, true); g.fill(); };
    g.save(); g.translate(p[0], p[1]); g.rotate(an); if (n === 'Saturn') ring(false);
    const fl = { Jupiter: .935, Saturn: .902 }[n] || 1; g.fillStyle = hex; g.beginPath(); g.ellipse(0, 0, R, R * fl, 0, 0, 7); g.fill();
    if (n === 'Jupiter') { g.fillStyle = 'rgba(150,95,60,.55)'; for (const y of [-.32, .16]) { const w = Math.sqrt(1 - y * y) * .985; g.fillRect(-R * w, y * R, 2 * R * w, R * .15); } }
    if (n === 'Saturn') ring(true); g.restore();
    if (b.lit < .97) {                           // shade the night side of Mercury, Venus and Mars
      const sv = s.bodies.Sun.v, tp = P(unit(b.v.map((q, i) => q + 1e-4 * (sv[i] - q * dot(sv, b.v))))), e = 1 - 2 * b.lit; g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(tp[1] - p[1], tp[0] - p[0])); g.fillStyle = 'rgba(8,20,30,.93)'; g.beginPath(); g.arc(0, 0, R * 1.02, Math.PI / 2, -Math.PI / 2); g.ellipse(0, 0, R * Math.abs(e), R * 1.02, 0, -Math.PI / 2, Math.PI / 2, e < 0); g.fill(); g.restore();
    }
  }
  const mn = s.bodies.Moon, mp = P(mn.v), floor = opt.dome ? 5 : 9, close = sep(sun.eq, mn.eq) < 1;
  if (vis(sun.v) && on(sp, 80)) {
    const R = Math.max(floor, s.rs * pxDeg);
    if (s.total) { g.drawImage(sprite([225, 235, 245], true), sp[0] - R * 3.6, sp[1] - R * 3.6, R * 7.2, R * 7.2); }
    else { f = g.createRadialGradient(sp[0], sp[1], R * .6, sp[0], sp[1], R * 7); f.addColorStop(0, 'rgba(255,240,205,.75)'); f.addColorStop(1, 'rgba(255,225,170,0)'); g.fillStyle = f; g.beginPath(); g.arc(sp[0], sp[1], R * 7, 0, 7); g.fill(); }
    g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(sp[0], sp[1], R, 0, 7); g.fill(); hits.push([sp[0], sp[1], -30, BODIES[0]]); if (!close) lab.push(['Sun', sp, R]);
  }
  if (vis(mn.v) && on(mp, 80)) {
    const R = Math.max(floor, s.rm * pxDeg); let x = mp[0], y = mp[1];
    if (close && sp) { const k = R / (s.rm * pxDeg); x = sp[0] + (x - sp[0]) * k; y = sp[1] + (y - sp[1]) * k; g.fillStyle = s.total ? '#0b1a26' : rgb(col[0]); if (s.covered > 0) { g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); } lab.push([s.covered > 0 ? 'Moon in front of the Sun' : 'New Moon', sp, R]); }
    else {
      const tv = unit([0, 1, 2].map(i => mn.v[i] + .02 * (sun.v[i] - mn.v[i] * dot(sun.v, mn.v)))), tp = P(tv), an = tp ? Math.atan2(tp[1] - y, tp[0] - x) : 0;
      if (night > 0) { f = g.createRadialGradient(x, y, R, x, y, R * 6); f.addColorStop(0, `rgba(215,228,232,${.34 * mn.lit * night * (1 - .85 * clamp(s.shadow.umag, 0, 1))})`); f.addColorStop(1, 'rgba(215,228,232,0)'); g.fillStyle = f; g.beginPath(); g.arc(x, y, R * 6, 0, 7); g.fill(); }
      g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = night > .3 ? '#22343f' : rgb(col[0]); g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
      g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2); const e = 1 - 2 * mn.lit; g.ellipse(0, 0, R * Math.abs(e), R, 0, Math.PI / 2, -Math.PI / 2, e > 0); g.closePath(); g.fillStyle = '#f4f0e4'; g.fill();
      if (R >= 9) {                              // the Moon's real tilt and wobble for this place and moment
        g.clip(); g.rotate(-an); g.fillStyle = 'rgba(105,116,124,.42)'; const F = moonFace(s), np = P(unit([0, 1, 2].map(i => mn.v[i] + .02 * F.north[i]))), na = np ? Math.atan2(np[1] - y, np[0] - x) + Math.PI / 2 : 0; g.rotate(na); g.beginPath();
        for (const [lo, la, q] of MARIA) { const X = Math.cos(la * D2R) * Math.sin((lo - F.lon) * D2R), Y0 = Math.sin(la * D2R), Z0 = Math.cos(la * D2R) * Math.cos((lo - F.lon) * D2R), cb = Math.cos(F.lat * D2R), sb = Math.sin(F.lat * D2R), Y = Y0 * cb - Z0 * sb, Z = Y0 * sb + Z0 * cb; if (Z < .05) continue; const rr = Math.sin(q * D2R) * R, tl = Math.atan2(-Y, X); g.moveTo(X * R + rr * Z * Math.cos(tl), -Y * R + rr * Z * Math.sin(tl)); g.ellipse(X * R, -Y * R, rr * Z, rr, tl, 0, 2 * Math.PI); }
        g.fill();
      }
      g.restore();
      if (s.shadow.pmag > 0) {                   // lunar eclipse: Earth's shadow falls across the disc
        const W = s.shadow, o = P(unit(mn.v.map((q, i) => q + .02 * unit(rot(s.R, W.dir))[i]))), t = Math.atan2(o[1] - y, o[0] - x), k = R / W.sm, X = x + Math.cos(t) * W.d * k, Y = y + Math.sin(t) * W.d * k;
        g.save(); g.beginPath(); g.arc(x, y, R, 0, 7); g.clip(); f = g.createRadialGradient(X, Y, W.ru * k, X, Y, W.rp * k); f.addColorStop(0, 'rgba(20,16,20,.62)'); f.addColorStop(1, 'rgba(20,16,20,0)'); g.fillStyle = f; g.beginPath(); g.arc(X, Y, W.rp * k, 0, 7); g.arc(X, Y, W.ru * k, 0, 7, true); g.fill('evenodd');
        f = g.createRadialGradient(X, Y, 0, X, Y, W.ru * k); f.addColorStop(0, 'rgba(70,18,12,.9)'); f.addColorStop(.75, 'rgba(120,40,22,.84)'); f.addColorStop(1, 'rgba(70,45,45,.86)'); g.fillStyle = f; g.beginPath(); g.arc(X, Y, W.ru * k, 0, 7); g.fill(); g.restore();
      }
      lab.push(['Moon', mp, R]);
    }
    hits.push([mp[0], mp[1], -20, BODIES[1]]);
  }
  // ground
  if (opt.ground && !opt.dome) {
    const day = clamp((s.glow + 10) / 16, 0, 1), shape = (fn, cl) => {
      g.beginPath(); for (let z = 0; z < 360; z += 1) { const p = P(horVec(view.az + 180 + z, fn(view.az + 180 + z))) || [cx, -1e6]; z ? g.lineTo(clamp(p[0], -1e6, 1e6), clamp(p[1], -1e6, 1e6)) : g.moveTo(clamp(p[0], -1e6, 1e6), clamp(p[1], -1e6, 1e6)); }
      g.closePath(); g.rect(-2e6, -2e6, 4e6, 4e6); g.fillStyle = cl; g.fill('evenodd');
    };
    shape(hill, rgb([6, 20, 27].map((q, i) => lerp(q, [70, 98, 104][i], day)))); shape(near, rgb([3, 11, 15].map((q, i) => lerp(q, [38, 60, 58][i], day))));
  } else if (below) { g.strokeStyle = 'rgba(255,158,128,.7)'; g.lineWidth = 1.5; trace(t => horVec(t, 0), 0, 360, 2); }
  if (opt.measure) { const [A, B] = opt.measure.map(o => where(o, s)), p = P(A), q = P(B); if (p && q) { g.strokeStyle = '#ff9e80'; g.lineWidth = 1.5; const n = unit([0, 1, 2].map(i => B[i] - A[i] * dot(A, B))), L = sep(A, B); trace(t => { const r = t * L / 40 * D2R; return [0, 1, 2].map(i => A[i] * Math.cos(r) + n[i] * Math.sin(r)); }, 0, 40, 1); } }
  // labels
  if (opt.dome) {
    g.textAlign = 'center'; font(13, 500); for (const [n, p] of lab) if (n !== 'Sun' || s.sunAlt > 0) text(n, cx + (p[0] - cx) * .84, p[1] - 13, '#fff3de');
    if (opt.names) { font(13); for (const q of Cat.cons) if (['UMa', 'Ori', 'Cru', 'Sco', 'Cas', 'Leo', 'Cyg', 'Sgr', 'Peg', 'Cen', 'Tau', 'Eri', 'Gem', 'Vir', 'Boo', 'Aqr', 'Car', 'Lyr'].includes(q.id)) { const v = where(q, s); if (v[2] < .25 || lim < 3) continue; const p = P(v); text(q.name, p[0], p[1], 'rgba(170,214,220,.95)'); } }
    return hits;
  }
  const halo = () => { g.shadowColor = 'rgba(2,10,16,.9)'; g.shadowBlur = 4; }; halo();
  font(17, 600); g.textAlign = 'center';
  for (const [i, n] of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].entries()) { const p = P(horVec(i * 45, -2.2)); if (on(p) && p[1] < h) text(n, p[0], p[1], i % 2 ? 'rgba(243,236,224,.6)' : '#f3ece0', true); }
  g.textAlign = 'left'; font(15, 500);
  for (const [n, p, R] of lab) { const x = p[0] + (opt.focus && (opt.focus.name === n || n.startsWith('Moon in')) ? Math.max(R + 7, 36) : R + 7); text(n, x, p[1], '#fff3de') || text(n, x, p[1] + 20, '#fff3de') || text(n, x, p[1] - 20, '#fff3de'); }
  if (opt.names || opt.messier || opt.showers) {
    font(14); for (const [o, p, R, nick] of named) if (!used.has(o.name) && text(nick || o.name, p[0] + (o === opt.focus ? 34 : R * 1.6 + 5), p[1], 'rgba(226,232,228,.85)')) used.add(o.name);
    if (showLines && opt.names && view.fov > 12) { g.textAlign = 'center'; font(15); for (const q of Cat.cons) { const v = where(q, s); if (!vis(v)) continue; const p = P(v); if (on(p, 0)) { if (text(q.name, p[0], p[1], q.id === fc ? '#ffb59c' : `rgba(130,196,206,${.9 * showLines})`)) hits.push([p[0], p[1], 9, q]); } } }
  }
  g.shadowBlur = 0; opt.project = P; return hits;
}
