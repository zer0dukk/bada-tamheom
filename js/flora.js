import * as THREE from '../vendor/three.module.min.js';
import { noise, rng, TAU, smooth, lerp } from './util.js';
import { height, slopeAt } from './terrain.js';
import { PLACES } from './data.js';
import { mat } from './gfx.js';
import { plants, T } from './geo.js';

// 종류별: [재질 옵션, 최대 수, 작은 크기, 큰 크기]
const KINDS = {
  branch: [{ double: 0 }, 900, .9, 2.8], brain: [{}, 420, .6, 2.6], table: [{}, 380, .8, 2.7], fan: [{ sway: 1, swim: [.9, .035, 1] }, 420, 1, 2.6], tubes: [{}, 420, .8, 2.2],
  anemone: [{ sway: 1, swim: [1.3, .09, 2] }, 520, .8, 2], grass: [{ sway: 1, double: 1, swim: [1.2, .13, 1.2] }, 1500, .8, 1.8], kelp: [{ sway: 1, double: 1, swim: [.55, 1.5, 5], glow: .8 }, 420, 1, 1],
  bloom: [{ sway: 1, swim: [.8, .07, 1.5], glow: 1.5 }, 620, .7, 2.2], crystal: [{ glow: .8 }, 420, .6, 3.2], rock: [{}, 520, .4, 2.8], bush: [{}, 160, .6, 1.5]
};
const MIX = { // 장소별 식생 [종류, 비중], 밀도
  coral: [[['branch', 5], ['brain', 2], ['table', 2.4], ['fan', 2], ['tubes', 2], ['anemone', 3], ['grass', 2], ['rock', .5]], 2.6],
  ship: [[['grass', 4], ['anemone', 1.5], ['tubes', 1], ['rock', 2], ['fan', 1]], .7], kelp: [[['kelp', 5], ['grass', 4], ['anemone', .8], ['rock', 1]], 1.15],
  jelly: [[['bloom', 5], ['tubes', 1], ['rock', 1.4]], .8], city: [[['grass', 3], ['bloom', 1.6], ['fan', 1], ['rock', .8], ['branch', .6]], .55],
  whale: [[['bloom', 5], ['anemone', 1.6], ['tubes', 1], ['rock', .6]], .9], crystal: [[['crystal', 5], ['bloom', 1.2], ['rock', 1]], .75],
  giant: [[['grass', 3], ['branch', 1], ['anemone', 1], ['fan', 1], ['rock', 1]], .8], vents: [[['tubes', 3], ['rock', 3], ['bloom', .8]], .7], abyss: [[['bloom', 2], ['rock', 2], ['crystal', .5]], .6], arch: [[['grass', 3], ['branch', 2], ['brain', 1], ['anemone', 1], ['rock', 1]], 1]
};
const S = 32, R = 4; export const FLORA_R = 124;
const pick = (list, q) => { let s = 0; for (const [, w] of list) s += w; q *= s; for (const [k, w] of list) if ((q -= w) <= 0) return k; return list[0][0]; };

export class Flora {
  constructor(dens = 1) {
    this.group = new THREE.Group(); this.cells = new Map(); this.meshes = {}; this.dens = dens; this.last = '';
    for (const [k, [o, max]] of Object.entries(KINDS)) {
      const mt = mat({ ...o, fade: FLORA_R }); for (const lo of [0, 1]) { // 멀리 있는 것은 단순한 모양으로
        let geo = plants[k](lo); if (k === 'rock') { geo = geo.toNonIndexed(); geo.computeVertexNormals(); } // 각진 면은 미리 구운 법선으로
        const m = new THREE.InstancedMesh(geo, mt, max); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); m.frustumCulled = false; m.count = 0; this.meshes[k + lo] = m; this.group.add(m); }
    }
    this.clear = []; // 유적 자리는 비워 둔다: [x, z, r]
  }
  cell(cx, cz) {
    const key = cx + ',' + cz; let c = this.cells.get(key); if (c) return c;
    c = {}; const r = rng((cx * 73856093) ^ (cz * 19349663)), v = new THREE.Color();
    const n = Math.round(110 * this.dens);
    for (let i = 0; i < n; i++) {
      const x = (cx + r()) * S, z = (cz + r()) * S, q = r(), q2 = r(), q3 = r(), rot = r() * TAU;
      const h = height(x, z); let list, den, kind;
      if (h > 1.6) { if (q > .55) continue; kind = q < .3 ? 'grass' : q < .42 ? 'bush' : 'rock'; if (slopeAt(x, z).s > .9) kind = 'rock'; }
      else if (h > -1.6) { if (q > .06) continue; kind = 'rock'; }
      else {
        let best = null, bw = 0; for (const p of PLACES) if (MIX[p.id]) { const w = smooth(p.r * 1.45, p.r * .7, Math.hypot(x - p.x, z - p.z)); if (w > bw) { bw = w; best = p.id; } }
        if (best && q2 < bw) [list, den] = MIX[best];
        else if (h > -20) { list = [['grass', 5], ['branch', 1], ['brain', .7], ['anemone', .6], ['rock', 1.2]]; den = .62; }
        else if (h > -50) { list = [['grass', 3], ['fan', .5], ['anemone', .5], ['tubes', .6], ['rock', 1.6], ['bloom', .4]]; den = .42; }
        else { list = [['bloom', 3], ['rock', 2], ['tubes', .5]]; den = .4; }
        const cl = noise(x / 21 + 40, z / 21) * .5 + .5; if (q > den * (.25 + cl * 1.35)) continue;
        kind = pick(list, q3);
      }
      if (this.clear.some(([a, b, d]) => (x - a) ** 2 + (z - b) ** 2 < d * d)) continue;
      const [, , lo, hi] = KINDS[kind]; let s = lerp(lo, hi, Math.pow(r(), 1.6)), sy = s, y = h - .08 * s, tilt = (r() - .5) * .25;
      if (kind === 'kelp') { sy = s = Math.min(-h * (.72 + r() * .3), 34); if (s < 5) continue; tilt = 0; s = Math.min(s, 20); }
      if (kind === 'rock') { sy = s * (.6 + r() * .6); y = h - .2 * s; tilt = r() * 2; }
      const a = c[kind] ||= { m: [], c: [] }; a.m.push(...T(x, y, z, tilt, rot, tilt * .5, s, sy, s).elements);
      kind === 'rock' ? v.setHSL(.09 + r() * .4, .06, .75 + r() * .2) : v.setHSL(r(), kind === 'grass' || kind === 'kelp' ? .1 : .38, .8); a.c.push(v.r * 1.15, v.g * 1.15, v.b * 1.15);
    }
    this.cells.set(key, c); return c;
  }
  update(cam) {
    if (!(this.group.visible = cam.y - height(cam.x, cam.z) < 105)) return;
    const cx = Math.floor(cam.x / S), cz = Math.floor(cam.z / S), key = cx + ',' + cz; if (key === this.last) return; this.last = key;
    const list = []; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < R + .6) list.push([d, cx + i, cz + j, d > 1.5 ? 1 : 0]); }
    list.sort((a, b) => a[0] - b[0]); const cnt = {}; for (const k in this.meshes) cnt[k] = 0;
    for (const [, x, z, lo] of list) { const c = this.cell(x, z); for (const k in c) { const q = k + lo, m = this.meshes[q], a = c[k], n = Math.min(a.m.length / 16, KINDS[k][1] - cnt[k + 0] - cnt[k + 1]); if (n <= 0) continue; m.instanceMatrix.array.set(n * 16 < a.m.length ? a.m.slice(0, n * 16) : a.m, cnt[q] * 16); m.instanceColor.array.set(n * 3 < a.c.length ? a.c.slice(0, n * 3) : a.c, cnt[q] * 3); cnt[q] += n; } }
    for (const k in this.meshes) { const m = this.meshes[k]; m.count = cnt[k]; m.visible = cnt[k] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    if (this.cells.size > 500) { const near = new Set(list.map(l => l[1] + ',' + l[2])); for (const k of this.cells.keys()) if (!near.has(k)) this.cells.delete(k); }
  }
}
