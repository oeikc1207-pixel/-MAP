import * as THREE from 'three';
import { rng } from '../data.js';
import { blob, smin, ell, cap } from './soft.js';
import { T, box, lathe, cyl, ball, ring, tube, puff, sheet, bunny, WOODS, CREAM, WHITE, BLUE, LEAF, PINK } from './shapes.js';
import { fuwaMug } from './things.js';
import { pcTower } from './pclo.js';
import { pcHi } from './pc.js';
import desk, { DS, PC } from './items/desk.js';
import bed from './items/bed.js';
// ---- ふわが手に持つ物（別の部品にして、あとで動かせるようにする）
const block = (s, y0, d) => { const t = x => y0 + (0.055) - 0.020 * Math.exp(-x / 0.035) - 0.026 * Math.pow(x / 0.47, 2.2), sh = new THREE.Shape(); sh.moveTo(0.004 * s, y0); for (let i = 0; i <= 14; i++) { const x = 0.004 + i / 14 * 0.462; sh.lineTo(x * s, t(x)); } sh.lineTo(0.466 * s, y0); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -d / 2); }; // ページの束
const half = (b, s) => { b.add(box(0.495, 0.016, 0.72, 0.006, 2), 3, T.CLOTH, { at: [s * 0.256, -0.066, 0] }).add(box(0.040, 0.020, 0.72, 0.008, 2), 3, T.CLOTH, { at: [0, -0.068, 0], tint: 0.95 }).add(box(0.006, 0.004, 0.71, 0.001), 3, T.CLOTH, { at: [s * 0.036, -0.0752, 0], tint: 0.72 }).add(block(s, -0.057, 0.67), 1, T.PAINT, { tint: 1.03 }); for (let i = 0; i < 9; i++) b.add(box(0.004, 0.0008, 0.665, 0.0002), 0, T.PAINT, { at: [s * 0.4665, -0.053 + i * 0.003, 0], tint: 1.6 }); for (let i = 0; i < 11; i++) { const w = (i === 10 ? 0.16 : 0.31) - ((i * 7) % 4) * 0.012; b.add(sheet((u, v) => { const x = 0.075 + u * w; return [s * x, -0.057 + 0.055 - 0.020 * Math.exp(-x / 0.035) - 0.026 * Math.pow(x / 0.47, 2.2) + 0.0009, -0.245 + i * 0.047 + (v - 0.5) * 0.010]; }, 6, 1), 0, T.PAINT, { tint: 0.72 }); } };
const pcAt = fn => B => B.group({ scale: DS }, () => B.group({ at: [PC.x, 0.84, PC.z], rot: [0, -3, 0] }, () => fn(B)));
export const PROPS = {
  pillow: { get colors() { return bed.colors; }, make(b) { b.add(puff(1.42, 0.42, 0.78, 3.4, 40), 1, T.CLOTH, { tint: 1.02 }); } },
  face: { get colors() { return bed.colors; }, make(b) { b.add(blob((x, y, z) => { const a = Math.abs(x); return smin(ell(x, y, z, 0, 0, 0, 0.56, 0.4, 0.24), cap(a, y, z * 1.45, 0.22, 0.32, 0, 0.29, 0.56, 0, 0.135), 0.05); }, [-0.64, -0.46, -0.3], [0.64, 0.8, 0.3], 0.05), 2, T.CLOTH, { tint: 1.0 }); for (const s of [-1, 1]) b.add(ball(1, 14), 0, T.GLAZE, { at: [s * 0.18, 0.03, 0.222], scale: [0.032, 0.036, 0.014], tint: 0.1 }).add(ball(1, 16), 3, T.CLOTH, { at: [s * 0.3, -0.07, 0.19], scale: [0.068, 0.052, 0.012], rot: [0, s * 26, 0], tint: 1.03 }).add(ball(1, 16), 3, T.CLOTH, { at: [s * 0.265, 0.5, 0.09], scale: [0.062, 0.125, 0.012], rot: [0, 0, s * -16], tint: 1.05 }); b.add(tube([[-0.055, -0.035, 0.238], [-0.028, -0.062, 0.238], [0, -0.035, 0.241], [0.028, -0.062, 0.238], [0.055, -0.035, 0.238]], 0.009, 20, 6), 0, T.PAINT, { tint: 0.13 }).add(ball(1, 10), 0, T.GLAZE, { at: [0, -0.012, 0.243], scale: [0.02, 0.013, 0.008], tint: 0.12 });  } },
  pcLo: { get colors() { return desk.colors; }, make: pcAt(b => pcTower(b)) }, pcHi: { get colors() { return desk.colors; }, make: pcAt(b => pcHi(b)) }, // PCは、遠くで見る用と近くで見る用 // 置き場所は room.js の LAYOUT で決める
  bunny: { colors: [['#c08a5a', WHITE, WHITE, WHITE, WHITE, PINK]], make(b) { bunny(b, { ribbon: 5, paw: true }); } },
  mug: { colors: [[WOODS.oak, WHITE, CREAM, BLUE, LEAF, PINK, '#fae2c6', '#6a3a24']], make(b) { b.group({ scale: DS }, () => fuwaMug(b, rng(8))); } },
  can: { colors: [['#c08a5a', '#cfdcd2', WHITE]], make(b) { // 丸い胴、上から後ろへ回る大きな取っ手、上へのびる注ぎ口
    b.add(lathe([[0, 0], [0.135, 0], [0.158, 0.018], [0.160, 0.05], [0.150, 0.20], [0.138, 0.228], [0.120, 0.236], [0.112, 0.224], [0.126, 0.205], [0.134, 0.04], [0, 0.03]], 36), 1, T.GLAZE).add(ring(0.156, 0.008, 36), 1, T.GLAZE, { at: [0, 0.050, 0], rot: [90, 0, 0], tint: 0.94 }).add(cyl(0.122, 0.122, 0.006, 28, 0.002), 1, T.GLAZE, { at: [0, 0.196, 0], tint: 0.80 });
    b.add(tube([[0.060, 0.226, 0], [0.030, 0.318, 0], [-0.070, 0.384, 0], [-0.190, 0.392, 0], [-0.280, 0.330, 0], [-0.292, 0.215, 0], [-0.225, 0.110, 0], [-0.140, 0.070, 0]], 0.0205, 46, 12), 1, T.GLAZE).add(tube([[0.130, 0.055, 0], [0.215, 0.085, 0], [0.290, 0.185, 0], [0.350, 0.300, 0], [0.405, 0.385, 0]], 0.026, 34, 12), 1, T.GLAZE).add(tube([[0.128, 0.190, 0], [0.215, 0.205, 0], [0.292, 0.200, 0]], 0.010, 10, 8), 1, T.GLAZE);
    b.group({ at: [0.420, 0.405, 0], rot: [0, 0, -40] }, () => { b.add(cyl(0.028, 0.066, 0.050, 24, 0.006), 1, T.GLAZE).add(cyl(0.060, 0.060, 0.004, 24, 0.001), 1, T.GLAZE, { at: [0, 0.026, 0], tint: 0.86 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.045 * Math.sqrt((i + 0.4) / 9); b.add(cyl(0.0055, 0.0055, 0.003, 8, 0.0008), 0, T.PAINT, { at: [Math.cos(a) * q, 0.0285, Math.sin(a) * q], tint: 0.35 }); } }); } },
  // 本: 背を中心に開く。表紙つきの半分が2つと、めくれる1枚。ページの面が +y
  bookR: { colors: [['#8d7a62', '#fffaf0', CREAM, '#ebdfc6']], make(b) { half(b, 1); } }, bookL: { colors: [['#8d7a62', '#fffaf0', CREAM, '#ebdfc6']], make(b) { half(b, -1); } },
  bookP: { colors: [['#8d7a62', '#fffaf0', CREAM, '#ebdfc6']], make(b) { b.add(sheet((u, v) => [0.006 + u * 0.455, 0.030 * Math.sin(u * 3), (v - 0.5) * 0.66], 12, 2), 1, T.PAINT, { tint: 1.03 }); } },
};
