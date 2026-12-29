// 家具の置き方の決まり: ぶつかっていないか、部屋からはみ出していないか、空いている場所さがし、保存
import { RS, WIN, BOARD_Z } from './world.js';
const { cos, sin, abs, max, hypot, PI } = Math, GAP = 0.055; // GAP: これくらいの重なりは許す
// 壁についていて動かない物 [x, z, 半幅, 半奥行, 下, 上]: 壁の棚、窓台
const FIXED = [[-RS + 0.24, BOARD_Z, 0.23, 1.35, 2.9, 3.9], [-RS + 0.18, WIN.z, 0.22, 1.19, 1.13, 1.9]].map(([x, z, w, d, y0, y1]) => ({ x, z, w, d, y0, y1, rot: 0 }));
export function boxes(def, it) { const c = cos(it.rot), s = sin(it.rot); return (def.occ || []).map(([ox, oy, oz, w, h, d]) => ({ x: it.x + ox * c + oz * s, z: it.z - ox * s + oz * c, w, d, y0: oy - h, y1: oy + h, rot: it.rot })); }
const reach = (b, ax, az) => { const c = cos(b.rot), s = sin(b.rot); return b.w * abs(ax * c - az * s) + b.d * abs(ax * s + az * c); };
// 向きのついた箱どうしが重なっているか（高さも見る。背の低い物は、机の下にも入れる）
export function hit(a, b) { if (a.y0 > b.y1 - 0.02 || b.y0 > a.y1 - 0.02) return false; for (const r of [a.rot, b.rot]) for (const [x, z] of [[cos(r), -sin(r)], [sin(r), cos(r)]]) if (abs((a.x - b.x) * x + (a.z - b.z) * z) > reach(a, x, z) + reach(b, x, z) - GAP) return false; return true; }
export function makeLayout(CATALOG) {
  // 敷物は、床からはみ出さない範囲で動かせる [横, 奥]
  const room = it => { const [w, d] = CATALOG[it.id].size, c = abs(cos(it.rot)), s = abs(sin(it.rot)); return [max(0, RS - (w * c + d * s) / 2) + 0.02, max(0, RS - (w * s + d * c) / 2) + 0.02]; };
  const def = i => CATALOG[i.id], out = it => boxes(def(it), it).some(b => abs(b.x) + reach(b, 1, 0) > RS + 0.02 || abs(b.z) + reach(b, 0, 1) > RS + 0.02) || (def(it).flat && (abs(it.x) > room(it)[0] + 0.01 || abs(it.z) > room(it)[1] + 0.01));
  const ok = (it, items) => { if (out(it)) return false; const A = boxes(def(it), it); if (def(it).flat) return true; for (const o of items) { if (o === it || o.uid === it.uid || def(o).flat) continue; const B = boxes(def(o), o); if (A.some(a => B.some(b => hit(a, b)))) return false; } return !A.some(a => FIXED.some(b => hit(a, b))); };
  // 部屋の中におさめて、壁に近ければぴったりつける
  const fit = it => { const B = boxes(def(it), it); if (!B.length) { const [a, b] = room(it); it.x = Math.min(a, max(-a, it.x)); it.z = Math.min(b, max(-b, it.z)); return it; } for (const [k, ax, az] of [['x', 1, 0], ['z', 0, 1]]) { const lo = Math.min(...B.map(b => b[k] - reach(b, ax, az))), hi = max(...B.map(b => b[k] + reach(b, ax, az))); if (lo < -RS + 0.14) it[k] += -RS - lo; else if (hi > RS - 0.14) it[k] += RS - hi; } return it; };
  // 置ける場所を、元の場所の近くからさがす
  const free = (it, items) => { const t = { ...it }; let best = null, bd = 1e9; for (const r of [it.rot, it.rot + PI / 2]) for (let x = 0.2 - RS; x <= RS - 0.2; x += 0.2) for (let z = 0.2 - RS; z <= RS - 0.2; z += 0.2) { const d = hypot(x - it.x, z - it.z) + (r === it.rot ? 0 : 0.8); if (d >= bd) continue; Object.assign(t, { x, z, rot: r }); fit(t); if (ok(t, items)) { bd = d; best = { x: t.x, z: t.z, rot: r }; } } return best; };
  const KEY = 'fuwa-room-1', num = v => Math.round(v * 1000) / 1000, pack = (items, stash) => ({ v: 1, rs: RS, items: items.map(i => ({ id: i.id, x: num(i.x), z: num(i.z), rot: num(i.rot), c: i.c })), stash: stash.map(i => ({ id: i.id, c: i.c })) });
  return { ok, out, fit, free, pack,
    save(items, stash) { try { localStorage.setItem(KEY, JSON.stringify(pack(items, stash))); return true; } catch { return false; } },
    clear() { try { localStorage.removeItem(KEY); } catch { /* 保存できない場所では、何もしない */ } },
    // 保存した配置を読む。知らない家具は飛ばし、保存のあとに増えた家具は「しまってある物」に入れる
    load(DEFAULT) { let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { d = null; } const good = i => CATALOG[i?.id] && [i.x, i.z, i.rot].every(Number.isFinite), col = i => ((i.c | 0) % CATALOG[i.id].colors.length + CATALOG[i.id].colors.length) % CATALOG[i.id].colors.length; const items = d?.v === 1 && Array.isArray(d.items) ? d.items.filter(good).map(i => ({ ...i, c: col(i) })) : DEFAULT.map(i => ({ ...i })), stash = d?.v === 1 && Array.isArray(d.stash) ? d.stash.filter(i => CATALOG[i?.id]).map(i => ({ id: i.id, c: col(i) })) : []; 
      // 広さの違う部屋で保存した配置: 左と奥の壁からの距離を保って移し、はみ出したら近くの空きへ。どこにも置けない物は、しまう
      const gone = (d?.rs ?? 3.6) - RS; if (d?.v === 1 && Array.isArray(d.items) && Math.abs(gone) > 1e-6) { items.forEach((i, n) => { i.uid = -1 - n; i.x += gone; i.z += gone; fit(i); }); const order = [...items].sort((a, b) => CATALOG[b.id].size[0] * CATALOG[b.id].size[1] - CATALOG[a.id].size[0] * CATALOG[a.id].size[1]), done = []; for (const i of order) { if (!ok(i, done)) { const p = free(i, done); if (p) Object.assign(i, p); else { items.splice(items.indexOf(i), 1); stash.push({ id: i.id, c: i.c }); continue; } } done.push(i); } items.forEach(i => { delete i.uid; }); }
      const seen = new Set([...items, ...stash].map(i => i.id)); for (const id in CATALOG) if (!seen.has(id)) stash.push({ id, c: 0 }); return { items, stash, saved: !!d }; } };
}
