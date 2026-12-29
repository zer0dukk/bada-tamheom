// 깊은 물속 화면이 하얗게 덮이면, 물체를 하나씩 빼고 그려 보며 원인을 찾아 끈다.
// 휴대폰 GPU 에서만 나는 고장이라 그 기기에서 직접 찾아야 한다. 결과는 플레이어 본인의 저장에만 남는다
import * as THREE from '../vendor/three.module.min.js';

const W = 10, H = 18;
export class Guard {
  constructor(game) { this.g = game; this.rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); this.px = new Uint8Array(W * H * 4); this.t = 1; this.bad = 0; this.off = []; this.rounds = 0; this.report = null; }
  /** 번지는 빛이 화면을 덮은 비율과 세기. 밝기 제한을 거치기 전의 값이라 평소 깊은 물속에서는 거의 0 이다 */
  now() { const P = this.g.post, p = this.px; P.raw.uniforms.t.value = P.lv[4].texture; P.pass(P.raw, this.rt); this.g.renderer.readRenderTargetPixels(this.rt, 0, 0, W, H, p); P.r.setRenderTarget(null); let hot = 0, sum = 0; for (let i = 0; i < W * H; i++) { const v = Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); sum += v; if (v > 22) hot++; } return [hot / W / H, Math.round(sum / W / H)]; }
  without(list) { const old = list.map(o => o.visible); list.forEach(o => { o.visible = false; }); const P = this.g.post; P.render(this.g.scene, this.g.cam, this.rt); const v = this.now(); list.forEach((o, i) => { o.visible = old[i]; }); return v; }
  parts() { // 지금 그려지는 것들
    const g = this.g, L = [], add = (id, o) => { if (o && o.visible) L.push({ id, o }); };
    for (const k in g.flora.meshes) if (g.flora.group.visible) add('식생 ' + k, g.flora.meshes[k]);
    for (const k in g.sites.list) { const s = g.sites.list[k]; if (s.group.visible) s.group.children.forEach((o, i) => add(`${k} ${i}`, o)); if (s.clam) add(`조개 ${k}`, s.clam.g); }
    add('지형', g.terrain.group); add('바다', g.ocean); add('햇살', g.shafts); add('알갱이', g.snow); add('입자', g.p.obj); add('잠수부', g.diver.g); add('배', g.ship.g);
    g.life.jellies.forEach((f, i) => add('해파리 ' + i, f.m)); g.life.schools.forEach((s, i) => add(`떼 ${s.id} ${i}`, s.m)); g.life.beasts.forEach((b, i) => add(`생물 ${b.id} ${i}`, b.mesh)); g.pets.list.forEach(p => add('친구 ' + p.d.id, p.m));
    const known = new Set(L.map(e => e.o)); known.add(g.flora.group); for (const k in g.sites.list) known.add(g.sites.list[k].group); g.scene.children.forEach((o, i) => { if (!known.has(o) && !o.isLight) add('기타 ' + i, o); }); return L;
  }
  hide(o) { o.traverse(q => q.layers.disableAll()); this.off.push(o); }
  /** 매 프레임, 그린 직후 */
  tick(dt) {
    const g = this.g, y = -g.cam.position.y; if (this.job) return this.search(); if (this.rounds > 3 || !g.pl.diving || y < 45 || g.photo.on || g.fade > 0 || (this.t -= dt) > 0) return; this.t = 1;
    if (g.U.uPulseA.value > 0) return; const v = this.now(); this.bad = v[0] > .8 ? this.bad + 1 : 0; if (this.bad < 2) return; this.bad = 0; this.rounds++; this.job = { base: v, list: this.parts(), i: 0, res: [] };
  }
  search() { // 한 프레임에 두 개씩 빼 본다
    const g = this.g, J = this.job; for (let n = 0; n < 2 && J.i < J.list.length; n++, J.i++) { const e = J.list[J.i]; J.res.push([e, ...this.without([e.o])]); } if (J.i < J.list.length) return;
    const all = this.without(J.list.map(e => e.o)), P = g.post; this.job = null; J.res.sort((a, b) => a[2] - b[2]); const best = J.res[0]; let act;
    if (best && best[2] < J.base[1] * .7) { act = best[0].id; if (act === '지형') P.fin.uniforms.glow.value = 0; else this.hide(best[0].o); } // 지형을 끄면 길을 잃으니 번짐만 줄인다
     else if (all[1] < J.base[1] * .7) { for (const [e, , v] of J.res) if (v < J.base[1] - 2) this.hide(e.o); act = '여럿'; } else { P.fin.uniforms.glow.value = 0; act = '번짐'; }
    const gl = g.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), o = g.pl.pos; this.report ||= { gpu: String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 90), found: [] };
    this.report.found.push({ act, at: [o.x, o.y, o.z].map(Math.round), base: J.base[1], all: all[1], q: +g.fp.q.toFixed(2), size: [P.w, P.h], top: J.res.slice(0, 6).map(r => `${r[0].id}=${r[2]}`), n: J.list.length });
    g.ui.toast(`화면을 하얗게 만들던 것을 껐어요 (${act})`, 9000); g.save();
  }
}
