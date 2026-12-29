// 함께 다니는 친구: 노래로 사귀고, 곁을 따라 헤엄치고, 배에도 올라탄다
import * as THREE from '../vendor/three.module.min.js';
import { TAU, lerp, smooth, damp, clamp } from './util.js';
import { PETS, byId } from './data.js';
import { height } from './terrain.js';
import { mat, U, waveHeight } from './gfx.js';
import { animals } from './geo.js';
import './myth.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** 받침에 맞는 조사 */
const iga = n => { const c = n.charCodeAt(n.length - 1) - 0xac00; return n + (c >= 0 && c < 11172 && c % 28 ? '이가' : '가'); };
const MOVE = { otter: { cetacean: 1, len: 1.1, swim: [5, .07, 3] }, dumbo: { flap: 1, len: .9, swim: [3.4, .55, .24] }, sprout: { flap: 1, len: 1, swim: [3, .5, .22] }, kit: { fish: 1, len: 1.25, swim: [4, .06, 4] }, puff: { flap: 1, len: .85, swim: [9, .5, .33] }, drake: { ribbon: 1, len: 1.55, swim: [3.2, .045, 6] }, starling: { cetacean: 1, len: 1.9, swim: [2.6, .07, 2.4], stars: 1 } };
export class Pets {
  constructor(game) {
    this.g = game; this.list = PETS.map((d, i) => { const m = new THREE.Mesh(animals[d.id]().build(), mat({ ...MOVE[d.id], double: 1, glow: 1, phase: i * 2 })); m.rotation.order = 'YXZ'; m.visible = false; m.frustumCulled = false; game.scene.add(m); return { d, m, pos: m.position, v: V(), yaw: 0, pitch: 0, roll: 0, seat: 0, joy: 0, t: Math.random() * 9, puff: 0 }; }); this.idle = 0; this.sniff = 6;
    const k = game.sites.dock; for (const [i, p] of this.list.entries()) { const d = p.d; if (d.id === 'otter') p.home = V(k.x + 26, 0, k.z + 8); else if (d.place) { const c = byId[d.place], x = c.x + d.off[0], z = c.z + d.off[1]; p.home = V(x, height(x, z) + 2.4, z); } const a = -.9 + i * .32, r = 14 + (i % 2) * 6; p.rest = V(k.x + Math.cos(a) * r, 0, k.z + Math.sin(a) * r); }
  }
  get cur() { return this.list.find(p => p.d.id === this.g.state.pet && this.g.state.pets.has(p.d.id)); }
  name(p) { return this.g.state.names[p.d.id] || p.d.name; }
  /** 노래에 답한다. 처음 만난 아이는 친구가 된다 */
  sing(o, reach) {
    const s = this.g.state; for (const p of this.list) if (!s.pets.has(p.d.id) && p.home && p.pos.distanceTo(o) < reach) return this.befriend(p); const c = this.cur; if (c) setTimeout(() => { this.g.sound.chirp(c.d.tone); c.puff = 1; }, 900);
  }
  befriend(p) { const s = this.g.state; s.pets.add(p.d.id); s.pet = p.d.id; p.joy = 2.6; p.seat = 0; this.g.sound.chirp(p.d.tone); this.g.sound.discover(); this.heart(p); this.g.ui.banner(p.d.kind, `${p.d.text} 이름은 항해일지에서 바꿀 수 있어요`, 6200); this.g.save(); }
  choose(id) { const s = this.g.state, o = this.g.pl.pos; s.pet = id; const c = this.cur; if (c) { c.joy = 2.2; c.seat = this.g.pl.diving ? 0 : 1; c.pos.copy(o).add(V(1.5, .4, 1.5)); this.g.sound.chirp(c.d.tone); } this.g.save(); }
  near() { const c = this.cur, o = this.g.pl; return c && c.joy <= 0 && !o.ride && c.pos.distanceTo(o.pos) < 6 && (o.diving ? o.speed < 2.5 : this.g.boat.v < 30) ? c : null; }
  caress() { const c = this.near(); if (!c) return; c.joy = 2.6; this.g.sound.chirp(c.d.tone); setTimeout(() => this.g.sound.chirp(c.d.tone * 1.2), 420); this.heart(c); }
  heart(p) { const c = this.g.cam, r = V(1, 0, 0).applyQuaternion(c.quaternion), u = V(0, 1, 0), q = p.pos.clone().addScaledVector(u, .95); for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, x = 16 * Math.sin(a) ** 3 / 34, y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 34; this.g.p.emit(q.x + r.x * x, q.y + y, q.z + r.z * x, r.x * x * .25, .28 + y * .2, r.z * x * .25, [1, .42, .4], .1, 1.9); } }
  update(dt) {
    const g = this.g, s = g.state, pl = g.pl, o = pl.pos, t = U.uTime.value, cur = this.cur; this.idle = pl.diving && pl.speed < .9 && !pl.ride ? this.idle + dt : 0;
    for (const p of this.list) {
      const own = s.pets.has(p.d.id); p.t += dt; p.puff = Math.max(0, p.puff - dt); p.m.material.userData.u.uGlow.value = 1 + p.puff * .5; if (p === cur) { this.follow(p, dt, t); continue; }
      const h = own ? p.rest : p.home; if (!h) { p.m.visible = false; continue; } p.m.visible = h.distanceTo(o) < (pl.diving ? 95 : 160); if (!p.m.visible) continue;
      const float = own || p.d.id === 'otter', fl = height(h.x, h.z) + .7, y = float ? Math.max(fl, waveHeight(h.x, h.z) - (p.d.id === 'otter' ? -.02 : .15)) : h.y + Math.sin(p.t * .8) * .35; p.pos.set(h.x + Math.sin(p.t * .3) * 1.2, y, h.z + Math.cos(p.t * .27) * 1.2); const face = Math.atan2(o.x - h.x, o.z - h.z), near = h.distanceTo(o) < 34; p.yaw += wrap((near ? face : p.t * .12) - p.yaw) * damp(2, dt); p.m.rotation.set(0, p.yaw, p.d.id === 'otter' ? Math.PI + Math.sin(p.t) * .14 : Math.sin(p.t * .7) * .12);
      if (!own && Math.random() < dt * 9) { const a = Math.random() * TAU; g.p.emit(p.pos.x + Math.cos(a) * .8, p.pos.y + .3, p.pos.z + Math.sin(a) * .8, 0, .5, 0, [1, .82, .45], .11, 2.2); } if (!own && h.distanceTo(o) < (pl.diving ? 24 : 32) && !p.hi && g.mode === 'play') { p.hi = 1; g.ui.toast(`${p.d.kind} 발견! 노래하면 친구가 돼요`, 6500); g.sound.chirp(p.d.tone); }
    }
  }
  follow(p, dt, t) {
    const g = this.g, pl = g.pl, o = pl.pos, b = g.boat, L = g.look, f = V(Math.sin(L.yaw), 0, Math.cos(L.yaw)), r = V(-Math.cos(L.yaw), 0, Math.sin(L.yaw)), m = p.m, sit = !pl.diving && !p.d.swims; p.m.visible = g.mode !== 'title'; p.joy = Math.max(0, p.joy - dt); p.seat += ((sit ? 1 : 0) - p.seat) * damp(4, dt); if (sit && p.seat > .995) p.seat = 1;
    let tgt, face = null; const wob = V(Math.sin(p.t * 1.1) * .25, Math.sin(p.t * 1.7) * .16, Math.cos(p.t * .9) * .25);
    if (!pl.diving) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ph = p.t * 2.6; tgt = V(b.x + s * 1.5 - c * 3.6, waveHeight(b.x, b.z) - .35 + Math.max(-.5, Math.sin(ph)) * Math.min(1, b.v / 7) * .9, b.z + c * 1.5 + s * 3.6); if (b.v > 2) face = b.yaw; }
    else if (p.joy > 0) { tgt = o.clone().addScaledVector(f, .9).addScaledVector(r, .75).add(V(0, .35, 0)); face = Math.atan2(g.cam.position.x - p.pos.x, g.cam.position.z - p.pos.z); }
    else if (p.aim && (p.aimT -= dt) > 0) { const d = p.aim.clone().sub(o); tgt = o.clone().add(d.clone().setLength(Math.min(d.length(), 6 + Math.sin(p.t * 2.5) * 1.2))); face = Math.atan2(d.x, d.z); p.puff = .5; if (Math.random() < dt * 14) g.p.emit(p.pos.x, p.pos.y + .2, p.pos.z, d.x / d.length() * 2, d.y / d.length() * 2, d.z / d.length() * 2, [1, .85, .5], .1, 1.4); }
    else if (pl.ride) { const R = pl.ride.b.rad + 2.2; tgt = o.clone().addScaledVector(r, R).addScaledVector(f, 1).add(wob); }
    else if (this.idle > 2.5) { const a = p.t * .55; tgt = o.clone().add(V(Math.cos(a) * 1.9, .25 + Math.sin(a * 1.7) * .5, Math.sin(a) * 1.9)); }
    else tgt = o.clone().addScaledVector(f, 1.3 + Math.sin(p.t * .6) * .5).addScaledVector(r, 1.75).add(V(0, .15, 0)).add(wob);
    const d = tgt.clone().sub(p.pos), far = d.length(); if (far > 45) { p.pos.copy(tgt).addScaledVector(f, -6); p.v.set(0, 0, 0); }
    const carry = pl.diving ? pl.ride ? V(Math.sin(pl.ride.yaw), 0, Math.cos(pl.ride.yaw)).multiplyScalar(pl.ride.sp) : g.vel : V(Math.sin(b.yaw) * b.v, 0, Math.cos(b.yaw) * b.v); const want = d.multiplyScalar(2.1).clampLength(0, 9).addScaledVector(carry, p.joy > 0 || p.aim && p.aimT > 0 ? 1 : .92); p.v.lerp(want, damp(4.5, dt)); p.pos.addScaledVector(p.v, dt);
    if (pl.diving) { p.pos.y = clamp(p.pos.y, height(p.pos.x, p.pos.z) + .55, Math.max(height(p.pos.x, p.pos.z) + .55, waveHeight(p.pos.x, p.pos.z) - .35)); const q = p.pos.clone().sub(g.cam.position), l = q.length(); if (l < 2.1) p.pos.addScaledVector(q.normalize(), (2.1 - l) * damp(8, dt)); }
    const sp = p.v.length(); if (face === null) face = sp > .7 ? Math.atan2(p.v.x, p.v.z) : Math.atan2(o.x - p.pos.x, o.z - p.pos.z); const dy = wrap(face - p.yaw); p.yaw += dy * damp(5, dt); p.pitch += ((sp > .7 ? clamp(-p.v.y / (sp + 1), -.9, .9) : 0) - p.pitch) * damp(4, dt); p.roll += (clamp(-dy * .8, -.6, .6) - p.roll) * damp(4, dt); const spin = p.joy > 0 && pl.diving ? smooth(2.4, 1, p.joy) * TAU : 0; m.rotation.set(p.pitch, p.yaw, p.roll + spin);
    if (p.seat > .01 && sit) { const hop = p.joy > 0 ? Math.abs(Math.sin(p.joy * 7)) * .22 : 0, w = g.ship.g.localToWorld(V(0, p.d.sit + hop, 1.62)); p.pos.lerp(w, p.seat); const back = p.joy > 0 ? 1 : smooth(.55, .8, Math.sin(p.t * .33)), yaw = b.yaw + back * 2.7 + Math.sin(p.t * .5) * .25; if (p.seat > .5) { p.yaw += wrap(yaw - p.yaw) * damp(4, dt); p.v.set(Math.sin(b.yaw) * b.v, 0, Math.cos(b.yaw) * b.v); } m.rotation.set(b.pitch - .12 + Math.sin(p.t * 1.6) * .025, p.yaw, b.roll); }
    // 가까운 유리병이나 새 친구를 알려 준다
    if (pl.diving && !pl.ride && g.mode === 'play' && (this.sniff -= dt) < 0) { this.sniff = 16; let best = 75, a = null; for (const q of g.chests.list) if (!g.chests.has(q)) { const e = q.pos.distanceTo(o); if (e < best && e > 7) { best = e; a = q.pos; } } for (const q of g.sites.bottles) if (q.m.visible) { const e = q.pos.distanceTo(o); if (e < best && e > 7) { best = e; a = q.pos; } } for (const q of this.list) if (!g.state.pets.has(q.d.id) && q.home) { const e = q.home.distanceTo(o); if (e < best && e > 16) { best = e; a = q.home; } } { const q = g.rare.pos(); if (q && !g.rare.cur.gone) a = q; } if (a) { p.aim = a; p.aimT = 6; g.sound.chirp(p.d.tone); if (!g.state.tips.has('aim')) { g.state.tips.add('aim'); g.ui.toast(`${iga(this.name(p))} 가까이에 있는 것을 알려 줘요`, 6500); } } }
  }
}
