// 깊은 물속 화면이 비정상으로 밝으면 조용히 기록만 한다. 아무것도 끄거나 띄우지 않는다. 기록은 플레이어 본인의 저장에만 남는다
import * as THREE from '../vendor/three.module.min.js';

const W = 10, H = 18;
export class Guard {
  constructor(game) { this.g = game; this.rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); this.px = new Uint8Array(W * H * 4); this.t = 2; this.bad = 0; this.report = null; }
  /** 번지는 빛이 화면을 덮은 비율과 세기. 평소 깊은 물속에서는 거의 0 이다 */
  now() { const P = this.g.post, p = this.px; P.raw.uniforms.t.value = P.lv[4].texture; P.pass(P.raw, this.rt); this.g.renderer.readRenderTargetPixels(this.rt, 0, 0, W, H, p); P.r.setRenderTarget(null); let hot = 0, sum = 0; for (let i = 0; i < W * H; i++) { const v = Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); sum += v; if (v > 22) hot++; } return [hot / W / H, Math.round(sum / W / H)]; }
  /** 매 프레임, 그린 직후 */
  tick(dt) {
    const g = this.g, U = g.U; if (this.report?.found.length > 3 || !g.pl.diving || g.cam.position.y > -45 || g.photo.on || g.fade > 0 || (this.t -= dt) > 0) return; this.t = 2;
    if (U.uPulseA.value > 0) return; const v = this.now(); this.bad = v[0] > .8 ? this.bad + 1 : 0; if (this.bad < 2) return; this.bad = 0;
    const gl = g.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = a => a.map(q => +q.toFixed(2)); this.report ||= { v: 2, gpu: String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 90), found: [] };
    this.report.found.push({ at: g.pl.pos.toArray().map(Math.round), base: v[1], lit: n(U.uWLit.value.toArray()), deep: n(U.uWDeep.value.toArray()), k: n([U.uDeepK.value, U.uLampPow.value, U.uFogK.value]), q: +g.fp.q.toFixed(2) });
  }
}
