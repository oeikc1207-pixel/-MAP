import { faceQ } from './dims.js';

// assets/fuwa.bin を読んで、メッシュと毛のデータに戻す。
const TYPES = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Float32Array };
export function unpack(bytes, meta) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), g = {};
  for (const [k, [off, n, t]] of Object.entries(meta.sec)) g[k] = new TYPES[t](buf, off, n);
  const pos = a => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / 65535 * 2.4 - 1.1 + (i % 3 === 1 ? 0.95 : 0); return o; };
  const f = (a, s) => Float32Array.from(a, v => v / s);
  g.pos = pos(g.pos); g.lPos = pos(g.lPos); g.pPos = pos(g.pPos); g.nor = f(g.nor, 32767); g.ao = f(g.ao, 255); g.bent = f(g.bent, 127); g.flow = f(g.flow, 127); g.len = f(g.len, 255 / 0.08);
  return g;
}

export const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const TEX_W = 1792, STRIDE = 7; // 1本につき7マス

// 毛の見た目の設定。0 体, 1 コート, 2 マフラー
export const FUR = [
  { col: [0.738, 0.638, 0.496], width: 0.00082, lean: 1.3, spread: 0.62, clump: 0.26, lenVar: 0.36 },
  { col: [0.872, 0.847, 0.80], width: 0.0009, lean: 1.25, spread: 0.85, clump: 0.32, lenVar: 0.4 },
  { col: [0.915, 0.828, 0.695], width: 0.0007, lean: 0.9, spread: 3.2, clump: 0.0, lenVar: 1.0 },
];

export function buildStrands(g, max = Infinity) {
  const n = Math.min(max, g.sTri.length), rows = Math.ceil(n * STRIDE / TEX_W), T = new Float32Array(rows * TEX_W * 4), r = rng(7);
  const cull = new Float32Array(n * 6), bone = new Uint8Array(n);
  const gauss = () => (r() + r() + r() + r() - 2) * 1.0;
  for (let i = 0; i < n; i++) {
    const t = g.sTri[i] * 3, a = g.idx[t], b = g.idx[t + 1], c = g.idx[t + 2], u = g.sUV[i * 2] / 255, v = g.sUV[i * 2 + 1] / 255, w = 1 - u - v, G = g.sGrp[i], F = FUR[G];
    const L3 = (A, k) => A[a * 3 + k] * w + A[b * 3 + k] * u + A[c * 3 + k] * v;
    let px = L3(g.pos, 0), py = L3(g.pos, 1), pz = L3(g.pos, 2), nx = L3(g.nor, 0), ny = L3(g.nor, 1), nz = L3(g.nor, 2), l = 1 / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l;
    let fx = L3(g.flow, 0), fy = L3(g.flow, 1), fz = L3(g.flow, 2), d = fx * nx + fy * ny + fz * nz; fx -= nx * d; fy -= ny * d; fz -= nz * d; const fl = Math.min(1, Math.hypot(fx, fy, fz)); l = 1 / (fl + 1e-6); fx *= l; fy *= l; fz *= l;
    // 流れの向きを1本ずつばらつかせる
    const an = gauss() * F.spread, ca = Math.cos(an), sa = Math.sin(an), bx = ny * fz - nz * fy, by = nz * fx - nx * fz, bz = nx * fy - ny * fx; fx = fx * ca + bx * sa; fy = fy * ca + by * sa; fz = fz * ca + bz * sa;
    let cover = 1; if (G === 0 && pz > 0.1 && py > 1.15) { const q = faceQ(px, py); if (q < 1.05 && r() < 0.6 * Math.min(1, (1.05 - q) / 0.05)) { fx = -fx; fy = -fy; fz = -fz; cover = 0.62 + 0.3 * r(); } } // 顔のふちの毛は、半分ほど肌にかぶせる
    const guard = cover * (r() < 0.04 ? 1.18 : 1), len = (g.len[a] * w + g.len[b] * u + g.len[c] * v) * (1 - F.lenVar * r()) * guard * 1.12;
    const lean = Math.max(0.12, F.lean * (0.15 + 0.85 * fl) * (1 + 0.55 * gauss())), m = len / Math.hypot(1, lean), m1 = len * 0.52 / Math.hypot(1, lean * 0.35), cs = F.clump * (0.55 + 0.9 * r()), cq = k => g.sClump[i * 3 + k] / 127 * 0.08 * cs;
    if (G === 2) { const o = 0.0095; px += nx * o; py += ny * o; pz += nz * o; }
    const seed = r(), o = i * STRIDE * 4, br = 1 + 0.03 * gauss(), hue = 0.018 * gauss();
    const ao = g.ao[a] * w + g.ao[b] * u + g.ao[c] * v, k = u > v ? (u > w ? b : a) : (v > w ? c : a);
    T.set([px, py, pz, seed, nx, ny, nz, len,
      (nx + fx * lean) * m + cq(0), (ny + fy * lean) * m + cq(1), (nz + fz * lean) * m + cq(2), F.width * (0.72 + 0.56 * r()),
      (nx + fx * lean * 0.35) * m1, (ny + fy * lean * 0.35) * m1, (nz + fz * lean * 0.35) * m1, ao,
      Math.min(0.97, F.col[0] * br * (1 + hue)), Math.min(0.97, F.col[1] * br), Math.min(0.97, F.col[2] * br * (1 - hue * 1.6)), G,
      L3(g.bent, 0), L3(g.bent, 1), L3(g.bent, 2), g.bi[k * 4] + g.bi[k * 4 + 1] * 32 + g.bi[k * 4 + 2] * 1024 + g.bi[k * 4 + 3] * 32768,
      g.bw[k * 4] / 255, g.bw[k * 4 + 1] / 255, g.bw[k * 4 + 2] / 255, 0], o);
    cull.set([px, py, pz, nx, ny, nz], i * 6); bone[i] = g.bi[k * 4];
  }
  return { n, rows, tex: T, cull, bone };
}

// 地肌に貼る「短い毛がびっしり」の模様（つなぎ目なし）
export function furTexture(size = 512) {
  const r = rng(3), a = new Float32Array(size * size).fill(0.12), h = new Float32Array(size * size).fill(0.5);
  for (let i = 0; i < 9000; i++) {
    const L = 22 + r() * 34, x0 = r() * size, y0 = r() * size, an = (r() - 0.5) * 1.3, sx = Math.sin(an), sy = -Math.cos(an), cv = (r() - 0.5) * 0.03, v = 0.35 + 0.65 * r() * (0.4 + 0.6 * i / 9000), tone = r(), W = 1.5;
    for (let s = 0; s < L; s++) { const t = s / L, x = x0 + sx * s + cv * s * s, y = y0 + sy * s; for (let w = -2; w <= 2; w++) { const xx = Math.round(x + w), k = Math.exp(-((xx - x) ** 2) / (W * (1 - t * 0.6))), q = ((xx % size) + size) % size + (((Math.round(y) % size) + size) % size) * size; a[q] += (v * (0.25 + 0.75 * t) - a[q]) * k; h[q] += (tone - h[q]) * k; } }
  }
  const o = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) { o[i * 4] = a[i] * 255; o[i * 4 + 1] = h[i] * 255; o[i * 4 + 3] = 255; }
  return o;
}
