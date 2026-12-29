// 저장: 이 브라우저(localStorage) + 로그인했다면 비공개 db (기기 간 이어하기)
const KEY = 'sumbada-save-1';
export const readLocal = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const writeLocal = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 저장소가 막힌 창 */ } };
const uni = (a = [], b = []) => [...new Set([...a, ...b])];
/** 두 저장을 합친다. 새로 시작한 쪽(gen 이 큰 쪽)이 이기고, 같으면 발견을 합집합으로 */
export function merge(a, b) {
  if (!a) return b; if (!b) return a; if ((a.gen || 0) !== (b.gen || 0)) return (a.gen || 0) > (b.gen || 0) ? a : b;
  const n = (a.t || 0) >= (b.t || 0) ? a : b, o = n === a ? b : a, seen = n.seen && o.seen ? [...n.seen].map((c, i) => c === '1' || o.seen[i] === '1' ? '1' : '0').join('') : n.seen || o.seen;
  return { ...n, seen, places: uni(n.places, o.places), awake: uni(n.awake, o.awake), songs: uni(n.songs, o.songs), beasts: uni(n.beasts, o.beasts), letters: uni(n.letters, o.letters), tips: uni(n.tips, o.tips), pets: uni(n.pets, o.pets), chests: uni(n.chests, o.chests), items: uni(n.items, o.items), shots: uni(n.shots, o.shots), reqs: uni(n.reqs, o.reqs), names: { ...o.names, ...n.names }, pet: n.pet ?? o.pet ?? null, done: n.done || o.done };
}
export class Cloud {
  constructor() { this.ok = false; this.busy = false; this.pend = null; }
  async load() { // 실패하면 이 브라우저에만 저장된다
    try { const c = window.claude; if (!c?.use) return null; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return null; const id = await user.id(); if (!id) return null; this.doc = db.doc(`data/users/${id}/voyage`); const s = await this.doc.get(); if (s.metadata?.fromCache && !s.exists) return null; this.ok = true; return s.exists ? s.data() : null; } catch { return null; }
  }
  async write(d) { if (!this.ok) return; this.pend = d; if (this.busy) return; this.busy = true; while (this.pend) { const x = this.pend; this.pend = null; try { await this.doc.set(x); } catch { this.ok = false; this.pend = null; } } this.busy = false; }
}
