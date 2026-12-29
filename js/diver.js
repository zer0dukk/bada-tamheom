import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, lerp, smooth, damp } from './util.js';
import { mat } from './gfx.js';
import { col, Mesher, T, sph, cyl, box, tube, loft } from './geo.js';
import { limb, plume, mx } from './myth.js';

/* 플레이어: 머리가 큰 게임 캐릭터가 후드 달린 잠수복을 입었다. 몸은 하나로 이어진 피부를 뼈대로 움직이고, 머리와 공기통은 뼈에 붙인다.
   머리 +y, 앞 +z, 원점은 허리. 색은 SUITS 의 한 벌(data.js) */
const rgb = s => { const c = col(s); return [c.r, c.g, c.b]; };
const SKIN = rgb('#f6c9a2'), HAIR = rgb('#5a3426'), HAIR2 = rgb('#8a5638'), STEEL = rgb('#b9c6cc'), BLACK = rgb('#16212b');
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const BONES = { hips: [null, 0, -.1, 0], spine: ['hips', 0, 0, 0], chest: ['spine', 0, .12, 0], head: ['chest', 0, .33, 0] };
for (const [k, s] of [['L', -1], ['R', 1]]) Object.assign(BONES, { ['arm' + k]: ['chest', s * .14, .25, 0], ['fore' + k]: ['arm' + k, s * .235, .09, 0], ['hand' + k]: ['fore' + k, s * .3, -.06, 0], ['leg' + k]: ['hips', s * .095, -.18, 0], ['shin' + k]: ['leg' + k, s * .1, -.39, 0], ['foot' + k]: ['shin' + k, s * .1, -.6, 0], ['tip' + k]: ['foot' + k, s * .1, -.82, 0] });
const NAMES = Object.keys(BONES), ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));

class Skin {
  constructor() { this.p = []; this.c = []; this.g = []; this.si = []; this.sw = []; this.ix = []; }
  v(x, y, z, c, w, glow = 0) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]); this.g.push(c[3] ?? glow); const e = Object.entries(w).filter(q => q[1] > .001).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, q) => a + q[1], 0) || 1; for (let i = 0; i < 4; i++) { this.si.push(e[i] ? ID[e[i][0]] : 0); this.sw.push(e[i] ? e[i][1] / s : 0); } return this.p.length / 3 - 1; }
  /** 가로 단면을 위에서 아래로 이어 붙인다. [y, 중심x, 중심z, 폭, 앞, 뒤] */
  loft(rows, seg, paint, weight, sub = 3) {
    const R = []; for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub, a = rows[Math.max(i - 1, 0)], b = rows[i], c = rows[i + 1], d = rows[Math.min(i + 2, rows.length - 1)]; R.push(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } R.push(rows.at(-1));
    const base = this.p.length / 3; for (const [y, cx, cz, rx, rf, rb] of R) for (let j = 0; j < seg; j++) { const a = j / seg * TAU, c = Math.cos(a), s = Math.sin(a); this.v(cx + c * Math.abs(rx), y, cz + s * Math.abs(s > 0 ? rf : rb), paint(y, c, s), weight(y)); }
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * seg + j, b = base + i * seg + (j + 1) % seg; this.ix.push(a, b, a + seg, b, b + seg, a + seg); }
    for (const [i, up] of [[0, 1], [R.length - 1, 0]]) { const [y, cx, cz] = R[i], k = this.v(cx, y + (up ? .004 : -.004), cz, paint(y, 0, 0), weight(y)); for (let j = 0; j < seg; j++) { const a = base + i * seg + j, b = base + i * seg + (j + 1) % seg; up ? this.ix.push(k, b, a) : this.ix.push(k, a, b); } }
  }
  /** (u,v) 격자 조각 */
  patch(nu, nv, f, paint, weight) { const base = this.p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, q = f(u, v); this.v(...q, paint(u, v), typeof weight === 'function' ? weight(q[1]) : weight); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; this.ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } return [base, this.p.length / 3]; }
  ball(x, y, z, r, c, w, glow = 0, sy = 1) { return this.patch(12, 8, (u, v) => { const a = u * TAU, b = v * Math.PI; return [x + Math.sin(b) * Math.cos(a) * r, y + Math.cos(b) * r * sy, z + Math.sin(b) * Math.sin(a) * r]; }, () => [...c, glow], w); }
  build() { const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', this.p, 3); F('color', this.c, 3); F('aGlow', this.g, 1); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); F('skinWeight', this.sw, 4); g.setIndex(this.ix); g.computeVertexNormals(); return g; }
}

const torsoW = y => { const c = smooth(-.02, .16, y), q = smooth(-.16, -.02, y); return { chest: c, spine: (1 - c) * q, hips: (1 - c) * (1 - q) }; };

export function makeDiver(suit) {
  const S = new Skin(), B = new Skin(), MAIN = rgb(suit.main), ACC = rgb(suit.accent), TRIM = [...rgb(suit.trim), suit.glow || 0], DARK = rgb(suit.dark), FIN = rgb(suit.fin || suit.accent), band = y => suit.stripe && Math.abs(((y + 1) * 7.2) % 1 - .5) < .2;
  const suitAt = y => band(y) ? TRIM : MAIN;
  // 목에서 엉덩이까지 한 벌. 어깨는 V 자로 색을 나누고 옆구리는 어둡게
  S.loft([[.36, 0, 0, .085, .085, .085], [.325, 0, 0, .1, .095, .1], [.27, 0, 0, .15, .132, .138], [.18, 0, 0, .176, .156, .15], [.06, 0, 0, .184, .164, .155], [-.06, 0, 0, .19, .17, .162], [-.14, 0, 0, .192, .172, .168], [-.21, 0, 0, .178, .156, .158], [-.27, 0, 0, .15, .125, .13], [-.31, 0, 0, .08, .08, .08]], 56, (y, c, s) => { return y > .172 ? ACC : y > .158 ? TRIM : Math.abs(c) > .9 && y > -.2 ? DARK : suitAt(y); }, torsoW, 7);
  S.loft([[.4, 0, 0, .088, .088, .088], [.39, 0, 0, .104, .104, .104], [.335, 0, 0, .112, .108, .112], [.32, 0, 0, .09, .09, .09]], 28, () => DARK, () => ({ chest: 1 }));
  S.loft([[-.085, 0, 0, .17, .15, .15], [-.092, 0, 0, .202, .183, .175], [-.132, 0, 0, .204, .185, .18], [-.14, 0, 0, .17, .15, .15]], 36, () => BLACK, torsoW);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const A = 'arm' + k, F = 'fore' + k, H = 'hand' + k, L = 'leg' + k, N = 'shin' + k, Q = 'foot' + k, P = 'tip' + k;
    const armW = y => { const h = smooth(-.03, -.08, y), f = smooth(.13, .05, y), c = smooth(.21, .3, y) * .7; return { chest: c, [A]: (1 - c) * (1 - f), [F]: f * (1 - h), [H]: h }; };
    S.loft([[.305, s * .1, 0, .03, .04, .04], [.285, s * .125, 0, .062, .07, .07], [.22, s * .165, 0, .073, .074, .074], [.13, s * .212, 0, .067, .068, .068], [.04, s * .255, 0, .068, .069, .069], [-.03, s * .29, 0, .064, .066, .066]], 24, (y, c) => y > .205 ? ACC : y > .19 ? TRIM : c * s > .72 ? DARK : suitAt(y), armW, 6);
    S.loft([[-.018, s * .282, 0, .06, .062, .062], [-.022, s * .285, 0, .073, .075, .075], [-.042, s * .295, 0, .072, .074, .074], [-.05, s * .298, 0, .05, .05, .05]], 20, () => ACC, armW);
    // 장갑
    S.loft([[-.04, s * .294, 0, .05, .052, .052], [-.07, s * .306, 0, .056, .064, .062], [-.115, s * .325, .002, .058, .076, .07], [-.16, s * .342, .002, .046, .066, .06], [-.19, s * .352, .002, .02, .032, .03]], 18, () => DARK, () => ({ [H]: 1 })); S.ball(s * .3, -.105, .07, .028, DARK, { [H]: 1 }, 0, 1.35);
    const legW = y => { const h = smooth(-.29, -.19, y) * .8, n = smooth(-.34, -.45, y), f = smooth(-.55, -.63, y); return { hips: h, [L]: (1 - h) * (1 - n), [N]: n * (1 - f), [Q]: f }; };
    S.loft([[-.17, s * .08, 0, .06, .08, .08], [-.22, s * .09, 0, .094, .098, .1], [-.31, s * .1, 0, .096, .097, .098], [-.4, s * .1, 0, .084, .086, .084], [-.48, s * .1, 0, .076, .076, .078], [-.54, s * .1, 0, .072, .072, .074]], 28, (y, c, z) => z > .3 && y > -.43 && y < -.345 ? DARK : c * s > .8 ? ACC : suitAt(y), legW, 7);
    // 부츠와 오리발
    S.loft([[-.495, s * .1, 0, .07, .07, .072], [-.503, s * .1, 0, .084, .084, .086], [-.53, s * .1, .002, .083, .084, .084], [-.575, s * .1, .006, .077, .084, .077], [-.63, s * .1, .016, .083, .1, .08], [-.69, s * .1, .022, .075, .088, .07], [-.72, s * .1, .02, .04, .05, .045]], 22, y => y > -.527 ? ACC : y < -.672 ? BLACK : DARK, legW, 4);
    const wt = y => { const t = smooth(-.68, -.92, y); return { [Q]: 1 - t, [P]: t }; }; for (const zz of [1, -1]) B.patch(24, 20, (u, v) => { const q = u * 2 - 1, w = lerp(.055, .165, smooth(0, .8, v)), y = -.64 - v * .4 + Math.max(0, Math.abs(q) - .1) ** 2 * smooth(.5, 1, v) * .1 - Math.cos(q * Math.PI * 3) * smooth(.7, 1, v) * .014, rib = Math.max(0, Math.cos(q * Math.PI * 3)) ** 3 * .012 * (1 - v * .6); return [s * .1 + (zz > 0 ? q : -q) * w, y, .02 + zz * (.005 + rib + .02 * (1 - v) ** 3)]; }, (u, v) => { const q = Math.cos((u * 2 - 1) * Math.PI * 3); return v > .93 || q > .8 && v < .85 ? DARK : FIN; }, wt);
  }
  const bones = NAMES.map(n => { const b = new THREE.Bone(); b.name = n; return b; }), J = Object.fromEntries(NAMES.map((n, i) => [n, bones[i]])); for (const n of NAMES) { const [par, x, y, z] = BONES[n], q = par ? BONES[par] : [0, 0, 0, 0]; J[n].position.set(x - q[1], y - q[2], z - q[3]); if (par) J[par].add(J[n]); }
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(J.hips); g.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones), m = mat({ double: 1, glow: 1 }), geo = S.build(), body = new THREE.SkinnedMesh(geo, m), fins = new THREE.SkinnedMesh(B.build(), m); for (const o of [body, fins]) { o.frustumCulled = false; g.add(o); o.bind(sk, new THREE.Matrix4()); }

  const put = (M, bone) => { const o = new THREE.Mesh(M.build(), m), b = BONES[bone]; o.position.set(-b[1], -b[2], -b[3]); o.frustumCulled = false; J[bone].add(o); return o; };
  const hy = .6; { const M = new Mesher();
    M.add(sph(1, 34, 26), (x, y, z) => mx(SKIN, rgb('#eeb08a'), smooth(-.2, -1, y) * .5), T(0, hy, 0, 0, 0, 0, .262, .245, .245));
    for (const s of [-1, 1]) { M.add(sph(.034, 12, 9), '#f29a85', T(s * .148, hy - .112, .184, 0, s * .6, 0, 1, .6, .3)); limb(M, [[s * .062, hy + .07, .233], [s * .1, hy + .082, .225], [s * .135, hy + .072, .208]], .009, .006, () => HAIR, 7); }
    M.add(sph(.013, 10, 8), '#e9a27e', T(0, hy - .048, .243)); M.add(new THREE.TorusGeometry(.028, .0065, 7, 14, Math.PI * .8), '#8f4238', T(0, hy - .092, .226, .3, 0, Math.PI * 1.1));
    { // 옆으로 넘긴 앞머리 한 덩어리
      const p = [], ix = [], n = 60, k = 12; for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / k, x = u * lerp(.12, .2, v), e = (u * 1.55 + 1.75) % 1, low = .092 + .034 * e ** 1.6 + .03 * u * u, y = lerp(.19, low, v), th = .012 + .012 * Math.sin(Math.min(1, v * 1.15) * Math.PI) * (1 - e * .5), z = .245 * Math.sqrt(Math.max(.02, 1 - (x / .262) ** 2 - (y / .245) ** 2)); p.push(x, hy + y, z + th); }
      for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); h.setIndex(ix); h.computeVertexNormals(); M.add(h, (x, y) => mx(HAIR2, HAIR, smooth(hy + .08, hy + .17, y))); }
    // 후드: 얼굴 구멍 테두리에서 뒤통수까지 구면을 따라 잇는다
    const U = 80, W = 24, p = [], ix = [], R = [.287, .272, .272], rim = a => { const x = .75 * Math.cos(a), y = .63 * Math.sin(a) - .1; return new THREE.Vector3(x, y, Math.sqrt(1 - x * x - y * y)); }, back = new THREE.Vector3(0, .12, -1).normalize(), q = new THREE.Vector3();
    for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) { const r0 = rim(i / U * TAU), w = Math.acos(clamp(r0.dot(back), -1, 1)), t = j / W * .998, k = Math.sin(w) || 1; q.copy(r0).multiplyScalar(Math.sin((1 - t) * w) / k).addScaledVector(back, Math.sin(t * w) / k); p.push(q.x * R[0], hy + q.y * R[1], q.z * R[2] - .006); }
    for (let j = 0; j < W; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; ix.push(a, a + U + 1, a + 1, a + 1, a + U + 1, a + U + 2); }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); h.setIndex(ix); h.computeVertexNormals(); { const N = h.attributes.normal; for (let i = 0; i < N.count; i++) { const v = new THREE.Vector3(p[i * 3], p[i * 3 + 1] - hy, p[i * 3 + 2]).normalize(); N.setXYZ(i, v.x, v.y, v.z); } }
    M.add(h, () => MAIN);
    const strip = (x0, x1, o, c) => { const p = [], ix = [], n = 44; for (let i = 0; i <= n; i++) { const a = lerp(1.02, 4.05, i / n); for (const x of [x0, x1]) { const k = Math.sqrt(1 - (x / .287) ** 2); p.push(x, hy + Math.sin(a) * .272 * k * (1 + o), Math.cos(a) * .272 * k * (1 + o) - .006); } if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const v = new THREE.Vector3(p[i * 3], p[i * 3 + 1] - hy, p[i * 3 + 2]).normalize(); N.setXYZ(i, v.x, v.y, v.z); } } M.add(g, () => c); };
    for (let i = -3; i < 3; i++) strip(i * .017, (i + 1) * .017, .014, ACC); for (const s of [-1, 1]) { strip(s * .051, s * .064, .014, TRIM); if (suit.stripe) for (let i = 0; i < 3; i++) strip(s * (.13 + i * .018), s * (.148 + i * .018), .014, TRIM); }
    M.add(tube(Array.from({ length: 49 }, (_, i) => { const v = rim(i / 48 * TAU); return [v.x * .287, hy + v.y * .272, v.z * .272 - .006]; }), .0125, 9), () => DARK);
    M.add(loft([{ z: -.03, rx: .03, ry: .1 }, { z: .04, rx: .024, ry: .078, y: .018 }, { z: .085, rx: .017, ry: .054, y: .042 }, { z: .118, rx: .011, ry: .03, y: .066 }, { z: .136, rx: .004, ry: .01, y: .086 }], 18), () => ACC, T(0, hy + .255, -.03, -Math.PI / 2, 0, 0)); // 후드 위 작은 지느러미
    put(M, 'head'); }
  // 눈은 따로 두어 깜빡인다
  const eyeM = new Mesher(); for (const s of [-1, 1]) { const q = T(s * .096, 0, .219, 0, s * .38, 0); eyeM.add(sph(1, 20, 16), (x, y) => mx(rgb('#7a4a2c'), rgb('#1d1512'), smooth(-.75, .05, y)), q.clone().multiply(T(0, 0, 0, 0, 0, 0, .037, .052, .018))); eyeM.add(sph(1, 10, 8), '#f2f6f6', q.clone().multiply(T(.011, .019, .0145, 0, 0, 0, .0095, .012, .005))); } const lids = put(eyeM, 'head'); lids.position.y += hy - .008;
  // 물안경과 스노클. 배에서는 이마로 올린다
  const mask = new THREE.Group(); mask.position.set(0, hy - BONES.head[2], 0); J.head.add(mask); {
    const M = new Mesher(), G = new Mesher(), sg = (v, e) => Math.sign(v) * Math.abs(v) ** e, on = (a, k, o) => { const c = Math.cos(a), s = Math.sin(a), x = sg(c, .62) * .182 * k, y = (sg(s, .7) * .083 + (s < 0 ? .036 * Math.exp(-((x / .042) ** 2)) : 0)) * k + .004; return [x, y, .274 * Math.sqrt(1 - (x / .32) ** 2 - (y / .32) ** 2) + o]; };
    const loop = (k, o) => Array.from({ length: 65 }, (_, i) => on(i / 64 * TAU, k, o)); M.add(tube(loop(1.06, -.022), .02, 9), () => BLACK); M.add(tube(loop(1, .002), .0125, 9), () => ACC);
    for (const s of [-1, 1]) limb(M, [[s * .19, .004, .206], [s * .288, .012, .09], [s * .302, .02, -.04], [s * .2, .03, -.222], [0, .034, -.286]], .016, .016, () => BLACK, 9);
    M.add(tube([[.2, -.15, .17], [.275, -.13, .1], [.318, -.05, .04], [.326, .08, 0], [.318, .2, -.03], [.3, .31, -.055], [.285, .345, -.06]], .0165, 10), () => BLACK); M.add(tube([[.3225, .15, -.018], [.316, .215, -.034], [.3, .31, -.055], [.2835, .349, -.0605]], .0195, 12), () => ACC); M.add(box(.04, .03, .03), () => ACC, T(.312, .02, .015));
    const p = [], ix = [], n = 64, r = 8; for (let j = 0; j <= r; j++) for (let i = 0; i <= n; i++) p.push(...on(i / n * TAU, j / r, 0)); for (let j = 0; j < r; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g2.setIndex(ix); g2.computeVertexNormals(); G.add(g2, (x, y) => mx(rgb('#7fd8e8'), rgb('#f0ffff'), smooth(.02, .06, y + x * .5)));
    const a = new THREE.Mesh(M.build(), m), b = new THREE.Mesh(G.build(), mat({ alpha: .2, double: 1, glow: .2 })); a.frustumCulled = b.frustumCulled = false; b.renderOrder = 4; mask.add(a, b); }
  // 공기통. 모은 음이 등에 한 줄로 켜진다
  const pack = new Mesher(), zb = -.232, TK = suit.tank ? rgb(suit.tank) : ACC; pack.add(cyl(.08, .08, .23, 28), (x, y) => Math.abs(Math.abs(y) - .07) < .001 ? BLACK : TK, T(0, .09, zb)); for (const y of [.205, -.025]) pack.add(sph(1, 26, 14), () => TK, T(0, y, zb, 0, 0, 0, .08, .045, .08)); for (const y of [.165, .02]) pack.add(cyl(.0845, .0845, .022, 28), () => BLACK, T(0, y, zb)); pack.add(box(.15, .24, .05), () => DARK, T(0, .1, -.165));
  pack.add(cyl(.02, .024, .05, 12), () => STEEL, T(0, .262, zb)); pack.add(cyl(.016, .016, .085, 10), () => STEEL, T(.02, .285, zb, 0, 0, Math.PI / 2)); limb(pack, [[-.02, .285, zb], [-.13, .335, -.17], [-.185, .3, -.02], [-.16, .2, .11], [-.1, .13, .165]], .0125, .0125, () => BLACK, 8); pack.add(cyl(.032, .034, .03, 18), () => BLACK, T(-.085, .118, .172, Math.PI / 2, 0, 0)); pack.add(cyl(.018, .018, .036, 14), () => ACC, T(-.085, .118, .174, Math.PI / 2, 0, 0));
  for (const s of [-1, 1]) limb(pack, [[s * .085, .2, -.15], [s * .1, .312, -.05], [s * .1, .29, .09], [s * .115, .16, .152], [s * .13, .02, .136], [s * .175, -.05, .02]], .0165, .0165, () => BLACK, 8); pack.add(box(.21, .02, .016), () => BLACK, T(0, .075, .166)); pack.add(box(.034, .03, .02), () => STEEL, T(0, .075, .168)); put(pack, 'chest');
  const lamp = new Mesher(); lamp.add(box(.056, .044, .02), () => STEEL, T(0, -.112, .185)); lamp.add(sph(.032, 14, 10), '#fff0c4', T(-.212, -.19, .04), 1.5); lamp.add(cyl(.012, .034, .03, 12), () => ACC, T(-.212, -.155, .04)); put(lamp, 'hips');
  const gm = new Mesher(), gems = []; for (let i = 0; i < 7; i++) { const p0 = gm.p.length / 3; gm.add(sph(.0115, 12, 9), '#8ff5e4', T(0, -.022 + i * .0375, zb - .0815, 0, 0, 0, 1, 1, .6)); gems.push([p0, gm.p.length / 3]); } const gemMesh = put(gm, 'chest');

  const to = (n, x, y, z, k) => { const r = J[n].rotation; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k; }; let lit = -1, ph = 0, st = 0;
  /** mode: swim | ride | sit. move 0..1 나아가는 정도, fast 0..1 돌진, tilt 몸 기울기 */
  const pose = (dt, t, { mode, move = 0, fast = 0, tilt = 0, songs = 0 }) => {
    if (songs !== lit) { lit = songs; const A = gemMesh.geometry.attributes.aGlow, C = gemMesh.geometry.attributes.color; gems.forEach(([p, q], i) => { for (let v = p; v < q; v++) { A.setX(v, i < songs ? 1.6 : 0); C.setXYZ(v, ...(i < songs ? [.28, .91, .77] : BLACK)); } }); A.needsUpdate = C.needsUpdate = true; }
    fins.visible = mode !== 'sit'; mask.rotation.x += ((mode === 'sit' ? -.66 : 0) - mask.rotation.x) * damp(5, dt); { const b = (t * .31) % 1, w = b < .035 ? Math.abs(b / .0175 - 1) : 1, q = Math.max(.08, w); lids.scale.y = q; } const k = damp(9, dt);
    if (mode === 'sit') { const b = Math.sin(t * 1.3) * .02; to('hips', 0, 0, 0, k); to('spine', .12 + b, 0, 0, k); to('chest', .1, .1, 0, k); to('head', -.08, Math.sin(t * .23) * .35, 0, k); for (const [q, s] of [['L', -1], ['R', 1]]) { to('leg' + q, -1.42, 0, s * .2, k); to('shin' + q, 1.15, 0, 0, k); to('foot' + q, -.9, 0, 0, k); to('tip' + q, 0, 0, 0, k); } to('armR', -.35, 0, .5, k); to('foreR', -.7, 0, 0, k); to('handR', 0, 0, 0, k); to('armL', -.6, 0, -.1, k); to('foreL', -.75, 0, .15, k); to('handL', .2, 0, 0, k); }
    else { ph += dt * lerp(2.3, lerp(5.4, 7.6, fast), move); const D = mode === 'ride' ? 1 : smooth(.25, .85, fast), Am = mode === 'ride' ? .1 : lerp(.13, lerp(.36, .33, D), move), u = Math.sin(ph) * D * Am; to('hips', u * .7, 0, 0, k); to('spine', -Math.sin(ph - .5) * D * Am * .55 + .04, 0, Math.sin(ph) * (1 - D) * .03, k); to('chest', -Math.sin(ph + .5) * D * Am * .4, Math.sin(ph) * (1 - D) * move * .08, 0, k); to('head', -tilt * .46 + Math.sin(ph + .4) * D * .06, Math.sin(t * .4) * .12 * (1 - move), 0, k);
      for (const [q, s] of [['L', -1], ['R', 1]]) { const p = ph + (q === 'L' ? Math.PI * (1 - D) : 0); to('leg' + q, Math.sin(p) * Am - .04, 0, s * lerp(.07, .012, D), k * 1.6); to('shin' + q, .1 + Math.max(0, Math.sin(p - 1.1)) * Am * lerp(1.5, 1.05, D), 0, 0, k * 1.6); to('foot' + q, .06 + Math.sin(p - 1.8) * Am * lerp(.9, .5, D), 0, 0, k * 1.6); to('tip' + q, Math.sin(p - 2.6) * (.12 + Am * lerp(1.25, .75, D)), 0, 0, k * 1.6); }
      if (mode === 'ride') for (const [q, s] of [['L', -1], ['R', 1]]) { to('arm' + q, -2.75, 0, -s * .12, k); to('fore' + q, -.25, 0, 0, k); to('hand' + q, .35, 0, 0, k); }
      else { st = (st + dt * .3 * (.4 + move)) % 1; const re = smooth(0, .42, st) * (1 - smooth(.5, .82, st)), out = Math.sin(clamp((st - .46) / .4) * Math.PI), w = move * (1 - D), id = Math.sin(t * 1.25); for (const [q, s] of [['L', -1], ['R', 1]]) { const x = lerp(lerp(-.32 + id * .1, -re * 2.75 + .1, w), .16, D * move), z = lerp(lerp(s * (.42 + id * .13), s * (.12 + out * 1.05), w), -s * .1, D * move); to('arm' + q, x, 0, z, k * .8); to('fore' + q, lerp(lerp(-.55 + id * .12, -.35 * re - out * .5, w), -.04, D * move), 0, 0, k * .8); to('hand' + q, lerp(id * .25, .1, move), 0, lerp(s * id * .15, 0, move), k); } } }
  };
  return { g, pose, dispose() { g.traverse(o => { o.geometry?.dispose(); }); sk.dispose(); m.dispose(); } };
}
