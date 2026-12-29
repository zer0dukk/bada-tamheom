import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, lerp, smooth } from './util.js';
import { mat, U } from './gfx.js';
import { Mesher, T, loft, tube, cyl, box, sph, fin, col } from './geo.js';

/** 돛 그림: 왼쪽이 돛대, 가로 3.35 세로 4.6 비율 */
export function sailArt(d) {
  const W = 374, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), [A, B] = d.c; x.fillStyle = A; x.fillRect(0, 0, W, H); x.fillStyle = x.strokeStyle = B; const y = v => H * (1 - v);
  if (d.id === 'red') x.fillRect(0, y(.56), W, H * .14); if (d.id === 'navy') for (let i = 0; i < 9; i++) x.fillRect(0, y((i + .75) / 9), W, H / 21); if (d.id === 'sunset') { const g = x.createLinearGradient(0, H, 0, H * .15); g.addColorStop(0, B); g.addColorStop(1, A); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  if (d.id === 'sun') { x.translate(118, y(.27)); x.beginPath(); x.arc(0, 0, 52, 0, TAU); x.fill(); for (let i = 0; i < 12; i++) { x.rotate(TAU / 12); x.beginPath(); x.moveTo(-10, 64); x.lineTo(10, 64); x.lineTo(0, 98); x.fill(); } x.setTransform(1, 0, 0, 1, 0, 0); }
  if (d.id === 'night') { const star = (a, b, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const t = i / 10 * TAU - Math.PI / 2, q = i % 2 ? r * .45 : r; x.lineTo(a + Math.cos(t) * q, b + Math.sin(t) * q); } x.fill(); }; for (let i = 0; i < 46; i++) star((i * 97 + 31) % W, (i * 151 + 47) % H, 5 + (i * 7) % 9); x.beginPath(); x.arc(96, y(.24), 46, 0, TAU); x.fill(); x.fillStyle = A; x.beginPath(); x.arc(118, y(.265), 40, 0, TAU); x.fill(); }
  if (d.id === 'check') for (let i = 0; i < 11; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(j * 47, H - (i + 1) * 47, 47, 47); if (d.id === 'wave' || d.id === 'candy') for (let i = -9; i < 13; i++) { x.beginPath(); x.lineWidth = 22; for (let k = -10; k <= W + 10; k += 6) x.lineTo(k, d.id === 'wave' ? i * 54 + Math.sin(k / 22) * 11 : i * 54 + k); x.stroke(); }
  x.strokeStyle = 'rgba(40,40,60,.16)'; x.lineWidth = 2; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(0, i / 6 * H); x.lineTo(W, i / 6 * H); x.stroke(); } return c;
}

export function makeBoat() {
  const g = new THREE.Group(), M = new Mesher(), wood = (x, y, z) => { const b = Math.sin((y * 9) * TAU) > .75 ? .72 : 1, c = y > .34 ? col('#f0e4c6') : y > .22 ? col('#1f7f86') : col('#a5653a'); return [c.r * b, c.g * b, c.b * b]; };
  const S = [[-3.1, .72, .55, .5], [-2.6, .92, .78, .42], [-1.4, 1.14, .92, .36], [0, 1.2, .95, .34], [1.3, 1.06, .9, .38], [2.3, .72, .78, .5], [3, .32, .56, .68], [3.45, .04, .2, .9]];
  const hull = (k, inner) => { const p = [], ix = [], n = 12; for (const [z, w, d, top] of S) for (let j = 0; j <= n; j++) { const a = Math.PI * j / n, c = Math.cos(a), s = Math.sin(a); p.push(Math.sign(c) * Math.abs(c) ** .72 * w * k, top - s ** .8 * d * k + (inner ? .02 : 0), z * (inner ? .97 : 1)); }
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + 1, c = a + n + 1, d = c + 1; ix.push(a, c, b, b, c, d); } const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); h.setIndex(ix); h.computeVertexNormals(); return h; };
  M.add(hull(1), wood); M.add(hull(.93, 1), ['#6e4327', '#b97f4e']);
  M.add(box(1.36, 1, .06), ['#7a4a2b', '#f0e4c6'], T(0, .06, -3.08, 0, 0, 0, 1, .86, 1));
  for (const s of [-1, 1]) M.add(tube(S.map(([z, w, , t]) => [s * w, t + .03, z]), .055, 6), '#8c5630');
  for (const [z, w] of [[-2, 1.8], [-.5, 2.1], [1.1, 1.95]]) M.add(box(w, .07, .42), '#c98f5a', T(0, .14, z)); M.add(box(1.7, .05, 4.4), '#9a6a42', T(0, -.3, -.3));
  M.add(cyl(.055, .085, 6.4, 9), ['#8c5630', '#c99a63'], T(0, 3, .75)); M.add(tube([[0, .85, 3.3], [0, 1.1, 4.4]], [.06, .035], 6), '#8c5630');
  M.add(box(.07, .95, .42), '#7a4a2b', T(0, -.1, -3.28)); M.add(tube([[0, .5, -3.25], [.1, .68, -2.2]], .035, 5), '#c99a63');
  M.add(new THREE.TorusGeometry(.24, .06, 7, 16), '#e8dcc0', T(.4, .2, 2.1, Math.PI / 2, 0, 0)); M.add(box(.5, .36, .4), '#8c5630', T(-.45, .02, 1.9)); // 밧줄과 상자
  M.add(tube([[-.62, .5, -2.9], [-.62, 1.5, -2.95], [-.45, 1.62, -2.95]], .025, 5), '#3a3f45'); M.add(cyl(.09, .11, .22, 8), '#ffd98a', T(-.42, 1.42, -2.95), 3.2); M.add(cyl(.02, .13, .1, 8), '#3a3f45', T(-.42, 1.58, -2.95));
  for (const a of [[0, 6.1, .75, 0, .86, 3.3], [0, 6.1, .75, 1.12, .4, .3], [0, 6.1, .75, -1.12, .4, .3], [0, 6.1, .75, 0, .55, -3.1]]) M.add(tube([a.slice(0, 3), a.slice(3)], .012, 3), '#d8cfb6');
  const m = mat({ double: 1 }); g.add(new THREE.Mesh(M.build(), m));
  // 돛: 활대와 함께 돈다. 부풀기는 매 프레임 계산
  const sail = new THREE.Group(); sail.position.set(0, 0, .75); g.add(sail); const B = new Mesher(); B.add(tube([[0, 1.25, -.08], [0, 1.2, -3.5]], [.05, .04], 6), '#8c5630'); sail.add(new THREE.Mesh(B.build(), m));
  const cloth = (nx, ny, f, paint) => { const p = new THREE.PlaneGeometry(1, 1, nx, ny), q = new Mesher().add(p, paint).build(), uv = []; for (let i = 0; i < p.attributes.position.count; i++) uv.push(p.attributes.position.getX(i) + .5, p.attributes.position.getY(i) + .5); { const W = []; for (let i = 0; i < uv.length; i += 2) W.push(uv[i] * lerp(1, .04, uv[i + 1] ** 1.15), uv[i + 1]); q.setAttribute('uv', new THREE.Float32BufferAttribute(W, 2)); } const me = new THREE.Mesh(q, mat({ double: 1, glow: .12 })); me.frustumCulled = false; return { me, set(bil, t) { const P = q.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, ...f(uv[i * 2], uv[i * 2 + 1], bil, t)); P.needsUpdate = true; q.computeVertexNormals(); } }; };
  const red = col('#d9542f');
  const white = () => [1, 1, 1, 1];
  const main = cloth(8, 22, (a, b, bil, t) => { const w = lerp(3.35, .12, b ** 1.15), y = lerp(1.32, 5.95, b); return [Math.sin(a * Math.PI * .9) * bil * (1 - b * .55) * Math.sin(Math.min(1, b * 1.4 + .2) * Math.PI * .5) + Math.sin(t * 7 + a * 9 + b * 5) * .02 * a, y, -.08 - a * w]; }, white);
  const jib = cloth(6, 12, (a, b, bil, t) => { const z0 = lerp(3.55, .1, b), z1 = lerp(.35, .1, b); return [Math.sin(a * Math.PI) * bil * .6 * (1 - b) + Math.sin(t * 6 + a * 7) * .012, lerp(.95, 5.5, b), lerp(z0, z1, a)]; }, white);
  sail.add(main.me); g.add(jib.me); const pen = cloth(6, 1, (a, b, bil, t) => [Math.sin(t * 8 - a * 5) * .1 * a, 6.25 + (b - .5) * .26 * (1 - a), -a * 1.1], () => [red.r, red.g, red.b, 1]); const pg = new THREE.Group(); pg.position.z = .75; pg.add(pen.me); g.add(pg);
  // 돛 무늬는 펼친 모양 그대로 그린 그림을 입힌다
  const tex = new THREE.CanvasTexture(document.createElement('canvas')); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; main.me.material.map = jib.me.material.map = tex;
  const paintSail = d => { tex.image = sailArt(d); tex.dispose(); tex.needsUpdate = true; };
  // 배 장식
  const deco = {}, add = (id, M) => { const o = deco[id] = new THREE.Mesh(M.build(), m); o.visible = false; g.add(o); };
  { const M = new Mesher(); for (const [a, b] of [[[0, 6.1, .75], [0, .9, 3.3]], [[0, 6.1, .75], [0, .75, -3]]]) for (let i = 1; i < 13; i++) { const t = i / 13; M.add(sph(.055, 10, 8), ['#ffcf6e', '#ff9b7a', '#9fe8d8'][i % 3], T(lerp(a[0], b[0], t) + .03, lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * .16 - .06, lerp(a[2], b[2], t)), 1.7); } add('lights', M); }
  { const M = new Mesher(), P = (x, y) => y < -.02 ? [.86, .7, .38] : [.93, .72, .3]; M.add(loft([[-.7, .015, .02, -.34], [-.45, .05, .06, -.16], [-.1, .105, .12, 0], [.2, .1, .11, .04], [.4, .07, .075, 0], [.5, .035, .035, -.04], [.66, .018, .02, -.06], [.7, .004, .004, -.06]].map(([z, rx, ry, y]) => ({ z, rx, ry, y })), 18), P, T(0, .78, 3.75, -.5, 0, 0)); const G = T(0, .78, 3.75, -.5, 0, 0), at = q => G.clone().multiply(q); for (const s of [-1, 1]) { M.add(sph(1, 14, 8), P, at(T(s * .15, -.06, .12, 0, s * .7, s * -.5, .12, .018, .05))); M.add(sph(1, 14, 8), P, at(T(s * .09, -.35, -.72, 0, s * .6, 0, .12, .02, .05))); M.add(sph(.014, 8, 6), '#3a2c18', at(T(s * .066, .02, .42))); } M.add(sph(1, 14, 8), P, at(T(0, .17, -.02, -.9, 0, 0, .018, .06, .11))); add('figure', M); }
  { const M = new Mesher(); for (const [x, z, s] of [[-.5, 1.28, 1], [.55, 1.2, .85], [.42, -.62, .8]]) { M.add(cyl(.14, .1, .2, 16), '#c56a45', T(x, .27 * s + .02, z, 0, 0, 0, s)); M.add(cyl(.155, .15, .04, 16), '#d98058', T(x, .37 * s + .02, z, 0, 0, 0, s)); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = Math.sqrt(i / 9) * .17 * s, h = (.46 + ((i * 7) % 5) * .035) * s, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; M.add(tube([[x + Math.cos(a) * r * .4, .36 * s, z + Math.sin(a) * r * .4], [X, h, Z]], .008, 4), '#4d8a4a'); for (let k = 0; k < 5; k++) M.add(sph(.03 * s, 7, 5), ['#ff8fa3', '#fff2c8', '#b99cf0'][i % 3], T(X + Math.cos(k * 1.257) * .032 * s, h + .01, Z + Math.sin(k * 1.257) * .032 * s, 0, 0, 0, 1, .5, 1)); M.add(sph(.018 * s, 7, 5), '#f7b93c', T(X, h + .02, Z)); } for (let k = 0; k < 6; k++) M.add(sph(.06 * s, 7, 5), '#5a9b52', T(x + Math.cos(k * 1.05) * .1 * s, .4 * s, z + Math.sin(k * 1.05) * .1 * s, 0, k, 0, 1.3, .5, .7)); } add('flower', M); }
  { const M = new Mesher(), S = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? .13 : .29; S[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } S.closePath(); M.add(new THREE.ExtrudeGeometry(S, { depth: .07, bevelEnabled: true, bevelSize: .025, bevelThickness: .03, bevelSegments: 2 }), '#ffe28a', T(0, 1.02, 4.32, 0, 0, 0), .7); M.add(tube([[0, 1.12, 4.36], [0, 1.4, 4.36]], .01, 4), '#8c5630'); add('star', M); }
  g.rotation.order = 'YXZ';
  return { g, deco, paintSail, wear(l) { for (const k in deco) deco[k].visible = l.includes(k); }, /** boom: 활대 각, bil: 부풀기 */ update(t, boom, bil, windRel) { sail.rotation.y = boom; main.set(bil, t); jib.set(bil * .9, t); pen.set(1, t); pg.rotation.y = windRel; } };
}
