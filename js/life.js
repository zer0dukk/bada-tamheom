import * as THREE from '../vendor/three.module.min.js';
import { rng, TAU, lerp, smooth, damp, clamp } from './util.js';
import { height } from './terrain.js';
import { byId } from './data.js';
import { mat, U, waveHeight } from './gfx.js';
import { animals, T, plants } from './geo.js';
import './myth.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmp = V(), tmp2 = V();

// ── 물고기 떼 ───────────────────────────────────────────
const SPEC = { swirl: { geo: 'sardine', s: .62, n: 1400, r: [1.8, 7], h: 8, v: 1.35 }, sardine: { s: .34, n: 420, r: [3, 9], h: 3.4, v: .62 }, clown: { s: .3, n: 16, r: [.6, 2.4], h: .6, v: .9 }, tang: { s: .48, n: 46, r: [2, 6], h: 1.6, v: .42 }, lantern: { s: .3, n: 200, r: [3, 11], h: 4, v: .3 }, butterfly: { s: 1.05, n: 70, r: [2, 9], h: 5, v: .2, flap: [6, 1.1, .03] }, paper: { s: 1.5, n: 16, r: [4, 11], h: 3.4, v: .34, flap: [2.2, .55, .1] } };
const geoCache = {};
export function school(id, seed) {
  const p = SPEC[id], g = new THREE.InstancedBufferGeometry(), b = geoCache[p.geo || id] ||= animals[p.geo || id]().build(), r = rng(seed);
  for (const k of ['position', 'normal', 'color', 'aGlow']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index);
  const A = new Float32Array(p.n * 4), B = new Float32Array(p.n * 2);
  for (let i = 0; i < p.n; i++) { const R = lerp(p.r[0], p.r[1], Math.sqrt(r())); A.set([R, r() * TAU, (r() + r() - 1) * p.h, p.v * (.85 + r() * .3) * 4 / (R + 2)], i * 4); B[i * 2] = p.s * (.75 + r() * .5); }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = p.n;
  const m = new THREE.Mesh(g, mat({ [p.flap ? 'flap' : 'fish']: 1, school: 1, double: 1, swim: p.flap || [11, .1, 5], glow: 1 })); m.frustumCulled = false; m.visible = false; return m;
}

const HOMES = [ // 종, 장소, 어긋남, 바닥에서 높이
  ['clown', 'coral', 12, 8, 1.4], ['clown', 'coral', -22, 18, 1.4], ['clown', 'coral', 30, -26, 1.4], ['clown', 'coral', -8, -34, 1.4], ['tang', 'coral', 0, 0, 5], ['tang', 'coral', 38, 14, 4], ['sardine', 'coral', -44, -20, 6],
  ['sardine', 'kelp', 20, -30, 14], ['tang', 'kelp', -30, 20, 8], ['tang', 'kelp', 45, 40, 9], ['sardine', 'ship', 10, 12, 16], ['tang', 'ship', -16, -6, 6], ['lantern', 'jelly', 30, 30, 10], ['sardine', 'city', 0, 50, 24], ['tang', 'city', -40, -30, 8], ['lantern', 'city', 60, 10, 12],
  ['lantern', 'whale', 10, -20, 12], ['lantern', 'crystal', 0, 0, 14], ['lantern', 'abyss', 30, 20, 40], ['sardine', 'giant', 14, 20, 16], ['tang', 'arch', 24, 24, 6], ['lantern', 'vents', -26, 20, 10], ['tang', 'home', 60, -20, 4], ['sardine', 'home', 80, 45, 4]
];

// ── 큰 생물 ─────────────────────────────────────────────
const BIG = {
  turtle: { swim: [1.7, .55, .2], mode: 'flap', len: 1.7, sp: 1.5, rad: 1, ride: 1, y: [-3, -16], turn: .5, up: .45, see: 13 },
  manta: { swim: [1.35, .42, .05], mode: 'flap', len: 5.6, sp: 3.2, rad: 2.6, ride: 1, y: [-7, -40], turn: .38, up: .5, see: 24 },
  whale: { swim: [.75, .075, 2.4], mode: 'cetacean', len: 15, sp: 3.4, rad: 4, ride: 1, y: [-9, -46], turn: .17, up: 1.9, see: 42 },
  shark: { swim: [1.15, .05, 4.2], mode: 'fish', len: 9.5, sp: 2.7, rad: 3, ride: 1, y: [-6, -38], turn: .24, up: 1.15, see: 30 },
  dolphin: { swim: [6, .06, 2.6], mode: 'cetacean', len: 2.6, sp: 7, rad: 1, y: [-2, -14], turn: 1.2, up: .3, see: 30 },
  oarfish: { swim: [1.6, .035, 11], mode: 'ribbon', len: 10, sp: 1.6, rad: 1.4, y: [-48, -130], turn: .3, up: .5, see: 22 },
  angler: { swim: [2.4, .05, 4], mode: 'fish', len: 1.5, sp: .8, rad: 1, y: [-70, -100], turn: .5, up: .4, see: 14 },
  dragon: { swim: [1.25, .04, 9], mode: 'ribbon', len: 34, sp: 4.6, rad: 2.2, ride: 1, y: [-60, -330], turn: .3, up: 1.7, at: .3, see: 60 },
  fox: { swim: [2.2, .05, 4.5], mode: 'fish', len: 4.6, sp: 3.6, rad: 1.1, y: [-66, -140], turn: .9, up: .5, see: 26, curious: 1 },
  deer: { swim: [2.6, .06, 2.6], mode: 'cetacean', len: 4.4, sp: 3.6, rad: 1.4, ride: 1, y: [-5, -22], turn: .5, up: .85, see: 26, curious: 1 },
  moonrabbit: { swim: [.9, .045, 2], mode: 'cetacean', len: 6.5, sp: 1.3, rad: 2, ride: 1, y: [-24, -95], turn: .22, up: 1.35, see: 30 },
  crab: { swim: [1.5, .05, 14], mode: 'walk', len: 12, sp: .8, rad: 3.4, y: [0, 0], turn: .16, up: 0, see: 60, floor: 3.1 },
  starwhale: { swim: [.42, .07, 2.2], mode: 'cetacean', len: 60, sp: 6, rad: 16, ride: 1, y: [-24, -80], turn: .12, up: 7.4, see: 160 }
};
export class Beast {
  constructor(id, o = {}) {
    const b = this.b = BIG[id]; this.id = id; this.o = o; this.phase = Math.random() * 20;
    const g = geoCache[id] ||= (id === 'starwhale' ? animals.whale(b.len) : animals[id](b.len)).build();
    this.mat = mat({ [b.mode]: 1, double: 1, len: b.len, swim: b.swim, phase: this.phase, stars: id === 'starwhale', glow: 1 });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.rotation.order = 'YXZ'; this.mesh.visible = false; this.mesh.frustumCulled = id !== 'starwhale';
    this.pos = this.mesh.position; this.yaw = Math.random() * TAU; this.pitch = 0; this.roll = 0; this.goal = V(); this.wait = 0; this.sp = b.sp; this.ridden = false; this.call = 0;
    const h = o.home || [0, 0]; this.ys = o.ys || b.y; this.pos.set(h[0], o.y ?? lerp(this.ys[0], this.ys[1], .4), h[1]); this.pick();
  }
  pick() { const h = this.o.home || [this.pos.x, this.pos.z], R = this.o.range || 90, a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R; this.goal.set(h[0] + Math.cos(a) * d, lerp(this.ys[0], this.ys[1], Math.random()), h[1] + Math.sin(a) * d); this.wait = 14 + Math.random() * 20; }
  steer(dt, goal, k = 1) {
    tmp.copy(goal).sub(this.pos); const want = Math.atan2(tmp.x, tmp.z), dh = Math.hypot(tmp.x, tmp.z); let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    const turn = clamp(d, -1, 1) * this.b.turn * k; this.yaw += turn * dt; this.roll += ((-turn * .9) - this.roll) * damp(1.2, dt);
    this.pitch += (clamp(Math.atan2(-tmp.y, Math.max(dh, 6)), -.55, .55) - this.pitch) * damp(.7 * k, dt);
  }
  move(dt) {
    const c = Math.cos(this.pitch); this.pos.x += Math.sin(this.yaw) * c * this.sp * dt; this.pos.y -= Math.sin(this.pitch) * this.sp * dt; this.pos.z += Math.cos(this.yaw) * c * this.sp * dt;
    if (this.b.floor) { const h = (x, z) => height(this.pos.x + x, this.pos.z + z), s = Math.sin(this.yaw) * 4, q = Math.cos(this.yaw) * 4; this.pos.y += (h(0, 0) + this.b.floor - this.pos.y) * damp(4, dt); this.pitch += (Math.atan2(h(-s, -q) - h(s, q), 8) - this.pitch) * damp(1.5, dt); this.roll += (Math.atan2(h(q, -s) - h(-q, s), 8) - this.roll) * damp(1.5, dt); this.mesh.rotation.set(this.pitch, this.yaw, this.roll); return; }
    const f = height(this.pos.x, this.pos.z) + this.b.rad * 1.5 + 1; if (this.pos.y < f) { this.pos.y += (f - this.pos.y) * damp(1.6, dt); this.pitch = Math.min(this.pitch, -.08); }
    const top = -this.b.rad * .8 - .6; if (this.pos.y > top && !this.leap) this.pos.y += (top - this.pos.y) * damp(2, dt);
    this.mesh.rotation.set(this.pitch, this.yaw, this.roll);
  }
  update(dt, pl) {
    const d = this.pos.distanceTo(pl.pos); this.dist = d;
    if (this.ridden || this.script) return;
    if (d > 420 && !this.o.always) { this.mesh.visible = false; return; }
    this.mesh.visible = true; this.wait -= dt; this.call -= dt; if (this.b.curious && d < 34 && pl.diving && (this.shy = (this.shy || 0) - dt) < 0) { this.call = 14; this.shy = 45; }
    let k = 1, sp = this.b.sp;
    if (this.call > 0 && pl.diving) { // 노래에 이끌려 곁을 맴돈다
      const a = Math.atan2(this.pos.x - pl.pos.x, this.pos.z - pl.pos.z) + .7, R = this.b.rad * 2 + 5; this.goal.set(pl.pos.x + Math.sin(a) * R, Math.min(pl.pos.y + this.b.rad * .3, this.b.y[0]), pl.pos.z + Math.cos(a) * R); k = d > 25 ? 2.2 : 1.5; sp = this.b.sp * (d > 25 ? 2 : 1);
    } else if (this.wait < 0 || this.goal.distanceTo(this.pos) < this.b.rad * 2 + 5) this.pick();
    this.sp += (sp - this.sp) * damp(.8, dt); this.steer(dt, this.goal, k); this.move(dt);
  }
}

export class Life {
  constructor(scene, dens) {
    this.scene = scene; this.schools = []; this.beasts = []; this.jellies = []; let sd = 1;
    const addSchool = (id, x, y, z, home) => { const m = school(id, sd++); m.position.set(x, y, z); scene.add(m); this.schools.push({ id, m, home, base: V(x, y, z), t: Math.random() * 99 }); return this.schools.at(-1); };
    for (const [id, pl, dx, dz, up] of HOMES) { const p = byId[pl], x = p.x + dx, z = p.z + dz; addSchool(id, x, Math.min(height(x, z) + up, -2.2), z, 1); }
    this.roamers = ['sardine', 'tang', 'sardine', 'lantern'].map(id => addSchool(id, 9999, -10, 9999, 0));
    const add = (id, o) => { const b = new Beast(id, o); scene.add(b.mesh); this.beasts.push(b); return b; };
    add('turtle', { home: [195, -110], range: 60, y: -6 }); add('turtle', { home: [430, 320], range: 80 }); add('turtle', { home: [60, 45], range: 60, y: -5 }); add('turtle', { home: [90, 700], range: 60 });
    add('manta', { home: [240, -60], range: 120, y: -8 }); add('manta', { home: [400, -760], range: 120, y: -30 }); add('shark', { home: [760, -240], range: 110 }); add('whale', { home: [-900, 330], range: 130, y: -40 });
    add('oarfish', { home: [-640, -390], range: 80, ys: [-90, -138] }); add('oarfish', { home: [-130, -1240], range: 60, ys: [-260, -560] }); add('oarfish', { home: [-820, 300], range: 70, ys: [-150, -220] });
    add('angler', { home: [-280, 830], range: 34, ys: [-366, -384] }); add('angler', { home: [-250, 850], range: 30, ys: [-360, -380] }); add('angler', { home: [-130, -1240], range: 55, ys: [-600, -630] }); add('angler', { home: [960, 470], range: 40, ys: [-250, -290] }); add('whale', { home: [-900, 330], range: 110, ys: [-150, -215] });
    this.guests = [add('whale', { roam: 1, home: [9999, 9999] }), add('manta', { roam: 1, home: [9999, 9999] }), add('shark', { roam: 1, home: [9999, 9999] }), add('turtle', { roam: 1, home: [9999, 9999] })];
    this.guestT = 25; this.guestI = Math.floor(Math.random() * 6);
    this.pod = [0, 1, 2].map(i => add('dolphin', { home: [9999, 9999] })); this.pod.forEach(d => { d.script = 1; d.mesh.visible = false; }); this.podT = 28; this.podOn = 0;
    // 해파리
    const field = (id, n, cx, cz, R, y0, y1, s0, s1, seed) => {
      const m = new THREE.InstancedMesh(animals.jelly(id).build(), mat({ jelly: 1, double: 1, alpha: id === 'lamp' ? .8 : .6, soft: 1, swim: [1.5, .13, 0], glow: id === 'lamp' ? 1.5 : 1 }), n), r = rng(seed);
      const base = []; for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = lerp(s0, s1, r() ** 2), y = Math.max(lerp(y0, y1, r()), height(x, z) + 4); base.push([x, y, z, s, r() * TAU]); m.setMatrixAt(i, T(x, y, z, 0, a, 0, s)); }
      m.computeBoundingSphere(); m.renderOrder = 3; scene.add(m); const f = { id, m, base, c: V(cx, (y0 + y1) / 2, cz), R, rise: 0, t: 0 }; this.jellies.push(f); return f;
    };
    this.cathedral = field('lamp', Math.round(150 * dens), byId.jelly.x, byId.jelly.z, 95, -byId.jelly.depth + 6, -byId.jelly.depth + 48, .7, 3.4, 5);
    field('moon', 60, 330, 150, 55, -22, -4, .5, 1.3, 6); field('moon', 60, -150, -230, 60, -24, -4, .5, 1.5, 7); field('moon', 50, -160, 330, 55, -26, -4, .5, 1.4, 8); field('moon', 60, 600, -480, 60, -28, -5, .5, 1.8, 9); field('moon', 40, -60, -900, 60, -30, -5, .6, 2, 10);
    { const p = byId.ship; this.octo = new THREE.Mesh(animals.octopus(1.5).build(), mat({ sway: 1, swim: [.7, .05, 2.2], double: 1 })); this.octo.position.set(p.x + 3, 0, p.z - 2); scene.add(this.octo); }
    // 섬을 진 거북: 등은 수면 위, 몸은 물속
    { const L = 66, b = this.isle = new Beast('turtle', { home: [byId.isle.x, byId.isle.z] }); b.id = 'isleturtle'; b.script = 1; b.a = 0; const g = b.mesh; g.geometry = animals.turtle(L).build(); g.material = b.mat = mat({ flap: 1, double: 1, len: L, swim: [.38, .5, .2] }); g.visible = true; scene.add(g); this.beasts.push(b);
      const pm = new THREE.InstancedMesh(plants.palm(), mat({ double: 1 }), 16), bm = new THREE.InstancedMesh(plants.bush(), mat({}), 40), r = rng(77), top = (x, z) => Math.sqrt(Math.max(0, 1 - (x / (L * .33)) ** 2 - (z / (L * .42)) ** 2)) * L * .15; pm.instanceColor = bm.instanceColor = null;
      for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d * 1.3; pm.setMatrixAt(i, T(x, top(x, z) - .4, z, 0, r() * TAU, 0, .7 + r() * .6)); }
      for (let i = 0; i < 40; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 13, x = Math.cos(a) * d, z = Math.sin(a) * d * 1.25; bm.setMatrixAt(i, T(x, top(x, z) - .3, z, 0, r() * TAU, 0, .8 + r() * 1.8)); }
      pm.frustumCulled = bm.frustumCulled = false; g.add(pm, bm); }
    // 갈매기
    this.gulls = []; const gg = animals.gull().build(), gm = mat({ flap: 1, double: 1, len: 1, swim: [5, .5, .1] });
    for (const id of ['coral', 'ship', 'kelp', 'jelly', 'city', 'whale', 'crystal', 'giant', 'arch', 'home', 'vents']) for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(gg, gm); m.scale.setScalar(1.3); scene.add(m); this.gulls.push({ m, p: byId[id], a: Math.random() * TAU, r: 14 + Math.random() * 26, y: 13 + Math.random() * 15, s: .22 + Math.random() * .15 }); }
  }
  /** 노래를 들은 생물이 다가온다 */
  sing(pos, reach) { for (const b of this.beasts) if (!b.script && b.pos.distanceTo(pos) < reach) b.call = 26; for (const j of this.jellies) if (j.c.distanceTo(pos) < reach + j.R) j.t = 12; }
  update(dt, pl, fx) {
    const P = pl.pos;
    for (const s of this.schools) {
      s.t += dt; const m = s.m; const d = s.base.distanceTo(P); m.visible = d < 170; if (!m.visible) continue;
      if (s.home) m.position.set(s.base.x + Math.sin(s.t * .07) * 7, s.base.y + Math.sin(s.t * .11) * .8, s.base.z + Math.cos(s.t * .06) * 7); else { s.base.addScaledVector(s.v, dt); m.position.copy(s.base); const f = height(s.base.x, s.base.z) + 6; if (s.base.y < f) s.base.y += (f - s.base.y) * damp(1, dt); }
      m.material.userData.u.uFlee.value.copy(P).sub(m.position);
    }
    if (pl.diving) for (const s of this.roamers) if (s.base.distanceTo(P) > 165) { const deep = P.y < -48; if ((s.id === 'lantern') !== deep && Math.random() < .98) continue; const a = Math.random() * TAU, x = P.x + Math.cos(a) * 130, z = P.z + Math.sin(a) * 130, f = height(x, z); if (f < -14) { s.base.set(x, clamp(P.y + (Math.random() - .3) * 14, f + 7, -5), z); s.v = V(-Math.cos(a + .35), 0, -Math.sin(a + .35)).multiplyScalar(2.6); } }
    for (const b of this.beasts) b.update(dt, pl);
    // 손님: 가끔 큰 생물이 시야를 지나간다
    if (pl.diving) { this.guestT -= dt; if (this.guestT < 0) { const b = this.guests[this.guestI++ % this.guests.length]; const near = this.beasts.some(q => q !== b && !q.script && q.b.rad >= 2.5 && q.dist < 80); const bottom = height(P.x, P.z);
      if (near || b.ridden || b.dist < 90) this.guestT = 12; else if (bottom < -b.b.rad * 3 - 8) { const a = pl.yaw + (Math.random() - .5) * 1.5, D = 105; b.pos.set(P.x + Math.sin(a) * D, clamp(P.y + 5 + Math.random() * 6, bottom + b.b.rad * 2 + 3, b.b.y[0]), P.z + Math.cos(a) * D); b.o.home = [P.x - Math.sin(a) * 60, P.z - Math.cos(a) * 60]; b.o.range = 55; b.ys = [Math.min(P.y + 14, b.b.y[0]), P.y - 10]; b.pick(); b.goal.y = b.pos.y; b.yaw = a + Math.PI + .25; b.pitch = 0; this.guestT = 55 + Math.random() * 45; } else this.guestT = 15; } }
    this.dolphins(dt, pl, fx);
    for (const f of this.jellies) { const vis = Math.hypot(f.c.x - P.x, f.c.z - P.z) < 190 + f.R; f.m.visible = vis; f.t -= dt; f.m.material.userData.u.uWake.value += ((f.t > 0 ? 1 : f.rise * .5) - f.m.material.userData.u.uWake.value) * damp(1.5, dt); if (!vis) continue; // 천천히 오르내린다
      const t = U.uTime.value, a = f.m.instanceMatrix.array; for (let i = 0; i < f.base.length; i++) { const b = f.base[i]; a[i * 16 + 13] = b[1] + Math.sin(t * .16 + b[4]) * 2.6 + f.rise * 6; a[i * 16 + 12] = b[0] + Math.sin(t * .09 + b[4] * 2) * 2; } f.m.instanceMatrix.needsUpdate = true; }
    { const b = this.isle; b.a += dt * .0075; const x = byId.isle.x0 + Math.cos(b.a) * 130, z = byId.isle.z0 + Math.sin(b.a) * 130; b.pos.set(x, -3.4 + Math.sin(U.uTime.value * .3) * .25, z); b.yaw = -b.a; b.mesh.rotation.set(0, b.yaw, 0); byId.isle.x = x; byId.isle.z = z; b.dist = b.pos.distanceTo(P); }
    this.octo.visible = this.octo.position.distanceTo(P) < 150;
    for (const g of this.gulls) { const far = Math.hypot(g.p.x - P.x, g.p.z - P.z); g.m.visible = far < 900 && U.uUnder.value < .5; if (!g.m.visible) continue; g.a += g.s * dt; g.m.position.set(g.p.x + Math.cos(g.a) * g.r, g.y + Math.sin(g.a * 2.3) * 2, g.p.z + Math.sin(g.a) * g.r); g.m.rotation.set(0, -g.a, -.3); }
  }
  dolphins(dt, pl, fx) {
    this.podT -= dt; const on = this.podOn;
    if (!on && this.podT < 0) { if (!pl.diving && pl.speed > 6) { this.podOn = 24; this.pod.forEach((d, i) => { d.t0 = i * .8; d.mesh.visible = true; }); } else this.podT = 6; }
    if (on) { this.podOn -= dt; if (this.podOn <= 0 || pl.diving) { this.podOn = 0; this.podT = 65 + Math.random() * 40; this.pod.forEach(d => { d.mesh.visible = false; d.dist = 999; }); return; }
      const k = smooth(0, 4, 24 - this.podOn) * smooth(0, 4, this.podOn), t = U.uTime.value; this.pod.forEach((d, i) => { const side = [-1, 1, 1.75][i], ph = (t * .42 + i * .31) % 1, fw = 6 + i * 2 + Math.sin(t * .5 + i) * 2, sy = Math.sin(pl.yaw), cy = Math.cos(pl.yaw), lat = side * 5.5; const x = pl.pos.x + sy * fw + cy * lat, z = pl.pos.z + cy * fw - sy * lat, w = waveHeight(x, z);
        const air = ph < .5, y = air ? Math.sin(ph * TAU) * 1.9 - .3 : -Math.sin((ph - .5) * TAU) * 1.7 - .3; const py = d.pos.y; d.pos.set(x, w + y - (1 - k) * 6, z); d.mesh.rotation.set(-Math.cos(ph * TAU) * .75, pl.yaw, 0); d.dist = d.pos.distanceTo(pl.pos); if ((py - w) * (d.pos.y - w) < 0 && k > .8) fx.splash(x, w, z, 10, 2.4); }); }
  }
}
byId.isle.x0 = byId.isle.x; byId.isle.z0 = byId.isle.z;
