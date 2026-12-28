// 家具のカタログ。形は角丸の箱・回転体・ふっくらした塊の組み合わせ。
// 1つの家具 = 1つのメッシュ。色は「色番号」で持ち、色替えはパレットを差し替えるだけ。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from '../data.js';

export const T = { PAINT: 0, WOOD: 1, CLOTH: 2, LEAF: 3, GLAZE: 4, GLOW: 5, FLOOR: 6, WALL: 7, FIRE: 8 };
const D = Math.PI / 180;

class Builder {
  constructor() { this.p = []; this.n = []; this.m = []; this.i = []; }
  // slot: 色番号, type: 素材, axis: 木目の向き(0x 1y 2z), tint: 明るさ
  add(geo, slot, type, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], axis = 0, tint = 1 } = {}) {
    const M = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot.map(v => v * D))), new THREE.Vector3(...scale)), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), b = this.p.length / 3, P = geo.attributes.position, Q = geo.attributes.normal;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); this.n.push(v.x, v.y, v.z); this.m.push(slot, type, axis, tint); }
    if (geo.index) for (const k of geo.index.array) this.i.push(k + b); else for (let k = 0; k < P.count; k++) this.i.push(k + b);
    return this;
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 4)); g.setIndex(this.i); g.computeBoundingBox(); return g; }
}
export const box = (w, h, d, r = 0.04, s = 3) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const lathe = (pts, seg = 40, smooth = true) => new THREE.LatheGeometry(smooth ? new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(pts.length * 5) : pts.map(p => new THREE.Vector2(...p)), seg);
const cyl = (r0, r1, h, seg = 32, b = 0.02) => { b = Math.min(b, h / 2.01, r0 * 0.9, r1 * 0.9); return lathe([[0, -h / 2], [r0 - b, -h / 2], [r0 - b * 0.3, -h / 2 + b * 0.3], [r0, -h / 2 + b], [r1, h / 2 - b], [r1 - b * 0.3, h / 2 - b * 0.3], [r1 - b, h / 2], [0, h / 2]], seg, false); };
const ball = (r = 1, s = 28) => new THREE.SphereGeometry(r, s, Math.round(s * 0.65));
// ふっくらしたクッション。e: 角の四角さ
function puff(w, h, d, e = 3.2, seg = 36) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6)), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const pole = Math.hypot(x, z) < 1e-5, l = pole ? 1 : Math.hypot(x, z); if (pole) { P.setXYZ(i, 0, y * h / 2, 0); continue; } const r = Math.pow(Math.min(1, l), 0.62), cx = x / l, cz = z / l, k = 1 / Math.pow(Math.pow(Math.abs(cx), e) + Math.pow(Math.abs(cz), e), 1 / e); P.setXYZ(i, cx * r * k * w / 2, y * h / 2 * (1 - 0.12 * Math.pow(r, 4)), cz * r * k * d / 2); }
  g.computeVertexNormals(); // 継ぎ目の法線をそろえる
  const N = g.attributes.normal, row = seg + 1; for (let j = 0; j * row < P.count; j++) { const a = j * row, b = a + seg; const n = new THREE.Vector3().fromBufferAttribute(N, a).add(new THREE.Vector3().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); }
  return g;
}
function leaf(len, wid, bend) { const g = new THREE.PlaneGeometry(1, 1, 4, 10), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, t = P.getY(i) + 0.5, w = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.max(0, t), 0.8))), 0.8) * wid; P.setXYZ(i, u * w, t * len * Math.cos(bend * t), Math.sin(bend * t) * len * t + Math.abs(u) * w * 0.35); } g.computeVertexNormals(); return g; }

const OAK = '#cda77c', PALE = '#e2c9a6', WALNUT = '#94694a', CREAM = '#f3ead9', WHITE = '#f6f2ea';
const pal = (...c) => c;

// size: 当たり判定の箱 [幅, 奥行], occ: まわりを暗くする箱 [x,y,z, 半幅,半高,半奥]
export const CATALOG = {
  bed: { name: 'ベッド', size: [2.12, 3.0], occ: [[0, 0.38, 0, 1.05, 0.38, 1.46], [0, 0.65, -1.42, 1.05, 0.65, 0.1]], use: { kind: 'sleep', at: [0, 0.74, 0.98], from: [1.5, 0.7], top: 0.74 },
    colors: [pal('#e8b9a6', '#f4dccf', OAK, WHITE), pal('#a9bfae', '#dce6db', PALE, WHITE), pal('#9db3cf', '#dbe5f0', WALNUT, WHITE), pal('#e6cf9a', '#f5ead0', OAK, WHITE)],
    make(b) { b.add(box(2.1, 0.26, 2.92, 0.06), 2, T.WOOD, { at: [0, 0.3, 0], axis: 2 }).add(box(2.12, 1.16, 0.15, 0.07, 4), 2, T.WOOD, { at: [0, 0.72, -1.44], axis: 0 }).add(box(2.12, 0.5, 0.12, 0.055, 4), 2, T.WOOD, { at: [0, 0.38, 1.46], axis: 0 });
      for (const x of [-0.92, 0.92]) for (const z of [-1.3, 1.3]) b.add(cyl(0.055, 0.07, 0.2, 16), 2, T.WOOD, { at: [x, 0.1, z], axis: 1 });
      b.add(box(1.98, 0.34, 2.74, 0.14, 5), 3, T.CLOTH, { at: [0, 0.55, 0.0] }).add(puff(1.25, 0.36, 0.66, 3.4), 3, T.CLOTH, { at: [0, 0.83, -1.0], rot: [-8, 0, 0], tint: 1.03 })
        .add(box(2.07, 0.3, 1.72, 0.12, 5), 0, T.CLOTH, { at: [0, 0.61, 0.52] }).add(box(2.09, 0.33, 0.4, 0.13, 5), 1, T.CLOTH, { at: [0, 0.615, -0.4] }); } },
  sofa: { name: 'ソファ', size: [2.5, 1.12], occ: [[0, 0.3, 0.05, 1.22, 0.28, 0.5], [0, 0.6, -0.4, 1.22, 0.5, 0.16]], use: { kind: 'sit', at: [0, 0.6, 0.14], from: [0, 1.15] },
    colors: [pal('#d9c3a6', '#efe2cd', OAK, '#e3a58f'), pal('#9fb3a2', '#c6d3c5', WALNUT, '#f0d9a8'), pal('#c98f7d', '#e6b9a9', OAK, CREAM), pal('#8d9fbc', '#b7c4d8', PALE, '#f1cf9a')],
    make(b) { b.add(box(2.4, 0.34, 1.0, 0.1, 4), 0, T.CLOTH, { at: [0, 0.31, 0.02] }).add(box(2.4, 0.86, 0.32, 0.15, 6), 0, T.CLOTH, { at: [0, 0.62, -0.38], rot: [-6, 0, 0] });
      for (const s of [-1, 1]) { b.add(box(0.32, 0.6, 1.04, 0.15, 6), 0, T.CLOTH, { at: [s * 1.09, 0.44, 0.03] }).add(puff(0.92, 0.3, 0.86, 5), 1, T.CLOTH, { at: [s * 0.465, 0.52, 0.1] }); for (const z of [-0.38, 0.42]) b.add(cyl(0.035, 0.05, 0.16, 14), 2, T.WOOD, { at: [s * 1.05, 0.08, z], axis: 1 }); }
      b.add(puff(0.52, 0.2, 0.52, 4), 3, T.CLOTH, { at: [-0.76, 0.82, -0.13], rot: [68, 14, 6] }); } },
  cushion: { name: 'クッション', size: [1.1, 1.1], occ: [[0, 0.1, 0, 0.5, 0.1, 0.5]], use: { kind: 'sit', at: [0, 0.24, 0], from: [0, 1.0] },
    colors: [pal('#e4b3a2', '#f7e8dc'), pal('#b7c9b2', '#eef1e2'), pal('#f0d59b', '#fbf1da'), pal('#a9b9d6', '#e9eef6')],
    make(b) { b.add(puff(1.14, 0.3, 1.14, 2.1, 44), 0, T.CLOTH, { at: [0, 0.15, 0] }).add(ball(0.05, 16), 1, T.CLOTH, { at: [0, 0.285, 0], scale: [1, 0.5, 1] }); } },
  rug: { name: 'ラグ', size: [3.1, 3.1], flat: true, occ: [],
    colors: [pal('#f2e6d3', '#dcb7a0'), pal('#e9efe2', '#a9bfa4'), pal('#f4e3bd', '#d9a86c'), pal('#e3e9f2', '#94a9c9')],
    make(b) { b.add(cyl(1.52, 1.52, 0.035, 72, 0.015), 0, T.CLOTH, { at: [0, 0.018, 0] }).add(new THREE.RingGeometry(1.16, 1.32, 72, 1), 1, T.CLOTH, { at: [0, 0.037, 0], rot: [-90, 0, 0] }).add(new THREE.RingGeometry(0.34, 0.42, 48, 1), 1, T.CLOTH, { at: [0, 0.037, 0], rot: [-90, 0, 0] }); } },
  table: { name: 'テーブル', size: [1.4, 1.4], occ: [[0, 0.56, 0, 0.6, 0.05, 0.6]], use: { kind: 'look', at: [0, 0, 0], from: [0, 1.25] },
    colors: [pal(OAK, '#e59f86', WHITE, '#7c5239'), pal(PALE, '#9db8a1', WHITE, '#7c5239'), pal(WALNUT, '#f0cf8f', WHITE, '#7c5239'), pal(WHITE, '#9fb4d4', WHITE, '#7c5239')],
    make(b) { b.add(cyl(0.7, 0.72, 0.08, 56, 0.03), 0, T.WOOD, { at: [0, 0.58, 0], axis: 0 }); for (let i = 0; i < 3; i++) { const a = i * 120 + 30; b.add(cyl(0.035, 0.05, 0.58, 16), 0, T.WOOD, { at: [Math.cos(a * D) * 0.44, 0.28, Math.sin(a * D) * 0.44], rot: [Math.sin(a * D) * -9, 0, Math.cos(a * D) * 9], axis: 1 }); }
      b.add(lathe([[0, 0], [0.085, 0], [0.105, 0.03], [0.11, 0.16], [0.1, 0.165], [0.09, 0.05], [0, 0.04]], 32), 1, T.GLAZE, { at: [0.2, 0.62, 0.1] }).add(new THREE.TorusGeometry(0.05, 0.014, 10, 20), 1, T.GLAZE, { at: [0.33, 0.71, 0.1] }).add(cyl(0.088, 0.088, 0.01, 24, 0.002), 3, T.GLAZE, { at: [0.2, 0.75, 0.1] })
        .add(lathe([[0, 0], [0.12, 0], [0.21, 0.035], [0.205, 0.042], [0.12, 0.014], [0, 0.012]], 36), 2, T.GLAZE, { at: [-0.2, 0.62, -0.06] }); for (const [x, z, h] of [[-0.25, -0.08, 0], [-0.13, -0.06, 0], [-0.19, 0.0, 0.03]]) b.add(cyl(0.055, 0.055, 0.03, 20, 0.012), 3, T.CLOTH, { at: [x, 0.65 + h, z], tint: 2.3 }); } },
  lamp: { name: 'ランプ', size: [0.62, 0.62], occ: [[0, 0.05, 0, 0.2, 0.05, 0.2], [0, 2.05, 0, 0.22, 0.2, 0.22]], light: { at: [0, 1.95, 0], color: [1.0, 0.62, 0.33], power: 1 },
    colors: [pal('#fbe8c6', OAK), pal('#f6d9cb', WALNUT), pal('#e4ecd6', PALE), pal('#dfe7f4', '#6d6a72')],
    make(b) { b.add(cyl(0.24, 0.22, 0.06, 40), 1, T.WOOD, { at: [0, 0.03, 0] }).add(cyl(0.022, 0.022, 1.8, 14, 0.004), 1, T.WOOD, { at: [0, 0.94, 0], axis: 1 }).add(lathe([[0.34, 0], [0.335, 0.012], [0.22, 0.46], [0.212, 0.47], [0.205, 0.46], [0.322, 0.012], [0.34, 0]], 44, false), 0, T.GLOW, { at: [0, 1.76, 0] }).add(ball(0.08, 16), 0, T.GLOW, { at: [0, 1.93, 0], tint: 1.5 }); } },
  plant: { name: 'かんよう植物', size: [0.95, 0.95], occ: [[0, 0.25, 0, 0.26, 0.25, 0.26], [0, 1.1, 0, 0.4, 0.4, 0.4]], use: { kind: 'look', at: [0, 0, 0], from: [0, 1.15] },
    colors: [pal('#7fa06f', '#f0e6d6', '#6b4a36', '#8a6a4c'), pal('#6f9a86', '#e3b19c', '#6b4a36', '#8a6a4c'), pal('#9bb06c', '#a9b9cf', '#6b4a36', '#8a6a4c'), pal('#87a98c', '#d8b98d', '#6b4a36', '#8a6a4c')],
    make(b) { b.add(lathe([[0, 0], [0.2, 0], [0.24, 0.04], [0.3, 0.44], [0.29, 0.47], [0.265, 0.44], [0.25, 0.36], [0, 0.36]], 40), 1, T.GLAZE).add(cyl(0.255, 0.255, 0.03, 28, 0.004), 2, T.CLOTH, { at: [0, 0.38, 0] }); const r = rng(5); for (let i = 0; i < 21; i++) { const a = i * 137.5, h = 0.5 + 0.045 * i, l = 0.5 + r() * 0.16 - i * 0.008, tilt = 58 - i * 2.2 + r() * 10; b.add(leaf(l, 0.15 + r() * 0.03, 0.6), 0, T.LEAF, { at: [Math.sin(a * D) * 0.05, h, Math.cos(a * D) * 0.05], rot: [tilt, 0, 0], tint: 0.85 + r() * 0.3 }); const n = b.p.length / 3, c = 55, ca = Math.cos(a * D), sa = Math.sin(a * D); for (let k = n - c; k < n; k++) for (const A of [b.p, b.n]) { const x = A[k * 3], z = A[k * 3 + 2]; A[k * 3] = x * ca + z * sa; A[k * 3 + 2] = -x * sa + z * ca; } }
      b.add(cyl(0.025, 0.035, 0.95, 12), 3, T.WOOD, { at: [0, 0.8, 0], axis: 1 }); } },
  shelf: { name: '本だな', size: [1.62, 0.52], occ: [[0, 1.0, 0, 0.8, 1.0, 0.22]], use: { kind: 'look', at: [0, 0, 0], from: [0, 0.98] },
    colors: [pal(OAK, '#d98f78', '#e9c27e', '#8fae95', '#8ba1c4', CREAM), pal(WHITE, '#e0a593', '#eed39a', '#a5bfa7', '#a3b5d1', CREAM), pal(WALNUT, '#c97f6b', '#dcb26a', '#7f9f87', '#7d93b8', CREAM), pal(PALE, '#b98aa0', '#e7c9a0', '#9db7a9', '#9aa6cc', CREAM)],
    make(b) { b.add(box(1.56, 2.0, 0.05, 0.02), 0, T.WOOD, { at: [0, 1.04, -0.2], axis: 1, tint: 0.92 }); for (const s of [-1, 1]) b.add(box(0.07, 2.06, 0.46, 0.025), 0, T.WOOD, { at: [s * 0.77, 1.03, 0], axis: 1 }); for (const y of [0.09, 0.72, 1.35, 2.03]) b.add(box(1.56, 0.07, 0.46, 0.025), 0, T.WOOD, { at: [0, y, 0], axis: 0 });
      const r = rng(21); for (const y of [0.125, 0.755, 1.385]) { let x = -0.7; while (x < 0.62) { const w = 0.055 + r() * 0.07, h = 0.34 + r() * 0.17; if (r() < 0.13) { x += 0.14; continue; } b.add(box(w, h, 0.3 + r() * 0.05, 0.012, 2), 1 + Math.floor(r() * 5), T.PAINT, { at: [x + w / 2, y + h / 2, 0.02], rot: [0, 0, r() < 0.12 ? -7 : 0], tint: 0.88 + r() * 0.22 }); x += w + 0.006; } }
      b.add(ball(0.12, 24), 5, T.GLAZE, { at: [0.42, 2.18, 0] }).add(box(0.34, 0.24, 0.26, 0.05), 2, T.PAINT, { at: [-0.4, 2.185, 0] }); } },
  stove: { name: 'まきストーブ', size: [1.15, 0.95], occ: [[0, 0.55, 0, 0.46, 0.45, 0.36]], use: { kind: 'warm', at: [0, 0, 0], from: [0, 1.3] }, light: { at: [0, 0.6, 0.6], color: [1.0, 0.42, 0.15], power: 0.9, flicker: true },
    colors: [pal('#5b534f', '#ffb066', '#77706b', '#caa27a'), pal('#7d8b83', '#ffb066', '#96a39b', '#caa27a'), pal('#a5665a', '#ffb066', '#bb8175', '#caa27a'), pal('#e8e0d2', '#ffb066', '#c9bfae', '#caa27a')],
    make(b) { b.add(box(0.94, 0.78, 0.72, 0.09, 4), 0, T.PAINT, { at: [0, 0.6, 0] }).add(box(1.02, 0.07, 0.8, 0.03), 2, T.PAINT, { at: [0, 1.02, 0] }).add(box(0.62, 0.44, 0.05, 0.05, 4), 2, T.PAINT, { at: [0, 0.64, 0.36] }).add(box(0.5, 0.32, 0.03, 0.04, 4), 1, T.FIRE, { at: [0, 0.64, 0.385] }).add(cyl(0.02, 0.02, 0.12, 12), 3, T.WOOD, { at: [0.37, 0.64, 0.42], rot: [90, 0, 0] });
      for (const x of [-0.36, 0.36]) for (const z of [-0.24, 0.24]) b.add(cyl(0.035, 0.05, 0.24, 14), 0, T.PAINT, { at: [x, 0.12, z] }); b.add(cyl(0.11, 0.11, 2.75, 28, 0.01), 0, T.PAINT, { at: [0, 2.4, -0.12] }).add(cyl(0.2, 0.06, 0.12, 28, 0.02), 2, T.PAINT, { at: [0, 3.86, -0.12] }).add(cyl(0.035, 0.035, 0.12, 10, 0.005), 0, T.PAINT, { at: [0, 3.78, -0.12] }).add(cyl(0.135, 0.135, 0.05, 28, 0.01), 2, T.PAINT, { at: [0, 1.4, -0.12] }).add(box(1.3, 0.03, 1.1, 0.012), 2, T.PAINT, { at: [0, 0.015, 0.05], tint: 0.9 }); } },
  tree: { name: 'もみの木', size: [1.15, 1.15], occ: [[0, 0.6, 0, 0.45, 0.3, 0.45], [0, 1.2, 0, 0.32, 0.4, 0.32]], use: { kind: 'look', at: [0, 0, 0], from: [0, 1.25] },
    colors: [pal('#6d8f72', '#f7f5ef', '#b98a63', '#ffd98c', '#dc8f7c'), pal('#8aa9a0', '#f7f5ef', '#b98a63', '#ffd98c', '#e9c27e'), pal('#e9e7de', '#ffffff', '#b98a63', '#ffd98c', '#dc9a8a'), pal('#5f7f6b', '#f7f5ef', '#8a6247', '#ffd98c', '#8ba1c4')],
    make(b) { b.add(cyl(0.2, 0.26, 0.3, 28), 2, T.WOOD, { at: [0, 0.15, 0], axis: 1 }).add(cyl(0.07, 0.07, 0.3, 14), 2, T.WOOD, { at: [0, 0.4, 0], axis: 1 }); const r = rng(9); [[0.62, 0.42, 0.72], [0.5, 0.86, 0.64], [0.37, 1.26, 0.56], [0.24, 1.62, 0.46]].forEach(([R, y, h], i) => { const g = lathe([[0, 0.05], [R * 0.7, 0.0], [R, 0.05], [R * 0.86, 0.13], [R * 0.5, h * 0.55], [R * 0.16, h * 0.9], [0, h]], 40); const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const a = Math.atan2(P.getZ(k), P.getX(k)), q = 1 + 0.07 * Math.sin(a * 9 + i); P.setX(k, P.getX(k) * q); P.setZ(k, P.getZ(k) * q); } g.computeVertexNormals(); b.add(g, 0, T.LEAF, { at: [0, y, 0] }); for (let k = 0; k < 6 - i; k++) { const a = (k / (6 - i) + i * 0.17) * 360; b.add(ball(0.045, 14), k % 2 ? 3 : 4, k % 2 ? T.GLOW : T.GLAZE, { at: [Math.cos(a * D) * R * 0.9, y + 0.12, Math.sin(a * D) * R * 0.9] }); } });
      b.add(ball(0.085, 16), 3, T.GLOW, { at: [0, 2.13, 0], tint: 1.3 }); } },
  snowman: { name: '雪だるま', size: [0.95, 0.95], occ: [[0, 0.35, 0, 0.36, 0.34, 0.36], [0, 0.92, 0, 0.25, 0.25, 0.25]], use: { kind: 'look', at: [0, 0, 0], from: [0, 1.2] },
    colors: [pal('#f8f7f4', '#d98f78', '#3a332f', '#e8995c'), pal('#f8f7f4', '#8fae95', '#3a332f', '#e8995c'), pal('#f8f7f4', '#e9c27e', '#3a332f', '#e8995c'), pal('#f8f7f4', '#8ba1c4', '#3a332f', '#e8995c')],
    make(b) { b.add(ball(0.46, 40), 0, T.CLOTH, { at: [0, 0.42, 0], scale: [1, 0.93, 1] }).add(ball(0.33, 36), 0, T.CLOTH, { at: [0, 1.04, 0] }).add(new THREE.TorusGeometry(0.27, 0.075, 14, 40), 1, T.CLOTH, { at: [0, 0.8, 0], rot: [90, 0, 0], scale: [1, 1, 0.9] }).add(box(0.15, 0.36, 0.06, 0.03), 1, T.CLOTH, { at: [0.14, 0.62, 0.41], rot: [-16, 0, -8] });
      for (const s of [-1, 1]) b.add(ball(0.03, 12), 2, T.GLAZE, { at: [s * 0.11, 1.1, 0.3] }); b.add(new THREE.ConeGeometry(0.035, 0.2, 14), 3, T.PAINT, { at: [0, 1.02, 0.41], rot: [90, 0, 0] }).add(cyl(0.22, 0.19, 0.2, 28), 1, T.CLOTH, { at: [0.04, 1.4, 0], rot: [0, 0, -7] }).add(ball(0.06, 14), 0, T.CLOTH, { at: [0.06, 1.54, 0] }); } },
  blocks: { name: 'つみき', size: [1.0, 0.8], occ: [[0, 0.16, 0, 0.36, 0.16, 0.22]], use: { kind: 'look', at: [0, 0, 0], from: [0, 1.0] },
    colors: [pal('#d98f78', '#e9c27e', '#8fae95', '#8ba1c4', PALE), pal('#e0b3a4', '#f0dcb0', '#bccfbd', '#bac8dd', PALE), pal(OAK, PALE, WALNUT, CREAM, OAK), pal('#b98aa0', '#e7c9a0', '#9db7a9', '#9aa6cc', PALE)],
    make(b) { const c = (x, y, z, s, k, a) => b.add(box(s, s, s, 0.03), k, T.WOOD, { at: [x, y, z], rot: [0, a, 0] }); c(-0.24, 0.15, 0, 0.3, 0, 8); c(0.1, 0.15, 0.04, 0.3, 1, -6); c(-0.07, 0.43, 0.02, 0.26, 2, 14); b.add(new THREE.CylinderGeometry(0.001, 0.17, 0.24, 4), 3, T.WOOD, { at: [-0.07, 0.68, 0.02], rot: [0, 30, 0] }).add(ball(0.13, 24), 4, T.WOOD, { at: [0.38, 0.13, 0.16] }); } },
};
const cache = {};
export const geometryOf = id => cache[id] ??= (() => { const b = new Builder(); CATALOG[id].make(b); return b.build(); })();
export const paletteOf = (id, c) => { const p = CATALOG[id].colors[c % CATALOG[id].colors.length]; return Array.from({ length: 6 }, (_, i) => { const k = new THREE.Color(p[Math.min(i, p.length - 1)]); return new THREE.Vector3(k.r, k.g, k.b); }); };
export { Builder };

// 寝ている時の、ふくらんだ毛布
export function blanketGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 44, 40), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, v = P.getY(i) + 0.5, side = Math.abs(u); const arch = Math.pow(Math.max(0, 1 - Math.pow(side / 0.93, 3.4)), 0.55), end = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, v - 0.55) / 0.45, 3)), 0.6); const h = arch * end * (0.98 + 0.03 * Math.sin(v * 9 + u * 3)); P.setXYZ(i, u * 1.06, 0.62 + h - (side > 0.93 ? (side - 0.93) * 3.2 : 0), -0.28 + v * 1.72); }
  g.computeVertexNormals(); const m = new Float32Array(P.count * 4); for (let i = 0; i < P.count; i++) { m.set([i < 45 * 5 ? 1 : 0, T.CLOTH, 0, 1], i * 4); } g.setAttribute('aMat', new THREE.BufferAttribute(m, 4)); return g;
}
