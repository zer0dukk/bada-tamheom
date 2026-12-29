import { Guard } from './guard.js';
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth, damp, TAU, rng } from './util.js';
import { ZONES, PLACES, SONGS, BEASTS, LETTERS, WORLD_R, SUITS, SAILS, itemOf, byId } from './data.js';
import { Terrain, height, bakeHeights } from './terrain.js';
import { U, mat, initTextures, makeSky, makeOcean, makeShafts, makeSnow, Particles, Post, setSky, waveHeight, waveNormal } from './gfx.js';
import { Flora } from './flora.js';
import { Life, Beast } from './life.js';
import { Sites } from './sites.js';
import { makeBoat } from './actors.js';
import { makeDiver } from './diver.js';
import { Sound } from './audio.js';
import { Pets } from './pets.js';
import { Currents, Rare, Events, Chests } from './wonders.js';
import { Photo } from './photo.js';
import { UI, $, MG } from './ui.js';
import { readLocal, writeLocal, merge, Cloud } from './save.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), nextFrame = () => new Promise(r => setTimeout(r));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const fresh = gen => ({ gen, places: new Set(['home']), awake: new Set(), songs: new Set(), beasts: new Set(), letters: new Set(), tips: new Set(), pets: new Set(), chests: new Set(), items: new Set(['suit:navy', 'sail:red']), shots: new Set(), reqs: new Set(), suit: 'navy', sail: 'red', charms: [], names: {}, pet: undefined, seen: new Uint8Array(MG * MG), done: false });
const opts = { vol: .8, sens: 1, q: 'auto', ...(() => { try { return JSON.parse(localStorage.getItem('sumbada-opts')) || {}; } catch { return {}; } })() };
const saveOpts = () => { try { localStorage.setItem('sumbada-opts', JSON.stringify(opts)); } catch { /* 무시 */ } };
const BASE = { lit: new THREE.Color('#35b3c4'), deep: new THREE.Color('#07315a') };
for (const p of PLACES) if (p.tint) p.t = { lit: new THREE.Color(p.tint[0]), deep: new THREE.Color(p.tint[1]) };

const l0 = (a, b) => Math.hypot(a, b) > .3;
class Game {
  async init() {
    const bar = v => { $('#load i').style.transform = `scaleX(${v})`; };
    const canvas = $('#view'), R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); R.autoClear = true; R.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, .2, 6500); this.cam.rotation.order = 'YXZ'; this.sound = new Sound(); this.sound.vol = opts.vol; this.state = fresh(1); this.cloud = new Cloud();
    this.pl = { pos: V(), yaw: 0, diving: false, speed: 0 }; this.look = { yaw: 0, pitch: -.1, idle: 9 }; this.vel = V(); this.boat = { x: 0, z: 0, yaw: Math.PI / 2, v: 0, thr: 0, pitch: 0, roll: 0, steer: 0 };
    this.tod = .735; this.env = { cloud: .45, fog: 0, rain: 0, sea: .5 }; this.envT = { ...this.env }; this.envClock = 160; this.tint = { lit: BASE.lit.clone(), deep: BASE.deep.clone(), vis: .015 }; this.keys = new Set(); this.joy = { x: 0, y: 0 }; this.hold = {}; this.mode = 'title'; this.wind = 2.2; this.singCd = 0; this.wisps = []; this.seeT = {}; this.acc = 0; this.fp = { t: 0, n: 0, q: 1 };
    bar(.03); await nextFrame();
    const hm = await bakeHeights(v => bar(.03 + v * .42)); initTextures(hm.tex); bar(.5); await nextFrame();
    this.ui = new UI(this); this.ui.bakeMap(hm.data);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.hemi = new THREE.HemisphereLight('#fff', '#888', 2); this.scene.add(this.sun, this.hemi);
    this.terrain = new Terrain(mat({ ground: 1 })); this.scene.add(this.terrain.group, makeSky(), this.ocean = makeOcean(), this.shafts = makeShafts(touch ? 30 : 46), this.snow = makeSnow(touch ? 700 : 1200));
    this.p = new Particles(); this.scene.add(this.p.obj); this.fx = { p: this.p, splash: (x, y, z, n, s) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = Math.random() * s * .5; this.p.emit(x, y, z, Math.cos(a) * q, s * (.5 + Math.random()), Math.sin(a) * q, [.5, .6, .62], .13 + Math.random() * .16, .9, 7); } } };
    bar(.56); await nextFrame(); const dens = opts.q === 'low' || touch ? .7 : 1; this.flora = new Flora(dens); this.scene.add(this.flora.group); bar(.64); await nextFrame();
    this.sites = new Sites(this.scene, this.flora); bar(.8); await nextFrame(); this.life = new Life(this.scene, dens); this.life.octo.position.copy(this.sites.octoY); this.life.octo.rotation.z = -.2; bar(.88); await nextFrame();
    this.chests = new Chests(this); this.pets = new Pets(this); this.ship = makeBoat(); this.scene.add(this.ship.g); this.dress(); this.streams = new Currents(this); this.rare = new Rare(this); this.events = new Events(this); this.photo = new Photo(this); this.makeRain(); this.post = new Post(R); this.guard = new Guard(this); this.post.fin.uniforms.calm.value = calm ? .15 : 1;
    this.star = new Beast('starwhale', { home: [byId.abyss.x, byId.abyss.z], range: 320, always: 1, ys: [-40, -120] }); this.star.script = 1; this.star.mesh.visible = false; this.scene.add(this.star.mesh); this.life.beasts.push(this.star);
    const s = readLocal(); this.saved = s; this.placeTitle(); this.resize(); addEventListener('resize', () => this.resize()); this.input(); this.settings();
    U.uTime.value = 40; this.step(.016); this.terrain.update(this.cam.position, 400, 2600); bar(.94); await nextFrame(); this.draw(); bar(1);
    if (s?.places) $('#go').textContent = '이어하기'; document.body.classList.add('ready'); $('#go').focus({ preventScroll: true });
    const cl = this.cloud.load().then(d => { if (d) { this.saved = merge(this.saved, d); if (this.mode === 'title') { if (this.saved?.places) $('#go').textContent = '이어하기'; } else { this.absorb(merge(this.pack(), d)); } } }); void cl;
    this.last = performance.now(); R.setAnimationLoop(t => this.frame(t));
  }
  /** 고른 잠수복과 돛, 장식을 입힌다 */
  dress() { const s = this.state; if (this.wore !== s.suit) { this.wore = s.suit; if (this.diver) { this.scene.remove(this.diver.g); this.diver.dispose(); } this.diver = makeDiver(SUITS.find(q => q.id === s.suit) || SUITS[0]); this.scene.add(this.diver.g); } this.ship.paintSail(SAILS.find(q => q.id === s.sail) || SAILS[0]); this.ship.wear(s.charms); }
  gain(key, line) { const i = itemOf(key); this.state.items.add(key); this.ui.banner(i.name, line || '항해일지의 꾸미기에서 쓸 수 있어요', 5600); this.sound.discover(); this.save(); }
  placeTitle() { const b = this.boat; b.x = 132; b.z = 34; b.yaw = -1.9; b.thr = .35; b.v = 1.2; this.env.cloud = this.envT.cloud = .3; this.pl.pos.set(b.x, 1, b.z); }

  // ── 저장 ──
  pack() { const s = this.state, b = this.boat, p = this.pl; return { gen: s.gen, t: Date.now(), places: [...s.places], awake: [...s.awake], songs: [...s.songs], beasts: [...s.beasts], letters: [...s.letters], tips: [...s.tips], pets: [...s.pets], chests: [...s.chests], items: [...s.items], shots: [...s.shots], reqs: [...s.reqs], suit: s.suit, sail: s.sail, charms: s.charms, names: s.names, pet: s.pet ?? null, seen: Array.from(s.seen).join(''), done: s.done, tod: this.tod, boat: [b.x, b.z, b.yaw], dive: p.diving ? [p.pos.x, p.pos.y, p.pos.z] : null, ...(this.guard?.report || this.saved?.diag ? { diag: this.guard.report || this.saved.diag } : {}) }; }
  save() { if (this.mode !== 'play') return; const d = this.pack(); writeLocal(d); this.cloud.write(d); }
  absorb(d) { // 저장된 발견을 지금 상태에 더한다
    const s = this.state; if ((d.gen || 0) !== s.gen) return false; for (const k of ['places', 'awake', 'songs', 'beasts', 'letters', 'tips', 'pets', 'chests', 'items', 'shots', 'reqs']) for (const v of d[k] || []) s[k].add(v); if (d.seen) [...d.seen].forEach((c, i) => { if (c === '1') s.seen[i] = 1; }); s.done ||= !!d.done; s.names = { ...d.names, ...s.names }; if (s.pet === undefined && d.pet !== undefined) s.pet = d.pet; if (d.suit) { s.suit = d.suit; s.sail = d.sail || 'red'; s.charms = d.charms || []; this.dress(); }
    for (const id of s.awake) if (this.sites.list[id] && !this.sites.list[id].awake) this.sites.restore(id); for (const b of this.sites.bottles) if (s.letters.has(b.i)) b.m.visible = false; if (s.done) this.freeStar(); return true;
  }
  start() {
    if (this.mode !== 'title') return; this.sound.start(); const d = this.saved, b = this.boat; b.v = b.thr = 0; const k = this.sites.dock;
    b.x = k.x; b.z = k.z; b.yaw = Math.PI / 2 - .1; this.tod = .36;
    if (d?.places) { this.state = fresh(d.gen || 1); this.absorb(d); if (d.boat) [b.x, b.z, b.yaw] = d.boat; if (Number.isFinite(d.tod)) this.tod = d.tod; if (d.dive) { this.pl.diving = true; this.pl.pos.set(...d.dive); } }
    this.mode = 'play'; this.look.yaw = b.yaw; this.look.pitch = -.12; this.pl.yaw = b.yaw; document.body.classList.add('playing'); $('#title').inert = true; $('#go').blur(); this.fade = 1; this.wet = 0; this.camReset = true;
    this.tipQ(); if (!d?.places) setTimeout(() => this.ui.banner('등대섬', byId.home.line), 900);
  }
  wipe() { const g = (this.state.gen || 1) + 1; this.mode = 'title'; const d = { gen: g, t: Date.now() }; writeLocal(d); const go = () => location.reload(); this.cloud.ok ? Promise.race([this.cloud.write(d), new Promise(r => setTimeout(r, 2500))]).then(go) : go(); }

  // ── 입력 ──
  input() {
    const c = $('#view'), map = { KeyE: () => this.act(), KeyF: () => this.sing(), KeyR: () => this.photo.toggle(), KeyG: () => this.play() && this.pets.caress(), KeyM: () => this.ui.open('map'), KeyJ: () => this.ui.open('journal') };
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (this.mode === 'title') return; if (e.target.matches?.('input[type=text]') && e.code !== 'Escape') { if (e.code === 'Enter') e.target.blur(); return; } if (e.code === 'Escape' && this.photo.on && !this.ui.panel) return this.photo.toggle(false); if (e.code === 'Escape' || e.code === 'KeyP') { if (this.ui.panel) this.ui.close(); else if (e.code === 'KeyP' || !document.pointerLockElement) this.ui.open('menu'); return; }
      if (this.ui.panel) { if (e.code === 'KeyM' && this.ui.panel === 'map' || e.code === 'KeyJ' && this.ui.panel === 'journal' || e.code === 'KeyE' && this.ui.panel === 'letter') this.ui.close(); return; } if (/^Arrow|Space/.test(e.code)) e.preventDefault(); if (!e.repeat) map[e.code]?.(); this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.hold = {}; this.joy.x = this.joy.y = 0; });
    document.addEventListener('visibilitychange', () => { const h = document.hidden; if (h) this.save(); if (this.mode !== 'title') this.sound.hush(h); this.keys.clear(); }); addEventListener('pagehide', () => this.save());
    const turn = (dx, dy, k) => { this.look.yaw -= dx * k * opts.sens; this.look.pitch = clamp(this.look.pitch - dy * k * opts.sens, -1.45, 1.45); this.look.idle = 0; };
    let drag = null; const joy = $('#joy'), nub = joy.firstElementChild; let jid = null;
    c.addEventListener('pointerdown', e => { if (this.mode === 'title') return; if (this.photo.on && document.pointerLockElement === c) return this.photo.shoot(); if (e.pointerType === 'mouse') { if (!document.pointerLockElement) { try { const p = c.requestPointerLock(); p?.catch?.(() => {}); } catch { /* 드래그로 대신 */ } } } if (!drag) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { c.setPointerCapture(e.pointerId); } catch { /* 무시 */ } } });
    c.addEventListener('pointermove', e => { if (document.pointerLockElement === c) turn(clamp(e.movementX, -160, 160), clamp(e.movementY, -160, 160), .0021); else if (drag?.id === e.pointerId) { turn(e.clientX - drag.x, e.clientY - drag.y, e.pointerType === 'mouse' ? .004 : .0056); drag.x = e.clientX; drag.y = e.clientY; } });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { if (drag?.id === e.pointerId) drag = null; });
    const jm = e => { const r = joy.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.joy.x = Math.abs(x) < .12 ? 0 : x; this.joy.y = Math.abs(y) < .12 ? 0 : -y; nub.style.transform = `translate(${x * R * .6}px,${y * R * .6}px)`; };
    joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); jm(e); }); joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jm(e); }); for (const n of ['pointerup', 'pointercancel']) joy.addEventListener(n, () => { jid = null; this.joy.x = this.joy.y = 0; nub.style.transform = ''; });
    for (const [id, k] of [['bUp', 'up'], ['bFast', 'fast']]) { const b = $('#' + id); b.addEventListener('pointerdown', () => { this.hold[k] = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { this.hold[k] = false; }); }
    c.addEventListener('wheel', e => { if (this.photo.on) this.photo.zoom = clamp(this.photo.zoom * Math.exp(-e.deltaY * .001), 1, 4); }, { passive: true }); $('#bCam').addEventListener('click', () => this.photo.toggle()); $('#bSing').addEventListener('click', () => this.sing()); $('#bPet').addEventListener('click', () => this.play() && this.pets.caress()); $('#bAct').addEventListener('click', () => this.act()); $('#go').addEventListener('click', () => this.start()); document.addEventListener('contextmenu', e => { if (e.target === c) e.preventDefault(); });
  }
  settings() {
    const v = $('#vol'), s = $('#sens'), q = $('#quality'); v.value = opts.vol; s.value = opts.sens; q.value = opts.q; v.oninput = () => { opts.vol = +v.value; this.sound.setVol(opts.vol); saveOpts(); }; s.oninput = () => { opts.sens = +s.value; saveOpts(); }; q.onchange = () => { opts.q = q.value; this.fp.q = 1; saveOpts(); this.resize(); };
    document.querySelectorAll('[data-tod]').forEach(b => b.addEventListener('click', () => { this.tod = +b.dataset.tod; this.fade = 1; this.ui.close(); })); let sure = 0; $('#home').addEventListener('click', () => { this.unride(); this.ui.close(); this.action = { k: 'board' }; this.act(); this.fade = 1; }); $('#wipe').addEventListener('click', e => { if (Date.now() - sure < 5000) return this.wipe(); sure = Date.now(); e.target.textContent = '기록이 모두 지워져요. 한 번 더 누르면 시작합니다'; });
  }
  resize() { const w = innerWidth, h = innerHeight, cap = opts.q === 'low' ? .8 : opts.q === 'high' ? 2 : touch ? 1.5 : 1.6, pr = Math.min(devicePixelRatio, cap) * (opts.q === 'auto' ? this.fp.q : 1); this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 74 : 62; this.cam.updateProjectionMatrix(); this.post.size(Math.round(w * pr), Math.round(h * pr), opts.q === 'low' || touch ? 0 : 4); const k = h * pr / 900; this.snow.material.uniforms.uPx.value = k * 1.5; this.p.mat.uniforms.uPx.value = k * 1.25; }

  // ── 행동 ──
  play() { return this.mode === 'play' && !this.ui.panel; }
  act() {
    if (this.mode !== 'play' || this.ui.panel) return; if (this.photo.on) return this.photo.shoot(); const a = this.action; if (!a) return; if (a.k === 'dive') { this.pl.diving = true; const b = this.boat; this.pl.pos.set(b.x + Math.cos(b.yaw) * 2.6, waveHeight(b.x, b.z) - 1.2, b.z - Math.sin(b.yaw) * 2.6); this.vel.set(0, -3.5, 0); this.look.pitch = -.42; b.thr = 0; this.sound.splash(.6); this.fx.splash(this.pl.pos.x, 0, this.pl.pos.z, 40, 5); this.p.burst(this.pl.pos, 50, [.5, .7, .75], 1.6, .1, 2, -1.5); this.camReset = true; this.wet = 1; this.save(); }
    if (a.k === 'board') { this.pl.diving = false; this.look.yaw = this.boat.yaw; this.look.pitch = -.14; this.sound.splash(.3); this.camReset = true; this.wet = 1; this.save(); }
    if (a.k === 'ride') { this.pl.ride = a.b; a.b.ridden = true; this.sound.whale(a.b.b.rad > 2 ? .22 : .08, a.b.b.rad > 2 ? 1 : 1.8); this.vel.set(0, 0, 0); } if (a.k === 'off') this.unride();
    if (a.k === 'chest') this.chests.take(a.b); if (a.k === 'pet') this.pets.choose(a.b.d.id);
    if (a.k === 'letter') { this.state.letters.add(a.b.i); a.b.m.visible = false; this.p.burst(a.b.pos, 24, [.8, .7, .4], 1.4, .13, 1.8, -.3); this.sound.record(); this.ui.letter(a.b.i); this.save(); }
  }
  unride() { const r = this.pl.ride; if (!r) return; r.ridden = false; r.sp = r.b.sp; r.pick(); this.pl.ride = null; this.vel.set(0, 1, 0); }
  sing() {
    if (this.mode !== 'play' || this.singCd > 0 || this.ui.panel) return; this.singCd = 1.5; const s = this.state, big = s.songs.has(3), o = this.pl.pos; this.sound.sing(s.songs); U.uPulse.value.set(o.x, o.y, o.z, 0); U.uPulseA.value = 1; this.pulseMax = big ? 130 : 75; s.tips.add('sing');
    this.life.sing(o, big ? 140 : 75); if (this.life.beasts.some(b => b.id === 'whale' && b.dist < 170)) setTimeout(() => this.sound.whale(.3), 1500);
    let note = ''; this.sites.sing(o, big ? 27 : 15, (k, site, q) => {
      if (k === 'seal') { const n = site.seals.filter(z => z.lit).length; this.sound.seal(n); this.p.burst(q.pos, 60, [.3, .95, .85], 2.2, .16, 3, -.4); note = n < site.seals.length ? `돌을 깨웠어요 (${n} / ${site.seals.length})` : '돌을 모두 깨웠어요. 조개 앞에서 노래하세요'; }
      if (k === 'clam') { this.sound.clam(); this.p.burst(site.clam.pos, 70, [.9, .8, .55], 2, .15, 3, -.5); }
      if (k === 'wake') { s.awake.add(site.p.id); this.wakeUp(site); }
      if (k === 'gate') { if (s.songs.size < 7) note = `음이 ${7 - s.songs.size}개 더 필요해요`; else if (!s.done && this.mode === 'play') this.ending(); }
    }); const near = Object.values(this.sites.list).find(z => z.clam && !z.clam.want && z.clam.pos.distanceTo(o) < (big ? 27 : 17)); if (!note && near) { const n = near.seals.filter(z => z.lit).length; note = `먼저 주변의 돌 앞에서 노래하세요 (${n} / ${near.seals.length})`; } { const e = this.echo(o); if (!note && e) note = e; } if (note) this.ui.toast(note);
    if (s.done && this.pl.diving && !this.pl.ride && this.star.dist > 260 && height(o.x, o.z) < -48 && o.y < -12) { const a = this.look.yaw + .5, D = 150; this.star.pos.set(o.x + Math.sin(a) * D, Math.min(o.y - 5, -28), o.z + Math.cos(a) * D); this.star.o.home = [o.x, o.z]; this.star.yaw = a + Math.PI; this.star.call = 40; }
    this.pets.sing(o, this.pl.diving ? 24 : 34); this.guide();
  }
  /** 고래의 음: 아직 찾지 않은 편지와 상자가 거리만큼 늦게 대답한다 */
  echo(o) {
    if (!this.state.songs.has(5)) return ''; const R = 170, l = [], add = (p, chest) => { const d = Math.hypot(p.x - o.x, p.z - o.z); if (d < R) l.push({ p, chest, t: -.4 - d / 60 }); };
    for (const b of this.sites.bottles) if (b.m.visible) add(b.pos, 0); for (const q of this.chests.list) if (!this.chests.has(q)) add(q.pos, 1); this.echoes = l;
    const c = l.filter(e => e.chest).length, n = l.length - c; return l.length ? `가까이에 ${[n && `편지가 든 병 ${n}개`, c && `보물상자 ${c}개`].filter(Boolean).join(', ')}` : '';
  }
  /** 대답하는 빛기둥. 물이 흐려도 보이게 알갱이로 그린다 */
  answer(dt) {
    this.echoes = (this.echoes || []).filter(e => { const was = e.t; e.t += dt; if (e.t < 0) return true; if (was < 0) this.sound.seal(e.chest ? 3 : 1); if (!this.pl.diving) return false;
      const far = clamp(e.p.distanceTo(this.pl.pos) / 60, .5, 2.6), top = Math.min(34, -e.p.y - 1.5), c = e.chest ? [1, .72, .25] : [1, .42, .3]; for (let i = 0; i < 2; i++) if (Math.random() < dt * 26) this.p.emit(e.p.x + (Math.random() - .5) * .9, e.p.y + Math.random() * top * Math.min(1, e.t / 1.4), e.p.z + (Math.random() - .5) * .9, 0, 1.6, 0, c, .34 * far, 2.2); return e.t < 7; });
  }
  /** 길잡이 빛: 가장 가까운, 아직 깨우지 않은 곳으로 헤엄친다 */
  guide() {
    const s = this.state, o = this.pl.pos; let t = null, best = 1e9; const tr = (p, d) => { if (d < best) { best = d; t = p; } };
    const here = Object.values(this.sites.list).find(z => z.clam && !z.clam.want && Math.hypot(z.p.x - o.x, z.p.z - o.z) < z.p.r); if (here && this.pl.diving) { const l = here.seals.filter(q => !q.lit); if (l.length) for (const q of l) tr(q.pos, q.pos.distanceTo(o)); else t = here.clam.pos; }
    else if (s.songs.size < 7) { for (const p of PLACES) if (p.song !== undefined && !s.songs.has(p.song)) tr(V(p.x, -p.depth + 6, p.z), Math.hypot(p.x - o.x, p.z - o.z)); } else if (!s.done) t = V(byId.abyss.x, -byId.abyss.depth + 12, byId.abyss.z); else for (const p of PLACES) if (!s.places.has(p.id)) tr(V(p.x, -p.depth * .8, p.z), Math.hypot(p.x - o.x, p.z - o.z));
    if (t) this.wisps.push({ p: o.clone().add(V(0, 1.2, 0)), t, l: 6.5, a: 0 });
  }
  wakeUp(site) { const id = site.p.id, s = this.sound; this.discover(site.p); if (id === 'giant') { s.whale(.35, .5); this.ui.toast('석상의 눈이 켜졌어요', 6500); this.p.burst(V(site.p.x, -site.p.depth + 16, site.p.z), 120, [.4, .8, .75], 6, .2, 5, -.8); } if (id === 'vents') { s.clam(); this.ui.toast('검은 연기가 푸른 빛으로 바뀌었어요', 5500); } if (id === 'arch') { s.discover(); this.ui.toast('바위 문이 울렸어요', 5500); } if (id === 'home') this.ui.toast('등대가 깜빡였어요', 4500); this.save(); }
  pearl(site) {
    const i = site.p.song, s = this.state, g = SONGS[i]; s.songs.add(i); s.awake.add(site.p.id); this.discover(site.p); this.sound.gain(i); this.p.burst(this.pl.pos, 90, [.4, 1, .9], 3.4, .17, 3, -.2); U.uPulse.value.set(site.clam.pos.x, site.clam.pos.y, site.clam.pos.z, 0); U.uPulseA.value = 1.3; this.pulseMax = 160; this.ui.banner(g.note, `${g.gift}. ${g.desc}`, 6200);
    if (site.p.id === 'jelly') this.life.cathedral.rise = 1; if (s.songs.size === 7) this.ui.banner('일곱 음을 다 모았어요', '가장 북쪽, 심연의 문에서 노래하세요', 7500); this.save();
  }
  discover(p) { const s = this.state; if (s.places.has(p.id)) return; s.places.add(p.id); this.ui.banner(p.name, p.line); this.sound.discover(); this.save(); }
  record(id) { const s = this.state; if (s.beasts.has(id)) return; s.beasts.add(id); this.sound.record(); this.ui.toast(`${BEASTS.find(b => b.id === id).name}${touch ? '' : ' (J 항해일지)'}`, 3800); this.save(); }

  // ── 별고래 ──
  ending() { this.photo.toggle(false); this.mode = 'ending'; this.et = 0; this.unride(); this.said = 0; this.sites.list.abyss.awake = true; this.state.awake.add('abyss'); this.discover(byId.abyss); const w = this.star; w.script = 1; w.mesh.visible = true; w.mat.userData.u.uGlow.value = 0; this.sound.whale(.5, .5); this.ui.prompt([]); this.ui.tip(''); document.body.classList.add('film'); this.film = this.pl.pos.clone(); }
  film_(dt) {
    const t = this.et += dt, w = this.star, c = this.sites.list.abyss.gatePos, k = smooth(3, 36, t), a = 1.2 + t * .115, R = lerp(4, 62, smooth(4, 20, t)) + smooth(30, 42, t) * 24, y = lerp(c.y - 46, c.y + 96, k); const q = V(c.x + Math.sin(a) * R, y, c.z + Math.cos(a) * R), d = q.clone().sub(w.pos); if (t > dt * 2 && d.lengthSq() > 1e-6) { w.yaw = Math.atan2(d.x, d.z); w.pitch = lerp(w.pitch, -Math.atan2(d.y, Math.hypot(d.x, d.z)), damp(2, dt)); } w.pos.copy(q); w.mesh.rotation.set(w.pitch, w.yaw, -.25 * smooth(8, 20, t)); w.dist = w.pos.distanceTo(this.pl.pos); w.mat.userData.u.uGlow.value = smooth(2, 12, t); U.uGlowAll.value = smooth(8, 26, t);
    const lines = [[2, '문이 열립니다'], [16, '무언가 올라옵니다']]; if (this.said < lines.length && t > lines[this.said][0]) this.ui.toast(lines[this.said++][1], 6000);
    if (Math.floor(t / 7) !== Math.floor((t - dt) / 7) && t < 40) { this.sound.whale(.42, .5); [...this.state.songs].length && this.sound.sing(this.state.songs); U.uPulse.value.set(c.x, c.y, c.z, 0); U.uPulseA.value = 1.2; this.pulseMax = 200; } if (Math.random() < dt * 40) { const e = Math.random() * TAU, r = Math.random() * 20; this.p.emit(c.x + Math.cos(e) * r, c.y, c.z + Math.sin(e) * r, 0, 5 + Math.random() * 7, 0, [.35, .6, 1], .3, 7); }
    const e = this.film; e.y += dt * 1.05; const f = V(c.x, e.y, c.z).sub(e); f.y = 0; if (f.length() < 38) e.addScaledVector(f.normalize(), -dt * 2.2); this.pl.pos.copy(e); this.vel.set(0, 1, 0);
    if (t > 43) { this.mode = 'play'; this.state.done = true; document.body.classList.remove('film'); this.freeStar(); this.look.yaw = this.cam.rotation.y + Math.PI; this.look.pitch = this.cam.rotation.x; this.ui.banner('별고래의 노래', '깊은 곳에서 노래하면 별고래를 다시 만날 수 있어요', 9000); this.pets.befriend(this.pets.list.find(q => q.d.id === 'starling')); this.save(); }
  }
  freeStar() { const w = this.star; w.script = 0; w.mesh.visible = true; w.mat.userData.u.uGlow.value = 1; U.uGlowAll.value = 1; }

  // ── 안내 ──
  tipQ() { this.tips = [['sail', () => !this.pl.diving && this.boat.v < 3, touch ? '왼쪽 스틱으로 배 몰기' : 'W 전진, A D 방향 전환', () => this.boat.v > 7], ['dive', () => !this.pl.diving && this.boat.v > 1, touch ? '북동쪽 옥색 물에서 잠수해 보세요' : 'E 잠수. 북동쪽 옥색 물에 산호 정원이 있어요', () => this.pl.diving], ['swim', () => this.pl.diving, touch ? '스틱으로 헤엄, 화면을 밀어 시점 회전' : 'W 헤엄, Space 위로, C 아래로, Shift 빠르게', () => this.swam > 14], ['sing', () => this.pl.diving, touch ? '노래하면 빛이 다음 장소로 안내해요' : 'F 노래. 빛이 다음 장소로 안내해요', () => false], ['cam', () => this.state.songs.size > 0, touch ? '위쪽 카메라 버튼으로 사진을 찍을 수 있어요' : 'R 카메라. 항해일지에 사진 의뢰가 있어요', () => this.photo.on], ['back', () => this.pl.diving && this.pl.pos.y < -12, '배는 수면에서 따라와요. 수면으로 올라가면 탈 수 있어요', () => (this.backT = (this.backT || 0) + .25) > 7]]; }
  tipTick() { const s = this.state.tips, n = this.tips.find(([id]) => !s.has(id)); if (!n || this.mode !== 'play') return this.ui.tip(''); if (n[3]()) { s.add(n[0]); return this.ui.tip(''); } this.ui.tip(n[1]() ? n[2] : ''); }

  // ── 매 순간 ──
  step(dt) {
    const t = U.uTime.value += dt, pl = this.pl, b = this.boat, look = this.look, play = this.mode === 'play' && !this.ui?.panel, K = k => play && this.keys.has(k); this.singCd -= dt; look.idle += dt;
    if (this.mode !== 'title') this.tod = (this.tod + dt / 960) % 1; this.weather(dt);
    const ax = clamp((K('KeyD') || K('ArrowRight') ? 1 : 0) - (K('KeyA') || K('ArrowLeft') ? 1 : 0) + (play ? this.joy.x : 0), -1, 1), ay = clamp((K('KeyW') || K('ArrowUp') ? 1 : 0) - (K('KeyS') || K('ArrowDown') ? 1 : 0) + (play ? this.joy.y : 0), -1, 1), fast = K('ShiftLeft') || K('ShiftRight') || (play && this.hold.fast);
    this.sail(dt, pl.diving ? 0 : ax, pl.diving ? 0 : ay, fast); if (this.mode === 'ending') this.film_(dt); else if (pl.diving) this.swim(dt, ax, ay, fast, K('Space') || (play && this.hold.up), K('KeyC') || K('KeyQ'));
    else { const w = this.ship.g.localToWorld(V(-.1, .47, -2.1)); pl.pos.copy(w); pl.yaw = b.yaw; pl.speed = b.v; }
    if (this.mode !== 'title') { this.streams.update(dt); this.rare.update(dt); this.events.update(dt); } this.chests.update(dt); this.life.update(dt, pl, this.fx); this.camera(dt); this.pets.update(dt); this.drawDiver(dt, t);
    if (U.uPulseA.value > 0) { const q = U.uPulse.value; q.w += dt * 34; U.uPulseA.value = Math.max(0, U.uPulseA.value - dt * 34 / (this.pulseMax || 75)); }
    for (const w of this.wisps) { w.l -= dt; w.a += dt; const d = w.t.clone().sub(w.p); if (d.length() < 3) w.l = Math.min(w.l, .3); d.normalize().multiplyScalar((pl.diving ? 11 : 24) * dt * smooth(0, .8, w.a)); if (!pl.diving) d.y = 0; w.p.add(d); if (pl.diving) { const f = height(w.p.x, w.p.z) + 2.5; w.p.y = clamp(w.p.y, f, Math.max(f, -1.5)); } else w.p.y = waveHeight(w.p.x, w.p.z) + 1.3; for (let i = 0; i < 3; i++) this.p.emit(w.p.x + Math.sin(w.a * 6 + i) * .35, w.p.y + Math.cos(w.a * 5 + i * 2) * .35, w.p.z + Math.cos(w.a * 6 + i) * .35, 0, .1, 0, i ? [.2, .75, .65] : [1, .9, .6], pl.diving ? .17 : .3, 1.7); } this.wisps = this.wisps.filter(w => w.l > 0); this.answer(dt);
    this.sites.update(dt, pl, this.fx, this.state.songs, s => this.pearl(s)); this.p.update(dt); if ((this.acc += dt) > .25) { this.slow(this.acc); this.acc = 0; }
    this.look3d(dt);
  }
  weather(dt) {
    if ((this.envClock -= dt) < 0) { const r = Math.random(); this.envT = r < .5 ? { cloud: .3 + Math.random() * .3, fog: 0, rain: 0, sea: .4 + Math.random() * .3 } : r < .72 ? { cloud: .62, fog: 0, rain: 0, sea: .85 } : r < .87 ? { cloud: .6, fog: .8, rain: 0, sea: .3 } : { cloud: .85, fog: .4, rain: 1, sea: 1.15 }; this.envClock = 90 + Math.random() * 110; }
    for (const k in this.env) this.env[k] += (this.envT[k] - this.env[k]) * damp(.06, dt); U.uSea.value = this.env.sea;
  }
  sail(dt, ax, ay, fast) {
    const b = this.boat, pl = this.pl, gift = this.state.songs.has(1); this.wind = 2.2 + Math.sin(U.uTime.value * .011) * .9; let mx = (gift ? 25 : 16.5) * (fast ? 1.3 : 1);
    if (this.mode === 'title') { b.v = 1.1; b.yaw = -1.9 + Math.sin(U.uTime.value * .1) * .05; b.x = 132; b.z = 34; b.v = 2; }
    else if (!pl.diving) { b.thr = clamp(b.thr + ay * dt * .8); const rel = Math.cos(b.yaw - this.wind), eff = .86 + .14 * rel; b.v += (b.thr * mx * eff - b.v) * damp(b.thr * mx > b.v ? .42 : .6, dt); b.steer += (ax - b.steer) * damp(3.5, dt); b.yaw -= b.steer * dt * (.34 + .5 * smooth(0, 7, b.v)); }
    else { const dx = pl.pos.x - b.x, dz = pl.pos.z - b.z, d = Math.hypot(dx, dz), go = d > 9 ? clamp((d - 7) * .5, 0, 15) : 0; if (d > 160) { b.x = pl.pos.x - dx / d * 60; b.z = pl.pos.z - dz / d * 60; } let q = Math.atan2(dx, dz) - b.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); if (go) b.yaw += clamp(q, -1, 1) * dt * 1.1; b.v += (go * Math.max(.15, Math.cos(q)) - b.v) * damp(.9, dt); b.thr = clamp(go / 9); b.steer *= .95; }
    const px = b.x, pz = b.z; if (this.mode !== 'title') { b.x += Math.sin(b.yaw) * b.v * dt; b.z += Math.cos(b.yaw) * b.v * dt; }
    const h = height(b.x + Math.sin(b.yaw) * 2.5, b.z + Math.cos(b.yaw) * 2.5), h0 = height(b.x, b.z); if (Math.max(h, h0) > -1.5) { const e = 3, gx = height(b.x + e, b.z) - height(b.x - e, b.z), gz = height(b.x, b.z + e) - height(b.x, b.z - e), l = Math.hypot(gx, gz) || 1; b.x -= gx / l * dt * (3 + b.v * .9); b.z -= gz / l * dt * (3 + b.v * .9); b.v *= Math.exp(-dt * 1.6); }
    if (this.mode !== 'title') { const q = V(b.x, -.4, b.z); if (this.sites.resolve(q, 1.7)) { b.x = q.x; b.z = q.z; b.v *= Math.exp(-dt * 2); } const i = byId.isle, r = Math.hypot(b.x - i.x, b.z - i.z); if (r < 33) { b.x = i.x + (b.x - i.x) / r * 33; b.z = i.z + (b.z - i.z) / r * 33; b.v *= Math.exp(-dt); } const D = Math.hypot(b.x, b.z); if (D > WORLD_R) { const k = (D - WORLD_R) * .04; b.x -= b.x / D * k * 14 * dt; b.z -= b.z / D * k * 14 * dt; if (!this.edge) { this.edge = 1; this.ui.toast('여기가 바다 끝이에요', 6000); } } else if (D < WORLD_R - 80) this.edge = 0; }
    const g = this.ship.g, n = waveNormal(b.x, b.z, V()), c = Math.cos(b.yaw), s = Math.sin(b.yaw), f = n.x * s + n.z * c, r = n.x * c - n.z * s; b.pitch += (f * .85 - b.v * .003 - b.pitch) * damp(3, dt); b.roll += (-r * .8 + b.steer * Math.min(b.v, 16) * .011 + Math.sin(this.wind - b.yaw) * b.thr * -.07 - b.roll) * damp(2.4, dt); g.position.set(b.x, waveHeight(b.x, b.z) * .85 + .16, b.z); g.rotation.set(b.pitch, b.yaw, b.roll); g.updateMatrixWorld();
    const wr = this.wind - b.yaw, side = Math.sin(wr) >= 0 ? 1 : -1; b.boom = lerp(b.boom ?? 0, -side * (.25 + .5 * Math.max(0, Math.cos(wr))), damp(1.2, dt)); this.ship.update(U.uTime.value, b.boom, side * (.18 + b.thr * .85), wr + Math.PI); U.uBoat.value.set(b.x, b.z, c, s); U.uBoatV.value = Math.abs(b.v); if (b.v > 9 && !pl.diving && Math.random() < dt * b.v * 1.6) { const q = Math.random() < .5 ? 1 : -1; this.p.emit(b.x + s * 2.8 + c * .7 * q, g.position.y + .2, b.z + c * 2.8 - s * .7 * q, s * b.v * .55 + c * q * 2, 1.5 + Math.random() * 1.6, c * b.v * .55 - s * q * 2, [.32, .38, .4], .12, .8, 7); }
  }
  swim(dt, ax, ay, fast, up, down) {
    const pl = this.pl, L = this.look, v = this.vel, cp = Math.cos(L.pitch), f = V(Math.sin(L.yaw) * cp, Math.sin(L.pitch), Math.cos(L.yaw) * cp), r = V(-Math.cos(L.yaw), 0, Math.sin(L.yaw)), wy = waveHeight(pl.pos.x, pl.pos.z);
    if (pl.ride) { const b = pl.ride, w = b.b; b.goal.copy(b.pos).addScaledVector(f, 60); b.sp += ((ay < 0 ? w.sp * .5 : w.sp * (fast ? 3 : 1.9)) - b.sp) * damp(.7, dt); b.steer(dt, b.goal, 2.4); b.move(dt); this.sites.resolve(b.pos, w.rad * .6); b.mesh.updateMatrixWorld(); b.dist = 0; const at = w.at || .1, T0 = U.uTime.value, rb = w.mode === 'ribbon' ? w.swim : null; const e = b.mesh.localToWorld(V(rb ? Math.sin(at * rb[2] - T0 * rb[0]) * rb[1] * w.len * (.4 + at) : 0, w.up * .5 + w.len * .02 + .3 + (rb ? Math.sin(at * rb[2] * .6 - T0 * rb[0] * .7) * rb[1] * w.len * .7 : 0), w.len * at)); pl.pos.lerp(e, damp(9, dt)); pl.yaw = b.yaw; pl.speed = b.sp; return; }
    const floor = height(pl.pos.x, pl.pos.z), open = pl.pos.y - floor > 9 && l0(ax, ay); this.rush = clamp((this.rush || 0) + (fast && open ? dt * .45 : -dt * 1.4)); // 트인 물에서 계속 달리면 점점 빨라진다
    const gift = this.state.songs.has(2), sp = (fast ? (gift ? 15 : 10.5) : (gift ? 8 : 6)) * (1 + this.rush * this.rush * 1.3), want = f.multiplyScalar(ay).addScaledVector(r, ax); want.y += (up ? 1 : 0) - (down ? 1 : 0); const l = want.length(); if (l > 1) want.divideScalar(l); v.x += (want.x * sp - v.x) * damp(2.1, dt); v.y += (want.y * sp - v.y) * damp(2.1, dt); v.z += (want.z * sp - v.z) * damp(2.1, dt);
    pl.pos.addScaledVector(v, dt); this.swam = (this.swam || 0) + v.length() * dt; const h = floor + .75; if (pl.pos.y < h) { pl.pos.y = h; v.y = Math.max(v.y, 0); } this.sites.resolve(pl.pos, .55); this.chests.resolve(pl.pos, .55);
    { const i = this.life.isle, q = i.mesh.worldToLocal(pl.pos.clone()); const e = Math.hypot(q.x / 23, (q.y + .5) / 10.4, q.z / 29); if (e < 1 && e > .01) { q.x /= e; q.z /= e; q.y = (q.y + .5) / e - .5; pl.pos.copy(i.mesh.localToWorld(q)); } }
    const top = wy - .32; pl.surf = pl.pos.y > top - .7; if (pl.pos.y > top) { pl.pos.y = top; if (v.y > 3) { this.sound.splash(.25); this.fx.splash(pl.pos.x, wy, pl.pos.z, 14, 2.4); } v.y = Math.min(v.y, 0); } else if (pl.surf && !down && ay <= 0) pl.pos.y += (top - pl.pos.y) * damp(1.2, dt);
    if (h > top) { const e = 2, gx = height(pl.pos.x + e, pl.pos.z) - height(pl.pos.x - e, pl.pos.z), gz = height(pl.pos.x, pl.pos.z + e) - height(pl.pos.x, pl.pos.z - e), n = Math.hypot(gx, gz) || 1; pl.pos.x -= gx / n * dt * 9; pl.pos.z -= gz / n * dt * 9; pl.pos.y = top; } const D = Math.hypot(pl.pos.x, pl.pos.z); if (D > WORLD_R + 60) { pl.pos.x -= pl.pos.x / D * 14 * dt; pl.pos.z -= pl.pos.z / D * 14 * dt; }
    pl.speed = v.length(); if (pl.speed > .8 && ay > .2) { const w = Math.atan2(v.x, v.z); let q = w - pl.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); pl.yaw += q * damp(4, dt); this.bank = lerp(this.bank || 0, clamp(-q * 1.1, -.6, .6), damp(3, dt)); } else this.bank = (this.bank || 0) * Math.exp(-dt * 3);
    if (Math.random() < dt * (1.1 + pl.speed * .16) && !pl.surf) { const n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) this.p.emit(pl.pos.x + (Math.random() - .5) * .3, pl.pos.y + .5, pl.pos.z + (Math.random() - .5) * .3, (Math.random() - .5) * .5, 1.2 + Math.random(), (Math.random() - .5) * .5, [.22, .36, .4], .05 + Math.random() * .07, 2.8, -.6); if (Math.random() < .3) this.sound.bubble(); }
  }
  drawDiver(dt, t) {
    const g = this.diver.g, pl = this.pl, songs = this.state.songs.size; g.visible = !this.photo.on; g.position.copy(pl.pos);
    if (!pl.diving) { g.rotation.set(this.boat.pitch, this.boat.yaw, this.boat.roll); this.diver.pose(dt, t, { mode: 'sit', songs }); return; }
    const move = pl.ride ? 1 : smooth(.4, 4.5, pl.speed), pit = pl.ride ? -pl.ride.pitch : Math.atan2(this.vel.y, Math.hypot(this.vel.x, this.vel.z) + .01), th = lerp(.16, Math.PI / 2 - pit, move); this.tilt = lerp(this.tilt ?? .3, th, damp(3.4, dt)); g.rotation.set(this.tilt, pl.yaw, 0); if (this.bank) g.rotateY(this.bank);
    this.diver.pose(dt, t, { mode: pl.ride ? 'ride' : 'swim', move, fast: clamp((pl.speed - 7) / 4), tilt: this.tilt, songs }); U.uLampPos.value.copy(pl.pos).add(V(0, .5, 0));
  }
  camera(dt) {
    const c = this.cam, pl = this.pl, L = this.look; let tgt, dist, yaw = L.yaw, pit = L.pitch;
    if (this.mode === 'title') { const t = U.uTime.value * .02, b = this.boat, por = innerWidth < innerHeight; c.position.set(b.x + 11 + Math.sin(t), 2 + waveHeight(b.x + 11, b.z) * .3, b.z + (por ? .5 : -1.5) + Math.cos(t) * .8); c.lookAt(b.x - 7, por ? 4.4 : 3.5, b.z + (por ? 0 : -.6)); return; }
    if (this.mode === 'ending') { const e = pl.pos.clone().add(V(0, 1.4, 0)), w = this.star.pos.clone(), look = w.lerp(this.sites.list.abyss.gatePos, 1 - smooth(1, 9, this.et)); const d = look.clone().sub(e).normalize(); const p = e.clone().addScaledVector(d, -7.5).add(V(0, 1.2, 0)); c.position.lerp(p, damp(1.4, dt)); const m = new THREE.Matrix4().lookAt(c.position, look, V(0, 1, 0)); c.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(m), damp(1.1, dt)); return; }
    if (this.photo.on && this.mode === 'play') { const p = pl.pos.clone().add(V(0, pl.diving ? .5 : 1.1, 0)).add(V(Math.sin(yaw) * .3, 0, Math.cos(yaw) * .3)), w = waveHeight(p.x, p.z); if (pl.diving && !pl.surf) p.y = Math.min(p.y, w - .5); else p.y = Math.max(p.y, w + .55); c.position.copy(p); c.rotation.set(pit, yaw + Math.PI, 0); return; }
    if (!pl.diving) { const b = this.boat; if (L.idle > 2.2 && b.v > 1.5) { let q = b.yaw - L.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); L.yaw += q * damp(.9, dt); L.pitch += (-.13 - L.pitch) * damp(.6, dt); } L.pitch = clamp(L.pitch, -1.1, .5); yaw = L.yaw; pit = L.pitch; tgt = V(b.x, this.ship.g.position.y + 2.5, b.z); dist = 10.5 + b.v * .16; }
    else { const r = pl.ride?.b.rad || 0; tgt = pl.pos.clone().add(V(0, .45 + r * .5, 0)); dist = 3.7 + r * 3.1 + Math.min(this.pl.speed, 24) * .09; }
    this.dist = lerp(this.dist ?? dist, dist, damp(2, dt)); const cp = Math.cos(pit), d = V(Math.sin(yaw) * cp, Math.sin(pit), Math.cos(yaw) * cp), p = tgt.clone().addScaledVector(d, -this.dist); const r = V(-Math.cos(yaw), 0, Math.sin(yaw)); if (pl.diving && !pl.ride) p.addScaledVector(r, .85).add(V(0, .42, 0));
    if (this.camReset) { c.position.copy(p); this.camS = tgt.clone(); this.camReset = false; } this.camS = (this.camS || tgt.clone()).lerp(tgt, damp(pl.diving ? 9 : 7, dt)); p.add(this.camS).sub(tgt);
    const f = height(p.x, p.z) + .7; if (p.y < f) p.y = f; const w = waveHeight(p.x, p.z); if (pl.diving) { const over = pl.surf && pit < .25 && !pl.ride; if (over) p.y = Math.max(p.y, w + .55); else p.y = Math.min(p.y, w - .5); } else p.y = Math.max(p.y, w + .7); c.position.copy(p); c.rotation.set(pit, yaw + Math.PI, 0);
  }
  /** 물빛, 하늘, 등불, 화면 효과 */
  look3d(dt) {
    const c = this.cam.position, pl = this.pl, s = this.state, was = U.uUnder.value, un = c.y < waveHeight(c.x, c.z) ? 1 : 0; if (un !== was) { U.uUnder.value = un; this.wet = 1; } this.wet = Math.max(0, (this.wet || 0) - dt * 1.3); this.fade = Math.max(0, (this.fade || 0) - dt * .9); this.post.fin.uniforms.wet.value = this.wet * this.wet; this.post.fin.uniforms.fade.value = this.fade;
    const lit = BASE.lit.clone(), deep = BASE.deep.clone(); let vis = .0155; for (const p of PLACES) if (p.t) { const w = smooth(p.r * 1.8, p.r * .75, Math.hypot(c.x - p.x, c.z - p.z)) * (p.depth > 40 ? smooth(4, 26, -c.y) : 1); if (w > 0) { lit.lerp(p.t.lit, w); deep.lerp(p.t.deep, w); vis = lerp(vis, p.vis, w); } } if (s.songs.has(6)) { vis *= .78; deep.multiplyScalar(1.25); } const k = damp(1.2, dt); this.tint.lit.lerp(lit, k); this.tint.deep.lerp(deep, k); this.tint.vis += (vis - this.tint.vis) * k; U.uFogK.value = this.tint.vis; this.tint.dk = smooth(40, 260, -c.y); setSky(this.tod, this.env, this.tint, this.sun, this.hemi); if (s.done) U.uAurora.value = 1; else U.uAurora.value = .35;
    const dep = Math.max(0, -pl.pos.y); U.uLampPow.value = pl.diving ? clamp(Math.max(smooth(6, 45, dep), U.uNight.value * .75)) * (s.songs.has(0) ? 1.7 : 1) : 0; U.uLampReach.value = s.songs.has(0) ? 2.6 : 1; this.cam.getWorldDirection(U.uLampDir.value); { const f = (innerWidth < innerHeight ? 74 : 62) / (this.photo.on ? this.photo.zoom : 1) + (Math.max(this.rush || 0, this.streams.k || 0)) * (pl.diving && !calm && !this.photo.on ? 11 : 0); if (Math.abs(this.cam.fov - f) > .1) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } } this.shafts.visible = !!un && c.y > -110; this.snow.visible = !!un; this.ocean.visible = c.y > -118;  this.rain.visible = !un && this.env.rain > .04; this.rain.material.uniforms.k.value = this.env.rain;
    U.uSpots.value.forEach((v, i) => { const p = PLACES[i + 1]; if (p && (p.song !== undefined || p.id === 'abyss')) v.set(p.x, p.z, p.r * .55, this.sites.list[p.id].awake ? .12 : p.id === 'abyss' && s.songs.size < 7 ? .15 : .75); else v.set(0, 0, 1, 0); });
    this.terrain.update(c, this.mode === 'title' ? 1 : 2, un ? 460 : 2600); this.flora.update(c);
  }
  makeRain() { const n = 900, r = rng(4), a = []; for (let i = 0; i < n; i++) { const x = r() * 36, y = r() * 24, z = r() * 36; a.push(x, y, z, 0, x, y, z, 1); } const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(a), 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('e', new THREE.InterleavedBufferAttribute(b, 1, 3)); this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: { ...U, k: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'attribute float e; uniform float uTime; void main(){ vec3 p=mod(position-vec3(uTime*3.,uTime*24.,0.)-cameraPosition+vec3(18.,12.,18.),vec3(36.,24.,36.))-vec3(18.,12.,18.)+cameraPosition; p+=e*vec3(.08,.7,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'uniform float k; void main(){ gl_FragColor=vec4(vec3(.7,.8,.85),.2*k); }' })); this.rain.frustumCulled = false; this.rain.renderOrder = 10; this.scene.add(this.rain); }
  /** 자주 볼 필요 없는 확인들 (0.25초마다) */
  slow(dt) {
    if (this.mode === 'title') return; const pl = this.pl, o = pl.pos, s = this.state, B = this.boat, cam = this.cam, d = V(); cam.getWorldDirection(d);
    const ci = Math.floor((o.x / 3600 + .5) * MG), cj = Math.floor((o.z / 3600 + .5) * MG), R = pl.diving ? 1 : 2; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R + 1 && ci + i >= 0 && ci + i < MG && cj + j >= 0 && cj + j < MG) s.seen[(cj + j) * MG + ci + i] = 1;
    if (this.mode === 'play') for (const p of PLACES) if (!s.places.has(p.id)) { const h = Math.hypot(o.x - p.x, o.z - p.z); if (p.moving ? pl.diving && h < 58 && o.y < -5 : p.surface ? h < p.r * .8 : pl.diving && h < p.r * .85 && o.y < -p.depth * .42) this.discover(p); }
    const hits = new Map(), see = (id, dist, max, pos) => { if (s.beasts.has(id)) return; const v = pos.clone().sub(cam.position).normalize(); hits.set(id, hits.get(id) || (dist < max && v.dot(d) > .72)); }; const un = pl.diving;
    for (const b of this.life.beasts) if (b.mesh.visible && (un || b.id === 'dolphin')) see(b.id, b.dist, b.id === 'isleturtle' ? 56 : b.b.see, b.pos); if (un) { for (const q of this.life.schools) if (q.m.visible) see(q.id, q.m.position.distanceTo(o), q.id === 'clown' ? 10 : 20, q.m.position); for (const f of this.life.jellies) if (f.m.visible && !s.beasts.has(f.id)) { let m = 1e9, q = V(); const a = f.m.instanceMatrix.array; for (let i = 0; i < f.base.length; i++) { const e = Math.hypot(a[i * 16 + 12] - o.x, a[i * 16 + 13] - o.y, a[i * 16 + 14] - o.z); if (e < m) { m = e; q.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]); } } see(f.id, m, 16, q); } see('octopus', this.life.octo.position.distanceTo(o), 17, this.life.octo.position); }
    for (const [id, v] of hits) if ((this.seeT[id] = (this.seeT[id] || 0) + (v ? dt : -dt)) > .7) this.record(id); else if (this.seeT[id] < 0) this.seeT[id] = 0;
    if (un && this.mode === 'play') { const z = ZONES.findLastIndex(q => -o.y >= q[0] + 4); if (z > 0 && !s.tips.has('z' + z)) { for (let i = 1; i <= z; i++) s.tips.add('z' + i); this.ui.toast(`${ZONES[z][1]}, ${ZONES[z][2]}`, 6000); } }
    // 지금 할 수 있는 일
    let a = null; const list = []; if (this.mode === 'play') { if (!un) { if (B.v < 30) a = { k: 'dive', t: '잠수하기' }; } else if (pl.ride) a = { k: 'off', t: '놓아주기' }; else { const l = this.sites.bottles.find(b => b.m.visible && b.pos.distanceTo(o) < 4.2); const rides = this.life.beasts.filter(b => b.b.ride && !b.script && b.mesh.visible && b.pos.distanceTo(o) < b.b.rad * 1.5 + 4.5); if (l) a = { k: 'letter', b: l, t: '병 속 편지 읽기' }; else if (this.chests.near(o)) a = { k: 'chest', b: this.chests.near(o), t: '상자 열기' }; else if (Math.hypot(B.x - o.x, B.z - o.z) < 13 && o.y > -5) a = { k: 'board', t: '배에 오르기' }; else if (this.pets.list.some(q => s.pets.has(q.d.id) && q !== this.pets.cur && q.m.visible && q.pos.distanceTo(o) < 4.5)) { const q = this.pets.list.find(q => s.pets.has(q.d.id) && q !== this.pets.cur && q.m.visible && q.pos.distanceTo(o) < 4.5); a = { k: 'pet', b: q, t: `${this.pets.name(q)} 데려가기` }; } else if (rides[0]) a = { k: 'ride', b: rides[0], t: '함께 헤엄치기' }; }
      if (a) list.push(['E', a.t]); if (s.tips.has('sing') || un) { const near = Object.values(this.sites.list).some(z => z.seals.some(q => !q.lit && q.pos.distanceTo(o) < 20) || (z.clam && !z.clam.want && z.clam.pos.distanceTo(o) < 20)); if (near) list.push(['F', '노래하기']); } } if (this.mode === 'play' && this.pets.near()) list.push(['G', '쓰다듬기']); this.action = a; if (this.photo.on) { list.length = 0; list.push(['E', '찍기'], ['R', '그만두기']); } if (!this.ui.panel) this.ui.prompt(list);
    this.tipTick(); if ((this.saveT = (this.saveT || 0) + dt) > 12) { this.saveT = 0; this.save(); }
    this.sound.update({ under: U.uUnder.value, depth: Math.max(0, -o.y), speed: B.v, sea: this.env.sea, rain: this.env.rain, songs: s.songs });
  }
  draw() { const s = this.state; this.post.render(this.scene, this.cam); if (this.ui) this.ui.hud({ yaw: ((Math.PI - this.look.yaw) % TAU + TAU) % TAU, diving: this.pl.diving, y: this.pl.pos.y, songs: s.songs }); }
  frame(t) {
    const raw = (t - this.last) / 1000; this.last = t; if (raw <= 0) return; const dt = Math.min(raw, .05); if (this.ui.panel) { this.sound.update({ under: U.uUnder.value, depth: 0, speed: 0, sea: .5, rain: 0, songs: this.state.songs }); return; }
    this.step(dt); this.draw(); if (this.mode === 'play') this.guard.tick(dt); const f = this.fp; if (raw < .2) { f.t += raw; f.n++; } if (f.n >= 50) { const a = f.t / f.n; f.t = f.n = 0; if (opts.q === 'auto') { if (a > .0225 && f.q > .5) { f.q = Math.max(.5, f.q * .86); f.wait = 12; this.resize(); } else if (a < .0172 && f.q < 1 && (f.wait = (f.wait || 0) - 1) < 0) { f.q = Math.min(1, f.q * 1.08); f.wait = 12; this.resize(); } } }
  }
}

const g = new Game(); window.game = g; g.U = U; g.height = height; g.byId = byId;
g.init().catch(e => { console.error(e); const m = $('#fail'); m.hidden = false; $('#load').hidden = true; });
