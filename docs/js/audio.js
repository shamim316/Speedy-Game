// All sound is synthesised here. No audio files are loaded.
export const SONGS = [
  { id: 'carbon', name: 'Carbon Pulse', genre: 'Techno', bpm: 138 },
  { id: 'overrun', name: 'Overrun', genre: 'Techno / breakbeat', bpm: 146 },
  { id: 'gravel', name: 'Gravel Teeth', genre: 'Rock', bpm: 148 },
  { id: 'burnmap', name: 'Burn the Map', genre: 'Rock', bpm: 168 },
  { id: 'lastexit', name: 'Last Exit Glow', genre: 'Synthwave', bpm: 106 },
  { id: 'coastline', name: 'Chrome Coastline', genre: 'Synthwave', bpm: 120 },
  { id: 'dhol', name: 'Dhol Drive', genre: 'South Asian-inspired', bpm: 104 },
  { id: 'monsoon', name: 'Monsoon Express', genre: 'South Asian-inspired', bpm: 128 },
];
const hz = m => 440 * 2 ** ((m - 69) / 12), on = (p, s) => p[s % p.length] !== '.', at = (a, s) => a[s % a.length];

export class Audio {
  constructor() { this.vol = { music: 0.7, sfx: 0.8 }; this.song = null; this.int = 0.3; }
  start() {   // call from a tap or key press
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.ctx = new AC({ latencyHint: 'interactive' }); c.resume();
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 6; lim.connect(c.destination);
    this.mus = c.createGain(); this.sfx = c.createGain(); this.mus.connect(lim); this.sfx.connect(lim); this.setVol();
    const n = this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate); for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * (1 - i / e.length) ** 3; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.35; this.rev.connect(rg).connect(this.mus);
    this.dly = c.createDelay(1); const fb = c.createGain(), dg = c.createGain(); fb.gain.value = 0.36; dg.gain.value = 0.3; this.dly.connect(fb).connect(this.dly); this.dly.connect(dg).connect(this.mus);
    const ws = this.dist = c.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 9) * 0.8; } ws.curve = cv; ws.oversample = '2x';
    const cab = c.createBiquadFilter(), hp = c.createBiquadFilter(), gg = c.createGain(); cab.type = 'lowpass'; cab.frequency.value = 3600; hp.type = 'highpass'; hp.frequency.value = 90; gg.gain.value = 0.3; ws.connect(cab).connect(hp).connect(gg).connect(this.mus); gg.connect(this.rev);
    this.plucks = new Map(); this.engineNodes(); this.timer = setInterval(() => this.sched(), 40); if (this.song) this.play(this.song.id);
  }
  setVol() { if (!this.ctx) return; this.mus.gain.value = this.vol.music * 0.62; this.sfx.gain.value = this.muted ? 0 : this.vol.sfx * 0.8; }
  suspend(v) { this.muted = v; this.setVol(); }

  // Engine, tyres, wind, siren: running all the time, driven by car()
  engineNodes() {
    const c = this.ctx, G = v => { const g = c.createGain(); g.gain.value = v; return g; }, e = this.e = {};
    e.out = G(0); e.f = c.createBiquadFilter(); e.f.type = 'lowpass'; e.f.Q.value = 2; e.sh = c.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.6); e.sh.curve = cv; e.sh.connect(e.f).connect(e.out).connect(this.sfx);
    e.o = [['sawtooth', 1, 0.42], ['square', 0.5, 0.34], ['sawtooth', 2.01, 0.16], ['triangle', 0.25, 0.4]].map(([t, m, g]) => { const o = c.createOscillator(), q = G(g); o.type = t; o.connect(q).connect(e.sh); o.start(); return { o, m, q }; });
    e.am = G(0.7); e.lfo = c.createOscillator(); e.lfo.type = 'square'; e.lg = G(0); e.lfo.connect(e.lg).connect(e.out.gain); e.lfo.start();
    const loop = (type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = G(0); s.buffer = this.noiseBuf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g).connect(this.sfx); s.start(); return { b, g }; };
    e.skid = loop('bandpass', 1500, 5); e.wind = loop('bandpass', 500, 0.5); e.dirt = loop('lowpass', 260, 0.7); e.whine = c.createOscillator(); e.wg = G(0); e.whine.type = 'triangle'; e.whine.connect(e.wg).connect(this.sfx); e.whine.start();
    e.sir = c.createOscillator(); e.sir.type = 'square'; e.sf = c.createBiquadFilter(); e.sf.type = 'bandpass'; e.sf.frequency.value = 1100; e.sg = G(0); e.sir.connect(e.sf).connect(e.sg).connect(this.sfx); e.sir.start();
    const l = c.createOscillator(), lg = G(280); l.type = 'triangle'; l.frequency.value = 0.55; l.connect(lg).connect(e.sir.frequency); e.sir.frequency.value = 880; l.start();
  }
  setEngine(kind) { this.kind = kind; }
  car(d) {
    this.int += (d.intensity - this.int) * 0.02; if (!this.ctx) return; const t = this.ctx.currentTime, e = this.e, S = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k);
    const K = { v12: [62, 330, 1, 0], v8: [38, 170, 1.15, 0], i4: [48, 235, 0.8, 0], diesel: [30, 105, 1.2, 0.03], putt: [34, 120, 1, 0.12], turbine: [90, 190, 0.35, 0] }[this.kind] || [50, 230, 1, 0], f = K[0] + (K[1] - K[0]) * d.rpm;
    for (const o of e.o) S(o.o.frequency, f * o.m, 0.03); S(e.f.frequency, 240 + d.rpm * 1700 + d.load * 1500, 0.05); S(e.out.gain, (0.085 + d.load * 0.075 + d.rpm * 0.03) * K[2]); S(e.lg.gain, K[3] * (0.4 + d.load * 0.4)); S(e.lfo.frequency, 9 + d.rpm * 22);
    S(e.whine.frequency, this.kind === 'turbine' ? 500 + d.rpm * 2300 : f * 7); S(e.wg.gain, this.kind === 'turbine' ? 0.05 * (0.4 + d.load) : 0.004 * d.load);
    S(e.skid.g.gain, d.skid * 0.3, 0.05); S(e.skid.b.frequency, 1100 + d.speed * 11); S(e.wind.g.gain, Math.min(0.24, (d.speed / 90) ** 2 * 0.22) * (d.tunnel ? 1.6 : 1)); S(e.wind.b.frequency, 320 + d.speed * 9); S(e.dirt.g.gain, d.off * 0.6); S(e.sg.gain, d.siren * 0.11, 0.1);
  }
  quiet() { if (!this.ctx) return; const t = this.ctx.currentTime, e = this.e; for (const g of [e.out, e.lg, e.wg, e.skid.g, e.wind.g, e.dirt.g, e.sg]) g.gain.setTargetAtTime(0, t, 0.05); }

  // One-shot building blocks
  tone(o) {
    const c = this.ctx, t = o.t ?? c.currentTime, d = o.d || 0.2, g = c.createGain(), v = o.v ?? 0.2, a = o.a ?? 0.004; let last = g;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (o.hold) g.gain.setValueAtTime(v, t + d * o.hold); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    if (o.cut) { const f = c.createBiquadFilter(); f.type = o.ft || 'lowpass'; f.Q.value = o.q || 1; f.frequency.setValueAtTime(o.cut, t); if (o.cut2) f.frequency.exponentialRampToValueAtTime(o.cut2, t + d * (o.cd || 0.8)); g.connect(f); last = f; }
    for (const det of o.det || [0]) { const s = c.createOscillator(); s.type = o.w || 'sawtooth'; s.frequency.setValueAtTime(o.f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.fd || d)); s.detune.value = det; if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.6; lg.gain.value = o.vib; l.connect(lg).connect(s.detune); l.start(t); l.stop(t + d); } s.connect(g); s.start(t); s.stop(t + d + 0.02); }
    last.connect(o.out || this.sfx); if (o.rev) last.connect(this.rev); if (o.dly) last.connect(this.dly);
  }
  hiss(o) {
    const c = this.ctx, t = o.t ?? c.currentTime, d = o.d || 0.1, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = o.ft || 'highpass'; f.frequency.setValueAtTime(o.f || 6000, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + d); f.Q.value = o.q || 0.8;
    g.gain.setValueAtTime(o.v ?? 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(o.out || this.sfx); if (o.rev) g.connect(this.rev); s.start(t, Math.random()); s.stop(t + d + 0.02);
  }
  // Plucked string (Karplus-Strong), rendered once per pitch then reused
  pluck(m, o) {
    const c = this.ctx, key = m + (o.buzz ? 'b' : ''); let b = this.plucks.get(key);
    if (!b) { const sr = c.sampleRate, n = sr * 1.3 | 0, N = Math.max(2, Math.round(sr / hz(m))), ring = new Float32Array(N); b = c.createBuffer(1, n, sr); const d = b.getChannelData(0); for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1; let p = 0; for (let i = 0; i < n; i++) { const q = (p + 1) % N, v = (ring[p] + ring[q]) * 0.498; d[i] = o.buzz ? Math.tanh(ring[p] * 3) * 0.6 : ring[p]; ring[p] = v; p = q; } this.plucks.set(key, b); }
    const s = c.createBufferSource(), g = c.createGain(), t = o.t, d = o.d || 0.5; s.buffer = b; if (o.bend) { s.playbackRate.setValueAtTime(2 ** (-o.bend / 12), t); s.playbackRate.linearRampToValueAtTime(1, t + 0.09); }
    g.gain.setValueAtTime(o.v ?? 0.3, t); g.gain.setValueAtTime(o.v ?? 0.3, t + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + d); s.connect(g).connect(o.out || this.mus); if (o.rev) g.connect(this.rev); if (o.dly) g.connect(this.dly); s.start(t); s.stop(t + d + 0.02);
  }

  // Effects
  beep(hi) { if (this.ctx) this.tone({ f: hi ? 1046 : 523, w: 'square', d: hi ? 0.5 : 0.2, v: 0.14, cut: 3000 }); }
  shift() { if (this.ctx) this.hiss({ f: 900, ft: 'bandpass', d: 0.07, v: 0.16 }); }
  thud(v, d = 1) { if (this.ctx && d > 0.03) { this.tone({ f: 120, f2: 34, w: 'sine', d: 0.35, v: 0.6 * v * d }); this.hiss({ f: 400, ft: 'lowpass', d: 0.2, v: 0.35 * v * d }); } }
  crash(v, d = 1) { if (!this.ctx || v * d < 0.03 || this.ctx.currentTime - (this.lc || 0) < 0.06) return; this.lc = this.ctx.currentTime; this.hiss({ f: 2600, f2: 300, ft: 'lowpass', d: 0.18 + v * 0.45, v: 0.6 * v * d }); this.tone({ f: 170, f2: 45, w: 'triangle', d: 0.22, v: 0.5 * v * d }); for (const f of [743, 1130, 1722]) this.tone({ f: f * (0.9 + Math.random() * 0.2), w: 'square', d: 0.12 + v * 0.2, v: 0.035 * v * d }); }
  token() { if (this.ctx) { const t = this.ctx.currentTime; [79, 83, 86, 91].forEach((m, i) => this.tone({ t: t + i * 0.07, f: hz(m), w: 'triangle', d: 0.35, v: 0.2 })); } }
  radio() { if (this.ctx) { const t = this.ctx.currentTime; this.hiss({ t, f: 1800, ft: 'bandpass', q: 3, d: 0.3, v: 0.25 }); this.tone({ t: t + 0.05, f: 1250, w: 'square', d: 0.1, v: 0.06 }); this.tone({ t: t + 0.18, f: 940, w: 'square', d: 0.14, v: 0.06 }); } }
  finish(win) { if (this.ctx) { const t = this.ctx.currentTime; (win ? [67, 72, 76, 79, 84] : [72, 69, 65, 62]).forEach((m, i) => this.tone({ t: t + i * 0.13, f: hz(m), w: 'sawtooth', det: [-6, 6], cut: 3000, d: 0.6, v: 0.13 })); } }
  gadget(k, v = 1) {
    if (!this.ctx || v < 0.05) return; const t = this.ctx.currentTime, T = o => this.tone({ ...o, v: (o.v || 0.2) * v }), H = o => this.hiss({ ...o, v: o.v * v });
    if (k === 'nitro' || k === 'glide' || k === 'shield') { H({ f: 500, f2: 4200, ft: 'bandpass', d: 1.5, v: 0.5 }); T({ f: 90, f2: 320, d: 0.9, cut: 900, v: 0.22 }); }
    if (k === 'stomp') T({ f: 60, f2: 260, w: 'square', d: 0.4, cut: 700, v: 0.3 }); if (k === 'shock') { T({ f: 300, f2: 30, d: 0.8, cut: 900, v: 0.5 }); H({ f: 3000, f2: 100, ft: 'lowpass', d: 0.7, v: 0.5 }); }
    if (k === 'horn') [76, 79, 81, 79, 83, 81, 79, 76].forEach((m, i) => T({ t: t + i * 0.11, f: hz(m), w: 'square', det: [0, 700], cut: 2600, d: 0.12, hold: 0.7, v: 0.12 }));
    if (k === 'freeze') [96, 91, 88, 84, 79].forEach((m, i) => T({ t: t + i * 0.05, f: hz(m), w: 'sine', d: 0.5, v: 0.14 })); if (k === 'ghost') T({ f: 220, f2: 660, w: 'sine', vib: 60, d: 1.1, v: 0.25 }); if (k === 'bales') H({ f: 700, ft: 'lowpass', d: 0.25, v: 0.5 }); if (k === 'juice') T({ f: 900, f2: 120, w: 'sine', d: 0.4, v: 0.3 });
  }

  // Music: 16 steps per bar, scheduled slightly ahead
  play(id) { this.song = SONGS.find(s => s.id === id) || null; this.step = 0; if (this.ctx) { this.next = this.ctx.currentTime + 0.12; this.dly.delayTime.value = this.song ? 60 / this.song.bpm * 0.75 : 0.3; } }
  sched() {
    if (!this.song || this.ctx.state !== 'running') return; if (this.next < this.ctx.currentTime - 0.3) this.next = this.ctx.currentTime + 0.05; const d = 60 / this.song.bpm / 4;
    while (this.next < this.ctx.currentTime + 0.16) { const s = this.step, sw = ['dhol'].includes(this.song.id) && s % 2 ? d * 0.26 : 0; this[this.song.id](s % 16, this.next + sw, Math.floor(s / 16), d); this.step++; this.next += d; }
  }
  kick(t, v = 0.7, f = 150) { this.tone({ t, f, f2: 42, fd: 0.09, w: 'sine', d: 0.28, v, out: this.mus }); this.hiss({ t, f: 2500, d: 0.012, v: v * 0.25, out: this.mus }); }
  snare(t, v = 0.35) { this.tone({ t, f: 210, f2: 130, w: 'triangle', d: 0.13, v: v * 0.8, out: this.mus }); this.hiss({ t, f: 1500, d: 0.17, v, out: this.mus, rev: true }); }
  clap(t, v = 0.3) { for (const o of [0, 0.011, 0.023]) this.hiss({ t: t + o, f: 1400, ft: 'bandpass', q: 1.2, d: o ? 0.16 : 0.03, v, out: this.mus, rev: o > 0.02 }); }
  hat(t, v = 0.1, d = 0.04) { this.hiss({ t, f: 8200, d, v, out: this.mus }); }
  crashCym(t) { this.hiss({ t, f: 4500, d: 1.4, v: 0.2, out: this.mus, rev: true }); }
  bass(t, m, d, o = {}) { this.tone({ t, f: hz(m), d, v: 0.24, cut: 700, cut2: 160, q: 5, out: this.mus, ...o }); }
  pad(t, ms, d, v = 0.035, cut = 1500) { for (const m of ms) this.tone({ t, f: hz(m), d, a: 0.25, hold: 0.7, v, det: [-9, 8], cut, out: this.mus, rev: true }); }
  power(t, m, d, v = 0.5) { for (const k of [0, 7, 12]) this.pluck(m + k, { t, d, v, out: this.dist }); }
  lead(t, m, d, o = {}) { this.tone({ t, f: hz(m), d, hold: 0.6, v: 0.085, w: 'square', cut: 2600, vib: 14, out: this.mus, rev: true, dly: true, ...o }); }

  carbon(s, t, b, d) {
    const I = this.int, sec = (b >> 3) % 4, brk = sec === 2 && b % 8 < 4, root = at([33, 33, 36, 31], b >> 1); if (s % 4 === 0 && !brk) this.kick(t, 0.75); if (s % 8 === 4 && !brk) this.clap(t, 0.26); if (s % 4 === 2) this.hat(t, 0.14, 0.09); if (I > 0.35 && s % 2) this.hat(t, 0.05);
    if (on('x.xx.xx.x.xx.xxx', s) && s % 4) this.bass(t, root + (s === 14 ? 12 : 0), d * 0.95, { cut: 500 + I * 1700, q: 9 }); const seq = [0, 12, 7, 0, 15, 12, 3, 7, 0, 12, 10, 7, 15, 3, 12, 19];
    if (sec > 0) this.tone({ t, f: hz(root + 24 + seq[(s + (b % 2) * 3) % 16]), d: d * 1.1, v: 0.06, cut: 600 + I * 2600 + 500 * Math.sin((b * 16 + s) / 40), cut2: 300, q: 11, out: this.mus, dly: s % 3 === 0 });
    if (s === 0 && (brk || sec === 3) && b % 2 === 0) this.pad(t, [root + 24, root + 27, root + 31, root + 34], d * 32, 0.035, 1900); if (brk && b % 4 === 3 && s > 7) this.snare(t, 0.08 + s * 0.015); if (s === 0 && b % 8 === 0) this.crashCym(t);
  }
  overrun(s, t, b, d) {
    const I = this.int, sec = (b >> 3) % 3, root = at([28, 28, 31, 26], b); if (on('x.....x...x..x..', s)) this.kick(t, 0.75, 170); if (on('....x..x.x..x..x', s)) this.snare(t, s % 4 ? 0.12 : 0.36); this.hat(t, s % 2 ? 0.05 : 0.11); if (on('x..x..x.', s)) this.bass(t, root, d * 2.6, { det: [-14, 13], cut: 280 + I * 900, cut2: 900, q: 6, v: 0.18 });
    if (sec && on('x..x..x...x.x...', s)) for (const k of [0, 3, 10]) this.tone({ t, f: hz(root + 36 + k + (b % 4 === 3 ? 2 : 0)), d: d * 1.4, v: 0.055, cut: 2800, cut2: 500, out: this.mus, dly: true, rev: true });
    if (sec === 2 && s % 2 === 0) this.lead(t, root + 48 + at([0, 7, 10, 12, 15, 12, 10, 3], s / 2), d * 1.4, { v: 0.045 }); if (s === 0 && b % 8 === 0) this.crashCym(t); if (b % 8 === 7 && s > 11) this.snare(t, 0.3);
  }
  gravel(s, t, b, d) {
    const sec = (b >> 2) % 6, cho = sec === 2 || sec === 5, half = sec === 4; if (cho) { const r = at([28, 31, 33, 26], b); if (s % 8 === 0 || s === 6) this.power(t, r + 12, d * (s === 6 ? 2 : 6)); if (s % 2 === 0) this.bass(t, r, d * 1.8, { cut: 900 }); if (s % 4 === 0) this.pluck(r + 36 + at([0, 3, 7, 5], (s / 4 + b) | 0), { t, d: d * 4, v: 0.16, out: this.dist }); }
    else { const rf = [0, null, 0, 3, null, 0, 5, null, 0, null, 0, 6, 5, null, 3, null], q = rf[s]; if (q !== null) { this.power(t, 28 + q + 12, d * (q ? 1.7 : 0.9), 0.45); this.bass(t, 28 + q, d * 1.2, { cut: 900 }); } }
    if (on(half ? 'x.........x.....' : cho ? 'x.x...x.x.x...x.' : 'x..x..x.x..x..x.', s)) this.kick(t, 0.7, 130); if (half ? s === 8 : s % 8 === 4) this.snare(t, 0.42); if (s % 2 === 0) this.hat(t, cho ? 0.13 : 0.09, cho ? 0.18 : 0.05); if (s === 0 && b % 4 === 0) this.crashCym(t); if (b % 8 === 7 && s > 9) this.snare(t, 0.22 + (s - 9) * 0.03);
  }
  burnmap(s, t, b, d) {
    const sec = (b >> 3) % 4, r = at(sec === 2 ? [33, 36, 31, 38] : [26, 26, 29, 24], b), I = this.int; if (s % 2 === 0) { const acc = on('x..x..x.', s / 2); this.power(t, r + 12, d * (acc ? 1.9 : 1.1), acc ? 0.55 : 0.28); this.bass(t, r + 0, d * 1.7, { cut: 1100, v: 0.2 }); }
    if (on('x.....x.x.x.....', s)) this.kick(t, 0.7, 130); if (s % 8 === 4) this.snare(t, 0.42); if (s % 2 === 0) this.hat(t, 0.08 + I * 0.05, 0.07); const L = [[0, 0], [3, 3], [6, 5], [10, 7], [12, 10], [14, 7]]; if (sec === 1 || sec === 3) for (const [k, n] of L) if (k === s) this.pluck(r + 36 + n + (b % 4 === 3 ? 2 : 0), { t, d: d * 3, v: 0.24, bend: n === 7 ? 2 : 0, out: this.dist }); if (s === 0 && b % 4 === 0) this.crashCym(t); if (b % 8 === 7 && s > 11) { this.snare(t, 0.35); this.kick(t, 0.4); }
  }
  lastexit(s, t, b, d) {
    const ch = at([[33, 0, 3, 7], [29, 4, 7, 11], [36, 0, 4, 7], [31, 0, 5, 7]], b >> 1), r = ch[0], sec = (b >> 3) % 4; if (s % 8 === 0) this.kick(t, 0.7); if (s % 16 === 8 || (b % 8 === 7 && s === 14)) { this.snare(t, 0.4); this.clap(t, 0.16); } if (s % 2 === 0) this.hat(t, 0.06); if (s % 2 === 0) this.bass(t, r + (s % 8 === 6 ? 12 : 0), d * 1.7, { cut: 420 + this.int * 900, det: [-7, 7], v: 0.15 });
    if (s === 0 && b % 2 === 0) this.pad(t, ch.slice(1).map(k => r + 24 + k), d * 32, 0.036, 1300 + this.int * 1200); if (sec > 0) this.tone({ t, f: hz(r + 36 + at([ch[1], ch[2], ch[3], 12], s) + (s % 8 > 3 ? 12 : 0)), d: d * 1.3, w: 'square', v: 0.026, cut: 2200, out: this.mus, dly: true });
    const M = [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 69, 4], [16, 71, 6], [22, 72, 2], [24, 74, 8], [32, 77, 6], [38, 76, 2], [40, 72, 4], [44, 74, 4], [48, 74, 8], [56, 71, 8]], q = (b % 4) * 16 + s; if (sec >= 2) for (const n of M) if (n[0] === q) this.lead(t, n[1], d * n[2], { w: 'sawtooth', det: [-8, 8], v: 0.055 });
  }
  coastline(s, t, b, d) {
    const ch = at([[38, 0, 4, 7], [35, 0, 3, 7], [31, 0, 4, 7], [33, 0, 4, 7]], b), r = ch[0], sec = (b >> 3) % 4; if (s % 4 === 0) this.kick(t, 0.68); if (s % 8 === 4) this.snare(t, 0.34); if (s % 4 === 2) this.hat(t, 0.13, 0.1); else this.hat(t, 0.04); if (s % 4) this.bass(t, r - (s % 4 === 1 ? 0 : 0) + (s % 4 === 3 ? 12 : 0), d * 0.95, { cut: 600 + this.int * 1300, v: 0.19 });
    if (on('x..x..x.x..x.x..', s)) for (const k of ch.slice(1)) this.tone({ t, f: hz(r + 24 + k), d: d * 2, v: 0.035, det: [-8, 8], cut: 2600, cut2: 700, out: this.mus, rev: true }); const M = [[0, 81, 3], [3, 78, 3], [6, 76, 2], [8, 78, 6], [16, 74, 3], [19, 76, 3], [22, 78, 8], [32, 79, 3], [35, 78, 3], [38, 74, 2], [40, 71, 6], [48, 73, 4], [52, 76, 4], [56, 81, 7]], q = (b % 4) * 16 + s; if (sec % 2) for (const n of M) if (n[0] === q) this.lead(t, n[1], d * n[2], { v: 0.05 }); if (s === 0 && b % 8 === 0) this.crashCym(t);
  }
  // Two-headed drum: low bend for the bass side, bright slap for the treble side
  dagga(t, v = 0.7) { this.tone({ t, f: 98, f2: 58, fd: 0.14, w: 'sine', d: 0.34, v, out: this.mus }); this.tone({ t, f: 196, f2: 90, w: 'triangle', d: 0.1, v: v * 0.3, out: this.mus }); }
  tilli(t, v = 0.3) { this.hiss({ t, f: 2300, ft: 'bandpass', q: 2.2, d: 0.06, v: v * 1.5, out: this.mus }); this.tone({ t, f: 430, f2: 370, w: 'triangle', d: 0.07, v, out: this.mus, rev: true }); }
  tabla(t, k, v = 0.3) { if (k === 'g') this.tone({ t, f: 78, f2: 132, fd: 0.18, w: 'sine', d: 0.4, v: v * 1.6, out: this.mus }); else { this.tone({ t, f: k === 'n' ? 392 : 330, w: 'sine', d: k === 'n' ? 0.28 : 0.07, v, out: this.mus, rev: true }); this.hiss({ t, f: 3000, ft: 'bandpass', d: 0.02, v, out: this.mus }); } }
  dhol(s, t, b, d) {
    const sec = (b >> 2) % 6, I = this.int, r = at([38, 38, 36, 38, 38, 41, 36, 38], b); if (on('x..x..x.x.....x.', s)) this.dagga(t, 0.72); if (on('x.xx.xx.x.xxx.xx', s)) this.tilli(t, s % 4 ? 0.17 : 0.3); if (s % 8 === 4) this.clap(t, 0.24); if (I > 0.3 && s % 2 === 0) this.hat(t, 0.06); if (on('x..x..x.x..x....', s)) this.bass(t, r - 12 + (s === 11 ? 5 : 0), d * 2, { cut: 700, v: 0.24, w: 'square' });
    const R = [0, null, 0, 7, null, 5, 4, null, 5, null, 4, 1, null, 1, 0, null], R2 = [12, null, 12, 10, null, 8, 7, null, 8, 7, 5, null, 4, 5, 4, 1], q = (b % 4 === 3 ? R2 : R)[s]; if (sec !== 3 && q !== null) this.pluck(62 + q, { t, d: d * 1.9, v: 0.3, buzz: true, bend: s % 8 === 3 ? 1 : 0, dly: true }); if (sec > 1 && s === 0) this.pad(t, [r + 12, r + 19, r + 24], d * 16, 0.03, 1100);
    if (sec >= 4) { const M = [[0, 74, 4], [4, 75, 2], [6, 78, 6], [12, 79, 4], [16, 81, 6], [22, 79, 2], [24, 78, 4], [28, 75, 4], [32, 79, 4], [36, 78, 2], [38, 75, 6], [44, 74, 4], [48, 75, 3], [51, 74, 9]], k = (b % 4) * 16 + s; for (const n of M) if (n[0] === k) this.lead(t, n[1], d * n[2], { w: 'sawtooth', cut: 1900, q: 3, vib: 26, v: 0.06 }); } if (b % 8 === 7 && s > 7) this.tilli(t, 0.32);
  }
  monsoon(s, t, b, d) {
    const sec = (b >> 3) % 4, I = this.int, r = at([36, 36, 34, 32], b >> 1); if (s % 4 === 0 && sec !== 2) this.kick(t, 0.62); if (s % 4 === 2) this.hat(t, 0.1, 0.07); const tb = 'g.nt.ng.n.tng.nt'[s]; if (tb !== '.') this.tabla(t, tb, 0.24); if (s % 8 === 4 && sec !== 2) this.clap(t, 0.17); if (s % 4 && sec !== 2) this.bass(t, r, d * 0.9, { cut: 500 + I * 1200, q: 6, v: 0.19 });
    if (s === 0 && b % 2 === 0) this.pad(t, [48, 55, 60], d * 32, 0.03, 900 + I * 900); const sc = [0, 1, 4, 5, 7, 8, 11, 12, 13, 16], P = [[4, 3, 2, 3, 4, 5, 4, 2], [7, 6, 5, 4, 5, 4, 3, 2], [2, 3, 4, 7, 6, 7, 8, 7], [4, 5, 4, 3, 2, 1, 2, 0]][b % 4]; if (sec && (s % 2 === 0 || (s === 13 && b % 2))) this.pluck(60 + sc[P[(s >> 1) % 8]], { t, d: d * 3, v: 0.24, buzz: true, bend: s % 8 === 0 ? 1 : 0, rev: true, dly: s % 4 === 0 }); if (sec === 3 && s % 4 === 0) this.lead(t, 72 + sc[P[(s >> 2) + 2]], d * 3.6, { w: 'triangle', v: 0.09, vib: 30 }); if (s === 0 && b % 8 === 0) this.crashCym(t);
  }
}
