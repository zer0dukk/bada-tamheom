// 사진 찍기와 사진첩. 사진은 이 브라우저에만 남는다
import * as THREE from '../vendor/three.module.min.js';
import { BEASTS, SHOTS, PLACES } from './data.js';
import { $ } from './ui.js';

const KEY = 'sumbada-photos', MAX = 24;
export class Photo {
  constructor(game) { this.g = game; this.on = false; this.zoom = 1; try { this.list = JSON.parse(localStorage.getItem(KEY)) || []; } catch { this.list = []; } }
  store() { while (true) { try { localStorage.setItem(KEY, JSON.stringify(this.list)); return; } catch { if (this.list.length < 2) return; this.list.pop(); } } }
  toggle(v = !this.on) { if (v && (this.g.mode !== 'play' || this.g.ui.panel)) return; if (v === this.on) return; this.on = v; this.zoom = 1; document.body.classList.toggle('snap', v); this.g.camReset = true; this.g.sound.page(); this.g.acc = 1; }
  /** 화면 가운데에 담긴 생물 */
  subject() {
    const g = this.g, c = g.cam, d = new THREE.Vector3(), v = new THREE.Vector3(); c.getWorldDirection(d); let best = 0, id = null; const cos = Math.cos(c.fov * Math.PI / 360 * .95), tr = (k, p, size, max) => { v.copy(p).sub(c.position); const l = v.length(); if (l > max * (1 + (this.zoom - 1) * .3) || v.divideScalar(l || 1).dot(d) < cos) return; const s = size / l * (v.dot(d) ** 8); if (s > best) { best = s; id = k; } };
    for (const b of g.life.beasts) if (b.mesh.visible) tr(b.id, b.pos, b.b.len || 20, Math.max(b.b.see * 1.5, 40)); for (const s of g.life.schools) if (s.m.visible) tr(s.id, s.m.position, 3, 34); if (g.life.octo.visible) tr('octopus', g.life.octo.position, 4, 40); for (const f of g.life.jellies) if (f.m.visible) { const a = f.m.instanceMatrix.array; for (let i = 0; i < f.base.length; i += 2) tr(f.id, v.clone().set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]), 2, 30); }
    for (const p of g.pets.list) if (p.m.visible) tr('pet:' + p.d.id, p.pos, 1.2, 9); return id;
  }
  shoot() {
    const g = this.g, s = g.state; if (!this.on || this.cd > performance.now()) return; this.cd = performance.now() + 500; g.draw(); const src = $('#view'), W = 480, H = 320, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; cv.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, W, H);
    const id = this.subject(), b = BEASTS.find(q => q.id === id), pet = id?.startsWith('pet:') && g.pets.list.find(q => 'pet:' + q.d.id === id), o = g.pl.pos, near = PLACES.filter(p => s.places.has(p.id)).map(p => [Math.hypot(o.x - p.x, o.z - p.z) / p.r, p]).sort((a, c) => a[0] - c[0])[0]; const where = near && near[0] < 1.3 ? near[1].name : g.pl.diving ? `수심 ${Math.max(0, Math.round(-o.y))}미터` : '바다 위', name = b ? b.name : pet ? g.pets.name(pet) : where;
    this.list.unshift({ d: cv.toDataURL('image/jpeg', .76), n: name, w: b || pet ? where : '' }); this.list.length = Math.min(this.list.length, MAX); this.store(); g.sound.shutter?.(); const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); g.ui.toast(name, 2400);
    if (b) { g.record(id); s.shots.add(id); const hit = SHOTS.find(q => !s.reqs.has(q.id) && (q.id === id || q.id === 'rare' && b.rare)); if (hit) { s.reqs.add(hit.id); g.gain(hit.item, `사진 의뢰 완료: ${hit.name}`); } } g.save();
  }
}
