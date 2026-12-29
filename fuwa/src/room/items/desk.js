import * as THREE from 'three';
import { rng } from '../../data.js';
import { blob, smax, rbox } from '../soft.js';
import { T, box, lathe, cyl, ball, ring, tube, slab, sheet, vine, pothos, bunny, chip, WOODS, CREAM, WHITE, LEAF, PINK, GREY } from '../shapes.js';
import { stack, coaster, penCup, cat, notebook } from '../things.js';
const D = Math.PI / 180;

export const DS = 1.06; // 机の大きさ
export const KEYS = { x: -0.3, z: 0.55 }; // キーボードの場所
export const PC = { x: 1.37, z: -0.27 }; // 机の上での、PCの場所
export const PC_LIGHT = [0.86 * DS, 1.5 * DS, 0.62 * DS]; // PCの光が出る場所（机の座標）
export const MONITOR = { at: [-0.2, 1.02, -0.36], w: 1.86, h: 1.08, rot: 3, get rect() { return [-0.2 * DS, (0.84 + 0.79) * DS, 1.86 * DS, 1.08 * DS]; } }; // 画面の絵を描く範囲（机の座標）

export default { id: 'desk', name: '机', order: 1, tap: 'pc', size: [3.82, 1.82], occ: [[0, 0.79, 0, 1.78, 0.05, 0.84], [-1.62, 0.38, 0, 0.07, 0.38, 0.72], [1.62, 0.38, 0, 0.07, 0.38, 0.72], [-0.2, 1.6, -0.38, 0.92, 0.5, 0.06], [1.37, 1.45, -0.27, 0.37, 0.58, 0.54]].map(o => o.map(v => v * DS)),
  colors: [[WOODS.oak, WHITE, CREAM, '#bfd6ff', LEAF, PINK, '#e2eeff', GREY, '#e9eff8', '#1f232b'], [WOODS.white, WHITE, CREAM, '#bfd6ff', LEAF, PINK, '#e2eeff', GREY, '#e9eff8', '#1f232b'], [WOODS.walnut, WHITE, CREAM, '#bfd6ff', LEAF, PINK, '#e2eeff', GREY, '#e9eff8', '#1f232b']],
  make(B) { B.group({ scale: DS }, b => { const r = rng(4), top = 0.84;
    b.add(slab(3.6, 1.72, 0.1, 0.16, 0.06), 0, T.WOOD, { at: [0, top - 0.05, 0], axis: 0 }); for (const s of [-1, 1]) b.add(box(0.13, 0.76, 1.44, 0.03), 0, T.WOOD, { at: [s * 1.62, 0.38, 0], axis: 1 });
    b.group({ at: [0, top, 0] }, () => {
      // モニター
      b.group({ at: [MONITOR.at[0], 0, MONITOR.at[2]], rot: [0, MONITOR.rot, 0] }, () => b.add(box(MONITOR.w + 0.1, MONITOR.h + 0.1, 0.09, 0.035, 4), 1, T.PAINT, { at: [0, 0.79, 0] }).add(new THREE.PlaneGeometry(MONITOR.w, MONITOR.h), 1, T.SCREEN, { at: [0, 0.79, 0.0465] }).add(box(0.62, 0.03, 0.42, 0.012), 1, T.PAINT, { at: [0, 0.015, 0] }).add(box(0.2, 0.62, 0.05, 0.02), 1, T.PAINT, { at: [0, 0.33, -0.10], rot: [4, 0, 0] }).add(box(0.62, 0.42, 0.07, 0.03), 1, T.PAINT, { at: [0, 0.74, -0.065], tint: 0.97 }));
      // 花柄のマット、キーボード、マウス
      b.add(slab(1.72, 0.78, 0.022, 0.06, 0.055), 2, T.CLOTH, { at: [-0.23, 0.011, 0.45] }); for (let i = 0; i < 30; i++) { const x = -1.02 + r() * 1.58, z = 0.11 + r() * 0.68; if (Math.abs(x + 0.3) < 0.62 && Math.abs(z - 0.55) < 0.2) continue; const s = 0.013 + r() * 0.011; for (let k = 0; k < 5; k++) b.add(new THREE.CircleGeometry(1, 8), i % 3 ? 2 : 5, T.PAINT, { at: [x + Math.cos(k * 72 * D) * s, 0.0234, z + Math.sin(k * 72 * D) * s], rot: [-90, 0, 0], scale: [s * 0.62, s * 0.62, 1], tint: i % 3 ? 0.84 : 1.06 }); }
      b.group({ at: [KEYS.x, 0.024, KEYS.z], rot: [2.5, 0, 0] }, () => { b.add(box(1.16, 0.045, 0.4, 0.02), 1, T.PAINT, { at: [0, 0.028, 0] }); for (let j = 0; j < 5; j++) for (let i = 0; i < 15; i++) { const wide = j === 4 && i > 3 && i < 9; if (wide && i !== 6) continue; b.add(chip(wide ? 0.36 : 0.068, 0.034, 0.068), (i === 0 || i === 14 || j === 4) && !wide ? 2 : 1, T.PAINT, { at: [-0.525 + i * 0.075, 0.062, -0.15 + j * 0.075], tint: 1.03 }); } });
      b.group({ at: [0.50, 0.022, 0.52], rot: [0, -8, 0] }, () => { const top = z => 0.052 * Math.sqrt(Math.max(0, 1 - ((z + 0.012) / 0.128) ** 2)); b.add(ball(1, 28), 1, T.PAINT, { at: [0, 0.010, 0], scale: [0.078, 0.046, 0.122], tint: 1.03 }).add(ball(1, 24), 7, T.PAINT, { at: [0, 0.006, 0], scale: [0.0755, 0.012, 0.119], tint: 0.9 }); void top; const Y = (x, z) => 0.0105 + 0.046 * Math.sqrt(Math.max(0, 1 - (x / 0.078) ** 2 - (z / 0.122) ** 2)); b.add(tube(Array.from({ length: 9 }, (_, i) => { const z = -0.112 + i * 0.0125; return [0, Y(0, z), z]; }), 0.0022, 16, 4), 7, T.PAINT, { tint: 0.72 }).add(tube(Array.from({ length: 11 }, (_, i) => { const x = -0.070 + i * 0.014; return [x, Y(x, -0.010), -0.010 + x * x * 3]; }), 0.0020, 20, 4), 7, T.PAINT, { tint: 0.80 }).add(cyl(0.013, 0.013, 0.011, 14, 0.003), 7, T.PAINT, { at: [0, 0.050, -0.062], rot: [0, 0, 90], tint: 0.9 }); }); // マウス: ボタンの切れ目と、ホイール
      // ふわの顔のマグ（取っ手は右）。ココアとマシュマロ、キャンディの杖、編みコースター
      b.group({ at: [-1.38, 0, 0.54] }, () => coaster(b, 1));
      // 左: 編み物の敷物とペン立て、きのこランプ、猫
      b.add(sheet((u, v) => { const a = u * 6.283, R = (0.05 + v * 0.23) * (1 + 0.09 * v * Math.sin(a * 9)); return [-1.5 + Math.cos(a) * R, 0.014 + 0.016 * v * Math.sin(a * 9 + 1), -0.42 + Math.sin(a) * R]; }, 60, 4), 1, T.KNIT, { axis: 1 }); b.group({ at: [-1.52, 0.018, -0.46] }, () => penCup(b, 2, [7, 5, 0]));
      b.group({ at: [-1.32, 0, -0.34] }, () => b.add(lathe([[0, 0], [0.080, 0], [0.086, 0.012], [0.078, 0.030], [0.062, 0.050], [0.052, 0.10], [0.044, 0.185], [0, 0.19]], 28), 2, T.GLAZE, { tint: 0.97 }).add(lathe([[0, 0.188], [0.09, 0.180], [0.142, 0.172], [0.161, 0.186], [0.163, 0.206], [0.150, 0.262], [0.112, 0.322], [0.058, 0.352], [0, 0.360]], 36), 6, T.GLOW, { tint: 0.94 }).add(ring(0.160, 0.0052, 40), 2, T.GLAZE, { at: [0, 0.192, 0], rot: [90, 0, 0], tint: 1.0 }));
      b.group({ at: [-1.31, 0, 0.0], rot: [0, -34, 0], scale: 1.04 }, () => cat(b, 1, 0, 5));
      // モニターの横のガラス瓶。中は白い飴
      for (const [x, z, q] of [[-0.96, -0.16, 0.95], [-0.68, -0.1, 0.78]]) b.group({ at: [x, 0, z], scale: q }, () => { for (let i = 0; i < 24; i++) { const a = i * 137.5 * D, d = Math.sqrt((i % 8 + 0.5) / 8) * 0.092; b.add(ball(0.031, 7), 1, T.GLAZE, { at: [Math.cos(a) * d, 0.038 + Math.floor(i / 8) * 0.05, Math.sin(a) * d], tint: 1.06 }); } b.add(lathe([[0, 0.004], [0.11, 0.004], [0.135, 0.03], [0.14, 0.17], [0.1, 0.22], [0.095, 0.25]], 28), 6, T.GLASS, { axis: 1 }).add(cyl(0.1, 0.1, 0.045, 24, 0.012), 0, T.WOOD, { at: [0, 0.268, 0] }); });
      // 本2冊の上のうさぎ、ペン立て、スピーカー、ノート
      b.group({ at: [0.6, 0, -0.2], rot: [0, 12, 0] }, () => { const top = stack(b, rng(6), 2, 0.46, 0.33, [7, 2], 0, { hs: [0.076, 0.070], twist: 10 }); b.group({ at: [0.03, top, 0.02], rot: [0, -44, 0], scale: 0.3 }, () => bunny(b, { ribbon: 5 })); });
      b.group({ at: [0.81, 0, 0.13], rot: [0, 50, 0] }, () => penCup(b, 2, [3, 7, 0]));
      b.group({ at: [1.23, 0, 0.47], rot: [0, -30, 0] }, () => { b.add(blob((x, y, z) => smax(rbox(x, y, z, 0, 0.16, 0, 0.13, 0.17, 0.115, 0.075), 0.004 - y, 0.02), [-0.17, -0.03, -0.16], [0.17, 0.37, 0.16], 0.02), 1, T.PAINT).add(ball(1, 28), 7, T.CLOTH, { at: [-0.005, 0.175, 0.106], scale: [0.066, 0.092, 0.013], tint: 0.8 }).add(ball(1, 14), 0, T.GLAZE, { at: [-0.005, 0.175, 0.118], scale: [0.018, 0.01, 0.005], tint: 0.15 }); });
      b.group({ at: [0.87, 0, 0.60], rot: [0, 9, 0] }, () => notebook(b, rng(9)));
      // 奥の端の、つるの鉢
      b.group({ at: [1.6, 0, 0.56] }, () => { pothos(b, r, { pot: 1, R: 0.18, leaf: 4, n: 54, s: 0.135 }); vine(b, [[0.1, 0.24, 0.05], [0.24, 0.2, 0.12], [0.29, 0.02, 0.2], [0.27, -0.24, 0.24], [0.31, -0.5, 0.22], [0.28, -0.72, 0.25]], 12, 0.15, 4, r); vine(b, [[0.0, 0.24, 0.12], [0.08, 0.2, 0.3], [0.14, 0.0, 0.38], [0.12, -0.24, 0.4], [0.16, -0.42, 0.39]], 8, 0.14, 4, r); });
    }); }); },
  halos: [[-1.32, 1.1, -0.34, 0.5, 1.0, 0.78, 0.48, 1.45], ...[0.315, 0.60, 0.885].map(y => [PC.x + 0.12, 0.84 + y, PC.z + 0.355, 0.27, 0.52, 0.78, 1.0, 2.34]), [PC.x - 0.10, 0.84 + 0.885, PC.z - 0.46, 0.25, 0.52, 0.78, 1.0, 2.30], [PC.x - 0.12, 0.84 + 0.24, PC.z, 0.50, 0.42, 0.70, 1.0, 2.14], [PC.x - 0.15, 1.42, PC.z + 0.12, 1.15, 0.42, 0.68, 1.0, 2.15]].map(h => h.map((v, i) => i < 4 ? v * DS : v)) };
