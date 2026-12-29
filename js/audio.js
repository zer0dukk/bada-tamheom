// 모든 소리를 실시간으로 합성한다
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
export const MELODY = [62, 69, 67, 74, 72, 76, 81];
const CHORDS = [[38, 50, 57, 62, 65], [34, 46, 53, 62, 65], [41, 48, 57, 60, 67], [36, 48, 55, 62, 64]];
const DEEP = [[38, 45, 50, 57, 64], [36, 43, 50, 55, 62], [34, 41, 50, 57, 60], [33, 45, 52, 55, 62]];
export class Sound {
  constructor() { this.vol = .8; this.songs = 0; this.under = 0; this.deep = 0; this.next = 0; this.ci = 0; this.bell = 0; }
  start() {
    if (this.c) { this.c.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.master = g(this.vol, c.destination); const lim = c.createDynamicsCompressor(); lim.connect(this.master); this.out = lim;
    const len = c.sampleRate * 4.5, ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < len; i++) { const t = i / len; y += ((Math.random() * 2 - 1) - y) * (.7 - t * .55); d[i] = y * Math.pow(1 - t, 2.6); } }
    const rv = c.createConvolver(); rv.buffer = ir; this.rev = g(.9, rv); rv.connect(lim); this.music = g(.5, lim); this.music.connect(g(.7, this.rev)); this.fx = g(.8, lim); this.fx.connect(g(.35, this.rev));
    const nb = c.createBuffer(1, c.sampleRate * 5, c.sampleRate), nd = nb.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = b * 3.2; } for (let i = 0; i < 4000; i++) { const t = i / 4000; nd[i] = nd[i] * t + nd[nd.length - 4000 + i] * (1 - t); } this.noise = nb;
    const loop = (type, f, q, rate = 1) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.loopEnd = 5 - 4000 / c.sampleRate; s.playbackRate.value = rate; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const a = g(0, lim); s.connect(fl); fl.connect(a); s.start(0, Math.random() * 3); return { fl, a }; };
    this.sea = loop('lowpass', 700, .3, 1.6); this.wind = loop('bandpass', 520, .8, 2.2); this.hull = loop('bandpass', 1100, .5, 3); this.sub = loop('lowpass', 210, .6, .8); this.rain = loop('highpass', 2600, .3, 4); this.next = c.currentTime + .3;
  }
  setVol(v) { this.vol = v; if (this.c) this.master.gain.setTargetAtTime(v, this.c.currentTime, .1); }
  hush(on) { if (this.c) on ? this.c.suspend() : this.c.resume(); }
  tone(f, t, dur, vol, type = 'sine', att = .02, to = this.music, glide) {
    const c = this.c, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (glide) for (const [dt, q] of glide) o.frequency.exponentialRampToValueAtTime(q, t + dt);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + att); a.gain.setTargetAtTime(0, t + att + Math.max(0, dur - att) * .35, dur * .28); o.connect(a); a.connect(to); o.start(t); o.stop(t + dur * 2.2); return o;
  }
  voice(f, t, dur, vol) { // 사람 목소리와 피리 사이
    const c = this.c, a = c.createGain(), v = c.createOscillator(), vg = c.createGain(), fl = c.createBiquadFilter(); v.frequency.value = 5; vg.gain.value = f * .008; v.connect(vg); fl.type = 'lowpass'; fl.frequency.value = f * 3.2; fl.Q.value = 2; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + .12); a.gain.setTargetAtTime(0, t + dur * .6, dur * .3);
    for (const [r, w, g] of [[1, 'triangle', 1], [1.004, 'sine', .7], [2, 'sine', .18]]) { const o = c.createOscillator(), q = c.createGain(); o.type = w; o.frequency.setValueAtTime(f * r * .97, t); o.frequency.exponentialRampToValueAtTime(f * r, t + .1); vg.connect(o.frequency); q.gain.value = g; o.connect(q); q.connect(fl); o.start(t); o.stop(t + dur * 2.5); } fl.connect(a); a.connect(this.music); a.connect(this.rev); v.start(t); v.stop(t + dur * 2.5);
  }
  sing(songs) { if (!this.c) return; const t = this.c.currentTime + .02, l = [...songs].sort(); if (!l.length) { this.voice(hz(62), t, 1.5, .3); this.voice(hz(69), t + .35, 1.4, .16); return; } l.forEach((s, i) => this.voice(hz(MELODY[s]), t + i * .24, i === l.length - 1 ? 1.7 : .75, .28)); }
  bellAt(m, t, v = .1) { this.tone(hz(m), t, 2.6, v, 'sine', .005); this.tone(hz(m) * 2.76, t, 1, v * .25, 'sine', .003); }
  discover() { if (!this.c) return; const t = this.c.currentTime; [62, 69, 74, 77, 81].forEach((m, i) => this.bellAt(m, t + i * .16, .12)); }
  record() { if (!this.c) return; const t = this.c.currentTime; this.bellAt(81, t, .08); this.bellAt(86, t + .11, .08); }
  seal(n) { if (!this.c) return; const t = this.c.currentTime + .3; this.bellAt(62 + [0, 5, 7, 12][n % 4], t, .16); this.tone(hz(38), t, 3, .22, 'sine', .3); }
  clam() { if (!this.c) return; const t = this.c.currentTime; this.tone(60, t, 2.4, .4, 'triangle', .6, this.fx, [[2, 105]]); [74, 79, 81, 86].forEach((m, i) => this.bellAt(m, t + 1 + i * .2, .09)); }
  gain(i) { if (!this.c) return; const t = this.c.currentTime; this.voice(hz(MELODY[i]), t, 3, .34); [0, 7, 12, 16].forEach((k, j) => this.tone(hz(50 + k), t + j * .09, 5, .11, 'triangle', .5)); }
  whale(v = .3, deep = 1) { if (!this.c) return; let t = this.c.currentTime + .1; for (const [a, b, c, d] of [[190, 320, 140, 2.2], [150, 110, 210, 2.6], [260, 170, 95, 3]]) { const f = this.tone(a * deep, t, d, v * .5, 'sine', .4, this.rev, [[d * .35, b * deep], [d * .9, c * deep]]); this.tone(a * 2.01 * deep, t, d, v * .12, 'triangle', .5, this.rev, [[d * .35, b * 2 * deep], [d * .9, c * 2 * deep]]); t += d * .95; } }
  splash(v = .5) { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; s.playbackRate.value = 3; f.type = 'lowpass'; f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(260, t + 1); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.001, t + 1.3); s.connect(f); f.connect(a); a.connect(this.fx); s.start(t, Math.random() * 3, 1.4); }
  bubble() { if (!this.c) return; const t = this.c.currentTime; for (let i = 0; i < 3; i++) { const f = 260 + Math.random() * 420; this.tone(f, t + i * .07 + Math.random() * .05, .09, .035, 'sine', .01, this.fx, [[.08, f * 1.8]]); } }
  chirp(k = 1) { if (!this.c) return; const t = this.c.currentTime; [[620, 980, .1], [880, 1320, .13], [760, 1180, .16]].forEach(([a, b, d], i) => this.tone(a * k, t + i * .13, d, .07, 'sine', .012, this.fx, [[d * .7, b * k]])); }
  shutter() { if (!this.c) return; const t = this.c.currentTime; this.tone(1900, t, .05, .1, 'square', .002, this.fx, [[.04, 700]]); this.tone(900, t + .08, .05, .08, 'square', .002, this.fx, [[.04, 400]]); }
  rare() { if (!this.c) return; const t = this.c.currentTime + .2; [86, 93, 90, 98].forEach((m, i) => this.bellAt(m, t + i * .42, .05)); }
  page() { if (!this.c) return; const t = this.c.currentTime; this.tone(520, t, .12, .04, 'sine', .005, this.fx, [[.1, 780]]); }
  /** s: {under, depth, speed, sea, rain, night} */
  update(s) {
    if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime, u = s.under, set = (p, v, k = .4) => p.setTargetAtTime(v, t, k); const sw = .75 + .25 * Math.sin(t * .5) + .12 * Math.sin(t * 1.3);
    set(this.sea.a.gain, (1 - u) * (.1 + s.sea * .16) * sw); set(this.sea.fl.frequency, 480 + 300 * sw); set(this.wind.a.gain, (1 - u) * (.02 + s.sea * .08) * (1.1 - .3 * sw)); set(this.hull.a.gain, (1 - u) * Math.min(s.speed / 20, 1) * .13); set(this.sub.a.gain, u * .3); set(this.sub.fl.frequency, 240 - Math.min(s.depth, 120)); set(this.rain.a.gain, (1 - u) * s.rain * .07);
    if (t > this.next - .4) { // 느린 화음. 음을 모을수록 겹이 두꺼워진다
      const n = s.songs.size, deep = u > .5 && s.depth > 35, ch = (deep ? DEEP : CHORDS)[this.ci++ % 4], T0 = this.next, L = deep ? 10 : 8.5, v = u > .5 ? .085 : .06;
      ch.forEach((m, i) => { if (i > 2 + n / 3) return; this.tone(hz(m), T0 + i * .15, L * .9, v * (i ? .8 : 1), i < 2 ? 'triangle' : 'sine', 2.6); this.tone(hz(m) * 1.004, T0 + i * .15, L * .9, v * .5, 'sine', 3); }); const cnt = 2 + n; for (let i = 0; i < cnt; i++) if (Math.random() < .72) { const m = ch[1 + Math.floor(Math.random() * (ch.length - 1))] + (Math.random() < .5 ? 12 : 24); this.bellAt(m, T0 + (i + Math.random() * .5) * L / cnt, .022 + .02 * Math.random()); }
      if (n > 2 && Math.random() < .4) { const l = [...s.songs].sort(); l.forEach((q, i) => this.tone(hz(MELODY[q] - 12), T0 + 1 + i * .8, 1.6, .035, 'sine', .2)); } if (u > .5 && Math.random() < .16) this.whale(.09, .8); this.next = T0 + L;
    }
  }
}
