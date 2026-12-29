import * as THREE from '../vendor/three.module.min.js';
import { noise, rng, TAU, smooth, clamp, lerp } from './util.js';

export const col = s => new THREE.Color(s);
export const T = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** 여러 조각을 색과 발광 값을 가진 하나의 형상으로 합친다 */
export class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.i = []; }
  /** paint: 색 | [아래색, 위색] | (x,y,z,nx,ny,nz)=>[r,g,b,glow] (원래 좌표) */
  add(geo, paint, m, glow = 0) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const P = geo.attributes.position, N = geo.attributes.normal, base = this.p.length / 3, v = new THREE.Vector3(), nm = m && new THREE.Matrix3().getNormalMatrix(m);
    let lo = 0, hi = 1, a, b;
    if (Array.isArray(paint)) { geo.computeBoundingBox(); lo = geo.boundingBox.min.y; hi = geo.boundingBox.max.y; a = col(paint[0]); b = col(paint[1]); } else if (typeof paint !== 'function') a = b = col(paint);
    const t = new THREE.Color();
    for (let k = 0; k < P.count; k++) {
      const x = P.getX(k), y = P.getY(k), z = P.getZ(k); let gl = glow;
      if (a) t.copy(a).lerp(b, (y - lo) / (hi - lo || 1)); else { const r = paint(x, y, z, N.getX(k), N.getY(k), N.getZ(k)); t.setRGB(r[0], r[1], r[2]); if (r[3] !== undefined) gl = r[3]; }
      v.set(x, y, z); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.set(N.getX(k), N.getY(k), N.getZ(k)); if (m) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(t.r, t.g, t.b); this.g.push(gl);
    }
    const flip = m && m.determinant() < 0, I = geo.index, cnt = I ? I.count : P.count, at = k => base + (I ? I.getX(k) : k);
    for (let k = 0; k < cnt; k += 3) flip ? this.i.push(at(k), at(k + 2), at(k + 1)) : this.i.push(at(k), at(k + 1), at(k + 2));
    return this;
  }
  build(inst) {
    const g = inst ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('aGlow', F(this.g, 1)); g.setIndex(this.i);
    return g;
  }
}

export function loft(sec, seg = 12, warp) {
  const p = [], ix = [];
  sec.forEach((s, i) => { for (let j = 0; j < seg; j++) { const a = j / seg * TAU, q = [(s.x || 0) + Math.cos(a) * s.rx, (s.y || 0) + Math.sin(a) * s.ry, s.z]; warp && warp(q, a, i); p.push(...q); } });
  for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; ix.push(a, b, a + seg, b, b + seg, a + seg); }
  const caps = [[0, 1], [sec.length - 1, 0]];
  for (const [i, f] of caps) { const s = sec[i], c = p.length / 3; p.push(s.x || 0, s.y || 0, s.z); for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; f ? ix.push(c, b, a) : ix.push(c, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function tube(pts, rad, seg = 6) {
  const v = pts.map(p => new THREE.Vector3(...p)), p = [], ix = [], t = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(1, 0, 0);
  const R = i => typeof rad === 'function' ? rad(i / (v.length - 1)) : Array.isArray(rad) ? rad[i] : rad;
  v.forEach((q, i) => {
    t.copy(v[Math.min(i + 1, v.length - 1)]).sub(v[Math.max(i - 1, 0)]).normalize();
    if (i === 0 && Math.abs(t.x) > .9) n.set(0, 1, 0);
    n.addScaledVector(t, -n.dot(t)).normalize(); b.crossVectors(t, n);
    for (let j = 0; j < seg; j++) { const a = j / seg * TAU, c = Math.cos(a) * R(i), s = Math.sin(a) * R(i); p.push(q.x + n.x * c + b.x * s, q.y + n.y * c + b.y * s, q.z + n.z * c + b.z * s); }
  });
  for (let i = 0; i < v.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, c = i * seg + (j + 1) % seg; ix.push(a, c, a + seg, c, c + seg, a + seg); }
  const e = p.length / 3, L = v[v.length - 1]; p.push(L.x, L.y, L.z); for (let j = 0; j < seg; j++) ix.push(e, (v.length - 1) * seg + j, (v.length - 1) * seg + (j + 1) % seg);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** 평평한 지느러미. pts 는 XY 평면 */
export function fin(pts) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ShapeGeometry(s, 4); return g; }
export function lump(r, detail, amp, freq, seed = 0, sy = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) / r, y = P.getY(i) / r, z = P.getZ(i) / r;
    const n = noise(x * freq + seed + 9, y * freq + z * freq * .7 + 30) + .5 * noise(z * freq * 1.7 + seed + 50, x * freq + y * freq * 1.3 + 70), k = 1 + n * amp;
    P.setXYZ(i, x * r * k, y * r * k * sy, z * r * k);
  }
  g.computeVertexNormals(); return g;
}
export const smoothGeo = g => { // 겹친 점의 법선을 평균내 매끈하게
  const P = g.attributes.position, N = g.attributes.normal, m = new Map();
  for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(3) + P.getY(i).toFixed(3) + P.getZ(i).toFixed(3), e = m.get(k) || [0, 0, 0, []]; e[0] += N.getX(i); e[1] += N.getY(i); e[2] += N.getZ(i); e[3].push(i); m.set(k, e); }
  for (const [x, y, z, l] of m.values()) { const d = Math.hypot(x, y, z) || 1; for (const i of l) N.setXYZ(i, x / d, y / d, z / d); }
  return g;
};
const cyl = (a, b, h, s = 8, o = false) => new THREE.CylinderGeometry(a, b, h, s, 1, o), box = (x, y, z) => new THREE.BoxGeometry(x, y, z), sph = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
export { cyl, box, sph };
const mixc = (a, b, t) => [lerp(a.r, b.r, t), lerp(a.g, b.g, t), lerp(a.b, b.b, t)];

// ── 식생 ────────────────────────────────────────────────
export const plants = {
  branch(lo) { // 가지산호
    const M = new Mesher(), r = rng(3);
    const grow = (x, y, z, dx, dy, dz, len, rad, d) => {
      const nx = x + dx * len, ny = y + dy * len, nz = z + dz * len;
      M.add(tube([[x, y, z], [nx, ny, nz]], [rad, rad * .72], lo ? 3 : 5), (a, b) => mixc(col('#d9546b'), col('#ffd9c2'), clamp(b / 1.7)), null, d > 2 ? .25 : 0);
      if (d < (lo ? 2 : 3)) for (let i = 0; i < (d ? 2 : 4); i++) { const a = r() * TAU, s = .45 + r() * .35; let u = dx * .5 + Math.cos(a) * s, v = dy * .7 + .45, w = dz * .5 + Math.sin(a) * s; const l = Math.hypot(u, v, w); grow(nx, ny, nz, u / l, v / l, w / l, len * .82, rad * .72, d + 1); }
    };
    grow(0, -.1, 0, 0, 1, 0, .5, .13, 0); return M.build();
  },
  brain(lo) {
    const g = smoothGeo(lump(1, lo ? 1 : 3, .05, 2, 4, .75));
    return new Mesher().add(g, (x, y, z) => { const n = Math.abs(noise(x * 4 + 11, z * 4 + y * 5 + 20)); return mixc(col('#7f8f3c'), col('#e8d779'), smooth(.02, .22, n)); }, T(0, .2, 0)).build();
  },
  table() {
    const M = new Mesher(); M.add(cyl(.16, .3, .8, 7), '#8d6f8a', T(0, .35, 0));
    const g = cyl(1.5, .25, .32, 18); M.add(g, (x, y, z) => { const r = Math.hypot(x, z) / 1.5; return mixc(col('#6a3f9e'), col('#d58be0'), r * r * r); }, T(0, .88, 0, .08, 0, .05));
    M.add(cyl(.9, .15, .22, 14), ['#5f3f94', '#b878d0'], T(.5, 1.3, .2, -.1, 0, .1)); return M.build();
  },
  fan(lo) {
    const M = new Mesher(), r = rng(8);
    const g = (x, y, a, l, w, d) => { const nx = x + Math.sin(a) * l, ny = y + Math.cos(a) * l; M.add(tube([[x, y, 0], [nx, ny, Math.sin(nx * 2) * .08]], [w, w * .7], lo ? 3 : 4), (q, b) => mixc(col('#b3247a'), col('#ff9b7a'), clamp(b / 2)), null, .12); if (d < (lo ? 3 : 5)) { g(nx, ny, a - .22 - r() * .2, l * .84, w * .7, d + 1); g(nx, ny, a + .22 + r() * .2, l * .84, w * .7, d + 1); } };
    g(0, -.05, 0, .42, .07, 0); return M.build();
  },
  tubes(lo) {
    const M = new Mesher(), r = rng(12);
    for (let i = 0; i < 7; i++) { const h = .7 + r() * 1.3, a = r() * TAU, d = r() * .45, R = .12 + r() * .09; M.add(cyl(R * 1.25, R, h, lo ? 5 : 9, true), ['#3a5fae', '#8fd6e8'], T(Math.cos(a) * d, h / 2, Math.sin(a) * d, Math.sin(a) * .2, 0, -Math.cos(a) * .2)); M.add(cyl(R * 1.05, R * 1.05, .02, lo ? 5 : 9), '#aef7ff', T(Math.cos(a) * (d + h * .1), h * .9, Math.sin(a) * (d + h * .1), Math.sin(a) * .2, 0, -Math.cos(a) * .2), .9); }
    return M.build();
  },
  anemone(lo) {
    const M = new Mesher(), r = rng(21); M.add(cyl(.38, .45, .4, 10), '#b0607a', T(0, .15, 0));
    for (let i = 0; i < 34; i += lo ? 3 : 1) { const a = i * 2.4, d = Math.sqrt(i / 34) * .42, x = Math.cos(a) * d, z = Math.sin(a) * d, l = .55 + r() * .3; M.add(tube(lo ? [[x, .3, z], [x * 2, .3 + l, z * 2]] : [[x, .3, z], [x * 1.5, .3 + l * .55, z * 1.5], [x * 2, .3 + l, z * 2]], lo ? .075 : [.05, .042, .05], lo ? 3 : 4), (p, q) => [...mixc(col('#d76a8e'), col('#ffe9b0'), smooth(.4, .95, q)), smooth(.7, 1, q) * .6]); }
    return M.build();
  },
  grass(lo) {
    const M = new Mesher(), r = rng(31);
    for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() * .5, h = .7 + r() * .9; const g = new THREE.PlaneGeometry(lo ? .12 : .09, h, 1, lo ? 1 : 3); const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const q = P.getY(k) / h + .5; P.setX(k, P.getX(k) * (1 - q * .8)); P.setZ(k, q * q * .28); } g.computeVertexNormals(); M.add(g, ['#2f6b4a', '#a7cf6a'], T(Math.cos(a) * d, h / 2 - .05, Math.sin(a) * d, 0, r() * TAU, 0)); }
    return M.build();
  },
  kelp(lo) { // 높이 1, 인스턴스에서 늘린다
    const M = new Mesher(), r = rng(41); const pts = []; for (let i = 0; i <= 12; i++) pts.push([Math.sin(i * .9) * .012, i / 12, Math.cos(i * .7) * .012]);
    M.add(tube(pts, .0055, 4), ['#4c5a22', '#8a9a3a']);
    for (let i = 0; i < 30; i += lo ? 2 : 1) { const y = .06 + i / 30 * .94, a = i * 2.2, l = .085 + r() * .05; const g = new THREE.PlaneGeometry(lo ? .04 : .026, l, 1, lo ? 1 : 2), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const q = P.getY(k) / l + .5; P.setXYZ(k, P.getX(k) * (1 - Math.abs(q - .4) * 1.3), q * l * .8, q * l * .75 + (P.getX(k) ** 2) * 9); } g.computeVertexNormals(); M.add(g, (p, q) => mixc(col('#5f7326'), col('#c9c255'), clamp(q * 9)), T(0, y, 0, 0, a, 0)); if (!lo) M.add(sph(.0085, 5, 4), '#d6c75a', T(Math.sin(a) * .012, y, Math.cos(a) * .012), .25); }
    return M.build();
  },
  bloom(lo) { // 심해꽃: 어둠에서 빛나는 등
    const M = new Mesher(), r = rng(51);
    for (let i = 0; i < 5; i++) { const a = r() * TAU, d = .1 + r() * .4, h = .5 + r() * 1.1, x = Math.cos(a) * d, z = Math.sin(a) * d; M.add(tube([[x * .3, 0, z * .3], [x * .8, h * .6, z * .8], [x, h, z]], [.035, .022, .018], 4), ['#27385c', '#4f8fae'], null, .08); M.add(sph(.075 + r() * .05, lo ? 5 : 8, lo ? 4 : 6), '#8ffff0', T(x, h, z, 0, 0, 0, 1, 1.3, 1), 1.5); }
    return M.build();
  },
  crystal() {
    const M = new Mesher(), r = rng(61);
    for (let i = 0; i < 7; i++) { const h = i ? .5 + r() * 1.2 : 2.3, R = .12 + h * .1, a = r() * TAU, t = i ? .3 + r() * .5 : .05; const g = loft([{ z: 0, rx: R, ry: R }, { z: h * .78, rx: R * .92, ry: R * .92 }, { z: h, rx: .01, ry: .01 }], 6).toNonIndexed(); g.computeVertexNormals(); M.add(g, (x, y, z) => { const q = z / h; return [...mixc(col('#7a3fc0'), col('#ffc9f4'), q), .22 + q * .55]; }, new THREE.Matrix4().multiplyMatrices(T(0, -.1, 0, 0, a, 0), T(0, 0, 0, -Math.PI / 2 + t, 0, 0))); }
    return M.build();
  },
  rock(lo) { return new Mesher().add(lump(1, lo ? 1 : 2, .34, 1.3, 2, .72), (x, y, z, a, n) => { const k = .72 + noise(x * 3 + 5, z * 3 + y * 2 + 8) * .3, c = mixc(col('#6d6a66'), col('#8f9a80'), smooth(.4, .9, n)); return [c[0] * k, c[1] * k, c[2] * k]; }).build(); },
  bush() { return new Mesher().add(smoothGeo(lump(.8, 2, .3, 2.2, 6, .7)), ['#3c6a35', '#8bb557'], T(0, .3, 0)).build(); },
  palm() {
    const M = new Mesher(), pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([t * t * 1.4, t * 6.4, 0]); }
    M.add(tube(pts, t => .22 - t * .09, 7), ['#7b6145', '#b39a72']);
    for (let i = 0; i < 17; i++) { const up = i % 3 === 2 ? 1 : 0; const g = new THREE.PlaneGeometry(1, 3.1, 2, 6), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const q = P.getY(k) / 3.1 + .5, x = P.getX(k) * Math.sin(Math.min(1, q * 1.25 + .12) * Math.PI) * 1.1; P.setXYZ(k, x, (up ? 1.7 : .85) * Math.sin(q * 1.9) - q * q * (up ? 1.7 : 2.7) - Math.abs(x) * .5, q * (up ? 2.2 : 2.7)); } g.computeVertexNormals(); M.add(g, (x, y, z) => mixc(col('#3d7a3a'), col('#a9cc5f'), z / 3), T(1.4, 6.35, 0, 0, i * 2.4, 0)); }
    for (let i = 0; i < 3; i++) M.add(sph(.15, 7, 5), '#6b4a2f', T(1.4 + Math.cos(i * 2.1) * .2, 6.15, Math.sin(i * 2.1) * .2)); return M.build();
  }
};

// ── 생물 (머리 +z) ───────────────────────────────────────
const body = (list, seg, paint, L = 1) => [loft(list.map(([z, rx, ry, y = 0]) => ({ z: z * L, rx: rx * L, ry: ry * L, y: y * L })), seg), paint];
const FISH = [[-.5, .006, .03], [-.42, .012, .045], [-.3, .035, .09], [-.15, .06, .14], [0, .075, .165], [.14, .078, .165], [.27, .068, .14], [.38, .048, .095], [.46, .025, .05], [.5, .005, .01]];
function fishOf(k, paint, tail, extra) {
  const M = new Mesher(); M.add(loft(FISH.flatMap(([z, x, y], i, a) => i < a.length - 1 ? [{ z, rx: x, ry: y * k }, { z: (z + a[i + 1][0]) / 2, rx: (x + a[i + 1][1]) / 2, ry: (y + a[i + 1][2]) / 2 * k }] : [{ z, rx: x, ry: y * k }]), 9), paint);
  const S = T(0, 0, 0, 0, -Math.PI / 2, 0); // XY 평면을 ZY 평면으로
  M.add(fin([[-.46, 0], [-.68, .17 * k], [-.6, 0], [-.68, -.17 * k]]), tail, S); M.add(fin([[.2, .15 * k], [-.05, .27 * k], [-.32, .1 * k]]), tail, S); M.add(fin([[.02, -.15 * k], [-.18, -.25 * k], [-.32, -.09 * k]]), tail, S);
  for (const s of [-1, 1]) { M.add(fin([[0, 0], [.16, .02], [.12, -.1]]), tail, T(s * .07, -.02, .14, 0, s > 0 ? .7 : Math.PI - .7, 0)); M.add(sph(.02, 6, 5), '#101418', T(s * .052, .03 * k, .37)); }
  extra && extra(M); return M;
}
const hx = s => { const c = col(s); return [c.r, c.g, c.b]; };
export const animals = {
  sardine: () => fishOf(.62, (x, y) => y > .03 ? hx('#2f6f94') : y > .01 ? hx('#7fc3d6') : hx('#e6eef0'), '#9fc0cc'),
  clown: () => fishOf(1.05, (x, y, z) => [.27, .0, -.31].some((c, i) => Math.abs(z - c) < [.045, .055, .035][i]) ? hx('#fff6ea') : hx('#ff7a24'), '#ff9a3c'),
  tang: () => fishOf(1.35, (x, y, z) => z < -.36 ? hx('#ffd52e') : Math.abs(y - .07) < .05 && z < .2 && z > -.3 ? hx('#0b1440') : hx('#2a5bea'), (x, y) => x < -.45 ? hx('#ffd52e') : hx('#2348c8')),
  lantern: () => fishOf(.85, (x, y, z) => y < -.035 && Math.abs(Math.sin(z * 34)) > .72 ? [.4, 1, .95, 2.4] : hx('#2c3a58'), '#3d5478'),
  dolphin(L = 2.6) {
    const M = new Mesher(), P = [[-.5, .008, .02], [-.4, .02, .04], [-.25, .055, .075], [-.08, .09, .105], [.08, .1, .115], [.2, .09, .1], [.3, .068, .08], [.37, .045, .055], [.405, .022, .026, -.012], [.46, .016, .016, -.016], [.5, .005, .006, -.018]];
    M.add(...body(P, 14, (x, y, z) => y < -.02 * L ? hx('#dfe6ea') : y < .025 * L ? hx('#8fa3b0') : hx('#4d6474'), L));
    M.add(fin([[0, 0], [-.06, .1], [-.12, .11], [-.13, 0]].map(p => p.map(v => v * L))), '#46596a', T(0, .09 * L, 0, 0, -Math.PI / 2, 0));
    flukes(M, L, '#46596a', .15); pecs(M, L, .16, .08, -.05, .17, '#54697a'); return M;
  },
  whale(L = 15) {
    const M = new Mesher(), P = [[-.5, .008, .016], [-.42, .018, .034], [-.32, .036, .05], [-.2, .066, .076], [-.06, .098, .1], [.08, .115, .112], [.2, .115, .11], [.3, .1, .095, -.004], [.38, .078, .074, -.008], [.45, .048, .044, -.01], [.5, .012, .014, -.012]];
    M.add(...body(P.flatMap((p, i) => i < P.length - 1 ? [p, p.map((v, k) => (v + (P[i + 1][k] || 0)) / 2)] : [p]).map(p => [p[0], p[1], p[2], p[3] || 0]), 26, (x, y, z) => {
      const a = Math.atan2(y, x), belly = y < -.03 * L && z > -.12 * L; if (belly) return Math.sin(a * 46) > 0 ? hx('#dfe6e6') : hx('#9fb0b6');
      const n = noise(x * 1.3 + 9, z * 1.1 + y); return mixc(col('#22364a'), col('#5b7688'), clamp(.3 + n * .8));
    }, L));
    flukes(M, L, '#2c4358', .17); pecs(M, L, .2, .1, -.045, .3, '#4a6478', '#dfe6e6');
    M.add(fin([[0, 0], [-.03, .03], [-.075, .028], [-.1, 0]].map(p => p.map(v => v * L))), '#22364a', T(0, .083 * L, -.12 * L, 0, -Math.PI / 2, 0));
    for (const s of [-1, 1]) { M.add(sph(.008 * L, 8, 6), '#0c1016', T(s * .1 * L, -.022 * L, .3 * L)); for (let i = 0; i < 7; i++) M.add(sph(.005 * L, 5, 4), '#7f97a4', T(s * (.03 + (i % 3) * .02) * L, (.052 - (i % 3) * .008) * L, (.36 + i * .014) * L)); } return M;
  },
  shark(L = 9.5) {
    const M = new Mesher(), P = [[-.5, .008, .03], [-.4, .02, .04], [-.25, .05, .062], [-.08, .078, .085], [.1, .092, .09], [.24, .096, .082], [.36, .094, .066], [.45, .088, .048], [.49, .08, .032], [.5, .03, .012]];
    const F = []; P.forEach((p, i) => { F.push(p); if (i < P.length - 1) for (const t of [.33, .66]) F.push(p.map((v, k) => lerp(v, P[i + 1][k], t))); });
    M.add(...body(F, 30, (x, y, z) => { if (y < -.012 * L) return hx('#e3eaea'); const u = Math.round(z / L * 26), v = Math.round(Math.atan2(y, x) * 7); return (u + v) % 2 === 0 ? hx('#e9f4f2') : hx('#2f5668'); }, L));
    const S = T(0, 0, 0, 0, -Math.PI / 2, 0); M.add(fin([[-.47, 0], [-.62, .2], [-.58, .02], [-.6, -.11], [-.5, -.02]].map(p => p.map(v => v * L))), '#355e70', S); M.add(fin([[0, 0], [-.07, .11], [-.1, .1], [-.13, 0]].map(p => p.map(v => v * L))), '#355e70', T(0, .075 * L, -.03 * L, 0, -Math.PI / 2, 0));
    pecs(M, L, .17, .08, -.035, .22, '#355e70'); for (const s of [-1, 1]) M.add(sph(.008 * L, 6, 5), '#0c1016', T(s * .09 * L, .005 * L, .43 * L)); return M;
  },
  manta(W = 5.6) { // 폭 W
    const M = new Mesher(), nx = 28, nz = 9, h = W / 2;
    for (const top of [1, 0]) {
      const p = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const a = i / nx * 2 - 1, q = j / nz, A = Math.abs(a); const front = .3 * (1 - A ** 1.4) - .06 * A, back = -.24 * (1 - A) ** .8 - .1 * A - .05 * Math.sin(A * Math.PI), z = lerp(back, front, q), th = .07 * (1 - A) ** 1.6 * Math.sin(q * Math.PI) ** .7; p.push(a * h, (top ? th : -th * .7) * W, z * W); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; top ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
      M.add(g, (x, y, z) => { if (!top) return Math.abs(x) < .16 * W && Math.sin(x * 9 / W * 5.6) * Math.sin(z * 8) > .6 ? hx('#46566a') : hx('#eef3f4'); const s = smooth(.05, .12, Math.abs(Math.abs(x) / W - .13 - z / W * .3)); return mixc(col('#c9d8de'), col('#1f2c3f'), s); });
    }
    for (const s of [-1, 1]) { M.add(tube([[s * .07 * W, 0, .27 * W], [s * .085 * W, -.01 * W, .33 * W], [s * .06 * W, -.03 * W, .37 * W]], [.022 * W, .018 * W, .008 * W], 6), '#25344a'); M.add(sph(.012 * W, 6, 5), '#0a0d12', T(s * .1 * W, .012 * W, .24 * W)); }
    M.add(tube([[0, 0, -.22 * W], [0, 0, -.5 * W], [0, .01, -.75 * W]], [.012 * W, .006 * W, .002 * W], 5), '#1f2c3f'); return M;
  },
  turtle(L = 1.7) {
    const M = new Mesher(), sg = new THREE.SphereGeometry(1, 26, 14); const cells = []; const r = rng(4); for (let i = 0; i < 26; i++) cells.push([r() * 2 - 1, r() * 2 - 1]);
    M.add(sg, (x, y, z) => { if (y < -.12) return hx('#e4d9a8'); let a = 9, b = 9; for (const [u, v] of cells) { const d = Math.hypot(x - u, z - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a < .06 ? hx('#d8c98a') : mixc(col('#4e5a2c'), col('#8a7a3a'), clamp(a * 2.6)); }, T(0, 0, -.02 * L, 0, 0, 0, .33 * L, .15 * L, .42 * L));
    M.add(loft([[.36, .06, .055], [.45, .062, .06], [.53, .078, .072], [.6, .068, .062], [.65, .03, .028]].map(([z, a, b]) => ({ z: z * L, rx: a * L, ry: b * L, y: .02 * L })), 10), ['#d6cf98', '#6f7a42']);
    for (const s of [-1, 1]) {
      M.add(sph(.014 * L, 6, 5), '#0b0d10', T(s * .066 * L, .04 * L, .57 * L));
      const f = fin([[0, .1], [.22, .1], [.5, -.12], [.56, -.24], [.42, -.2], [.18, -.06], [0, -.05]].map(p => p.map(v => v * L))); M.add(f, '#7d874a', T(s * .24 * L, -.02 * L, .2 * L, Math.PI / 2, 0, 0, s, 1, 1));
      const b = fin([[0, .06], [.14, 0], [.22, -.14], [.1, -.13], [0, -.05]].map(p => p.map(v => v * L))); M.add(b, '#7d874a', T(s * .2 * L, -.03 * L, -.34 * L, Math.PI / 2, 0, 0, s, 1, 1));
    } return M;
  },
  oarfish(L = 10) {
    const M = new Mesher(), s = []; for (let i = 0; i <= 40; i++) { const t = i / 40 - .5, w = Math.min(1, (t + .52) * 2.4) * (t > .46 ? .6 : 1); s.push({ z: t * L, rx: .012 * L * w, ry: .034 * L * w }); }
    M.add(loft(s, 10), (x, y, z) => Math.sin(z * 9 + y * 6) > .85 ? [.25, .4, .55, .1] : [.75, .85, .92, .16]);
    const pts = []; for (let i = 0; i <= 40; i++) { const t = .48 - i / 40 * .98; pts.push([t * L, (.03 + (i % 2) * .025) * L * Math.min(1, (t + .52) * 2.4)]); } for (let i = 40; i >= 0; i--) { const t = .48 - i / 40 * .98; pts.push([t * L, .02 * L * Math.min(1, (t + .52) * 2.4)]); }
    M.add(fin(pts), '#ff4a5a', T(0, 0, 0, 0, -Math.PI / 2, 0), .5); for (let i = 0; i < 4; i++) M.add(tube([[0, .03 * L, .47 * L], [0, (.09 + i * .012) * L, (.46 - i * .02) * L], [0, (.1 + i * .01) * L, (.4 - i * .03) * L]], .003 * L, 4), '#ff5a66', null, .8);
    for (const q of [-1, 1]) M.add(sph(.009 * L, 8, 6), '#0b0d10', T(q * .008 * L, .006 * L, .475 * L)); return M;
  },
  angler(L = 1.5) {
    const M = new Mesher(), P = [[-.5, .02, .05], [-.35, .06, .1], [-.15, .17, .22], [.08, .24, .3], [.24, .24, .29], [.34, .2, .22], [.38, .1, .1]]; M.add(...body(P, 14, (x, y, z) => mixc(col('#1f1a28'), col('#4a3a44'), clamp(.4 + noise(x * 6 + 4, z * 6 + y * 5) * .6)), L));
    M.add(loft([[.3, .2, .05], [.4, .22, .05], [.47, .17, .03]].map(([z, a, b]) => ({ z: z * L, rx: a * L, ry: b * L, y: -.17 * L })), 12), '#3a2c36'); for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2; M.add(new THREE.ConeGeometry(.012 * L, .11 * L, 5), '#e8e4d0', T(a * .17 * L, -.09 * L, (.45 - a * a * .08) * L)); M.add(new THREE.ConeGeometry(.01 * L, .09 * L, 5), '#e8e4d0', T(a * .15 * L, .03 * L, (.41 - a * a * .07) * L, Math.PI, 0, 0)); }
    M.add(tube([[0, .27 * L, .18 * L], [0, .46 * L, .3 * L], [0, .5 * L, .48 * L], [0, .4 * L, .6 * L]], .01 * L, 5), '#4a3a44'); M.add(sph(.05 * L, 10, 8), '#b8fff0', T(0, .39 * L, .61 * L), 6);
    const S = T(0, 0, 0, 0, -Math.PI / 2, 0); M.add(fin([[-.46, 0], [-.72, .16], [-.66, 0], [-.72, -.16]].map(p => p.map(v => v * L))), '#3a2c36', S); for (const s of [-1, 1]) { M.add(sph(.022 * L, 8, 6), '#cfe8e0', T(s * .15 * L, .14 * L, .28 * L), .8); M.add(fin([[0, 0], [.18, .06], [.16, -.08]].map(p => p.map(v => v * L))), '#3a2c36', T(s * .2 * L, -.02 * L, 0, 0, s > 0 ? .8 : Math.PI - .8, 0)); } return M;
  },
  octopus(R = 1.3) {
    const M = new Mesher(); M.add(smoothGeo(lump(R, 3, .08, 2, 3, 1.25)), (x, y, z) => mixc(col('#7a2438'), col('#e07a5a'), clamp(.4 + noise(x * 2 + 3, y * 2 + z * 2 + 6) * .8)), T(0, R * 1.5, -R * .5, -.5, 0, 0)); M.add(sph(R * .72, 14, 10), '#a53c48', T(0, R * .55, 0));
    for (const s of [-1, 1]) { M.add(sph(R * .2, 9, 7), '#f0c890', T(s * R * .5, R * .95, R * .42), .35); M.add(box(R * .22, R * .05, R * .05), '#0c0a10', T(s * R * .54, R * .95, R * .6)); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12, d = R * (.4 + t * 3.4), w = a + Math.sin(t * 5 + i) * .35; pts.push([Math.cos(w) * d, R * (.45 - t * .5) + Math.sin(t * 6 + i * 1.7) * R * .25 * t, Math.sin(w) * d]); } M.add(tube(pts, t => R * .24 * (1 - t) + .02, 7), (x, y, z) => mixc(col('#8f2f42'), col('#f0a088'), clamp(.5 + Math.sin(Math.hypot(x, z) * 7) * .4))); } return M;
  },
  jelly(kind) {
    const M = new Mesher(), lamp = kind === 'lamp'; const pts = lamp ? [[0, .62], [.2, .6], [.38, .48], [.46, .28], [.45, .08], [.4, -.02]] : [[0, .36], [.22, .34], [.42, .24], [.56, .08], [.58, -.02], [.52, -.05]];
    const c = lamp ? ['#ff9ad0', '#8ad8ff'] : ['#cfe6ff', '#f4fbff'];
    M.add(new THREE.LatheGeometry(pts.reverse().map(p => new THREE.Vector2(...p)), 20), (x, y, z) => { const a = Math.atan2(z, x), rib = Math.abs(Math.sin(a * 4)) > .93 ? 1 : 0; return [...mixc(col(c[0]), col(c[1]), clamp(y * 1.7)), (lamp ? .75 : .22) + rib * .5]; });
    if (lamp) M.add(sph(.15, 10, 8), '#fff0c8', T(0, .3, 0), 3); else for (let i = 0; i < 4; i++) M.add(new THREE.TorusGeometry(.1, .025, 5, 10), '#f7b8e0', T(Math.cos(i * TAU / 4) * .15, .16, Math.sin(i * TAU / 4) * .15, Math.PI / 2, 0, 0), .6);
    const n = lamp ? 12 : 16, len = lamp ? 2.6 : .9; for (let i = 0; i < n; i++) { const a = i / n * TAU, r = lamp ? .4 : .52, L = len * (.7 + (i * 7 % 5) * .1), p = []; for (let k = 0; k <= 5; k++) p.push([Math.cos(a) * r * (1 - k * .05), -k / 5 * L, Math.sin(a) * r * (1 - k * .05)]); M.add(tube(p, t => .013 * (1 - t * .6), 3), c[0], null, lamp ? .8 : .3); }
    for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(.16, 1.3, 1, 8), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const y = P.getY(k) - .6; P.setXYZ(k, P.getX(k) * (1.3 + y * .5) + Math.sin(y * 9) * .04, y, Math.sin(y * 7 + i) * .05 + .1); } g.computeVertexNormals(); M.add(g, c[1], T(0, .05, 0, 0, i * TAU / 4, 0), lamp ? .6 : .25); } return M;
  },
  gull() { const M = new Mesher(); M.add(loft([{ z: -.35, rx: .02, ry: .02 }, { z: 0, rx: .09, ry: .09 }, { z: .22, rx: .07, ry: .07 }, { z: .36, rx: .01, ry: .01 }], 7), '#f2f4f2'); for (const s of [-1, 1]) M.add(fin([[0, .1], [.45, .14], [1, -.05], [.45, -.02], [0, -.1]]), (x) => x > .8 ? hx('#2a3038') : hx('#dfe6e8'), T(0, .04, 0, Math.PI / 2, 0, 0, s, 1, 1)); return M; }
};
function flukes(M, L, c, w) { for (const s of [-1, 1]) M.add(fin([[0, .05], [.06, .045], [w, -.06], [w * .92, -.075], [.05, -.03], [0, -.022]].map(p => p.map(v => v * L))), c, T(0, 0, -.48 * L, Math.PI / 2, 0, 0, s, 1, 1)); }
function pecs(M, L, z, x, y, len, c, under) { for (const s of [-1, 1]) { const f = fin([[0, .05], [len * .4, .025], [len * .85, -.075], [len, -.13], [len * .8, -.12], [len * .35, -.04], [0, -.035]].map(p => p.map(v => v * L))); M.add(f, under ? (a) => a > len * L * .25 ? hx(under) : hx(c) : c, T(s * x * L, y * L, z * L, Math.PI / 2, -s * .3, -s * .12, s, 1, 1)); } }
