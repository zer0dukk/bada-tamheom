import * as THREE from '../vendor/three.module.min.js';
import { noise, smooth, lerp, clamp } from './util.js';
import { PLACES, ISLES, byId } from './data.js';

const smax = (a, b, k) => { const h = clamp(.5 + .5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); };
const flats = PLACES.filter(p => p.depth && p.id !== 'abyss');
const abyss = byId.abyss, crystal = byId.crystal;

/** 바닥(또는 땅)의 높이. 수면은 0. */
export function height(x, z) {
  const r = Math.hypot(x, z);
  const fine = noise(x / 60, z / 60), mid = noise(x / 170, z / 170 + 3);
  // 가운데는 얕은 대륙붕, 바깥은 깊은 바다. 큰 여울과 긴 해구가 가로지른다
  const big = noise(x / 430 + 7, z / 430), far = smooth(230, 880, r);
  let h = lerp(-42, -165, far) + big * lerp(22, 85, far) + mid * lerp(10, 24, far) + fine * 4;
  h = lerp(h, -16 + mid * 6, smooth(.3, .48, noise(x / 310 + 80, z / 310 + 20)) * .92);
  h -= smooth(.13, .015, Math.abs(noise(x / 560 + 31, z / 560 + 9))) * smooth(330, 640, r) * (150 + mid * 50);
  const rg = 1 - Math.abs(noise(x / 240 + 50, z / 240));
  h += rg * rg * rg * 15 - 5;
  if (h > -9) h = -9 + (h + 9) * .25;
  h -= smooth(1350, 1800, r) * 50;
  h = lerp(h, -9 + mid * 3 + fine * 1.5, smooth(300, 90, r));
  for (const p of flats) {
    const dx = x - p.x, dz = z - p.z, R = p.r * (1.75 + Math.min(p.depth, 400) / 400);
    if (dx > R || dx < -R || dz > R || dz < -R) continue;
    const d = Math.hypot(dx, dz);
    if (d < R) h = lerp(h, -p.depth + fine * 2 + mid * 3, smooth(R, p.r * .8, d));
  }
  { // 수정 협곡: 굽이치는 틈
    const dx = x - crystal.x, dz = z - crystal.z;
    if (dx * dx + dz * dz < 40000) {
      const a = dx * .8 + dz * .6, b = -dx * .6 + dz * .8 + Math.sin(a / 34) * 20;
      h -= smooth(50, 15, Math.abs(b)) * smooth(175, 125, Math.hypot(dx, dz)) * 86;
    }
  }
  { // 심연: 가파른 원형 구덩이
    const d = Math.hypot(x - abyss.x, z - abyss.z);
    if (d < 380) {
      h = lerp(h, -150 + fine * 8, smooth(380, 215, d));
      const wob = noise(x / 28, z / 28) * 9;
      h = lerp(h, -360 + fine * 9, smooth(212, 172, d + wob * 1.6)); // 벽 중간의 턱
      h = lerp(h, -abyss.depth + fine * 2, smooth(142, 78, d + wob));
    }
  }
  for (const [ix, iz, R, H] of ISLES) {
    const dx = x - ix, dz = z - iz, m = R * 8;
    if (dx > m || dx < -m || dz > m || dz < -m) continue;
    const s = Math.hypot(dx, dz) / R + noise(x / 34 + ix, z / 34) * .22 + noise(x / 11, z / 11 + iz) * .05;
    if (s > 8) continue;
    const k = H / R > .55 ? 1 : 0; // 가파른 섬은 절벽
    const isle = s < 1
      ? (k ? H * (1 - smooth(.45, 1, s)) + (1 - s) * H * .35 : H * Math.pow(1 - s, 1.35)) + noise(x / 9, z / 9) * (1 - s) * 1.6
      : -(s - 1) * R * .3 - (s - 1) ** 2 * R * .3 - (s - 1) ** 3 * 1.1;
    h = smax(h, isle, 1.5);
  }
  return h;
}
export function slopeAt(x, z, e = 1.5) {
  const dx = height(x + e, z) - height(x - e, z), dz = height(x, z + e) - height(x, z - e);
  return { x: -dx / (2 * e), z: -dz / (2 * e), s: Math.hypot(dx, dz) / (2 * e) };
}

const C = s => { const c = new THREE.Color(s); return [c.r, c.g, c.b]; };
const SAND = C('#d9c79a'), WET = C('#b9a677'), GRASS = C('#6d9a4a'), MOSS = C('#486f3f'), ROCK = C('#7d756b'), CLIFF = C('#a4988a'),
  REEF = C('#c9a58f'), SILT = C('#7f8ea0'), DEEP = C('#4a5470'), KELPG = C('#7c8a55'), LAVA = C('#4b3a3c'), VIOLET = C('#6a5a8c'), PALE = C('#a9b7bd');
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const LOCAL = [['coral', REEF], ['kelp', KELPG], ['vents', LAVA], ['crystal', VIOLET], ['jelly', VIOLET], ['whale', PALE], ['city', PALE]].map(([i, c]) => [byId[i], c]);

function groundColor(x, z, h, sl) {
  const n = noise(x / 23, z / 23) * .5 + .5;
  let c;
  if (h > .4) {
    c = mix(SAND, mix(GRASS, MOSS, n), smooth(1.3, 2.6, h + n * .8));
    c = mix(c, CLIFF, smooth(.75, 1.25, sl));
  } else {
    c = mix(WET, SAND, smooth(-14, -2, h));
    c = mix(c, SILT, smooth(-26, -90, h));
    c = mix(c, DEEP, smooth(-130, -330, h));
    for (const [p, col] of LOCAL) {
      const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz, R = p.r * 1.4;
      if (d2 < R * R) c = mix(c, col, smooth(R, p.r * .6, Math.sqrt(d2)) * (.45 + n * .4));
    }
    c = mix(c, h < -170 ? DEEP : ROCK, smooth(.5, 1, sl));
  }
  const v = .86 + n * .24;
  return [c[0] * v, c[1] * v, c[2] * v];
}

const N = 32, W = N + 1;
let sharedIndex;
function indexArray() {
  if (sharedIndex) return sharedIndex;
  const ix = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b);
  }
  // 가장자리 치마: 단계가 다른 조각 사이의 틈을 가린다
  const edge = [];
  for (let i = 0; i < N; i++) edge.push([i, i + 1], [N * W + i + 1, N * W + i], [(i + 1) * W, i * W], [i * W + N, (i + 1) * W + N]);
  const S = W * W;
  for (const [a, b] of edge) ix.push(a, b, S + a, b, S + b, S + a);
  return sharedIndex = new THREE.BufferAttribute(new Uint16Array(ix), 1);
}

function buildChunk(x0, z0, size) {
  const st = size / N, M = W + 2, hs = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) hs[j * M + i] = height(x0 + (i - 1) * st, z0 + (j - 1) * st);
  const cnt = W * W, pos = new Float32Array(cnt * 6), nor = new Float32Array(cnt * 6), col = new Float32Array(cnt * 6);
  let lo = 1e9, hi = -1e9;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, q = (j + 1) * M + i + 1, h = hs[q];
    const gx = (hs[q - 1] - hs[q + 1]) / (2 * st), gz = (hs[q - M] - hs[q + M]) / (2 * st), l = Math.hypot(gx, 1, gz);
    const c = groundColor(x0 + i * st, z0 + j * st, h, Math.hypot(gx, gz));
    for (const o of [k, cnt + k]) {
      pos[o * 3] = i * st; pos[o * 3 + 1] = o === k ? h : h - size * .06 - 1; pos[o * 3 + 2] = j * st;
      nor[o * 3] = gx / l; nor[o * 3 + 1] = 1 / l; nor[o * 3 + 2] = gz / l;
      col[o * 3] = c[0]; col[o * 3 + 1] = c[1]; col[o * 3 + 2] = c[2];
    }
    if (h < lo) lo = h; if (h > hi) hi = h;
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indexArray());
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const c = new THREE.Vector3(size / 2, (lo + hi) / 2, size / 2);
  g.boundingSphere = new THREE.Sphere(c, Math.hypot(size * .71, (hi - lo) / 2 + 4));
  return g;
}

export const SPAN = 4096, MIN = 64;
export class Terrain {
  constructor(material) {
    this.group = new THREE.Group(); this.mat = material; this.nodes = new Map(); this.queue = []; this.frame = 0;
  }
  key(x, z, s) { return x + ',' + z + ',' + s; }
  get(x, z, s) {
    const n = this.nodes.get(this.key(x, z, s));
    if (n) n.used = this.frame;
    return n;
  }
  build(x, z, s) {
    const m = new THREE.Mesh(buildChunk(x, z, s), this.mat);
    m.position.set(x, 0, z); m.visible = false; m.matrixAutoUpdate = false; m.updateMatrix();
    this.group.add(m);
    this.nodes.set(this.key(x, z, s), { m, used: this.frame });
  }
  want(x, z, s, d) { this.queue.push([d, x, z, s]); }
  visit(x, z, s, cam) {
    const dx = Math.max(x - cam.x, 0, cam.x - x - s), dz = Math.max(z - cam.z, 0, cam.z - z - s), d = Math.hypot(dx, dz);
    const me = this.get(x, z, s);
    if (s > MIN && d < s * .95) {
      const h = s / 2, kids = [[x, z], [x + h, z], [x, z + h], [x + h, z + h]];
      let ok = true;
      for (const [a, b] of kids) if (!this.get(a, b, h)) { this.want(a, b, h, d + h * .1); ok = false; }
      if (ok) { for (const [a, b] of kids) this.visit(a, b, h, cam); return; }
    }
    if (me) me.m.visible = d < this.far;
  }
  update(cam, budget, far) {
    this.frame++; this.far = far; this.queue.length = 0;
    for (const n of this.nodes.values()) n.m.visible = false;
    const S = SPAN / 4;
    for (let z = -SPAN / 2; z < SPAN / 2; z += S) for (let x = -SPAN / 2; x < SPAN / 2; x += S) {
      if (!this.get(x, z, S)) this.build(x, z, S);
      this.visit(x, z, S, cam);
    }
    this.queue.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(budget, this.queue.length); i++) this.build(...this.queue[i].slice(1));
    if (this.frame % 300 === 0 && this.nodes.size > 240)
      for (const [k, n] of this.nodes) if (this.frame - n.used > 600) { this.group.remove(n.m); n.m.geometry.dispose(); this.nodes.delete(k); }
    return this.queue.length;
  }
}

/** 전체 바다의 깊이 지도: 바다색과 해도에 쓴다. */
export const HM = 384;
export async function bakeHeights(onProgress) {
  const f = new Float32Array(HM * HM), half = new Uint16Array(HM * HM);
  let t = performance.now();
  for (let j = 0; j < HM; j++) {
    for (let i = 0; i < HM; i++) {
      const h = height(((i + .5) / HM - .5) * SPAN, ((j + .5) / HM - .5) * SPAN);
      f[j * HM + i] = h; half[j * HM + i] = THREE.DataUtils.toHalfFloat(h);
    }
    if (performance.now() - t > 30) { onProgress(j / HM); await new Promise(r => setTimeout(r)); t = performance.now(); }
  }
  const tex = new THREE.DataTexture(half, HM, HM, THREE.RedFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { data: f, tex };
}
