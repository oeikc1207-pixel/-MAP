// 視点の操作。1本指: 向きを変えずに、目を平行に動かす。2本指: 触った所を軸に回す（ずらす・ひねる）、つまんで拡大。壁の裏側には回り込まない。
import * as THREE from 'three';
import { RS } from './world.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), V = () => new THREE.Vector3(), Q = Math.PI / 4;
const FRONT = RS - 0.4;       // カメラが入ってよい、いちばん奥の位置（壁は RS）
const YAW = [-0.35, Math.PI / 2 + 0.35], PITCH = [0.07, 1.40], ROOM = { x: RS - 0.3, lo: 0.3, hi: 3.4 }; // 向きの範囲、見ている点の範囲

// pick(x, y): 画面のその場所にある物の、部屋の中の位置。onTap: 軽くたたいた時。onFree: 自分で動かし始めた時
// grab: 1本指で触った時に true を返すと、その指は視点ではなく家具を動かす（drag / drop が呼ばれる）
export function makeView({ camera, canvas, pick, onTap, onFree, grab, drag, drop }) {
  const make = () => ({ T: V(), yaw: 0.7, pitch: 0.4, r: 20 }), goal = make(), cur = make(); // 行き先と、今
  const v = { minDistance: 4.4, maxDistance: 40, target: cur.T, goal, cur };
  const place = () => { const c = Math.cos(cur.pitch); camera.position.set(Math.sin(cur.yaw) * c, Math.sin(cur.pitch), Math.cos(cur.yaw) * c).multiplyScalar(cur.r).add(cur.T); camera.lookAt(cur.T); camera.updateMatrixWorld(); };
  // 範囲におさめる。カメラが壁より手前にいられる向きだけを許す
  function limit(o) { o.r = clamp(o.r, v.minDistance, v.maxDistance); o.T.set(clamp(o.T.x, -ROOM.x, ROOM.x), clamp(o.T.y, ROOM.lo, ROOM.hi), clamp(o.T.z, -ROOM.x, ROOM.x)); o.pitch = clamp(o.pitch, ...PITCH); turnLimit(o); return o; }
  function turnLimit(o) { const h = o.r * Math.cos(o.pitch), lo = Math.max(YAW[0], Math.asin(clamp((-FRONT - o.T.x) / h, -1, 1))), hi = Math.min(YAW[1], Math.acos(clamp((-FRONT - o.T.z) / h, -1, 1))), y = Q + Math.atan2(Math.sin(o.yaw - Q), Math.cos(o.yaw - Q)); o.yaw = lo > hi ? (lo + hi) / 2 : clamp(y, lo, hi); }
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), d = V(), face = (q, o) => q.setFromEuler(e.set(-o.pitch, o.yaw, 0, 'YXZ'));
  // P を軸に回す。P は画面の同じ場所に残る
  function rotate(dy, dp, P) { face(q1, goal); goal.yaw += dy; goal.pitch = clamp(goal.pitch + dp, ...PITCH); turnLimit(goal); face(q2, goal); goal.T.copy(d.copy(goal.T).sub(P).applyQuaternion(q1.invert()).applyQuaternion(q2).add(P)); limit(goal); }
  // 指についてくるように動かす。上下は、横から見ている時は高さ、上から見ている時は奥行きに
  const perPx = P => 2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(2, d.copy(P).sub(camera.position).dot(camera.getWorldDirection(V()))) / innerHeight;
  function slide(px, py, P) { const s = perPx(P), a = py * s, sy = Math.sin(goal.yaw), cy = Math.cos(goal.yaw), t = clamp((goal.pitch - 0.12) / 0.4, 0, 1), y0 = goal.T.y, y1 = clamp(y0 + (1 - t) * a / Math.cos(goal.pitch), ROOM.lo, ROOM.hi), rest = (a - (y1 - y0) * Math.cos(goal.pitch)) / Math.max(0.42, Math.sin(goal.pitch)); goal.T.y = y1; const h = goal.r * Math.cos(goal.pitch); goal.T.x = Math.max(goal.T.x - px * s * cy - rest * sy, -FRONT - h * sy); goal.T.z = Math.max(goal.T.z + px * s * sy - rest * cy, -FRONT - h * cy); limit(goal); } // 目が壁に近づいたら、向きは変えずに止まる
  // P を画面の同じ場所に残したまま、近づく・離れる
  function zoom(k, P) { const r = clamp(goal.r * k, v.minDistance, v.maxDistance), f = r / goal.r; goal.r = r; goal.T.sub(P).multiplyScalar(f).add(P); limit(goal); }

  // ---- 指とマウス。mode: move=平行に動かす（1本指・左ドラッグ）, turn=回す・拡大（2本指・右ドラッグ）
  const pts = new Map(); let P = V(), start = null, mode = '', last = null, first = null, on = null, vel = [0, 0], velT = 0, glide = null;
  const mid = () => { const [a, b] = [...pts.values()]; return b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]), Math.atan2(b[1] - a[1], b[0] - a[0])] : [a[0], a[1], 0, 0]; }; // まん中、指の間、ひねり
  const begin = m => { mode = m; first = last = mid(); on = { drag: pts.size < 2, pinch: false, twist: false }; P.copy(pick(last[0], last[1]) || goal.T); vel = [0, 0]; velT = performance.now(); onFree(); };
  canvas.addEventListener('pointerdown', ev => { canvas.setPointerCapture?.(ev.pointerId); glide = null; pts.set(ev.pointerId, [ev.clientX, ev.clientY]); start = pts.size === 1 ? [ev.clientX, ev.clientY, performance.now()] : null; if (mode === 'item') drop?.(false); mode = ''; if (pts.size === 1 && !ev.button && grab?.(ev.clientX, ev.clientY)) { mode = 'item'; return; } if (pts.size === 2) begin('turn'); else if (pts.size === 1 && (ev.button > 0 || ev.shiftKey)) { start = null; begin('turn'); } });
  canvas.addEventListener('pointermove', ev => { const p = pts.get(ev.pointerId); if (!p) return; p[0] = ev.clientX; p[1] = ev.clientY; if (pts.size > 2) return; if (mode === 'item') { if (start && Math.hypot(p[0] - start[0], p[1] - start[1]) < 6) return; start = null; drag?.(p[0], p[1]); return; }
    if (!mode) { if (!start || Math.hypot(p[0] - start[0], p[1] - start[1]) < 7) return; start = null; begin('move'); return; }
    const m = mid(), dx = m[0] - last[0], dy = m[1] - last[1], now = performance.now(), dt = Math.max(4, now - velT), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    if (mode === 'move') { slide(dx, dy, P); for (const [i, q] of [dx, dy].entries()) vel[i] += (q / dt * 1000 - vel[i]) * Math.min(1, dt / 45); }
    else { const D = Math.hypot(m[0] - first[0], m[1] - first[1]), Z = Math.abs(m[2] - first[2]), T = Math.abs(wrap(m[3] - first[3])) * m[2] / 2; // ずらす・つまむ・ひねるのうち、はっきり動いたものだけを使う
      if (D > 14 && D > Z * 0.6 && D > T * 0.6) on.drag = true; if (Z > 12 && Z > D * 0.5) on.pinch = true; if (T > 16 && T > D * 0.8 && T > Z * 0.7) on.twist = true;
      if (on.drag) rotate(-dx * 0.0062, dy * 0.0050, P); if (on.twist && m[2]) rotate(wrap(m[3] - last[3]), 0, P); if (on.pinch && m[2] && last[2]) zoom(last[2] / Math.max(20, m[2]), P); }
    velT = now; last = m; });
  const end = ev => { if (!pts.delete(ev.pointerId)) return; if (mode === 'item') { drop?.(ev.type === 'pointerup' && !start); if (start && ev.type === 'pointerup') onTap(start[0], start[1]); start = null; mode = ''; return; } if (ev.type === 'pointerup' && start && performance.now() - start[2] < 400) onTap(start[0], start[1]); start = null; if (pts.size === 0 && mode === 'move' && performance.now() - velT < 60 && Math.hypot(...vel) > 60) glide = { v: [...vel], P: P.clone() }; mode = ''; if (pts.size === 1) { const [a] = pts.values(); start = [a[0], a[1], -1e9]; } }; // 指を離すと、少しだけすべって止まる。2本のうち1本を離した時は、残りの指がはっきり動くまで待つ
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, end);
  canvas.addEventListener('contextmenu', ev => ev.preventDefault());
  canvas.addEventListener('wheel', ev => { ev.preventDefault(); onFree(); zoom(Math.exp(clamp(ev.deltaY, -120, 120) * 0.0016), pick(ev.clientX, ev.clientY) || goal.T); }, { passive: false });

  Object.assign(v, {
    // その場で切りかえる
    set(yaw, pitch, r, T) { for (const o of [goal, cur]) { o.yaw = yaw; o.pitch = pitch; o.r = r; o.T.copy(T); } glide = null; place(); },
    // ふわを追いかける時に、見ている点ごとずらす
    shift(by) { goal.T.add(by); cur.T.add(by); },
    update(dt) { if (glide) { const g = glide.v; slide(g[0] * dt, g[1] * dt, glide.P); const k = Math.exp(-dt * 5.5); g[0] *= k; g[1] *= k; if (Math.hypot(...g) < 12) glide = null; } limit(goal); const k = 1 - Math.exp(-dt / 0.05); cur.T.lerp(goal.T, k); cur.yaw += (goal.yaw - cur.yaw) * k; cur.pitch += (goal.pitch - cur.pitch) * k; cur.r += (goal.r - cur.r) * k; place(); },
    limit,
  });
  return v;
}
