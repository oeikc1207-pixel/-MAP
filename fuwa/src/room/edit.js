// もようがえ: 家具をつかんで動かす・回す・色を変える・しまう・出す。置いたら自動で保存する
import * as THREE from 'three';
import { RS } from './world.js';
const { cos, sin, PI, hypot, exp } = Math, $ = id => document.getElementById(id);
export function makeEditor(o) {
  const { items, stash, CATALOG, layout } = o, name = i => CATALOG[i.id].name, tip = $('tip'), tools = $('tools'), tray = $('tray'), btn = k => document.querySelector(`[data-edit=${k}]`), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0)), q = new THREE.Vector3();
  let on = false, sel = null, held = null, last = null, past = [], note = 0, unsaved = false;
  const say = (t, s = 0) => { tip.textContent = t; note = s; }, idle = () => say(unsaved ? 'この画面では保存できないみたい。閉じると元の配置に戻るよ' : sel ? (CATALOG[sel.id].flat ? '指で引っぱると動くよ' : '指で引っぱると動くよ。赤い所には置けない') : stash.length ? '家具をさわって選んでね。下の物は、押すと出せるよ' : '家具をさわって選んでね');
  const snap = () => layout.pack(items, stash), remember = () => { past.push(snap()); if (past.length > 30) past.shift(); };
  // ---- 線がどの家具に当たるか。箱で調べるので速い。ラグのような平たい物は、ほかに当たらない時だけ
  function under(ray) { const m = new THREE.Matrix4(), r = new THREE.Ray(), b = new THREE.Box3(); let best = 1e9, it = null, y = 0; for (const i of items) { m.makeRotationY(i.rot).setPosition(i.x, 0, i.z).invert(); r.copy(ray).applyMatrix4(m); for (const [x, h, z, w, t, d] of CATALOG[i.id].occ || []) { b.min.set(x - w, h - t, z - d); b.max.set(x + w, h + t, z + d); if (!r.intersectBox(b, q)) continue; const k = q.distanceTo(r.origin); if (k < best) { best = k; it = i; y = q.y; } } } if (it) return { it, y };
    plane.constant = 0; if (!ray.intersectPlane(plane, q)) return null; for (const i of items) if (CATALOG[i.id].flat) { const c = cos(i.rot), s = sin(i.rot), a = q.x - i.x, e = q.z - i.z, [w, d] = CATALOG[i.id].size; if (Math.abs(a * c - e * s) < w / 2 && Math.abs(a * s + e * c) < d / 2) return { it: i, y: 0 }; } return null; }
  const floorAt = (x, y, h) => { plane.constant = -h; return o.ray(x, y).intersectPlane(plane, q) ? [q.x, q.z] : null; };
  // ---- 選ぶ
  function select(it) { if (sel) o.mark(sel, 'uPick', 0); sel = it; if (it) o.mark(it, 'uPick', 1); o.actor.watchAt = it ? [it.x, it.z] : null; panel(); idle(); }
  function panel() { tools.hidden = !sel; tray.hidden = !stash.length; if (sel) { $('name').textContent = name(sel); btn('color').disabled = CATALOG[sel.id].colors.length < 2; } btn('undo').disabled = !past.length;
    tray.replaceChildren(...stash.map((i, k) => { const b = document.createElement('button'), im = document.createElement('img'); im.src = o.thumb(i.id, i.c); im.alt = ''; b.append(im, name(i)); b.setAttribute('role', 'listitem'); b.addEventListener('click', () => bring(k)); return b; })); }
  // ---- 置く。だめな場所なら、前の場所に戻る
  function settle(it, from) { const good = layout.ok(it, items); if (!good) { Object.assign(it, from); say('そこには置けないから、元の場所に戻したよ', 3); } it.lift = 0; o.mark(it, 'uBad', 0); o.place(it); if (good) done(); else o.relayout(); return good; }
  function done() { o.commit(); clearWay(); unsaved = !layout.save(items, stash); if (unsaved && !note) idle(); panel(); if (sel) o.actor.watchAt = [sel.x, sel.z]; }
  // ふわのいる所に家具が来たら、ふわがよける
  function clearWay() { const A = o.actor.A, m = o.actor.map; if (m.gap(A.x, A.z) < 0.49) { const [x, z] = m.free(A.x, A.z); o.actor.place(x, z, A.yaw); } }
  // 出す場所: まん中に近くて、できる行動が減らず、出した家具も使える所。どこに置いても減るなら、いちばん減らない所
  function room(t) { const { actor } = o, L = [], R = RS - 0.4, had = actor.usual().length + (CATALOG[t.id].use ? 0.5 : 0); for (let x = -R; x <= R + 0.01; x += 0.4) for (let z = -R; z <= R + 0.01; z += 0.4) { const q = layout.fit({ ...t, x, z }); if (layout.ok(q, items)) L.push(q); } L.sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z)); let best = null, most = -1; const n = Math.max(1, Math.floor(L.length / 24)); for (let i = 0; i < L.length && most < had; i += i < 8 ? 1 : n) { items.push(L[i]); actor.remap(); const c = actor.usual().length + (actor.usable().includes(L[i]) ? 0.5 : 0); items.pop(); if (c > most) { most = c; best = { x: L[i].x, z: L[i].z, rot: L[i].rot }; } } actor.remap(); return best ?? layout.free(t, items); }
  function bring(k) { const i = stash[k], t = { id: i.id, c: i.c, x: 0.4, z: 0.6, rot: 0, uid: -1 }, p = CATALOG[i.id].flat ? { x: 0.6, z: 0.6, rot: 0 } : room(t); if (!p) { say(`${name(i)}を置ける場所がないよ。何かしまうか、よせてみて`, 4); return; } remember(); stash.splice(k, 1); const it = i.mesh ? Object.assign(i, p) : null; if (it) o.putBack(it); const n = it ?? o.addItem({ id: i.id, c: i.c, ...p }); done(); select(n); say(`${name(n)}を出したよ`, 2.5); }
  // 前の状態に戻す。同じ家具は、作り直さずに動かす
  function restore(s) { select(null); const pool = [...items, ...stash.filter(i => i.mesh)]; for (const i of [...items]) o.takeOut(i); stash.length = 0; const take = id => { const k = pool.findIndex(i => i.id === id); return k < 0 ? null : pool.splice(k, 1)[0]; }; for (const w of s.items) { const it = take(w.id); if (it) { Object.assign(it, { x: w.x, z: w.z, rot: w.rot }); o.putBack(it); if (it.c !== w.c) o.recolor(it, w.c); } else o.addItem(w); } for (const w of s.stash) { const it = take(w.id); if (it) { if (it.c !== w.c) o.recolor(it, w.c); stash.push(it); } else stash.push({ id: w.id, c: w.c }); } done(); }
  const act = {
    turn() { const from = { x: sel.x, z: sel.z, rot: sel.rot }; remember(); for (let k = 1; k <= 7; k++) { sel.rot = from.rot + k * PI / 4; sel.x = from.x; sel.z = from.z; layout.fit(sel); if (layout.ok(sel, items)) break; const p = { ...sel }; let ok = false; for (const r of [0.2, 0.4, 0.6, 0.8]) for (let a = 0; a < 8 && !ok; a++) { Object.assign(sel, { x: from.x + r * cos(a * PI / 4), z: from.z + r * sin(a * PI / 4) }); layout.fit(sel); ok = layout.ok(sel, items); } if (ok) break; Object.assign(sel, { x: p.x, z: p.z }); } if (!layout.ok(sel, items)) { Object.assign(sel, from); past.pop(); say('せまくて回せないよ', 3); return; } sel.rot = Math.atan2(sin(sel.rot), cos(sel.rot)); o.place(sel); done(); },
    color() { remember(); o.recolor(sel, (sel.c + 1) % CATALOG[sel.id].colors.length); done(); },
    stash() { const it = sel; remember(); select(null); o.takeOut(it); stash.push(it); done(); say(`${name(it)}をしまったよ`, 2.5); },
    undo() { if (past.length) { restore(past.pop()); say('ひとつ前に戻したよ', 2.5); } },
    reset() { remember(); restore({ items: o.DEFAULT, stash: Object.keys(CATALOG).filter(id => !o.DEFAULT.some(d => d.id === id)).map(id => ({ id, c: 0 })) }); say('最初の配置に戻したよ', 3); },
    done() { stop(); },
  };
  for (const k in act) btn(k).addEventListener('click', () => { o.touch(); act[k](); });
  $('edit').addEventListener('click', () => start());
  function start() { if (on) return; on = true; o.actor.finish(); past = []; $('live').hidden = true; $('room-edit').hidden = false; select(null); o.actor.watchAt = [0, 0]; o.fly('edit'); }
  function stop() { if (!on) return; drop(false); select(null); on = false; $('live').hidden = false; $('room-edit').hidden = true; o.actor.auto = true; o.actor.do('idle'); o.onEnd(); }
  // ---- 指でつかんで動かす。選んである家具か、触った家具
  function grab(x, y) { if (!on) return false; const h = under(o.ray(x, y)); if (!h || (CATALOG[h.it.id].flat && h.it !== sel)) return false; const p = floorAt(x, y, h.y); if (!p) return false; held = { it: h.it, h: h.y, dx: h.it.x - p[0], dz: h.it.z - p[1], from: { x: h.it.x, z: h.it.z, rot: h.it.rot }, moved: false, good: true }; return true; }
  function drag(x, y) { if (!held) return; const it = held.it, p = floorAt(x, y, held.h); if (!p) return; if (!held.moved) { held.moved = true; remember(); if (sel !== it) select(it); } it.x = p[0] + held.dx; it.z = p[1] + held.dz; layout.fit(it); held.good = layout.ok(it, items); o.mark(it, 'uBad', held.good ? 0 : 1); o.actor.watchAt = [it.x, it.z]; }
  function drop(ok) { const h = held; held = null; if (!h || !h.moved) return; if (!settle(h.it, h.from) || !ok) past.length && !h.good && past.pop(); panel(); }
  return { get on() { return on; }, get selected() { return sel; }, get held() { return held; }, start, stop, grab, drag, drop, act, bring, select, restore,
    tap(x, y) { if (!on) return; const h = under(o.ray(x, y)); select(h ? (h.it === sel ? null : h.it) : null); },
    // 持ち上げた高さを、なめらかに。案内の文字は、しばらくしたら元に戻す
    step(dt) { if (note > 0 && (note -= dt) <= 0) idle(); if (!on) return; const it = held?.moved ? held.it : null; for (const i of items) { const w = i === it ? (CATALOG[i.id].flat ? 0.03 : 0.12) : 0; if (Math.abs((i.lift || 0) - w) < 0.002 && i !== it) { if (i.lift) { i.lift = 0; o.place(i); o.relayout(); } continue; } i.lift = (i.lift || 0) + (w - (i.lift || 0)) * (1 - exp(-dt * 16)); o.place(i); o.relayout(); } } };
}
