// 물살, 드문 생물, 가끔 일어나는 일, 보물상자
import * as THREE from '../vendor/three.module.min.js';
import { TAU, lerp, smooth, damp, clamp, rng } from './util.js';
import { height } from './terrain.js';
import { byId, STREAMS, CHESTS, itemOf } from './data.js';
import { mat, U, waveHeight } from './gfx.js';
import { Mesher, T, tube, cyl, box, sph, lump, smoothGeo, col } from './geo.js';
import { Beast, school } from './life.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const a1 = V(), a2 = V(), a3 = V();

/** 카메라를 향하는 빛줄기 묶음 */
class Streaks {
  constructor(scene, n, fog = 1) {
    this.n = n; this.g = new THREE.BufferGeometry(); this.P = new Float32Array(n * 12); this.A = new Float32Array(n * 16); const ix = []; for (let i = 0; i < n; i++) { const k = i * 4; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    this.g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('aC', new THREE.BufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage)); this.g.setIndex(ix);
    this.m = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: fog } }, vertexShader: 'attribute vec4 aC; varying vec4 vC; varying float vS; uniform float k; void main(){ vC=aC; vS=mod(float(gl_VertexID),2.)*2.-1.; vec4 mv=viewMatrix*vec4(position,1.); vC.a*=mix(1.,exp(mv.z*.016),k); gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec4 vC; varying float vS; void main(){ float e=1.-abs(vS); gl_FragColor=vec4(vC.rgb*vC.a*e*e*2.,1.); }' })); this.m.frustumCulled = false; this.m.renderOrder = 9; this.m.visible = false; scene.add(this.m);
  }
  set(i, a, b, w, c, k, cam) { a1.copy(b).sub(a); a2.copy(a).sub(cam); a3.crossVectors(a1, a2).normalize().multiplyScalar(w); const p = i * 12, q = i * 16; this.P.set([a.x - a3.x, a.y - a3.y, a.z - a3.z, a.x + a3.x, a.y + a3.y, a.z + a3.z, b.x - a3.x, b.y - a3.y, b.z - a3.z, b.x + a3.x, b.y + a3.y, b.z + a3.z], p); this.A.set([...c, 0, ...c, 0, ...c, k, ...c, k], q); }
  hide(i) { this.A.fill(0, i * 16, i * 16 + 16); }
  flush() { this.g.attributes.position.needsUpdate = this.g.attributes.aC.needsUpdate = true; }
}

// ── 물살 ────────────────────────────────────────────────
export class Currents {
  constructor(game) {
    this.g = game; this.R = 6.5; this.paths = STREAMS.map(p => { const c = new THREE.CatmullRomCurve3(p.map(([x, z, y]) => V(x, -y, z))), L = c.getLength(), n = Math.ceil(L / 8), pts = c.getSpacedPoints(n); for (let k = 0; k < 3; k++) for (const [i, q] of pts.entries()) { let y = 0, w = 0; for (let j = -4; j <= 4; j++) { const r = pts[clamp(i + j, 0, n)]; y += Math.min(Math.max(r.y, height(r.x, r.z) + 9), -8); w++; } q.y = y / w; } return { pts, n, L }; });
    this.s = new Streaks(game.scene, 130); this.bits = Array.from({ length: 130 }, () => ({ t: -1, a: 0, r: 0, v: 1 })); this.in = 0;
  }
  at(p, t, o) { const f = clamp(t, 0, p.n - .001), i = Math.floor(f); return o.lerpVectors(p.pts[i], p.pts[i + 1], f - i); }
  near(o) { let best = 1e9, r = null; for (const p of this.paths) for (let i = 0; i <= p.n; i++) { const d = p.pts[i].distanceToSquared(o); if (d < best) { best = d; r = { p, i }; } } return best < 95 * 95 ? r : null; }
  update(dt) {
    const g = this.g, pl = g.pl, o = pl.pos, h = pl.diving ? this.near(o) : null; this.s.m.visible = !!h; let k = 0;
    if (h) { const p = h.p, c = V(), d = V(), n = V(); let t = h.i; for (const e of [-.5, .5]) { if (this.at(p, h.i + e, c).distanceTo(o) < this.at(p, t, n).distanceTo(o)) t = h.i + e; } this.at(p, t, c); this.at(p, t + 1, d).sub(this.at(p, t - 1, n)).normalize();
      const off = c.clone().sub(o); off.addScaledVector(d, -off.dot(d)); const r = off.length(), end = smooth(p.n, p.n - 4, t); if (r < this.R && !pl.ride && g.mode === 'play') { k = smooth(this.R, this.R * .45, r) * end; this.in += (k - this.in) * damp(2, dt); o.addScaledVector(d, this.in * 25 * dt).addScaledVector(off, this.in * .7 * dt); if (!g.state.tips.has('stream')) { g.state.tips.add('stream'); g.ui.toast('물살을 탔어요. 옆으로 헤엄치면 빠져나갈 수 있어요', 6000); } }
      const cam = g.cam.position, u = V(), q = V(), e = V(), up = V(0, 1, 0); this.bits.forEach((b, i) => { b.t += dt * 25 * b.v / (p.L / p.n); if (b.p !== p || b.t > Math.min(p.n - 1, t + 9) || b.t < t - 10) { b.p = p; b.t = t + (Math.random() * 17 - 9); b.a = Math.random() * TAU; b.r = Math.sqrt(Math.random()) * this.R; b.v = .7 + Math.random() * .6; b.b = 0; } if (b.t < 0 || b.t > p.n - 1) return this.s.hide(i); b.b = Math.min(1, b.b + dt * 2); this.at(p, b.t, q); this.at(p, b.t + .32, e); d.copy(e).sub(q).normalize(); u.crossVectors(d, up).normalize(); const w = V().crossVectors(u, d), a = b.a + b.t * .16; u.multiplyScalar(Math.cos(a) * b.r).addScaledVector(w, Math.sin(a) * b.r); q.add(u); e.add(u); this.s.set(i, q, e, .035, [.35, .85, .9], .5 * b.b, cam); }); this.s.flush(); }
    if (!k) this.in *= Math.exp(-dt * 1.5); this.k = this.in;
  }
}

// ── 드문 생물: 때와 장소가 맞을 때만, 잠깐 ───────────────
const IN = (o, id, k) => Math.hypot(o.x - byId[id].x, o.z - byId[id].z) < byId[id].r * k;
const RARE = {
  deer: { when: (c, o) => c.tod > .2 && c.tod < .34 && (IN(o, 'coral', 1.3) || IN(o, 'kelp', 1.1)), D: 36 },
  paper: { when: (c, o) => (c.rain > .3 || c.fog > .35) && (IN(o, 'ship', 1.4) || IN(o, 'city', 1.1)), D: 34, school: 1 },
  moonrabbit: { when: (c, o) => c.night > .6 && IN(o, 'giant', 2.2), D: 42 },
  butterfly: { when: (c, o) => c.night > .6 && o.y < -80 && (IN(o, 'jelly', 1.2) || IN(o, 'crystal', 1.2)), D: 30, school: 1 },
  fox: { when: (c, o) => c.tod > .66 && c.tod < .8 && o.y < -50 && IN(o, 'city', 1.1), D: 38 },
  crab: { when: (c, o) => o.y < -150 && (IN(o, 'whale', 1.4) || IN(o, 'vents', 1.4)), D: 44 },
  dragon: { when: (c, o) => c.rain > .3 && o.y < -45 && height(o.x, o.z) < -110, D: 78 }
};
export class Rare {
  constructor(game) {
    this.g = game; this.t = 15; this.cool = 60; this.cur = null; this.w = {}; this.all = {};
    for (const id in RARE) { if (RARE[id].school) { const m = school(id, 900); game.scene.add(m); const s = { id, m, base: V(0, 1e4, 0), t: 0, rare: 1, v: V() }; game.life.schools.push(s); this.all[id] = s; } else { const b = new Beast(id, { home: [9999, 9999], range: 34 }); b.script = 1; b.mesh.visible = false; b.dist = 1e9; game.scene.add(b.mesh); game.life.beasts.push(b); this.all[id] = b; } }
  }
  ctx() { const e = this.g.env; return { tod: this.g.tod, night: U.uNight.value, rain: e.rain, fog: e.fog }; }
  pos() { const c = this.cur; return c && (c.school ? c.b.base : c.b.pos); }
  spawn(id) {
    if (this.cur) this.end(); const r = RARE[id], b = this.all[id], g = this.g, o = g.pl.pos; let best = null;
    for (let i = 0; i < 14 && !best; i++) { const a = g.look.yaw + (Math.random() - .5) * (1.6 + i * .3), x = o.x + Math.sin(a) * r.D, z = o.z + Math.cos(a) * r.D, f = height(x, z), R = r.school ? 5 : b.b.rad; if (f > -R * 3 - 6) continue; best = V(x, clamp(o.y + Math.random() * 7 - 2, f + R * 1.6 + 2.5, -R * 1.4 - 2), z); }
    if (!best) return false; const life = 65 + Math.random() * 35, yaw = Math.atan2(o.x - best.x, o.z - best.z) + (Math.random() < .5 ? 1 : -1) * 1.25; this.cur = { id, b, school: r.school, life, age: 0, gone: 0 };
    if (r.school) { b.base.copy(best); b.home = 0; b.v = V(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(.5); } else { b.script = 0; b.pos.copy(best); if (b.b.floor) b.pos.y = height(best.x, best.z) + b.b.floor; b.yaw = yaw; b.pitch = b.roll = 0; b.sp = b.b.sp; b.o.home = [best.x, best.z]; b.ys = [best.y - 4, Math.min(best.y + 4, -b.b.rad * 1.4 - 2)]; b.shy = 20; b.call = 0; b.pick(); b.mesh.visible = true; }
    g.sound.rare?.(); return true;
  }
  end() { const c = this.cur; if (!c) return; if (c.school) c.b.base.set(0, 1e4, 0); else { if (this.g.pl.ride === c.b) return; c.b.script = 1; c.b.mesh.visible = false; c.b.dist = 1e9; c.b.pos.set(9999, -50, 9999); } this.cur = null; this.cool = 300; }
  update(dt) {
    const g = this.g, pl = g.pl, o = pl.pos, c = this.cur; this.cool -= dt;
    if (!c) { if ((this.t -= dt) > 0) return; this.t = 15; if (!pl.diving || pl.ride || g.mode !== 'play' || this.cool > 0) return; const x = this.ctx(); for (const id in RARE) if (RARE[id].when(x, o)) { this.w[id] = (this.w[id] || 0) + 1; if (Math.random() < .015 + .006 * this.w[id] && this.spawn(id)) { this.w[id] = 0; break; } } return; }
    const b = c.b, p = this.pos(), d = p.distanceTo(o); c.age += dt; const ridden = pl.ride === b;
    if (!c.gone) { // 서두르면 놀라 달아난다
      if (!ridden && (pl.speed > 9 && d < 26 || !(c.life > c.age || d < 14 && c.age < 200) || d > 130 || !pl.diving)) { c.gone = .01; if (!c.school) { b.script = 1; c.y = Math.atan2(p.x - o.x, p.z - o.z); } }
      if (Math.random() < dt * 7) g.p.emit(p.x + (Math.random() - .5) * 5, p.y + (Math.random() - .5) * 3, p.z + (Math.random() - .5) * 5, 0, .15, 0, [.7, .8, 1], .1, 6);
      if (c.school) { const f = height(b.base.x, b.base.z) + 5; if (b.base.y < f) b.base.y += (f - b.base.y) * damp(1, dt); if (d > 45) b.v.set(o.x - p.x, 0, o.z - p.z).setLength(.8); }
    } else { c.gone += dt; const out = V(p.x - o.x, 0, p.z - o.z).normalize(); if (c.school) b.v.lerp(out.multiplyScalar(13), damp(1, dt)); else if (b.b.floor) { b.pos.y -= dt * 1.5; if (Math.random() < dt * 40) g.p.emit(p.x + (Math.random() - .5) * 9, height(p.x, p.z) + .4, p.z + (Math.random() - .5) * 9, 0, .8, 0, [.3, .28, .22], .5, 2.6); b.dist = d; } else { b.sp += (b.b.sp * 4 + 5 - b.sp) * damp(1, dt); b.goal.copy(p).addScaledVector(out, 60); b.steer(dt, b.goal, 3); b.move(dt); b.dist = d; } if (c.gone > 9) this.end(); }
  }
}

// ── 가끔 일어나는 일 ─────────────────────────────────────
export class Events {
  constructor(game) {
    this.g = game; this.t = 70; this.cur = null; this.pod = [0, 1, 2, 3].map(i => { const b = new Beast('whale', { home: [9999, 9999] }); b.script = 1; b.mesh.visible = false; b.dist = 1e9; b.mesh.scale.setScalar([1, .85, .92, .45][i]); game.scene.add(b.mesh); game.life.beasts.push(b); return b; });
    this.ball = { id: 'sardine', m: school('swirl', 77), base: V(0, 1e4, 0), t: 0, v: V(), rare: 1 }; game.scene.add(this.ball.m); game.life.schools.push(this.ball); this.sky = new Streaks(game.scene, 14, 0); this.met = Array.from({ length: 14 }, () => ({ l: 0 }));
  }
  can(id) { const g = this.g, o = g.pl.pos, f = height(o.x, o.z), dive = g.pl.diving; return { meteor: !dive && U.uNight.value > .7 && g.env.cloud < .6, spawn: dive && U.uNight.value > .5 && IN(o, 'coral', 1.1), pod: dive && f < -34 && o.y > -90, ball: dive && f < -24 && o.y > -60 && U.uNight.value < .5 }[id]; }
  begin(id) {
    const g = this.g, o = g.pl.pos, a = g.look.yaw + (Math.random() - .5), f = V(Math.sin(a), 0, Math.cos(a)); this.cur = { id, t: 0, len: { meteor: 80, spawn: 90, pod: 60, ball: 95 }[id], a }; g.ui.toast({ meteor: '유성우가 내려요', spawn: '산호가 알을 뿌리고 있어요', pod: '고래 떼가 지나가요', ball: '정어리가 소용돌이치고 있어요' }[id], 5500);
    if (id === 'pod') { const r = V(f.z, 0, -f.x); this.cur.d = r; this.pod.forEach((b, i) => { b.pos.copy(o).addScaledVector(f, 34 + i * 7).addScaledVector(r, -85 - i * 15 + (i === 3 ? 36 : 0)); b.pos.y = clamp(o.y + 6 + (i % 2) * 5, Math.max(height(b.pos.x, b.pos.z) + 9, -80), -8); b.yaw = Math.atan2(r.x, r.z); b.mesh.visible = true; }); g.sound.whale(.35); }
    if (id === 'ball') { const x = o.x + f.x * 30, z = o.z + f.z * 30, y = height(x, z); this.ball.base.set(x, Math.min(Math.max(o.y, y + 13), -11), z); this.ball.v.set(f.z * .4, 0, -f.x * .4); }
  }
  stop() { const c = this.cur; if (!c) return; for (const b of this.pod) { b.mesh.visible = false; b.dist = 1e9; b.pos.set(9999, -50, 9999); } this.ball.base.set(0, 1e4, 0); this.sky.m.visible = false; this.cur = null; this.t = 110 + Math.random() * 90; }
  update(dt) {
    const g = this.g, c = this.cur, o = g.pl.pos; if (!c) { if (g.mode !== 'play' || (this.t -= dt) > 0) return; const l = ['meteor', 'spawn', 'pod', 'ball'].filter(i => i !== this.last && this.can(i)); if (!l.length || g.rare.cur) { this.t = 12; return; } this.last = l[Math.floor(Math.random() * l.length)]; return this.begin(this.last); }
    c.t += dt; if (c.t > c.len || g.mode !== 'play') return this.stop();
    if (c.id === 'pod') this.pod.forEach((b, i) => { b.pos.addScaledVector(c.d, dt * 4.2); const f = height(b.pos.x, b.pos.z) + 8; if (b.pos.y < f) b.pos.y += (f - b.pos.y) * damp(.8, dt); b.pos.y += Math.sin(c.t * .5 + i) * dt * .5; b.mesh.rotation.set(-Math.cos(c.t * .5 + i) * .07, b.yaw, Math.sin(c.t * .3 + i) * .06); b.dist = b.pos.distanceTo(o); if (Math.random() < dt * .02) g.sound.whale(.2); });
    if (c.id === 'ball' && c.t > c.len - 12) this.ball.base.y -= dt * 4;
    if (c.id === 'spawn') { const k = smooth(0, 6, c.t) * smooth(c.len, c.len - 8, c.t); for (let i = 0; i < 4; i++) if (Math.random() < dt * 40 * k) { const a = Math.random() * TAU, d = 2 + Math.sqrt(Math.random()) * 24, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d; g.p.emit(x, height(x, z) + .5 + Math.random() * 1.5, z, (Math.random() - .5) * .3, .7 + Math.random() * .6, (Math.random() - .5) * .3, Math.random() < .7 ? [1, .42, .5] : [1, .7, .45], .12 + Math.random() * .08, 8); } }
    if (c.id === 'meteor') { this.sky.m.visible = !g.pl.diving; const cam = g.cam.position; this.met.forEach((m, i) => { if ((m.l -= dt) < -m.w || m.w === undefined) { m.w = 1 + Math.random() * 7; m.l = .9 + Math.random() * .5; m.L = m.l; const a = g.look.yaw + (Math.random() - .5) * 2.6, e = .32 + Math.random() * .6; m.p = V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(1500); m.d = V(-.75, -.5, .3).normalize(); } if (m.l < 0) return this.sky.hide(i); const s = m.L - m.l, q = m.p.clone().addScaledVector(m.d, s * 620).add(cam), b = q.clone().addScaledVector(m.d, 190 * Math.min(1, s * 3)); this.sky.set(i, q, b, 2.6, [.85, .95, 1], smooth(0, .15, s) * smooth(0, .4, m.l) * 1.3, cam); }); this.sky.flush(); }
  }
}

// ── 보물상자 ─────────────────────────────────────────────
const stone = (x, y, z) => { const k = .75 + Math.sin(x * 2.1 + y * 1.3) * Math.sin(z * 1.9 - y) * .12, m = smooth(.2, 1, Math.sin(x * .9 + z * 1.4 + y * .4)) * .4; return [lerp(.15, .07, m) * k, lerp(.16, .15, m) * k, lerp(.15, .11, m) * k]; };
const SETS = {
  plane(M) { // 모래에 박힌 프로펠러 비행기
    const red = col('#c9563c'), rust = col('#6f5a48'), pale = col('#d9cfb4'), paint = (x, y, z) => { const k = smooth(.1, .8, Math.sin(x * 2 + z * 1.7) * Math.sin(z * 2.3 + y * 2)), a = Math.abs(z + 2.6) < .35 ? pale : red; return [lerp(a.r, rust.r, k), lerp(a.g, rust.g, k), lerp(a.b, rust.b, k)]; }, G = T(0, .75, 0, .16, .5, .22);
    const at = m => G.clone().multiply(m); const sec = [[-5.4, .06, .12, .45], [-4.4, .22, .34, .3], [-2.4, .5, .62, .1], [0, .74, .86, 0], [1.8, .8, .88, 0], [3, .74, .78, -.04], [3.6, .5, .52, -.06], [3.72, .1, .1, -.06]], g = tubeLoft(sec); M.add(g, paint, G);
    M.add(sph(1, 20, 14), (x, y) => { const q = .2 + Math.max(0, y) * .3; return [q * .7, q, q * 1.1]; }, at(T(0, .78, .5, 0, 0, 0, .46, .46, 1))); M.add(wing(5.4, 1.7), paint, at(T(-.4, -.25, .5, 0, 0, .06))); M.add(wing(3, 1.6), paint, at(T(.4, -.25, .5, 0, Math.PI, -.05)));
    M.add(wing(1.7, .8), paint, at(T(0, .4, -4.7))); M.add(wing(1.7, .8), paint, at(T(0, .4, -4.7, 0, Math.PI, 0))); M.add(wing(1.6, 1), paint, at(T(0, .4, -4.8, 0, 0, Math.PI / 2))); for (let i = 0; i < 3; i++) M.add(box(.2, 1.7, .06), '#59493c', at(T(0, -.06, 3.8, 0, 0, i * TAU / 3 + .3).multiply(T(0, .85, 0, 0, i === 1 ? .5 : 0, 0)))); M.add(sph(.2, 12, 8), '#7b6a56', at(T(0, -.06, 3.82))); return [[0, 1, 1.4, 1.4], [0, 1, -1, 1.2]]; },
  anchor(M) { const P = (x, y, z) => { const k = .5 + .5 * Math.sin(x * 3 + y * 2.1 + z * 2); return [lerp(.05, .2, k * .7), lerp(.05, .09, k * .7), lerp(.055, .045, k * .7)]; }, G = T(0, 2.2, 0, .25, .3, .5), at = m => G.clone().multiply(m); M.add(cyl(.2, .3, 5, 12), P, at(T(0, 0, 0))); M.add(new THREE.TorusGeometry(.6, .14, 9, 24), P, at(T(0, 3.1, 0))); M.add(cyl(.15, .15, 2.8, 10), P, at(T(0, 2, 0, Math.PI / 2, 0, 0))); for (const s of [-1, 1]) { M.add(tube([[0, -2.5, 0], [s * .9, -2.3, 0], [s * 1.6, -1.6, 0], [s * 1.95, -.8, 0]], [.34, .3, .24, .18], 10), P, at(T(0, 0, 0))); M.add(box(.75, .9, .12), P, at(T(s * 1.8, -1.1, 0, 0, 0, s * -.5))); }
    const r = rng(5); for (let i = 0; i < 13; i++) M.add(new THREE.TorusGeometry(.32, .085, 6, 14), P, T(-1.7 - i * .52, .16 + Math.max(0, 1 - i * .4) * 2.6 + r() * .08, -.4 - Math.sin(i * .5) * 1.1, i % 2 ? Math.PI / 2 : .25, i * .25, 0, 1.25, .85, 1)); return [[0, 2, 0, 1]]; },
  ring(M) { const r = rng(9), c = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, h = i === 4 ? 1.2 : 2.8 + r() * 1.8, w = .6 + r() * .25, x = Math.cos(a) * 7, z = Math.sin(a) * 7; const g = lump(1, 3, .2, 1.4, i * 3, 1); M.add(smoothGeo(g), stone, T(x, h * .42, z, (r() - .5) * .2, a, (r() - .5) * .2, w, h * .62, w * .7)); M.add(new THREE.TorusGeometry(.26, .035, 6, 20), '#7ff5e6', T(x * .925, h * .55, z * .925, 0, Math.PI / 2 - a, 0), .8); c.push([x, 1.5, z, 1]); } M.add(cyl(2.3, 2.5, .3, 32), stone, T(0, .05, 0)); return c; },
  jars(M) { const r = rng(13), prof = [[0, .1], [.12, .22], [.5, .42], [.95, .46], [1.3, .32], [1.5, .17], [1.72, .15], [1.8, .22]]; for (let i = 0; i < 11; i++) { const a = r() * TAU, d = 1 + r() * 2.8, s = .8 + r() * .8, lie = i % 3; const g = new THREE.LatheGeometry(prof.map(([y, x]) => new THREE.Vector2(x, y)), 18), G = T(Math.cos(a) * d, lie ? .38 * s : -.1, Math.sin(a) * d, lie ? 1.45 : .15, r() * TAU, 0, s); M.add(g, (x, y) => { const k = Math.abs(y - .95) < .1 || Math.abs(y - .7) < .04 ? .55 : 1; return [.36 * k, .13 * k, .06 * k]; }, G); for (const q of [-1, 1]) M.add(tube([[q * .16, 1.62, 0], [q * .4, 1.58, 0], [q * .42, 1.2, 0]], .045, 6), '#a5613f', G); } return [[0, .5, -2.4, 1]]; },
  shell(M) { // 커다란 소라
    const p = [], ix = [], n = 150, k = 20, cA = col('#d8b48e'), cB = col('#a34f4a'); for (let i = 0; i <= n; i++) { const t = i / n, a = t * TAU * 3.4, R = .05 + t ** 1.7 * 2.7, r = .06 + t ** 1.6 * 1.75, y = (1 - t) ** 1.15 * 4.6; for (let j = 0; j <= k; j++) { const b = j / k * TAU, q = R + Math.cos(b) * r * .8, rib = 1 + Math.sin(a * 9) * .025; p.push(Math.cos(a) * q * rib, y + Math.sin(b) * r * 1.02, Math.sin(a) * q * rib); } } for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j; ix.push(a, a + 1, a + k + 1, a + 1, a + k + 2, a + k + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); M.add(g, (x, y, z) => { const u = .5 + .5 * Math.sin(Math.atan2(z, x) * 9 + y * 4), c = cA.clone().lerp(cB, u * .6 + smooth(1, 5, y) * .3); return [c.r, c.g, c.b]; }, T(0, 1.5, 0, .5, .4, .35)); return [[0, 1.8, 0, 3.4]]; }
};
function tubeLoft(sec) { const p = [], ix = [], n = 24, S = []; for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < 4; k++) S.push(sec[i].map((v, j) => lerp(v, sec[i + 1][j], k / 4))); S.push(sec.at(-1)); for (const [z, rx, ry, y] of S) for (let j = 0; j <= n; j++) { const a = j / n * TAU; p.push(Math.cos(a) * rx, y + Math.sin(a) * ry, z); } for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; ix.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }
function wing(L, w) { const g = new THREE.BoxGeometry(1, 1, 1, 14, 1, 6), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getX(i) + .5, z = P.getZ(i) * 2, c = w * lerp(1, .55, t * t); P.setXYZ(i, t * L, P.getY(i) * .22 * Math.sqrt(Math.max(.02, 1 - z * z)) * (1 - t * .5), z * c / 2); } g.computeVertexNormals(); return g; }
let chestGeo;
const chest = () => { if (chestGeo) return chestGeo; const wood = (x, y, z) => { const k = Math.abs((z * 5 + 9) % 1 - .5) > .44 ? .6 : 1; return [.17 * k, .075 * k, .03 * k]; }, A = new Mesher(), B = new Mesher(), gold = '#e8b54a'; A.add(box(1.5, .75, .95), wood, T(0, .37, 0)); for (const x of [-.55, .55]) A.add(box(.14, .8, 1), gold, T(x, .38, 0)); A.add(box(1.54, .08, .99), gold, T(0, .72, 0)); A.add(box(1.2, .05, .7), '#fff0b0', T(0, .7, 0), 1.4);
  const arc = (r, l) => { const g = new THREE.CylinderGeometry(r, r, l, 20, 1, false, 0, Math.PI); return g; }; B.add(arc(.475, 1.5), wood, T(0, 0, .475, 0, 0, Math.PI / 2)); for (const x of [-.55, .55]) B.add(arc(.505, .14), gold, T(x, 0, .475, 0, 0, Math.PI / 2)); B.add(box(.24, .28, .08), gold, T(0, .02, .98)); return chestGeo = [A.build(), B.build()]; };
export class Chests {
  constructor(game) {
    this.g = game; this.list = CHESTS.map((d, i) => { const g = new THREE.Group(), h = height(d.x, d.z), M = new Mesher(), cs = SETS[d.set](M), yaw = i * 1.7, c = Math.cos(yaw), s = Math.sin(yaw), side = { plane: [2.6, 2.4], anchor: [2, 1.8], ring: [0, 0], jars: [0, .4], shell: [4.2, 1.6] }[d.set], base = d.set === 'ring' ? .22 : 0, m = mat({ double: 1 }), X = (x, z) => [d.x + x * c + z * s, d.z - x * s + z * c]; g.position.set(d.x, h - .15, d.z); g.rotation.y = yaw; g.add(new THREE.Mesh(M.build(), m)); const [cx, cz] = X(...side), cy = height(cx, cz) - .1 + base, box_ = new THREE.Group(), [A, B] = chest(), lid = new THREE.Mesh(B, m); box_.add(new THREE.Mesh(A, m), lid); lid.position.set(0, .74, -.475); box_.position.set(cx, cy, cz); box_.rotation.y = yaw + .5; game.scene.add(g, box_); game.flora.clear.push([d.x, d.z, d.set === 'ring' ? 7.8 : 5.5], [cx, cz, 2.6]);
      return { d, g, box: box_, lid, open: 0, pos: V(cx, cy + .8, cz), col: [...cs.map(([x, y, z, r]) => { const [a, b] = X(x, z); return [a, h + y, b, r]; }), [cx, cy + .4, cz, .75]] }; });
  }
  has(q) { return this.g.state.chests.has(q.d.id); }
  near(o) { return this.list.find(q => !this.has(q) && q.pos.distanceTo(o) < 4.2); }
  take(q) { const g = this.g; g.state.chests.add(q.d.id); g.p.burst(q.pos, 60, [1, .8, .4], 2.2, .14, 2.4, -.5); g.sound.clam(); g.gain(q.d.item); }
  resolve(p, r) { for (const q of this.list) if (Math.abs(p.x - q.d.x) < 14 && Math.abs(p.z - q.d.z) < 14) for (const [x, y, z, R] of q.col) { const e = a1.set(p.x - x, p.y - y, p.z - z), l = e.length() || .01; if (l < R + r) { p.x = x + e.x / l * (R + r); p.y = y + e.y / l * (R + r); p.z = z + e.z / l * (R + r); } } }
  update(dt) { const g = this.g, o = g.pl.pos; for (const q of this.list) { const d = q.pos.distanceTo(o), on = d < 170 && g.pl.diving; q.g.visible = q.box.visible = on; const w = this.has(q) ? 1 : 0; q.open += (w - q.open) * (on ? damp(2.2, dt) : 1); q.lid.rotation.x = -q.open * 1.9; if (on && !w && d < 85 && Math.random() < dt * 6) g.p.emit(q.pos.x + (Math.random() - .5) * 1.4, q.pos.y, q.pos.z + (Math.random() - .5) * 1.1, 0, 1.4, 0, [1, .78, .32], .15, 5); } }
}
