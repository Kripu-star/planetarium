// Sound: ambient music composed live by the page, and a spoken tour guide.
// The music is original and generated from the chords below, so there are no recordings and nothing to license.
const TUNES = {
  orbit: { name: 'Slow orbit', bar: 10, chords: [[38, 57, 62, 66, 69], [35, 54, 62, 66, 73], [43, 55, 59, 66, 69], [33, 57, 59, 64, 71]], bells: [74, 76, 78, 81, 83, 86], notes: 4, pad: .05, bell: .05, bright: 900 },
  rain: { name: 'Moonlit rain', bar: 8, chords: [[33, 57, 60, 64, 71], [41, 53, 60, 64, 69], [36, 55, 59, 64, 67], [40, 55, 59, 62, 66]], bells: [69, 72, 74, 76, 79, 81, 84], notes: 11, pad: .035, bell: .036, bright: 700 },
  deep: { name: 'Deep space', bar: 16, chords: [[36, 48, 55, 58, 63], [32, 51, 56, 60, 67], [29, 48, 53, 56, 63], [31, 50, 55, 60, 62]], bells: [67, 70, 72, 75, 79], notes: 2, pad: .06, bell: .045, bright: 480 },
};
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

function soundStage(ctx) {                      // music -> gentle echoing hall -> limiter
  const out = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), hall = ctx.createConvolver(), lim = ctx.createDynamicsCompressor();
  const n = Math.floor(ctx.sampleRate * 4.5), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += .35 * ((Math.random() * 2 - 1) - y); d[i] = y * Math.pow(1 - i / n, 3); } }
  hall.buffer = ir; dry.gain.value = .7; wet.gain.value = .8; lim.threshold.value = -14; lim.ratio.value = 6;
  const bus = ctx.createGain(); bus.connect(dry); bus.connect(hall); hall.connect(wet); dry.connect(out); wet.connect(out); out.connect(lim); lim.connect(ctx.destination);
  return { bus, out };
}
function playBar(ctx, bus, tune, i, t) {        // one chord, fading into the next, with a few bell notes on top
  const q = tune.chords[i % tune.chords.length], L = tune.bar;
  q.forEach((m, k) => {
    const g = ctx.createGain(), f = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), top = k ? tune.pad : tune.pad * 1.7;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + L * .4); g.gain.setValueAtTime(top, t + L * .7); g.gain.linearRampToValueAtTime(0, t + L * 1.35);
    f.type = 'lowpass'; f.frequency.setValueAtTime(tune.bright * .5, t); f.frequency.linearRampToValueAtTime(tune.bright, t + L * .6); f.frequency.linearRampToValueAtTime(tune.bright * .45, t + L * 1.35);
    pan.pan.value = k ? (k % 2 ? -.45 : .45) * k / 4 : 0; f.connect(g); g.connect(pan); pan.connect(bus);
    for (const cents of k ? [-5, 5] : [0]) { const o = ctx.createOscillator(); o.type = k ? 'triangle' : 'sine'; o.frequency.value = hz(m); o.detune.value = cents; o.connect(f); o.start(t); o.stop(t + L * 1.4); }
  });
  for (let k = 0; k < tune.notes; k++) {
    const at = t + (k + Math.random() * .7) * L / tune.notes, f = hz(tune.bells[Math.floor(Math.random() * tune.bells.length)]), v = tune.bell * (.5 + Math.random() * .5), pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.4 - .7; pan.connect(bus);
    for (const [mult, amp, len] of [[1, 1, 3.4], [2.01, .28, 1.9], [3.02, .1, .9]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * mult; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v * amp, at + .015); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g); g.connect(pan); o.start(at); o.stop(at + len + .05); }
  }
}

const Music = {
  on: false, tune: 'orbit', volume: .6, soft: false, ctx: null,
  level(sec = 1.2) { if (!this.ctx) return; const g = this.out.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(this.on ? this.volume * (this.soft ? .35 : 1) : 0, t, sec / 3); },
  start() {                                     // must be called from a click
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
    if (!this.ctx) { this.ctx = new A(); Object.assign(this, soundStage(this.ctx)); this.out.gain.value = 0; this.bar = 0; this.next = 0; }
    clearTimeout(this.sleep); this.ctx.resume(); this.on = true; this.level(2.5); clearInterval(this.timer); this.fill(); this.timer = setInterval(() => this.fill(), 1000); return true;
  },
  fill() { const t = this.ctx.currentTime; if (this.next < t) this.next = t + .1; while (this.next < t + 6) { const T = TUNES[this.tune]; playBar(this.ctx, this.bus, T, this.bar++, this.next); this.next += T.bar; } },
  stop() { this.on = false; this.level(1); clearInterval(this.timer); this.sleep = setTimeout(() => this.ctx && !this.on && this.ctx.suspend(), 1800); },
  pick(id) {                                    // cross-fade: the old hall rings out while the new tune starts
    this.tune = id; if (!this.ctx) return; const old = this.out, t = this.ctx.currentTime; old.gain.cancelScheduledValues(t); old.gain.setTargetAtTime(0, t, .4); setTimeout(() => old.disconnect(), 3000);
    Object.assign(this, soundStage(this.ctx)); this.out.gain.value = 0; this.bar = 0; this.next = 0; if (this.on) { this.level(2.5); this.fill(); }
  },
};

// Symbols a speech engine reads badly, in words
function spoken(t) {
  return t.replace(/(\d) ?± ?(\d)/g, '$1 plus or minus $2').replace(/°/g, ' degrees').replace(/(\d)″/g, '$1 arcseconds').replace(/(\d)′/g, '$1 arcminutes').replace(/\bM(\d+)\b/g, 'Messier $1').replace(/−|(?<=\s)-(?=\d)/g, 'minus ').replace(/–/g, ' ').replace(/[“”()]/g, ' ').replace(/\b0(\d):(\d\d)\b/g, '$1:$2').replace(/\s+/g, ' ').trim();
}
const Voice = {
  can: 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window, name: '', run: 0,
  list() { return this.can ? speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)) : []; },
  say(text, done, fail) {                       // one sentence at a time: some browsers cut off long speech
    this.hush(); if (!this.can) return fail(); const id = this.run, parts = spoken(text).match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?](?=\S)[^.!?]*)*[.!?]*/g) || [], v = this.list().find(q => q.name === this.name); let i = 0, heard = false;
    const end = ok => { if (id !== this.run) return; this.run++; clearTimeout(this.watch); Music.soft = false; Music.level(); ok ? done() : fail(); };
    const step = () => {
      if (id !== this.run) return; if (i >= parts.length) return end(true);
      const u = this.now = new SpeechSynthesisUtterance(parts[i++].trim()); u.lang = v ? v.lang : 'en-US'; if (v) u.voice = v; u.rate = .95;
      u.onstart = () => { heard = true; clearTimeout(this.watch); }; u.onend = step; u.onerror = () => { if (id === this.run) end(false); }; speechSynthesis.speak(u);
    };
    Music.soft = true; Music.level(.6); this.watch = setTimeout(() => { if (!heard) { if (id === this.run) speechSynthesis.cancel(); end(false); } }, 5000); step();
  },
  hush() { this.run++; clearTimeout(this.watch); if (this.can) speechSynthesis.cancel(); if (Music.soft) { Music.soft = false; Music.level(); } },
};
