{
const $ = id => document.getElementById(id), cv = $('sky'), g = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = { get() { try { return JSON.parse(localStorage.getItem('planetarium')) || {}; } catch { return {}; } }, set(o) { try { localStorage.setItem('planetarium', JSON.stringify(o)); } catch {} } };
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const dirName = az => DIRS[Math.round(az / 45) % 8];
const placeName = p => p.name || `${Math.abs(p.lat).toFixed(1)}° ${p.lat < 0 ? 'S' : 'N'}, ${Math.abs(p.lon).toFixed(1)}° ${p.lon < 0 ? 'W' : 'E'}`;
const LAYERS = [['real', 'Moonlight and haze hide faint stars', 1], ['lines', 'Constellation figures', 1], ['names', 'Names', 1], ['mw', 'Milky Way', 1], ['ground', 'Ground (turn off to see below the horizon)', 1], ['grid', 'Altitude and azimuth grid', 0], ['ecliptic', 'Path of the Sun and planets', 0], ['showers', 'Meteor showers, when active', 1], ['marks', 'Double stars (bars) and variable stars (rings)', 0], ['messier', 'All 110 Messier objects, marked', 0], ['eqgrid', 'Right ascension and declination grid', 0], ['borders', 'Constellation boundaries', 0], ['sci', 'Universal time, Julian date and sidereal time', 0]];

const S = { place: PLACES[0], ut: nowUT(), view: { az: 180, alt: 28, fov: 95 }, on: Object.fromEntries(LAYERS.map(l => [l[0], !!l[2]])), dark: 6.3, other: 'Sydney' };
let scene, hits = [], opt = {}, dirty = true, run = false, focus = null, anim = null, tour = null, anchor = null, mode = 0, step = 0, base = 0, night = null, autoT = 0;

/* ---------- time and place ---------- */
function setTime(ut, keep) { S.ut = clamp(ut, MIN_UT, MAX_UT); scene = null; dirty = true; if (!keep && !tour) hideCard(); }
function setPlace(p) {                          // keep the clock time, so an evening stays an evening
  const l = toLocal(S.ut, S.place); S.place = p; S.ut = clamp(fromLocal(l.y, l.m, l.d, l.f * 24, p), MIN_UT, MAX_UT); scene = null; night = null; dirty = true; save(); stopTour(); }
const save = () => store.set({ place: S.place, on: S.on, dark: S.dark, other: S.other, sound: { music: S.music, voice: $('voice').checked, tune: Music.tune, vol: Music.volume, name: Voice.name } });
const sunAltAt = (ut, p) => { const t = Astronomy.MakeTime(ut), o = new Astronomy.Observer(p.lat, p.lon, 0), e = Astronomy.Equator('Sun', t, o, true, true); return Astronomy.Horizon(t, o, e.ra, e.dec).altitude; };
function getNight() {                           // noon-to-noon strip that holds the current moment
  const n0 = noonBefore(S.ut, S.place);
  if (night && Math.abs(night.start - n0) < 1e-6 && night.p === S.place) return night;
  const alts = []; for (let i = 0; i <= 144; i++) alts.push(sunAltAt(n0 + i / 144, S.place));
  const cross = (lv, dn) => { for (let i = 1; i < 145; i++) { const a = alts[i - 1], b = alts[i]; if (dn ? a > lv && b <= lv : a <= lv && b > lv) return n0 + (i - 1 + (lv - a) / (b - a)) / 144; } return null; };
  const obs = new Astronomy.Observer(S.place.lat, S.place.lon, 0), mr = d => { const r = Astronomy.SearchRiseSet('Moon', obs, d, Astronomy.MakeTime(n0), 1); return r && r.ut; };
  night = { start: n0, p: S.place, alts, set: cross(-.83, true), dark: cross(-18, true), dawn: cross(-18, false), rise: cross(-.83, false), mrise: mr(1), mset: mr(-1) };
  drawStrip(); return night;
}
function bestTime(ut) {                         // now if it is dark, otherwise soon after dusk
  if (sunAltAt(ut, S.place) < -12) return ut;
  const p = S.place, h = toLocal(ut, p).f * 24, st = noonBefore(h < 12 && h > 3 ? ut + .5 : ut, p); let low = 99, at = st;
  for (let i = 0; i <= 288; i++) { const a = sunAltAt(st + i / 288, p); if (a < -14) return st + i / 288; if (a < low) { low = a; at = st + i / 288; } }
  return at;
}
function drawStrip() {
  const c = $('strip'), w = c.clientWidth, h = 24, r = devicePixelRatio || 1; if (!w || !night) return; c.width = w * r; c.height = h * r; const x = c.getContext('2d'); x.scale(r, r);
  for (let i = 0; i < w; i++) { const q = i / w * 144, k = Math.floor(q), a = lerp(night.alts[k], night.alts[k + 1], q - k), f = x.createLinearGradient(0, h, 0, 0), [z, b] = skyColours(a); f.addColorStop(0, rgb(b)); f.addColorStop(1, rgb(z)); x.fillStyle = f; x.fillRect(i, 0, 1.5, h); }
  $('ticks').innerHTML = [0, 6, 12, 18, 24].map(k => `<span style="left:${k / .24}%">${hm(night.start + k / 24, S.place)}</span>`).join('');
}
function labels() {
  const n = getNight(), p = S.place, t = u => hm(u, p);
  $('where').textContent = placeName(p); $('when').textContent = dateText(S.ut, p) + ', ' + t(S.ut) + (usesClock(S.ut, p) ? '' : ' solar time');
  if (document.activeElement !== $('time') || run) $('time').value = Math.round((S.ut - n.start) * 1440);
  $('time').setAttribute('aria-valuetext', t(S.ut));
  const max = Math.max(...n.alts), L = [];
  if (n.set) L.push('Sunset ' + t(n.set)); else L.push(max < 0 ? 'The Sun stays down all day' : 'The Sun stays up all night');
  if (n.dark) L.push('fully dark ' + t(n.dark)); else if (n.set) L.push('never fully dark tonight');
  if (n.rise) L.push('sunrise ' + t(n.rise));
  if (n.mrise) L.push('Moon rises ' + t(n.mrise)); if (n.mset) L.push('Moon sets ' + t(n.mset));
  $('sunline').textContent = L.join('  ·  ');
}

let shown = null;
function ensure() { if (!scene) { scene = makeScene(S.place, S.ut); labels(); } return scene; }

/* ---------- drawing loop ---------- */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.2, (now - (frame.t || now)) / 1000); frame.t = now;
  if (run) {
    const v = $('speed').value;
    if (v === 'd') { frame.d = (frame.d || 0) + dt; if (frame.d > .25) { frame.d = 0; setTime(S.ut + 1, true); } }
    else setTime(S.ut + dt * v / 86400, true);
    if (S.ut >= MAX_UT) toggleRun(false);
    if (focus && focus.k !== 'dir' && !anim) { const v = where(focus, ensure()); if (altOf(v) > 1) S.view = fixView({ ...S.view, az: azOf(v), alt: altOf(v) }); }   // keep the chosen object centred
  }
  if (anim) { const k = clamp((now - anim.t) / anim.ms, 0, 1), e = k * k * (3 - 2 * k), a = anim.a, b = anim.b; S.view = { az: (a.az + e * (((b.az - a.az + 540) % 360) - 180) + 360) % 360, alt: lerp(a.alt, b.alt, e), fov: a.fov * Math.pow(b.fov / a.fov, e) }; if (k === 1) anim = null; dirty = true; }
  if (dirty) { dirty = false; render(); }
  if (mets) meteors(now);
}
function render() {
  if (ensure() !== shown) { shown = scene; if (focus && !tour && !$('card').hidden && mode) refresh(); if (!$('compare').hidden) compare(); if (!$('place').hidden) shade(); }
  meteorRow();
  const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); drawStrip(); }
  g.setTransform(r, 0, 0, r, 0, 0);
  const deck = document.querySelector('.deck').getBoundingClientRect().top, top = document.querySelector('header').getBoundingClientRect().bottom - 20, card = !$('card').hidden && $('card').getBoundingClientRect(), beside = h <= 560 && w > 640, bot = card && w < 900 && !beside ? card.top : deck;   // short windows: the sky sits beside the card, not above it
  const free = Math.max(140, bot - top), left = card && beside ? card.right : 0, size = Math.min(w - left, Math.max(free, h * (beside ? .85 : .45)));
  opt = { ...S.on, dark: S.dark, focus, measure: anchor && focus && anchor !== focus && focus.k !== 'dir' ? [anchor, focus] : null, cx: (w + left) / 2, cy: top + free / 2, avoid: [...document.querySelectorAll('h1,#when,#sci:not([hidden]),nav,#card:not([hidden])')].map(e => { const b = e.getBoundingClientRect(); return [b.left - 6, b.top - 4, b.width + 12, b.height + 8]; }), scale: size / (4 * Math.tan(S.view.fov * D2R / 4)) };
  hits = drawSky(g, w, h, scene, S.view, opt);
  if (S.on.sci) sci();
  const ring = $('ring'), v = focus && focus.k !== 'con' && focus.k !== 'dir' && where(focus, scene), p = v && (v[2] > -.01 || !S.on.ground) && opt.project(v);
  const big = focus && focus.k === 'body' && Math.asin(RKM[focus.name] / (scene.bodies[focus.name].dist * AUKM)) * opt.scale > 20;   // no ring once the disc outgrows it
  ring.hidden = !p || big; if (p) ring.style.transform = `translate(${p[0]}px,${p[1]}px)`;
}
const minAlt = () => S.on.ground ? 2 : -89;
const fixView = v => ({ az: (v.az + 360) % 360, alt: clamp(v.alt, minAlt(), 89.5), fov: clamp(v.fov, .02, 170) });
function fly(v, ms = 1500) { v = fixView(v); if (calm) { S.view = v; dirty = true; return; } anim = { a: { ...S.view }, b: v, t: performance.now(), ms }; }
function lookAt(o, fov) { ensure(); focus = o; const v = where(o, scene), a = altOf(v); fly({ az: azOf(v), alt: a < 25 && fov > 40 ? Math.max(a, 14) : a, fov }); }

/* ---------- information about one object ---------- */
const sig = n => { const k = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return (n < 100 ? Math.round(n * 10) / 10 : Math.round(n / k) * k).toLocaleString('en'); };
const conAt = eq => { const ra = Math.atan2(eq[1], eq[0]) * R2D, c = Astronomy.Constellation(((ra + 360) % 360) / 15, Math.asin(eq[2]) * R2D); return c.name; };
function riseSet(o) {
  const eq = eqOf(o, scene), obs = scene.obs; let b = o.name;
  if (o.k !== 'body') { Astronomy.DefineStar('Star1', ((Math.atan2(eq[1], eq[0]) * R2D + 360) % 360) / 15, Math.asin(eq[2]) * R2D, 1000); b = 'Star1'; }
  const f = d => { try { const r = Astronomy.SearchRiseSet(b, obs, d, scene.time, 1.1); return r && r.ut; } catch { return null; } };
  return { up: f(1), down: f(-1) };
}
const fists = a => a < 5 ? 'just above the horizon' : a > 75 ? 'nearly overhead' : `${Math.round(a)}° up, about ${Math.max(1, Math.round(a / 10))} fist${Math.round(a / 10) > 1 ? 's' : ''} at arm’s length`;
function lookText(o) {
  if (o.k === 'shower') { const v = where(o, scene), a = altOf(v), r = riseSet(o); return a > 0 ? `Radiant in the ${dirName(azOf(v))}, ${Math.round(a)}° up${r.down ? '' : '. Never sets from here'}` : r.up ? `Radiant below the horizon. Rises ${hm(r.up, S.place)}` : 'Radiant never rises here'; }
  const v = where(o, scene), a = altOf(v), r = riseSet(o), t = u => hm(u, S.place);
  if (a > 0) return (a > 75 ? 'Look nearly overhead' : `Look ${dirName(azOf(v))}, ${fists(a)}`) + (r.down ? `. Sets ${t(r.down)}` : '. Never sets from here');
  return r.up ? `Below the horizon. Rises ${t(r.up)}` : 'Never rises here on this date';
}
const moonPhase = () => { const a = Astronomy.MoonPhase(scene.time), l = scene.bodies.Moon.lit; const n = l < .02 ? 'New Moon' : l > .985 ? 'Full Moon' : Math.abs(l - .5) < .06 ? (a < 180 ? 'First quarter Moon' : 'Last quarter Moon') : (a < 180 ? 'Waxing ' : 'Waning ') + (l < .5 ? 'crescent Moon' : 'gibbous Moon'); return { n, l: Math.round(l * 100) }; };
// Distance range from the parallax and its error; none if the error is over a fifth of the parallax
function lyOf(o) {
  if (!(o.plx > 0) || !(o.perr > 0) || o.perr / o.plx > .2) return null; const d = 3261.56 / o.plx, lo = 3261.56 / (o.plx + o.perr), hi = 3261.56 / (o.plx - o.perr), e = (hi - lo) / 2;
  const n = e < 1 ? Math.min(2, Math.ceil(-Math.log10(e))) : 0, k = e >= 20 ? 10 : 1, f = x => (Math.round(x / k) * k).toLocaleString('en', { minimumFractionDigits: n, maximumFractionDigits: n }), g2 = x => n ? x.toLocaleString('en', { minimumFractionDigits: n, maximumFractionDigits: n }) : f(x);
  return { d, lo, hi, text: `${g2(d)} ± ${e < .01 ? '0.01' : g2(e)}` };
}
const sizeText = o => o.major === o.minor ? `${o.major}′` : `${o.major} by ${o.minor}′`;
const aid = o => o.need <= 5 ? '' : o.need <= 6.3 ? ' You can just see it by eye under a dark, moonless sky.' : o.need <= 9.3 ? ' You’ll need binoculars, or a small telescope if there’s town light.' : ' You’ll need a telescope and a dark sky.';
// Spectral types in plain words
const SPC = { O: 'blue', B: 'blue-white', A: 'white', F: 'yellow-white', G: 'yellow', K: 'orange', M: 'red', S: 'red', C: 'deep red' }, SPL = { III: 'giant star', IV: 'subgiant star', II: 'bright giant star', V: 'main-sequence star', I: 'supergiant star' };
function spWords(t) { const c = /[OBAFGKMSC]/.exec(t || ''); if (!c) return 'A star'; const l = /III|IV|II|V|I/.exec(t.slice(c.index)); return `A${c[0] === 'K' ? 'n' : ''} ${SPC[c[0]]} ${l ? SPL[l[0]] : 'star'}`; }
const GREEK = { alf: 'α', bet: 'β', gam: 'γ', del: 'δ', eps: 'ε', zet: 'ζ', eta: 'η', tet: 'θ', the: 'θ', iot: 'ι', kap: 'κ', lam: 'λ', mu: 'μ', 'mu.': 'μ' }; Object.assign(GREEK, { 'nu.': 'ν', nu: 'ν', ksi: 'ξ', omi: 'ο', pi: 'π', 'pi.': 'π', rho: 'ρ', sig: 'σ', tau: 'τ', ups: 'υ', phi: 'φ', khi: 'χ', chi: 'χ', psi: 'ψ', ome: 'ω' });
const greek = t => t.replace(/^[a-z.]+/, m => GREEK[m] || m).replace(/\s+/g, ' ');
const VTYPE = [[/^ELL/, 'Ellipsoidal', 'as tides stretch it into an egg shape while it orbits a companion'], [/^E/, 'Eclipsing pair', 'as its two stars pass in front of each other'], [/^M/, 'Mira type', 'as it slowly swells and shrinks'], [/^(DCEP|CEP|CW|RV)/, 'Cepheid type', 'as it pulsates'], [/^(DSCT|BCEP|RR|GDOR|SXPHE|LPB|SPB)/, 'Short-period pulsating', 'as it pulsates'], [/^(SR|L|ACYG|PVTEL)/, 'Semi-regular or irregular', 'without a strict rhythm as it pulsates'], [/^(GCAS|BE)/, 'Fast-spinning, sheds gas', 'without a strict rhythm as it sheds rings of gas'], [/^(ACV|BY|RS|SXARI|FKCOM)/, 'Rotating, spotted', 'as patches on its surface turn in and out of view'], [/^SDOR/, 'Luminous blue variable', 'unpredictably, because it is unstable']];
const vtype = o => VTYPE.find(q => q[0].test(o.var.type)) || [0, 'Variable', ''];
const rhythm = o => o.var.period && !/^(SR|L|ACYG|GCAS|BE|SDOR)/.test(o.var.type), days = p => p < 1 ? `${(p * 24).toFixed(1)} hours` : p < 100 ? `${(+p.toPrecision(3))} days` : `${Math.round(p)} days`;
function varWords(o) { if (!o.var) return ''; const a = o.var.min - o.var.max; return ` It varies between magnitude ${o.var.max.toFixed(1)} and ${o.var.min.toFixed(1)}${rhythm(o) ? ` about every ${days(o.var.period)}` : ''}${vtype(o)[2] ? ' ' + vtype(o)[2] : ''}${a < .3 ? ', too slightly to notice by eye' : ''}.`; }
function dblWords(o) {
  const d = o.dbl; if (!d) return ''; const faint = d.mag - o.mag > 5, how = d.mag - o.mag > 8 ? 'Only a large telescope' : d.sep >= 30 ? 'Binoculars held steady' : d.sep >= 2 ? 'A small telescope' : 'A large telescope';
  return ` ${how} may show a magnitude ${d.mag.toFixed(1)} companion ${d.sep}″ away${faint ? ', though the bright star’s glare makes it hard' : ''}.${d.link === 'bound' ? ' The two are linked by gravity.' : d.link === 'far' ? ' Catalogue data suggest they may only line up by chance.' : ''}`;
}
/* meteor showers */
const peakText = o => { const p = peakNear(o, S.ut), d = p - S.ut; return { p, d, t: Math.abs(d) < .6 ? 'peaks tonight' : d > 0 ? `peaks in ${Math.round(d)} day${Math.round(d) > 1 ? 's' : ''}` : `peaked ${Math.round(-d)} day${Math.round(-d) > 1 ? 's' : ''} ago` }; };
function rateNow(o) { const a = altOf(where(o, scene)); return a <= 0 ? 0 : o.zhr * Math.sin(a * D2R) * Math.pow(o.r, Math.min(6.5, limitAt(scene, [0, 0, 1], S.dark, true)) - 6.5); }
function showerWords(o) {
  if (S.ut < SHOWER_FROM || S.ut > SHOWER_TO) return 'Meteor showers are shown from 1900 to 2100 only, because the streams shift over the centuries.';
  const q = peakText(o), on = scene.showers.includes(o), n = rateNow(o), dark = scene.glow < -10;
  let t = `${on ? 'Active now' : 'Not active now'}: it ${q.t}, on ${dateText(q.p, S.place)}. Meteors can appear anywhere, but their paths trace back to this point. Under perfect conditions the peak brings about ${o.zhr} an hour`;
  t += !on ? '.' : Math.abs(q.d) > 1 ? ', but expect far fewer this far from it.' : !dark ? ', but the sky is too bright now.' : n <= 0 ? ', but this point is below the horizon now.' : `. Here and now, expect ${n < 1 ? 'fewer than one' : 'about ' + Math.round(n)} an hour${scene.moonI > .001 ? ' because of moonlight' : ''}.`;
  return t + (o.src ? ` The dust comes from ${o.src}.` : '');
}
/* sped-up meteors: each starts at a random spot and runs directly away from the radiant */
let mets = null;
const canFall = o => o && o.k === 'shower' && !$('card').hidden && scene.showers.includes(o) && scene.glow < -6 && altOf(where(o, scene)) > 0;
function meteorRow() {                          // the button, shown only when this shower could really be seen
  const ok = canFall(focus); if (mets && (!ok || mets.o !== focus)) stopMeteors();
  $('metrow').hidden = !ok; if (!ok) return; const n = rateNow(focus), near = Math.abs(peakText(focus).d) <= 1;
  const t = !mets ? '' : `Sped up and brightened. Real rate here: ${!near ? 'far lower' : n < 1 ? 'under one an hour' : `about ${Math.round(n)} an hour`}.`; if ($('metnote').textContent !== t) $('metnote').textContent = t;
}
function playMeteors() { mets = { o: focus, list: [], next: 0 }; document.body.classList.add('falling'); $('metplay').textContent = 'Stop meteors'; $('metplay').setAttribute('aria-pressed', true); dirty = true; }
function stopMeteors() { mets = null; document.body.classList.remove('falling'); const c = $('mets'); c.getContext('2d').clearRect(0, 0, c.width, c.height); $('metplay').textContent = 'Play meteors'; $('metplay').setAttribute('aria-pressed', false); dirty = true; }
const along = (m, d) => [0, 1, 2].map(i => m.R[i] * Math.cos(d) + m.n[i] * Math.sin(d));   // point d radians from the radiant
function newMeteor(o, now) {
  const R = where(o, scene), side = unit(Math.abs(R[2]) < .9 ? [R[1], -R[0], 0] : [0, R[2], -R[1]]), up = [R[1] * side[2] - R[2] * side[1], R[2] * side[0] - R[0] * side[2], R[0] * side[1] - R[1] * side[0]];
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * 2 * Math.PI, d = (9 + Math.random() * 55) * D2R, m = { R, n: [0, 1, 2].map(i => side[i] * Math.cos(a) + up[i] * Math.sin(a)), d, t: now };
    m.life = 550 + Math.random() * 500; m.w = Math.max(.012, o.kms / 90 * Math.sin(d)) * 1.3 / 1000;   // radians per ms: shorter near the radiant, as in the real sky, but all are drawn a little long so they show up
    m.b = .6 + .4 * Math.random(); const e = along(m, d + m.w * m.life), q = opt.project(along(m, d + m.w * m.life / 2));
    if (along(m, d)[2] < .1 || e[2] < .1 || !q || q[0] < 20 || q[0] > innerWidth - 20 || q[1] < 20 || q[1] > opt.cy * 2 || opt.avoid.some(b => q[0] > b[0] && q[0] < b[0] + b[2] && q[1] > b[1] && q[1] < b[1] + b[3])) continue;
    return m;
  }
}
function meteors(now) {
  const c = $('mets'), x = c.getContext('2d'); if (c.width !== cv.width || c.height !== cv.height) { c.width = cv.width; c.height = cv.height; }
  const r = Math.min(devicePixelRatio || 1, 2); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, innerWidth, innerHeight);
  if (now >= mets.next && !anim) { const m = newMeteor(mets.o, now); if (m) mets.list.push(m); mets.next = now + 150 + Math.random() * 650; }
  mets.list = mets.list.filter(m => now - m.t < m.life + 350); x.lineCap = 'butt';
  for (const m of mets.list) {
    const t = now - m.t, head = m.d + m.w * Math.min(t, m.life), tail = Math.max(m.d, m.d + m.w * (t - 700)), fade = m.b * Math.min(1, t / 80) * (t > m.life ? 1 - (t - m.life) / 350 : 1); let p = opt.project(along(m, tail));
    for (let i = 1; i <= 14; i++) { const q = opt.project(along(m, tail + (head - tail) * i / 14)); if (p && q) { x.strokeStyle = `rgba(${200 + i * 3},${232 + i},${235 + i},${fade * Math.pow(i / 14, 1.1)})`; x.lineWidth = (.8 + 2.8 * i / 14) * (.6 + .6 * m.b); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); } p = q; }
    if (p && t < m.life) { const s = 7 * m.b, f = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], s); f.addColorStop(0, `rgba(255,255,245,${fade})`); f.addColorStop(1, 'rgba(180,235,225,0)'); x.fillStyle = f; x.fillRect(p[0] - s, p[1] - s, 2 * s, 2 * s); }
  }
}
function showerNight(o, around) {               // darkest, highest moment close to the peak
  let best = around, bs = -9; for (let i = -42; i <= 42; i++) { const u = around + i / 72; if (sunAltAt(u, S.place) > -12) continue; const h = altOf(rot(Astronomy.Rotation_EQJ_HOR(Astronomy.MakeTime(u), new Astronomy.Observer(S.place.lat, S.place.lon, 0)).rot, o.v)), sc = Math.sin(h * D2R) - Math.abs(i) / 72 * .6; if (h > 0 && sc > bs) { bs = sc; best = u; } } return { ut: best, ok: bs > -9 };
}
function showerList() {
  const y = toLocal(S.ut, S.place).y, ok = y >= 1900 && y <= 2100; $('shy').textContent = ok ? `Meteor showers in ${y}` : 'Meteor showers';
  $('showers').innerHTML = !ok ? '<p class="fine">Shown for 1900 to 2100 only.</p>' : SHOWERS.map((o, i) => ({ o, i, p: peakNear(o, toDays(y, 7, 2)) })).map(q => { const l = toLocal(q.p, S.place); if (l.y !== y) q.p = peakNear(q.o, q.p + (l.y < y ? 365 : -365)); return q; }).sort((a, b) => a.p - b.p).map(({ o, i, p }) => `<button type="button" data-i="${i}" data-p="${p}">${esc(o.name)}<br><small>${esc(dateText(p, S.place).replace(/ \d+$/, ''))}, up to ${o.zhr} an hour, Moon ${Math.round(Astronomy.Illumination('Moon', Astronomy.MakeTime(p)).phase_fraction * 100)}% lit</small></button>`).join('');
}
function goShower(o, p) { stopTour(); toggleRun(false); shut(); setTime(showerNight(o, p).ut, true); ensure(); pick(o, true); }
function describe(o) {
  if (o.k === 'shower') return showerWords(o);
  if (o.k === 'body') {
    const b = scene.bodies[o.name], min = b.dist * 8.3168;
    if (o.name === 'Sun') return scene.covered > 0 ? `The Moon covers ${Math.round(scene.covered * 100)}% of the Sun’s width.` : 'Never look at it directly, and never through binoculars.';
    if (o.name === 'Moon') { const m = moonPhase(), u = scene.shadow; return (u.umag >= 1 ? 'Total lunar eclipse: the whole Moon is inside Earth’s shadow. ' : u.umag > 0 ? `Partial lunar eclipse: Earth’s shadow covers ${Math.round(u.umag * 100)}% of the Moon’s width. ` : u.pmag > .1 ? 'It is in the faint outer part of Earth’s shadow. ' : '') + `${m.n}, ${m.l}% lit, in ${conAt(b.eq)}. It is ${Math.round(b.dist * 149597870.7 / 1000).toLocaleString('en')} thousand km away.`; }
    return `${PLANET_NOTES[o.name]} It is in ${conAt(b.eq)}, magnitude ${b.mag.toFixed(1)}, and its light takes ${Math.round(min)} minutes to reach us.`;
  }
  if (o.k === 'dso') return (o.text ? o.text + (o.ly > 1e6 ? '' : ` Distance: about ${sig(o.ly)} light-years.`) : `${o.type} in ${conAt(o.v)}, magnitude ${o.mag.toFixed(1)}${o.major ? `, about ${sizeText(o)} across` : ''}.${o.m === 102 ? ' Messier’s notes for M102 are unclear. This is the galaxy most people think he meant.' : ''}`) + aid(o);
  if (o.k === 'jmoon') { const m = scene.moons[o.name]; return JMOON_NOTES[o.name] + (m ? { behind: ' It is behind Jupiter now.', shadow: ' It is hidden in Jupiter’s shadow now.', front: ' It is crossing in front of Jupiter now.', '': ' Steady binoculars or a small telescope will show it.' }[m.state] : ' Its position is only shown from 1600 to 2200, because its orbit can’t be predicted reliably beyond that. The view points at Jupiter instead.'); }
  if (o.k === 'con') return `${o.en}. ${CON_NOTES[o.id] ? CON_NOTES[o.id][0] : 'One of the 88 official constellations.'}`;
  const y = toLocal(S.ut, S.place).y, L = lyOf(o), t = `${spWords(o.sp)} in ${conAt(eqOf(o, scene))}, magnitude ${o.mag.toFixed(1).replace('-0.0', '0.0')}. `, more = varWords(o) + dblWords(o);
  if (!L) return t + 'Its distance is not well measured in this catalogue.' + more;
  const a = Math.round(y - L.hi), b = Math.round(y - L.lo);
  return t + `It is ${L.text} light-years away, so the light arriving now left it ${b - a < 2 ? 'around ' + yearText(b) : `between about ${yearText(a)} and ${yearText(b)}`}.` + more;
}
const DESIG = o => o.name || (o.des ? `${o.des} ${(CONABBR[conAt(starEq(o, 0))] || '')}`.trim() : 'HIP ' + o.hip), CONABBR = {};
function showCard(title, look, text, isTour) { $('card').hidden = false; $('ct').textContent = title; $('cl').textContent = look; $('cl').hidden = !look; $('cp').textContent = text; $('tourctl').hidden = !isTour; mode = 0; $('tools').hidden = true; dirty = true; }
function hideCard() { $('card').hidden = true; focus = null; anchor = null; mode = 0; dirty = true; }
function pick(o, fly2) { stopTour(); shut(); ensure(); const v = where(o, scene); if (fly2 && (v[2] > 0 || !S.on.ground)) lookAt(o, o.k === 'con' ? 60 : o.k === 'shower' ? 75 : o.k === 'jmoon' ? .32 : clamp(S.view.fov, o.k === 'dso' && !o.text ? 8 : 20, o.k === 'dso' && !o.text ? 20 : 60)); focus = o; showCard(title(o), lookText(o), describe(o)); $('tools').hidden = false; mode = 1; refresh(); }
const title = o => o.k === 'star' ? DESIG(o) : o.name;

/* ---------- guided tour, written from what is actually up ---------- */
function buildTour() {
  const T = [], p = S.place, up = o => altOf(where(o, scene)), body = n => BODIES.find(b => b.name === n), lim = limitMag(scene, S.dark), room = o => { const v = where(o, scene); return limitAt(scene, v, S.dark, S.on.real) - dimming(v, S.on.real); };
  const south = p.lat < 0, big = Math.abs(p.lat), pol = poleStar(scene, south), face = south ? 0 : 180;
  T.push({ t: `${dateText(S.ut, p)}, ${placeName(p)}`, l: `Face ${south ? 'north' : 'south'}, with ${south ? 'west on your left' : 'east on your left'}`, x: scene.glow > -6 ? 'The Sun is not far enough below the horizon for a dark sky here on this date. The tour shows the darkest moment, so expect only the brightest objects.' : `This is the sky at ${hm(S.ut, p)}. Give your eyes twenty minutes away from bright screens and more stars will appear. Drag at any time to look around.`, o: { k: 'dir', az: face, alt: 30 }, f: 105 });
  if (up(body('Moon')) > 4 && scene.bodies.Moon.lit > .01) { const m = moonPhase(); T.push({ t: m.n, x: `${m.l}% of its face is lit. ${m.l > 60 ? 'Its light hides the Milky Way and faint stars tonight, so stick to the bright ones.' : 'The darker part may glow faintly. That is sunlight bounced off Earth.'}`, o: body('Moon'), f: 34 }); }
  const pl = Object.keys(PLANET_NOTES).filter(n => up(body(n)) > 5 && scene.bodies[n].mag < Math.min(room(body(n)), 2.5)).sort((a, b) => scene.bodies[a].mag - scene.bodies[b].mag);
  for (const n of pl) T.push({ t: n, x: describe(body(n)), o: body(n), f: 45 });
  const cs = Cat.cons.filter(c => CON_NOTES[c.id] && up(c) > 22 && room(c) > 3), rank = Object.keys(CON_NOTES), bright = c => Math.min(...c.lines.flat().map(i => typeof i === 'number' ? Cat.stars[i].mag : 9)), fav = { Ori: -2, UMa: -1.6, Sco: -1.6, Cru: -1.8, Cas: -1.3, Tau: -.6, Leo: -.7, Cyg: -.8, Sgr: -.8, Peg: -1.5 };
  cs.sort((a, b) => bright(a) + (fav[a.id] || 0) - bright(b) - (fav[b.id] || 0));
  if (lim > 1.5) for (const c of cs.slice(0, 5)) T.push({ t: c.name + (c.en !== c.name ? ', the ' + c.en : ''), x: CON_NOTES[c.id][0], o: c, f: CON_NOTES[c.id][1] + 14 });
  for (const d of DSO.filter(d => d.text && up(d) > 25 && room(d) > d.need).slice(0, 2)) T.push({ t: d.name, x: describe(d), o: d, f: 24 });
  if (big > 8 && lim > 2) {
    const nm = pol.star.name || DESIG(pol.star), y = toLocal(S.ut, p).y;
    T.push(pol.sep < 6 ? { t: `${nm}, the pole star`, x: `The sky turns around this point, ${Math.round(big)}° up because you are at latitude ${Math.round(big)}°. ${pol.sep < 1.5 ? nm + ' sits very close to it, so it hardly moves all night.' : `${nm} is ${pol.sep.toFixed(0)}° away in ${yearText(y)}, so it draws a small circle.`}`, o: pol.star, f: 60 }
      : { t: `The ${south ? 'south' : 'north'} pole of the sky`, l: `Look due ${south ? 'south' : 'north'}, ${Math.round(big)}° up`, x: `Everything turns around this empty spot. No bright star marks it in ${yearText(y)}. It is ${Math.round(big)}° up because you are at latitude ${Math.round(big)}°.`, o: { k: 'dir', az: south ? 180 : 0, alt: big }, f: 70 });
  }
  const sh = scene.showers.map(o => ({ o, d: Math.abs(peakNear(o, S.ut) - S.ut) })).filter(q => q.d < 2 && q.o.zhr >= 10).sort((a, b) => b.o.zhr - a.o.zhr)[0];
  if (sh) { const w = showerNight(sh.o, S.ut + .25); if (w.ok && w.ut >= S.ut) T.push({ t: `Watch for ${sh.o.name}`, o: sh.o, f: 85, u: w.ut, live: true }); }
  const n = getNight();                         // planets that only appear before dawn
  if (n.rise && n.rise - S.ut > .1) {
    const u = n.rise - 1.1 / 24, s2 = makeScene(p, u), later = Object.keys(PLANET_NOTES).filter(k => !pl.includes(k) && altOf(s2.bodies[k].v) > 6 && s2.bodies[k].mag < 1.8);
    if (later.length) { const list = later.length > 1 ? later.slice(0, -1).join(', ') + ' and ' + later.at(-1) : later[0]; later.sort((a, b) => s2.bodies[a].mag - s2.bodies[b].mag); T.push({ t: 'Worth getting up for', x: `The clock has jumped to ${hm(u, p)}, about an hour before sunrise. ${list} ${later.length > 1 ? 'have' : 'has'} come up since the evening.`, o: body(later[0]), f: 75, u }); }
  }
  return T;
}
function startTour() {
  if (S.music !== false && !Music.on) music(true);   // the first tour brings the music in, unless it was turned off
  shut(); toggleRun(false); setTime(bestTime(S.ut), true); ensure(); base = S.ut; tour = buildTour(); step = 0; showStep();
}
function showStep() {
  clearTimeout(autoT); const q = tour[step], u = q.u || base; if (Math.abs(S.ut - u) > 1e-6) { setTime(u, true); ensure(); }
  if (q.live) q.x = `The clock has jumped to ${hm(u, S.place)}, when the shower is best placed. ` + showerWords(q.o);
  showCard(q.t, q.l || lookText(q.o), q.x, true); lookAt(q.o, q.f); if (q.o.k === 'dir' && step) focus = null;
  $('steps').textContent = `${step + 1} of ${tour.length}`; $('prev').disabled = !step; $('next').textContent = step === tour.length - 1 ? 'Finish' : 'Next';
  narrate();
}
function narrate() {                            // read the step aloud; auto-play moves on when the voice finishes
  clearTimeout(autoT); Voice.hush(); if (!tour) return; const q = tour[step], n = step, look = $('cl').textContent, onward = ms => { if ($('auto').checked) autoT = setTimeout(() => { if (!tour || step !== n) return; if (step < tour.length - 1) { step++; showStep(); } else stopTour(); }, ms); };
  const read = 5000 + q.x.length * 55;
  if ($('voice').checked) Voice.say(`${q.t}. ${look}. ${q.x}`, () => { $('vnote').hidden = true; onward(1800); }, () => { $('vnote').hidden = false; dirty = true; onward(read); }); else onward(read);
}
function music(v) { if (v) v = Music.start(); else Music.stop(); S.music = !!v; $('music').textContent = v ? 'Music on' : 'Music off'; $('music').setAttribute('aria-pressed', !!v); save(); }
function voices() { const l = Voice.list(); $('vname').innerHTML = l.length ? '<option value="">Browser’s choice</option>' + l.map(v => `<option${v.name === Voice.name ? ' selected' : ''}>${esc(v.name)}</option>`).join('') : '<option value="">Browser’s choice</option>'; }
function stopTour() { clearTimeout(autoT); if (tour) Voice.hush(); if (tour) { tour = null; hideCard(); } }
function toggleRun(v) { run = v; $('play').textContent = v ? 'Pause' : 'Run'; $('play').setAttribute('aria-label', v ? 'Pause time' : 'Run time forward'); }

/* ---------- observing data ---------- */
const sexa = (x, secs = 1) => { const k = Math.pow(10, secs), t = Math.round(Math.abs(x) * 3600 * k), p = n => String(n).padStart(2, '0'), s = t / k; return [Math.floor(s / 3600), p(Math.floor(s / 60) % 60), (s % 60).toFixed(secs).padStart(secs ? 3 + secs : 2, '0')]; };
const raText = r => { const [a, b, c] = sexa((r / 15) % 24); return `${String(a % 24).padStart(2, '0')}h ${b}m ${c}s`; }, deText = d => { const [a, b, c] = sexa(d, 0); return `${d < 0 ? '−' : '+'}${String(a).padStart(2, '0')}° ${b}′ ${c}″`; };
const angText = d => d >= 1 ? `${Math.floor(Math.round(d * 60) / 60)}° ${Math.round(d * 60) % 60}′` : d >= 1 / 60 ? `${(d * 60).toFixed(1)}′` : `${(d * 3600).toFixed(1)}″`;
const trueEq = o => o.k === 'body' ? scene.bodies[o.name].eq : eqOf(o, scene);
function sci() {
  $('sci').hidden = false; const u = fromDays(S.ut + .5 / 86400), t = Math.floor(u.f * 86400), p = n => String(n).padStart(2, '0'), l = Math.floor(lstOf(scene) * 60), c = raDec(ofDate(toEQJ(scene, horVec(S.view.az, S.view.alt)), scene.time));
  $('sci').textContent = `UT ${u.d} ${MONTHS[u.m - 1].slice(0, 3)} ${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}  ·  JD ${(S.ut + 2451545).toFixed(4)}  ·  Sidereal ${p(Math.floor(l / 60))}h ${p(l % 60)}m  ·  Centre RA ${(c.ra / 15).toFixed(1)}h, Dec ${c.de.toFixed(0)}°  ·  Field ${S.view.fov < 1 ? (S.view.fov * 60).toFixed(1) + '′' : S.view.fov.toFixed(S.view.fov < 10 ? 1 : 0) + '°'}`;
}
const zoomFov = o => o.k === 'body' ? { Sun: 1.4, Moon: 1.4, Mercury: .02, Venus: .04, Mars: .02, Jupiter: .32, Saturn: .04, Uranus: .02, Neptune: .02 }[o.name] : o.k === 'jmoon' ? .32 : o.k === 'dso' ? clamp(o.size * 4, .3, 25) : o.k === 'con' ? 40 : o.k === 'shower' ? 40 : o.dbl ? clamp(o.dbl.sep / 3600 * 10, .02, 5) : 5;
let cache = {};
function altCurve(o) {                          // altitude every 20 minutes, noon to noon
  const n = getNight(), key = title(o) + n.start + S.place.lat + S.place.lon; if (cache[key]) return cache[key];
  const obs = scene.obs, fixed = o.k !== 'body' && eqOf(o, scene), pts = [], moon = [];
  for (let i = 0; i <= 72; i++) { const t = Astronomy.MakeTime(n.start + i / 72), R = Astronomy.Rotation_EQJ_HOR(t, obs).rot; pts.push(altOf(rot(R, fixed || bodyEq(o.name, t, obs).v))); moon.push(altOf(rot(R, bodyEq('Moon', t, obs).v))); }
  let b = o.name; if (fixed) { const e = raDec(fixed); Astronomy.DefineStar('Star1', e.ra / 15, e.de, 1000); b = 'Star1'; }
  let top = null; try { const h = Astronomy.SearchHourAngle(b, obs, 0, Astronomy.MakeTime(n.start), 1); top = { ut: h.time.ut, alt: h.hor.altitude }; } catch {}
  return (cache = { [key]: { pts, moon, top } })[key];
}
function refresh() {                            // live part of the object card
  const o = focus; $('cl').textContent = lookText(o); $('cp').textContent = describe(o); $('zoom').textContent = S.view.fov <= zoomFov(o) * 1.3 ? 'Zoom out' : 'Zoom in'; $('meas').textContent = anchor === o ? 'Pick a second object' : 'Measure angle'; $('mres').hidden = true;
  if (anchor && anchor !== o) { const a = trueEq(anchor), b = trueEq(o); $('mres').hidden = false; $('mres').textContent = `${angText(sep(a, b))} from ${title(anchor)}, at position angle ${Math.round(posAngle(ofDate(a, scene.time), ofDate(b, scene.time))) % 360}° (north through east).`; }
  if ($('data').hidden) return;
  const eq = trueEq(o), j = raDec(eq), d = raDec(ofDate(eq, scene.time)), v = where(o, scene), al = altOf(v), c = altCurve(o), t = u => hm(u, S.place), R = [], add = (a, b) => R.push([a, b]);
  let ha = ((lstOf(scene) - d.ra / 15 + 36) % 24) - 12; const mag = o.k === 'body' ? scene.bodies[o.name].mag : o.k === 'jmoon' ? scene.moons[o.name]?.mag : o.mag;
  if (o.m) { add('Catalogue', `M${o.m}, ${o.desig}`); } if (o.k === 'dso') add('Type', o.type); if (o.major) add('Apparent size', sizeText(o)); add('RA, Dec (J2000)', `${raText(j.ra)}, ${deText(j.de)}`); add('RA, Dec (of date)', `${raText(d.ra)}, ${deText(d.de)}`); add('Altitude, azimuth', `${al.toFixed(2)}°, ${azOf(v).toFixed(2)}°`);
  add('Hour angle', `${ha < 0 ? '−' : '+'}${Math.floor(Math.abs(ha))}h ${String(Math.floor(Math.abs(ha) * 60) % 60).padStart(2, '0')}m`); if (c.top) add('Crosses meridian', `${t(c.top.ut)}, ${c.top.alt.toFixed(1)}° high`);
  if (al > 0) add('Airmass', airmass(al).toFixed(2)); if (mag != null && o.k !== 'con') { add('Magnitude', mag.toFixed(2) + (al > 0 ? `, about ${(mag + K * airmass(al)).toFixed(1)} through the air` : '')); if (al > 0 && o.k !== 'dso' && o.k !== 'jmoon' && o.name !== 'Sun' && o.name !== 'Moon') add('Visible by eye now', seen(scene, v, mag, S.dark, true) ? 'Yes' : 'No'); }
  if (o.name !== 'Moon') add('Distance from Moon', angText(sep(eq, scene.bodies.Moon.eq)) + `, Moon ${Math.round(scene.bodies.Moon.lit * 100)}% lit`);
  if (o.k === 'body') { const b = scene.bodies[o.name], km = RKM[o.name]; add('Distance', b.dist < .1 ? `${Math.round(b.dist * 149597870.7).toLocaleString('en')} km` : `${b.dist.toFixed(4)} au`); add('Apparent size', angText(2 * Math.asin(km / (b.dist * 149597870.7)) * R2D)); if (o.name !== 'Sun') { add('Angle from Sun', angText(sep(eq, scene.bodies.Sun.eq))); add('Lit', Math.round(b.lit * 100) + '%'); } }
  if (o.k === 'shower') { add('Peak', `${dateText(peakNear(o, S.ut), S.place)}, ${hm(peakNear(o, S.ut), S.place)}`); add('Peak rate (ZHR)', o.zhr); add('Speed', `${o.kms} km/s`); add('Population index', o.r); }
  if (o.k === 'jmoon' && scene.moons[o.name]) { const m = scene.moons[o.name]; add('Angle from Jupiter', angText(sep(m.eq, scene.bodies.Jupiter.eq))); add('Orbit distance now', m.radii.toFixed(1) + ' Jupiter radii'); }
  if (o.k === 'body' && o.name === 'Saturn') add('Ring tilt', Math.abs(scene.bodies.Saturn.ring).toFixed(1) + '°');
  if (o.k === 'star') { add('Parallax', o.perr ? `${o.plx.toFixed(2)} ± ${o.perr.toFixed(2)} mas` : `${o.plx.toFixed(2)} mas`); const pa = raDec(o.v), a = pa.ra * D2R, e = pa.de * D2R, k = 3.6e6 / D2R, E = -Math.sin(a) * o.pm[0] + Math.cos(a) * o.pm[1], N = -Math.sin(e) * Math.cos(a) * o.pm[0] - Math.sin(e) * Math.sin(a) * o.pm[1] + Math.cos(e) * o.pm[2], f = x => (x < 0 ? '−' : '+') + Math.abs(x * k).toFixed(1); add('Motion east, north', `${f(E)}, ${f(N)} mas a year`); add('Colour (B−V)', o.bv.toFixed(2)); if (o.sp) add('Spectral type', o.sp); if (o.var) { add('Variable star', `${greek(o.var.id)}, ${vtype(o)[1].toLowerCase()} (${o.var.type})`); add('Range', `${o.var.max.toFixed(2)} to ${o.var.min.toFixed(2)}${o.var.period ? `, period ${o.var.period} days` : ''}`); } if (o.dbl) { add('Companion', `magnitude ${o.dbl.mag}, ${o.dbl.sep}″ at ${o.dbl.pa}°, measured ${o.dbl.year}`); add('Double star', `WDS ${o.dbl.wds}`); } add('Catalogue', 'HIP ' + o.hip); }
  $('dl').innerHTML = R.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  $('ext').innerHTML = o.k === 'star' ? `<a href="https://simbad.cds.unistra.fr/simbad/sim-id?Ident=HIP+${o.hip}" target="_blank" rel="noopener">Look it up in SIMBAD</a>` : '';
  const W = $('curve').clientWidth || 380, H = 120, B = 96, X = u => u * W, Y = a => B - clamp(a, 0, 90) / 90 * (B - 6), n = getNight(), path = q => { let s = '', pen = false; q.forEach((a, i) => { if (a < 0) { pen = false; return; } s += (pen ? 'L' : 'M') + X(i / 72).toFixed(1) + ' ' + Y(a).toFixed(1); pen = true; }); return s; };
  const now = X(S.ut - n.start), step = W / 144; $('curve').setAttribute('viewBox', `0 0 ${W} ${H}`); $('curve').setAttribute('aria-label', `Altitude of ${title(o)} from noon to noon`);
  $('curve').innerHTML = n.alts.slice(0, 144).map((a, i) => `<rect x="${(i * step).toFixed(1)}" y="0" width="${(step + .6).toFixed(1)}" height="${B}" fill="${a < -18 ? '#06121b' : a < 0 ? '#1d3b52' : '#3f6f8f'}"/>`).join('') + [30, 60].map(a => `<path d="M0 ${Y(a)}H${W}" stroke="#afc7ca" stroke-opacity=".25"/><text x="4" y="${Y(a) - 3}">${a}°</text>`).join('') + (o.name === 'Moon' ? '' : `<path d="${path(c.moon)}" fill="none" stroke="#e6ecec" stroke-width="1.5" stroke-dasharray="3 4"/>`) + `<path d="${path(c.pts)}" fill="none" stroke="#ff9e80" stroke-width="2.5"/><path d="M${now} 0V${B}" stroke="#f3ece0"/>` + [0, 6, 12, 18, 24].map(k => `<text x="${X(k / 24)}" y="${H - 6}" text-anchor="${k ? k === 24 ? 'end' : 'middle' : 'start'}">${hm(n.start + k / 24, S.place)}</text>`).join('');
  $('curvecap').textContent = `Height above the horizon, noon to noon.${o.name === 'Moon' ? '' : ' Dashed line: the Moon.'} Darkest band: full night.`;
}

/* ---------- compare two places ---------- */
function compare() {
  const A = S.place, B = PLACES.find(p => p.name === S.other), local = document.querySelector('[name=cm]:checked').value === 'local', l = toLocal(S.ut, A);
  let ua = S.ut, ub = clamp(local ? fromLocal(l.y, l.m, l.d, l.f * 24, B) : S.ut, MIN_UT, MAX_UT), a = scene, b = makeScene(B, ub), note = '';
  if (local && b.sunAlt > -12 && a.sunAlt < -6) {   // still light at B: use a later hour for both
    const wa = clamp(fromLocal(l.y, l.m, l.d, 22, A), MIN_UT, MAX_UT), wb = clamp(fromLocal(l.y, l.m, l.d, 22, B), MIN_UT, MAX_UT), b2 = makeScene(B, wb);
    if (b2.sunAlt < b.sunAlt) { note = `It is still light in ${B.name} at ${hm(ub, B)}, so both circles show 22:00. `; ua = wa; ub = wb; a = makeScene(A, wa); b = b2; }
  }
  for (const [id, s] of [['da', a], ['db', b]]) {
    const c = $(id), w = c.clientWidth, r = Math.min(devicePixelRatio || 1, 2); if (!w) return; c.width = c.height = w * r; const x = c.getContext('2d'); x.scale(r, r); x.save(); x.beginPath(); const R = w / 2 - 17; x.arc(w / 2, w / 2, R, 0, 7); x.clip();
    drawSky(x, w, w, s, { az: 180, alt: 90, fov: 180 }, { dome: true, real: S.on.real, lines: true, names: w > 250, mw: true, ground: true, dark: S.dark, cx: w / 2, cy: w / 2, scale: R / 2 }); x.restore();
    x.fillStyle = '#afc7ca'; x.font = '500 14px Jost, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N', w / 2, 8); x.fillText('S', w / 2, w - 8); x.fillText('E', 8, w / 2); x.fillText('W', w - 8, w / 2);
  }
  $('ta').textContent = `${placeName(A)}, ${dateText(ua, A)}, ${hm(ua, A)}${a.sunAlt > -4 ? '. Daylight here, so stars are hidden' : ''}`; $('tb').textContent = `${B.name}, ${dateText(ub, B)}, ${hm(ub, B)}${b.sunAlt > -4 ? '. Daylight here, so stars are hidden' : ''}`;
  let na = 0, both = 0; for (const q of Cat.stars) { if (q.mag > 5) break; if (a.stars[q.i][2] > 0) { na++; if (b.stars[q.i][2] > 0) both++; } }
  const pc = Math.round(both / na * 100), dl = Math.abs(A.lat - B.lat), ever = (p, s) => Cat.cons.filter(c => { const e = eqOf(c, a), v = Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(a.time), new Astronomy.Vector(e[0], e[1], e[2], a.time)), de = Math.asin(clamp(v.z, -1, 1)) * R2D; return p.lat >= 0 ? de > p.lat - 90 : de < p.lat + 90; });
  const ea = ever(A), eb = ever(B), only = (x, y) => x.filter(c => !y.includes(c)).map(c => c.name);
  $('verdict').textContent = pc > 90 ? `Almost the same. ${pc}% of the stars up over ${placeName(A)} are also up over ${B.name}.` : `Different. ${pc}% of the stars up over ${placeName(A)} are also up over ${B.name}.`; $('vb').style.width = pc + '%';
  const oa = only(ea, eb), ob = only(eb, ea), li = x => x.length > 6 ? x.slice(0, 6).join(', ') + ` and ${x.length - 6} more` : x.join(', ');
  $('vd').textContent = note + `Their latitudes differ by ${dl.toFixed(0)}°. ` + (oa.length ? `${B.name} never sees the middle of ${li(oa)}. ` : '') + (ob.length ? `${placeName(A)} never sees the middle of ${li(ob)}.` : '') + (!oa.length && !ob.length ? 'Over a year, both places can see the same constellations.' : '');
}

/* ---------- panels ---------- */
let opener = null;
function shut() { for (const p of document.querySelectorAll('.panel')) p.hidden = true; }
function open(id, from) {
  const was = $(id).hidden; shut(); if (!was) return; opener = from; $(id).hidden = false;
  if (id === 'place') { $('lat').value = S.place.lat.toFixed(2); $('lon').value = S.place.lon.toFixed(2); cities(); shade(); }
  if (id === 'date') { const l = toLocal(S.ut, S.place); $('dd').value = l.d; $('dm').value = l.m; $('dy').value = l.y > 0 ? l.y : 1 - l.y; $('de').value = l.y > 0 ? 'AD' : 'BC'; $('dt').value = hm(S.ut, S.place); $('derr').hidden = true; showerList(); }
  if (id === 'find') { find(); $('q').focus(); }
  if (id === 'compare') { $('ca').innerHTML = (PLACES.includes(S.place) ? '' : `<option value="">${esc(placeName(S.place))}</option>`) + opts(S.place.name); $('cb').innerHTML = opts(S.other); ensure(); compare(); }
}
const opts = n => [...PLACES].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<option${p.name === n ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function cities() { const q = plain($('cityq').value.trim()), r = PLACES.filter(p => plain(p.name + ' ' + p.land).includes(q)).slice(0, q ? 8 : 5); $('cities').innerHTML = r.map(p => `<button type="button" data-p="${esc(p.name)}">${esc(p.name)} <small>${esc(p.land)}</small></button>`).join('') || '<p class="fine">Not in the list. Click the map instead.</p>'; }
function shade() {                              // night side of Earth at this instant
  if (!scene) return; const t = scene.time, e = Astronomy.Equator('Sun', t, scene.obs, true, true), de = (e.dec || .01) * D2R, gst = Astronomy.SiderealTime(t); let d = '';
  for (let x = 0; x <= 360; x += 3) { const H = (gst + (x - 180) / 15 - e.ra) * 15 * D2R, la = Math.atan(-Math.cos(H) / Math.tan(de)) * R2D; d += (x ? 'L' : 'M') + x + ' ' + (90 - la).toFixed(1); }
  $('shade').setAttribute('d', d + (e.dec > 0 ? 'L360 180L0 180Z' : 'L360 0L0 0Z')); $('pin').setAttribute('cx', S.place.lon + 180); $('pin').setAttribute('cy', 90 - S.place.lat);
}
let results = [];
const good2 = o => o.dbl && o.dbl.sep >= 2.4 && o.dbl.sep < 200 && o.dbl.mag < 8 && o.dbl.mag - o.mag < 5 && o.mag < 5, goodV = o => o.var && o.var.min - o.var.max >= .4 && o.var.max < 4.6;
const starSmall = o => good2(o) ? `double star, ${o.dbl.sep}″ apart` : goodV(o) ? `variable star, ${o.var.max.toFixed(1)} to ${o.var.min.toFixed(1)}` : 'star';
function chip(k) {
  ensure(); $('q').value = ''; const hi = o => scene.stars[o.i][2] > .25;
  results = k === 'm' ? [...SHOWERS].filter(o => scene.showers.includes(o)) : Cat.stars.filter(o => hi(o) && (k === 'd' ? good2(o) : goodV(o))).sort((a, b) => k === 'd' ? a.mag + a.dbl.mag - b.mag - b.dbl.mag : (a.var.max - 2 * (a.var.min - a.var.max)) - (b.var.max - 2 * (b.var.min - b.var.max))).slice(0, 12); listFound(k === 'm' ? 'No shower is active on this date.' : 'None of the easy ones are well placed right now.');
}
const LETTER = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ι: 'iota', κ: 'kappa', λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', ο: 'omicron', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', υ: 'upsilon', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega' };
function starAlias(o) {                         // Delta Cephei, δ Cep, 61 Cygni, HIP 110991
  if (o.al) return o.al; const c = Cat.cons.find(q => q.id === o.con), w = o.des.replace(/^[α-ω]/, m => LETTER[m] || m); return o.al = ['', `hip ${o.hip}`, ...(c && o.des ? [w, w.replace(/^([a-z]{2,})[\d¹²³⁴⁵⁶⁷⁸⁹]+$/, '$1'), o.des, o.des.replace(/^([α-ω])[\d¹²³⁴⁵⁶⁷⁸⁹]+$/, '$1')].flatMap(n => [`${n} ${c.gen}`, `${n} ${c.id}`]).map(plain) : [])];
}
const alias = o => o.k === 'star' ? starAlias(o) : o.m ? ['', `m${o.m}`, `m ${o.m}`, `messier ${o.m}`, plain(o.desig), plain(o.desig).replace(' ', '')] : [], rank = (o, q) => alias(o).includes(q) || plain(o.name) === q ? 0 : plain(o.name).startsWith(q) ? 1 : 2;
function find() {
  const q = plain($('q').value.trim()), all = [...BODIES, ...JMOONS, ...SHOWERS, ...Cat.cons, ...DSO, ...Cat.stars];
  results = q ? all.filter(o => plain(o.name + ' ' + (o.en || '') + alias(o).join(' | ')).includes(q)).sort((a, b) => rank(a, q) - rank(b, q)).slice(0, 12) : [...BODIES.slice(1), ...['Ori', 'UMa', 'Cru'].map(i => Cat.cons.find(c => c.id === i)), DSO[0], DSO[1]];
  ensure();
  listFound();
}
function listFound(none) {
  $('found').innerHTML = results.map((o, i) => { const v = where(o, scene); return `<button type="button" data-i="${i}">${esc(title(o))} <small>${o.k === 'con' ? 'constellation' : o.k === 'star' ? starSmall(o) : o.k === 'shower' ? 'meteor shower' : o.k === 'jmoon' ? 'moon of Jupiter' : o.type ? esc(o.type.toLowerCase()) : o.name === 'Moon' || o.name === 'Sun' ? '' : 'planet'}, ${v[2] > 0 ? 'up in the ' + dirName(azOf(v)) : 'below the horizon'}</small></button>`; }).join('') || `<p class="fine">${none || 'Nothing by that name. Try a planet, a constellation or a bright star.'}</p>`;
}
function famous(f) {
  stopTour(); toggleRun(false); shut(); if (f.p) setPlace(typeof f.p === 'string' ? PLACES.find(p => p.name === f.p) : f.p);
  let u = f.u ?? fromLocal(...f.d, S.place); if (f.peak) u = Astronomy.SearchLocalSolarEclipse(Astronomy.MakeTime(u - 5), new Astronomy.Observer(S.place.lat, S.place.lon, 0)).peak.time.ut;
  setTime(u, true); ensure();
  const o = f.o === 'dir' ? { k: 'dir', az: f.az, alt: f.alt } : f.o === 'pole' ? (S.place.lat < 0 ? { k: 'dir', az: 180, alt: Math.max(5, -S.place.lat) } : poleStar(scene).star) : BODIES.find(b => b.name === f.o) || Cat.stars.find(s => s.name === f.o);
  lookAt(o, f.fov); showCard(f.t, `${dateText(S.ut, S.place)}, ${hm(S.ut, S.place)}, ${placeName(S.place)}`, f.n);
}
function tonight() { stopTour(); toggleRun(false); setTime(bestTime(nowUT())); }
function applyDate() {
  const d = +$('dd').value, m = +$('dm').value, yy = +$('dy').value, y = $('de').value === 'BC' ? 1 - yy : yy, [h, mi] = ($('dt').value || '21:00').split(':').map(Number), c = fromDays(toDays(y, m, d));
  const bad = !Number.isInteger(yy) || yy < 1 || yy > 3000 ? 'Choose a year from 3000 BC to AD 3000.' : !Number.isInteger(d) || c.d !== d || c.m !== m ? (yy === 1582 && m === 10 && d > 4 && d < 15 ? '5 to 14 October 1582 were skipped when the calendar changed.' : `${MONTHS[m - 1]} ${yearText(y)} has no day ${$('dd').value || 'like that'}.`) : '';
  $('derr').hidden = !bad; $('derr').textContent = bad; if (bad) return; stopTour(); toggleRun(false); setTime(fromLocal(y, m, d, h + mi / 60, S.place)); shut();
}
function jump(n, unitName) {
  stopTour(); if (unitName === 'day') setTime(S.ut + n); else { const l = toLocal(S.ut, S.place); let y = l.y, m = l.m; if (unitName === 'month') { m += n; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } } else y += n; let d = l.d; while (d > 28 && fromDays(toDays(y, m, d)).m !== m) d--; setTime(fromLocal(y, m, d, l.f * 24, S.place)); }
  $('date').hidden = true; open('date', opener);
}

/* ---------- input ---------- */
const ptr = new Map(); let moved = 0, gap = 0;
function pan(dx, dy) { const k = S.view.fov / Math.min(innerWidth, innerHeight * .75); anim = null; S.view = fixView({ az: S.view.az - dx * k / Math.max(.25, Math.cos(S.view.alt * D2R)), alt: S.view.alt + dy * k, fov: S.view.fov }); dirty = true; }
function zoom(f) { anim = null; S.view = fixView({ ...S.view, fov: S.view.fov * f }); dirty = true; }
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; gap = 0; });
cv.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.hypot(dx, dy);
  if (ptr.size === 1) { if (moved > 4) pan(dx, dy); } else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / d); gap = d; moved = 99; }
});
cv.addEventListener('pointerup', e => {
  ptr.delete(e.pointerId); gap = 0; if (moved > 6) return; let best = null, bs = 1e9;
  for (const [x, y, m, o] of hits) { const d = Math.hypot(x - e.clientX, y - e.clientY), r = o.k === 'con' ? 30 : 22; if (d < r && d + m * 2.5 < bs) { bs = d + m * 2.5; best = o; } }
  if (best) pick(best); else { shut(); if (!tour && !anchor) hideCard(); }
});
cv.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); gap = 0; });
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0018)); }, { passive: false });
cv.addEventListener('keydown', e => { const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]; if (k) pan(...k); else if (e.key === '+' || e.key === '=') zoom(.8); else if (e.key === '-') zoom(1.25); else return; e.preventDefault(); });
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (document.querySelector('.panel:not([hidden])')) { shut(); opener?.focus(); } else if (tour) stopTour(); else hideCard(); });
addEventListener('resize', () => { dirty = true; drawStrip(); if (!$('compare').hidden) compare(); });
$('time').addEventListener('input', e => { toggleRun(false); if (tour) stopTour(); setTime(getNight().start + e.target.value / 1440, true); });
$('tour').onclick = startTour; $('tonight').onclick = tonight; $('play').onclick = () => { clearTimeout(autoT); Voice.hush(); $('auto').checked = false; toggleRun(!run); };
$('next').onclick = () => { if (step === tour.length - 1) return stopTour(); step++; showStep(); }; $('prev').onclick = () => { step--; showStep(); };
$('auto').onchange = () => { if (tour && !($('voice').checked && Voice.can && speechSynthesis.speaking)) narrate(); };
$('voice').onchange = () => { $('vnote').hidden = true; save(); narrate(); };
$('music').onclick = () => music(!Music.on);
$('tune').innerHTML = Object.entries(TUNES).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join('');
$('tune').onchange = e => { Music.pick(e.target.value); if (!Music.on) music(true); save(); };
$('vol').oninput = e => { Music.volume = e.target.value / 100; Music.level(.3); save(); };
$('vname').onchange = e => { Voice.name = e.target.value; save(); if (tour) narrate(); else Voice.say('Hello. I will be your guide to the sky.', () => {}, () => {}); };
if (Voice.can) speechSynthesis.addEventListener?.('voiceschanged', voices);
addEventListener('pagehide', () => Voice.hush()); $('mini').onclick = () => { const s = $('card').classList.toggle('mini'); $('mini').textContent = s ? '+' : '−'; $('mini').setAttribute('aria-label', s ? 'Show text' : 'Hide text'); $('mini').title = s ? 'Show text' : 'Hide text'; $('mini').setAttribute('aria-expanded', !s); dirty = true; };
$('x').onclick = () => tour ? stopTour() : hideCard();
$('where').onclick = e => open('place', e.currentTarget); $('when').onclick = e => open('date', e.currentTarget);
for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => open(b.dataset.open, b);
for (const b of document.querySelectorAll('.shut')) b.onclick = () => { shut(); opener?.focus(); };
$('cityq').oninput = cities; $('q').oninput = find; $('q').onkeydown = e => { if (e.key === 'Enter' && results[0]) pick(results[0], true); };
$('cities').onclick = e => { const b = e.target.closest('button'); if (b) { setPlace(PLACES.find(p => p.name === b.dataset.p)); shut(); } };
$('found').onclick = e => { const b = e.target.closest('button'); if (b) pick(results[b.dataset.i], true); };
$('map').onclick = e => { const r = $('map').getBoundingClientRect(); setPlace({ lat: clamp(90 - (e.clientY - r.top) / r.height * 180, -89.9, 89.9), lon: (e.clientX - r.left) / r.width * 360 - 180 }); $('lat').value = S.place.lat.toFixed(2); $('lon').value = S.place.lon.toFixed(2); };
$('setll').onclick = () => { const la = $('lat'), lo = $('lon'); if (!la.value || !lo.value || !la.reportValidity() || !lo.reportValidity()) return; setPlace({ lat: clamp(+la.value, -89.99, 89.99), lon: +lo.value }); shut(); };
$('dm').innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join(''); $('setd').onclick = applyDate;
$('jumps').innerHTML = [[-1, 'day'], [1, 'day'], [-1, 'month'], [1, 'month'], [-1, 'year'], [1, 'year'], [-100, 'century'], [100, 'century']].map(([n, u]) => `<button type="button" data-n="${n}" data-u="${u}">${n < 0 ? 'Back' : 'Forward'} a ${u}</button>`).join('');
$('jumps').onclick = e => { const b = e.target.closest('button'); if (b) jump(+b.dataset.n, b.dataset.u); };
$('famous').innerHTML = FAMOUS.map((f, i) => `<button type="button" data-i="${i}">${esc(f.t)}<br><small>${esc(f.s)}${f.p ? ', ' + esc(f.p.name || f.p) : ''}</small></button>`).join('');
$('famous').onclick = e => { const b = e.target.closest('button'); if (b) famous(FAMOUS[b.dataset.i]); };
$('showers').onclick = e => { const b = e.target.closest('button'); if (b) goShower(SHOWERS[b.dataset.i], +b.dataset.p); };
for (const b of document.querySelectorAll('[data-chip]')) b.onclick = () => chip(b.dataset.chip);
$('checks').innerHTML = LAYERS.map(l => `<label class="chk"><input type="checkbox" id="l-${l[0]}">${l[1]}</label>`).join('');
$('checks').onchange = e => { S.on[e.target.id.slice(2)] = e.target.checked; S.view = fixView(S.view); dirty = true; $('sci').hidden = !S.on.sci; save(); };
$('more').onclick = () => { const s = $('data').hidden; $('data').hidden = !s; $('more').setAttribute('aria-expanded', s); $('more').textContent = s ? 'Hide data' : 'Observing data'; refresh(); dirty = true; };
$('zoom').onclick = () => { const f = zoomFov(focus), inn = S.view.fov > f * 1.3; lookAt(focus, inn ? f : 60); $('zoom').textContent = inn ? 'Zoom out' : 'Zoom in'; };
$('metplay').onclick = () => mets ? stopMeteors() : playMeteors();
$('meas').onclick = () => { anchor = anchor === focus ? null : focus; refresh(); dirty = true; };
$('dark').onchange = e => { S.dark = +e.target.value; if (mode) refresh(); dirty = true; save(); };
$('ca').onchange = e => { const p = PLACES.find(p => p.name === e.target.value); if (p) { setPlace(p); render(); } }; $('cb').onchange = e => { S.other = e.target.value; save(); compare(); };
for (const r of document.querySelectorAll('[name=cm]')) r.onchange = compare;

/* ---------- start ---------- */
const hot = window.claude?.hot;
async function boot(d) {
  try {
    const get = f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r; });
    const [a, b, c, l, bd, ms, dt] = await Promise.all([get('data/stars.csv').then(r => r.text()), get('data/milkyway.csv').then(r => r.text()), get('data/constellations.json').then(r => r.json()), get('data/land.json').then(r => r.json()), get('data/borders.json').then(r => r.json()), get('data/messier.csv').then(r => r.text()), get('data/details.csv').then(r => r.text())]);
    if (!window.Astronomy) throw Error('Astronomy Engine'); loadCatalogue(a, b, c, l, bd, ms, dt); $('land').setAttribute('d', l.join(''));
  } catch (e) { $('load').textContent = `The star data didn’t load (${e.message}). Check your connection and reload the page.`; return; }
  for (const c of Cat.cons) CONABBR[c.name] = c.id;
  const old = store.get(); let tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz === 'Asia/Calcutta') tz = 'Asia/Kolkata';
  const named = p => p && (PLACES.find(q => q.name === p.name) || (Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null));
  S.place = named(d?.place) || named(old.place) || PLACES.find(p => p.tz === tz) || PLACES[0];
  Object.assign(S.on, old.on); S.dark = old.dark || 6.3; S.other = PLACES.some(p => p.name === old.other) ? old.other : S.place.lat < 0 ? 'London' : 'Sydney';
  const so = old.sound || {}; S.music = so.music; Music.tune = TUNES[so.tune] ? so.tune : 'orbit'; Music.volume = Number.isFinite(so.vol) ? clamp(so.vol, 0, 1) : .6; Voice.name = so.name || ''; $('voice').checked = so.voice !== false; $('tune').value = Music.tune; $('vol').value = Music.volume * 100; voices();
  for (const k in S.on) if ($('l-' + k)) $('l-' + k).checked = S.on[k]; $('dark').value = S.dark;
  S.ut = Number.isFinite(d?.ut) ? d.ut : bestTime(nowUT()); ensure(); const mo = scene.bodies.Moon.v, face = S.place.lat < 0 ? 0 : 180, turn = altOf(mo) > 5 ? clamp((azOf(mo) - face + 540) % 360 - 180, -55, 55) : 0;   // open with the Moon in view
  S.view = d?.view || fixView({ az: face + turn, alt: 34, fov: 100 });
  $('load').hidden = true; hot?.snapshot?.(() => ({ place: S.place, ut: S.ut, view: S.view }));
  document.fonts?.ready.then(() => { dirty = true; }); requestAnimationFrame(frame);
}
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
