// 形 → 1つのなめらかなメッシュ → 骨の重み・遮蔽・毛の流れ → 毛の根元の配置。結果は assets/fuwa.bin
import fs from 'node:fs';
import * as S from './shape.mjs';
import { buildScarf } from './scarf.mjs';
import { FACE, faceQ, EYE, MOUTH, BONES, BONE } from '../src/dims.js';
const { clamp, mix, sstep, noise, body, coat, coatOuter, armParam, COAT, WRIST, grad, boneWeights } = S;

let seed = 20261228;
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const T0 = Date.now(), log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a);
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---- 距離関数 → メッシュ（サーフェスネット法 + 表面への吸着）
function polygonize(f, lo, hi, h) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), [nx, ny, nz] = n, B = 6;
  const val = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k);
  const R = B * h * 0.9 + 0.03;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h);
    const far = Math.abs(c) > R * 1.5;
    for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++)
      val[id(ii, jj, kk)] = far ? c : f(lo[0] + ii * h, lo[1] + jj * h, lo[2] + kk * h);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), V = [];
  const cs = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], es = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; const v = cs.map(([a, b, c], q) => { const d = val[id(i + a, j + b, k + c)]; if (d < 0) m |= 1 << q; return d; });
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of es) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += mix(cs[a][0], cs[b][0], t); y += mix(cs[a][1], cs[b][1], t); z += mix(cs[a][2], cs[b][2], t); c++; }
    vid[id(i, j, k)] = V.length; V.push([lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h]);
  }
  const I = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const e = (p, q) => (V[p][0] - V[q][0]) ** 2 + (V[p][1] - V[q][1]) ** 2 + (V[p][2] - V[q][2]) ** 2; if (flip) [b, d] = [d, b]; if (e(a, c) < e(b, d)) I.push(a, b, c, a, c, d); else I.push(a, b, d, b, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[id(i, j, k)] < 0;
    if (s !== val[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
    if (s !== val[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
    if (s !== val[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
  }
  const N = V.map(p => { let g; for (let it = 0; it < 3; it++) { g = grad(f, ...p); const d = clamp(f(...p) / Math.max(g[3], 0.5), -h * 0.5, h * 0.5); for (let a = 0; a < 3; a++) p[a] -= g[a] * d; } g = grad(f, ...p, 0.004); return g.slice(0, 3); });
  return { V, N, I };
}
const only = process.argv.includes('--fast') ? 1.6 : 1;
S.setLift(S.LIFT); // 腕を開いた姿勢で形を作る
const mb = polygonize(body, [-1.06, -0.06, -0.62], [1.06, 2.06, 0.62], 0.0175 * only); log('体', mb.V.length, '頂点');
const mc = polygonize(coat, [-1.04, 0.12, -0.72], [1.04, 1.2, 0.74], 0.0152 * only); log('コート', mc.V.length, '頂点');
// 体が本当に「ひとつながり」か（連結成分の数）を確かめる
{ const p = mb.V.map((_, i) => i), r = i => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; }; for (let i = 0; i < mb.I.length; i += 3) { p[r(mb.I[i])] = r(mb.I[i + 1]); p[r(mb.I[i + 1])] = r(mb.I[i + 2]); } const k = new Set(mb.V.map((_, i) => r(i))).size; log('体のかたまりの数 =', k); if (k !== 1) throw new Error('体がひとつながりになっていない'); }
// 影を落とすためだけの、粗い体
const mp = polygonize((x, y, z) => { const d = body(x, y, z); return y < 1.35 ? Math.min(d, S.coatSolid(x, y, z)) : d; }, [-1.05, -0.08, -0.72], [1.05, 2.1, 0.74], 0.026); log('影用', mp.V.length, '頂点');
S.setLift(0); // ここから先は、腕を下ろした基本の姿勢
const sc = buildScarf(rand); log('マフラー 編み糸', sc.legs.length, '本');

// ---- 全体の距離グリッド（遮蔽の計算用）
const H = 0.0135, gl = [-1.0, -0.06, -0.85], gn = [149, 160, 127], [gx, gy, gz] = gn;
const grid = new Float32Array(gx * gy * gz);
const whole = (x, y, z) => { const d = body(x, y, z); return y < 1.35 && d > -0.1 ? Math.min(d, coat(x, y, z)) : d; };
for (let k = 0; k < gz; k += 4) for (let j = 0; j < gy; j += 4) for (let i = 0; i < gx; i += 4) {
  const c = whole(gl[0] + (i + 1.5) * H, gl[1] + (j + 1.5) * H, gl[2] + (k + 1.5) * H), skip = c > 0.2 || c < -0.14; // 表面から遠いかたまりは、まとめて済ませる
  for (let kk = k; kk < Math.min(gz, k + 4); kk++) for (let jj = j; jj < Math.min(gy, j + 4); jj++) for (let ii = i; ii < Math.min(gx, i + 4); ii++) grid[ii + gx * (jj + gy * kk)] = Math.min(skip ? c : whole(gl[0] + ii * H, gl[1] + jj * H, gl[2] + kk * H), 0.13);
}
for (const [cx, cy, cz, r] of sc.centers) {
  const R = 0.16, a = [cx, cy, cz].map((c, q) => Math.max(0, Math.floor((c - R - gl[q]) / H))), b = [cx, cy, cz].map((c, q) => Math.min(gn[q] - 1, Math.ceil((c + R - gl[q]) / H)));
  for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) {
    const d = Math.hypot(gl[0] + i * H - cx, gl[1] + j * H - cy, gl[2] + k * H - cz) - r, q = i + gx * (j + gy * k); if (d < grid[q]) grid[q] = d;
  }
}
function dist(x, y, z) {
  const a = (x - gl[0]) / H, b = (y - gl[1]) / H, c = (z - gl[2]) / H, i = Math.floor(a), j = Math.floor(b), k = Math.floor(c);
  if (i < 0 || j < 0 || k < 0 || i >= gx - 1 || j >= gy - 1 || k >= gz - 1) return 0.13;
  const u = a - i, v = b - j, w = c - k, q = i + gx * (j + gy * k), A = gx, C = gx * gy;
  return mix(mix(mix(grid[q], grid[q + 1], u), mix(grid[q + A], grid[q + A + 1], u), v), mix(mix(grid[q + C], grid[q + C + 1], u), mix(grid[q + A + C], grid[q + A + C + 1], u), v), w);
}
log('距離グリッド');

// ---- 遮蔽（まわりにどれだけふさがれているか）と、光の来やすい向き
const DIRS = Array.from({ length: 96 }, (_, i) => { const u = (i + 0.5) / 96, r = Math.sqrt(u), t = i * 2.399963; return [r * Math.cos(t), r * Math.sin(t), Math.sqrt(1 - u)]; });
function occl(p, n, off = 0.02, count = 96) {
  const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], t = norm([up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]), b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  let vis = 0, bx = 0, by = 0, bz = 0; const st = 96 / count;
  for (let q = 0; q < 96; q += st) {
    const D = DIRS[q | 0], dx = t[0] * D[0] + b[0] * D[1] + n[0] * D[2], dy = t[1] * D[0] + b[1] * D[1] + n[1] * D[2], dz = t[2] * D[0] + b[2] * D[1] + n[2] * D[2];
    let s = 0.012, v = 1; const ox = p[0] + n[0] * off, oy = p[1] + n[1] * off, oz = p[2] + n[2] * off;
    for (let i = 0; i < 26 && s < 1.1; i++) {
      const y = oy + dy * s; if (y < 0) { v = Math.min(v, clamp(0.35 + s * 1.1, 0, 1)); break; }
      const d = dist(ox + dx * s, y, oz + dz * s); v = Math.min(v, clamp(0.5 + d / (0.12 * s + 0.004) * 0.5, 0, 1)); if (d < 0.0015) { v = clamp((s - 0.45) * 0.9, 0, 0.6); break; } s += Math.max(d, 0.012);
    }
    vis += v; bx += dx * v; by += dy * v; bz += dz * v;
  }
  return [vis / count, norm([bx, by, bz])];
}

// ---- コートの縫い目・段差のそば（毛を短くする）
function seam(x, y, z) {
  const [ad, as] = armParam(x, y, z); let s = 0; const G = (d, w) => Math.exp(-d * d / (w * w));
  if (ad < 0.21) s = Math.max(s, G(as - (WRIST - 0.1), 0.011));
  if (z > 0.1) {
    s = Math.max(s, G(x - COAT.edgeX - 0.006 * Math.sin(y * 7) - 0.006, 0.012));
    const px = Math.abs(x) - 0.318, py = y - 0.452 - 0.12 * px, bx = (a, b, hx, hy, r) => Math.hypot(Math.max(Math.abs(a) - hx + r, 0), Math.max(Math.abs(b) - hy + r, 0)) + Math.min(Math.max(Math.abs(a) - hx + r, Math.abs(b) - hy + r), 0) - r;
    s = Math.max(s, G(bx(px, py, 0.098, 0.088, 0.032) - 0.007, 0.011), G(bx(px, py - 0.073, 0.106, 0.031, 0.02) - 0.006, 0.011));
  }
  if (z < -0.1 && ad > 0.2) { const b = Math.max(Math.abs(x) - 0.2, Math.abs(y - 0.715) - 0.034); s = Math.max(s, G(b - 0.007, 0.011)); if (y < 0.68) s = Math.max(s, G(x, 0.016)); }
  return s;
}

// ---- 毛の流れの向き。頭はつむじから放射、顔のまわりは外へ、ほかは下へ。ノイズで乱す
const curl = (p, f, s) => { const e = 0.02, n = (x, y, z, o) => noise(x * f + o, y * f + o * 1.7, z * f - o); const [x, y, z] = p; return [n(x, y + e, z, 3 + s) - n(x, y - e, z, 3 + s) - n(x, y, z + e, 9 + s) + n(x, y, z - e, 9 + s), n(x, y, z + e, 17 + s) - n(x, y, z - e, 17 + s) - n(x + e, y, z, 3 + s) + n(x - e, y, z, 3 + s), n(x + e, y, z, 9 + s) - n(x - e, y, z, 9 + s) - n(x, y + e, z, 17 + s) + n(x, y - e, z, 17 + s)].map(v => v / (2 * e * f)); };
function flowDir(p, n, part) {
  const [x, y, z] = p; let f = [0, -1, 0];
  if (part === 0 && y > 1.1) {
    const w = Math.max(sstep(0.3, 0.85, n[1]), sstep(1.66, 1.8, y) * sstep(-0.12, 0.2, z)); // 顔のふち→頭のてっぺん→後ろへ、ひと続きに流す f = [x * 0.5 * w, mix(-1, 0, w), -w * 1.2];
    if (z > 0) { const q = faceQ(x, y), a = sstep(1.5, 1.05, q), r = norm([(x - FACE.cx) / FACE.ax ** 2, (y - FACE.cy) / FACE.ay ** 2, -0.8]); const io = 1.2; f = f.map((v, i) => mix(v, r[i] * io, a)); }
  }
  if (part === 0 && y < 0.6 && Math.abs(x) > 0.5) f = [Math.sign(x) * 0.15, -1, 0.15];
  if (part === 0 && y < 0.3) f = [0, -0.7, 0.35];
  let stand = 1; if (part === 0 && z > 0 && y > 1.1) stand = mix(0.75, 1, sstep(0.97, 1.15, faceQ(x, y))); // 顔のふちでは毛を立たせる
  const c1 = curl(p, 3.1, 0), c2 = curl(p, 9, 5), a = part === 1 ? 0.6 : 0.3; f = norm(f).map((v, i) => v + c1[i] * a + c2[i] * a * 0.6);
  const d = dot(f, n); return norm(f.map((v, i) => v - n[i] * d)).map(v => v * stand);
}

// ---- まとめる
const P = [], N = [], AO = [], BN = [], FL = [], LEN = [], DEN = [], BI = [], BW = [];
const ARMS = new Set(['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'].map(k => BONE[k])), armW = w => w.b.reduce((s, b, k) => s + (ARMS.has(b) ? w.w[k] / 255 : 0), 0);
S.setLift(S.LIFT); // 骨の重みや毛の長さは、開いた姿勢の座標で決める
const addMesh = (V, Nn, part, fn, partOf) => { const base = P.length; V.forEach((p0, i) => { const n0 = Nn[i], w = boneWeights(...p0, partOf ? partOf(i) : part), [p, n, fl] = S.poseBack(p0, n0, flowDir(p0, n0, part), part < 2 ? armW(w) : 0), [ao, bn] = occl(p, n), r = fn(p0, n0, i, p, n); if (part < 2 && dist(...p.map((v, a) => v + n[a] * 0.016)) < -0.004) r.den *= 0.45; // 腕と胴が触れ合う所は、腕を上げた時に見える分だけ残す
    P.push(p); N.push(n); AO.push((r.ao ? Math.max(ao, r.ao) : ao) * (r.dark ?? 1)); BN.push(bn); FL.push(fl); LEN.push(r.len); DEN.push(r.den); BI.push(w.b); BW.push(w.w); }); return base; };
const covered = mb.V.map(p => S.underCoat(...p));
const bodyBase = addMesh(mb.V, mb.N, 0, (p, n, i, q, qn) => {
  const [x, y, z] = p; let len = 0.038, den = 1;
  if (covered[i]) den = 0;
  if (z > 0.05 && y > 1) { const q = faceQ(x, y); if (q < 0.955) den = 0; else den = mix(2.6, 1, sstep(1.0, 1.12, q)); len *= mix(0.55, 1, sstep(0.97, 1.25, q)); }
  if (y > 1.0 && y < 1.32 && dist(...q.map((v, a) => v + qn[a] * 0.012)) < 0.004) den = 0;
  if (y < 0.65 && Math.abs(x) > 0.5) len = 0.026;
  if (y < 0.33) { len = 0.022 * mix(0.35, 1, sstep(0.0, 0.07, y)) * (Math.abs(x) < 0.12 ? 0.6 : 1); if (y < 0.006) den = 0; }
  len *= 1 + 0.12 * noise(x * 6, y * 6, z * 6);
  return { len, den, ao: z > 0.05 && y > 1.1 ? 0.8 * sstep(1.2, 1.06, faceQ(x, y)) : y < 0.3 ? mix(0.6, 0.12, sstep(0.07, 0.19, y)) * sstep(-0.01, 0.05, y) : 0, dark: y < 0.3 ? mix(0.35, 1, sstep(0.0, 0.045, y)) : 1 };
});
const inner = mc.V.map(p => coatOuter(...p) < -COAT.thick * 0.55);
const coatBase = addMesh(mc.V, mc.N, 1, (p, n, i, q, qn) => {
  const [x, y, z] = p; let btn = 1, den = inner[i] ? 0 : 1, len = 0.0245 * (1 + 0.15 * noise(x * 8, y * 8, z * 8)) * (1 - 0.62 * seam(x, y, z));
  for (const [bx, by, bs, br] of [[COAT.buttonX, 0.8, 1, 0.031], [COAT.buttonX, 0.62, 1, 0.031], [COAT.buttonX, 0.44, 1, 0.031], [0.155, 0.715, -1, 0.021], [-0.155, 0.715, -1, 0.021]]) if (z * bs > 0) { const d = Math.hypot(x - bx, y - by); if (d < br * 1.02) den = 0; len *= mix(0.45, 1, sstep(br, br * 1.9, d)); btn = Math.min(btn, mix(0.3, 1, sstep(br * 0.95, br * 1.45, d))); }
  if (y > 0.88 && dist(...q.map((v, a) => v + qn[a] * 0.014)) < 0.002) den = 0;
  len *= mix(0.55, 1, sstep(COAT.hem, COAT.hem + 0.06, y));
  return { len, den, dark: btn, ao: 0.3 };
});
const scN = sc.V.map(() => [0, 0, 0]);
for (let i = 0; i < sc.I.length; i += 3) { const [a, b, c] = [sc.V[sc.I[i]], sc.V[sc.I[i + 1]], sc.V[sc.I[i + 2]]], u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) scN[sc.I[i + k]][q] += n[q]; }
scN.forEach((n, i) => { scN[i] = norm(n); });
const scBase = addMesh(sc.V, scN, 2, (p, n, i) => { const er = norm([p[0], 0, p[2]]); return { len: 0.013, den: sc.K[i] === 2 && dot(n, er) < -0.3 ? 0 : 1, ao: sc.K[i] === 3 ? 0.55 : 0.25 }; }, i => sc.K[i]);
log('頂点の属性', P.length);

const I = [], ranges = {};
{ // 体: 見える三角形を先に、コートの下は後ろに
  const vis = [], hid = []; for (let i = 0; i < mb.I.length; i += 3) { const t = [mb.I[i], mb.I[i + 1], mb.I[i + 2]]; (t.every(v => covered[v]) ? hid : vis).push(...t); }
  ranges.body = [0, vis.length]; ranges.bodyHidden = [vis.length, hid.length]; for (const v of vis) I.push(v + bodyBase); for (const v of hid) I.push(v + bodyBase);
  const cs = I.length; // コートの裏地は、すそと袖口の近くだけ残す
  for (let i = 0; i < mc.I.length; i += 3) { const t = [mc.I[i], mc.I[i + 1], mc.I[i + 2]]; if (t.every(v => { const p = mc.V[v]; const [ad, as] = armParam(...p); return inner[v] && p[1] > 0.4 && !(as > WRIST - 0.1 && ad < 0.2) || p[1] > 1.12; })) continue; for (const v of t) I.push(v + coatBase); }
  ranges.coat = [cs, I.length - cs]; const ss = I.length; for (const v of sc.I) I.push(v + scBase); ranges.scarf = [ss, I.length - ss];
}

const proxy = mp.V.map((p, i) => { const w = boneWeights(...p, body(...p) < S.coatSolid(...p) ? 0 : 1), [q, n] = S.poseBack(p, mp.N[i], [0, 0, 0], armW(w)); return { q, n, w }; });
S.setLift(0);

{ // どの三角形からも使われていない頂点（コートの裏地など）を捨てる
  const map = new Int32Array(P.length).fill(-1); let n = 0; for (let i = 0; i < I.length; i++) { if (map[I[i]] < 0) map[I[i]] = n++; I[i] = map[I[i]]; }
  for (const A of [P, N, AO, BN, FL, LEN, DEN, BI, BW]) { const B = new Array(n); A.forEach((v, i) => { if (map[i] >= 0) B[map[i]] = v; }); A.length = 0; for (const v of B) A.push(v); }
  log('残した頂点', n);
}

// ---- 毛の根元: どこで打ち切っても均等に散らばる順番で並べる（遠い時に先頭だけ描くため）
function scatter(range, count) {
  const [s, n] = range, cum = []; let A = 0;
  for (let i = s; i < s + n; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], u = P[b].map((v, k) => v - P[a][k]), w = P[c].map((v, k) => v - P[a][k]); const d = DEN[a] * DEN[b] * DEN[c] > 0 ? (DEN[a] + DEN[b] + DEN[c]) / 3 : 0; A += d * 0.5 * Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); cum.push(A); }
  const M = count * 9, cp = new Float32Array(M * 3), ct = new Int32Array(M), cb = new Uint8Array(M * 2), cd = new Float32Array(M);
  for (let q = 0; q < M; q++) {
    const r = (q + rand()) / M * A; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const ub = Math.round(u * 254), vb = Math.min(255 - ub, Math.round(v * 254)); u = ub / 255; v = vb / 255;
    const t = s / 3 + lo, a = P[I[t * 3]], b = P[I[t * 3 + 1]], c = P[I[t * 3 + 2]]; ct[q] = t; cd[q] = 1 / ((DEN[I[t * 3]] + DEN[I[t * 3 + 1]] + DEN[I[t * 3 + 2]]) / 3); cb[q * 2] = ub; cb[q * 2 + 1] = vb;
    for (let k = 0; k < 3; k++) cp[q * 3 + k] = a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v;
  }
  const perm = Array.from({ length: M }, (_, i) => i); for (let i = M - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
  let rem = perm, out = [], r = Math.sqrt(A / 150);
  while (out.length < count) {
    const cell = r, map = new Map(), key = (x, y, z) => (x + 600) * 1440000 + (y + 600) * 1200 + z + 600; const put = q => { const k = key(Math.floor(cp[q * 3] / cell), Math.floor(cp[q * 3 + 1] / cell), Math.floor(cp[q * 3 + 2] / cell)); const l = map.get(k); l ? l.push(q) : map.set(k, [q]); };
    out.forEach(put); const next = [], lim = Math.min(rem.length, Math.ceil(30 * A / (r * r))); // 粗い段では候補の一部だけ見れば足りる
    for (let qi = 0; qi < lim; qi++) {
      const q = rem[qi]; if (out.length >= count) break; const x = cp[q * 3], y = cp[q * 3 + 1], z = cp[q * 3 + 2], i = Math.floor(x / cell), j = Math.floor(y / cell), k = Math.floor(z / cell); let ok = true;
      for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) for (let c = -1; c <= 1 && ok; c++) { const l = map.get(key(i + a, j + b, k + c)); if (l) for (const o of l) if ((cp[o * 3] - x) ** 2 + (cp[o * 3 + 1] - y) ** 2 + (cp[o * 3 + 2] - z) ** 2 < r * r * cd[q]) { ok = false; break; } }
      if (ok) { out.push(q); put(q); } else next.push(q);
    }
    rem = next.concat(rem.slice(lim)); r *= 0.86;
  }
  // 束（クランプ）: 先頭の少数を中心にして、近い毛を寄せる
  const nc = Math.floor(count / 22), cell = Math.sqrt(A / nc) * 1.2, map = new Map(), kk = (a, b, c) => `${a},${b},${c}`;
  for (let i = 0; i < nc; i++) { const q = out[i], k = kk(...[0, 1, 2].map(a => Math.floor(cp[q * 3 + a] / cell))); map.has(k) ? map.get(k).push(q) : map.set(k, [q]); }
  const res = out.map(q => { let bd = 1e9, b = q; const c = [0, 1, 2].map(a => Math.floor(cp[q * 3 + a] / cell)); for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) for (let g = -1; g <= 1; g++) for (const o of map.get(kk(c[0] + a, c[1] + e, c[2] + g)) || []) { const d = (cp[o * 3] - cp[q * 3]) ** 2 + (cp[o * 3 + 1] - cp[q * 3 + 1]) ** 2 + (cp[o * 3 + 2] - cp[q * 3 + 2]) ** 2; if (d < bd) { bd = d; b = o; } } return { t: ct[q], u: cb[q * 2], v: cb[q * 2 + 1], c: [0, 1, 2].map(a => cp[b * 3 + a] - cp[q * 3 + a]) }; });
  log('毛', count, '本 / 面積', A.toFixed(2)); return res;
}
const NB = 61000, NC = 39000, NS = 10000, total = NB + NC + NS;
const groups = [scatter(ranges.body, NB), scatter(ranges.coat, NC), scatter(ranges.scarf, NS)];
const strands = []; { const at = [0, 0, 0]; for (let i = 0; i < total; i++) { let g = 0, best = -1; groups.forEach((G, k) => { const lag = (i + 1) * G.length / total - at[k]; if (lag > best && at[k] < G.length) { best = lag; g = k; } }); strands.push({ ...groups[g][at[g]++], g }); } }

// ---- 顔: フードの奥にはまる、ゆるくふくらんだ面。輪郭は少し外まで伸ばして毛の下に隠す
const faceZ = (x, y) => { const q = faceQ(x, y), off = 0.004 - 0.02 * Math.pow(Math.min(q, 1.12), 8); let z = 0.75; for (let i = 0; i < 80; i++) { const d = S.headBase(x, y, z) - off; if (Math.abs(d) < 1e-5) break; z -= d * 0.9; } return z; };
const fV = [], fI = []; { const NR = 40, NA = 96; fV.push([0, FACE.cy]); for (let r = 1; r <= NR; r++) for (let a = 0; a < NA; a++) { const th = a / NA * Math.PI * 2, c = Math.cos(th), s = Math.sin(th); let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; faceQ(c * m, FACE.cy + s * m) < 1.09 * r / NR ? lo = m : hi = m; } fV.push([c * lo, FACE.cy + s * lo]); } for (let a = 0; a < NA; a++) fI.push(0, 1 + a, 1 + (a + 1) % NA); for (let r = 0; r < NR - 1; r++) for (let a = 0; a < NA; a++) { const p = 1 + r * NA + a, q = 1 + r * NA + (a + 1) % NA; fI.push(p, p + NA, q + NA, p, q + NA, q); } }
const face = fV.map(([x, y]) => { const e = 0.004, z = faceZ(x, y), n = norm([-(faceZ(x + e, y) - faceZ(x - e, y)) / (2 * e), -(faceZ(x, y + e) - faceZ(x, y - e)) / (2 * e), 1]); const [ao, bn] = occl([x, y, z], n, 0.012); return { p: [x, y, z], n, ao, bn }; });
const surf = (x, y) => ({ z: faceZ(x, y), n: norm([-(faceZ(x + 0.01, y) - faceZ(x - 0.01, y)) / 0.02, -(faceZ(x, y + 0.01) - faceZ(x, y - 0.01)) / 0.02, 1]) });
const meta = { eyes: [1, -1].map(s => ({ x: s * EYE.x, y: EYE.y, ...surf(s * EYE.x, EYE.y) })), mouth: Array.from({ length: 25 }, (_, i) => { const u = i / 12 - 1, x = u * MOUTH.w, y = MOUTH.y + MOUTH.sag * (u * u - 0.55); return [x, y, surf(x, y).z]; }) };
// ボタン: コートの表面に置く
meta.buttons = [[COAT.buttonX, 0.8, 1], [COAT.buttonX, 0.62, 1], [COAT.buttonX, 0.44, 1], [0.155, 0.715, -1], [-0.155, 0.715, -1]].map(([x, y, s]) => { let z = 0.8; for (let i = 0; i < 100; i++) { const d = coatOuter(x, y, s * z); if (d < 5e-4) break; z -= d * 0.8; } const n = grad(coatOuter, x, y, s * z, 0.02).slice(0, 3); return { p: [x, y, s * z], n, r: s > 0 ? 0.031 : 0.021, ...boneWeights(x, y, s * z, 1), ao: occl([x, y, s * z], n)[0] }; });
meta.bones = BONES;

// ---- 床の影（遮蔽）
const GN = 160, ground = new Uint8Array(GN * GN * 2); for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = (i + 0.5) / GN * 3 - 1.5, z = (j + 0.5) / GN * 3 - 1.5; let v = 0, near = 0; for (const D of DIRS) { let s = 0.006, h = 1; for (let k = 0; k < 40 && s < 2; k++) { const d = dist(x + D[0] * s, 0.004 + D[2] * s, z + D[1] * s); if (d < 0.002) { h = 0; near += sstep(0.085, 0.0, s); break; } s += Math.max(d, 0.01); } v += h; } ground[(j * GN + i) * 2] = Math.round(v / 96 * 255); ground[(j * GN + i) * 2 + 1] = Math.round(near / 96 * 255); }
log('床');

// ---- 書き出し
const parts = [], sec = {}; let off = 0;
const put = (name, arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - off % 4) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } sec[name] = [off, arr.length, arr.constructor.name]; parts.push(b); off += b.length; };
const s8 = a => Int8Array.from(a.flat(), v => Math.round(clamp(v, -1, 1) * 127)), s16 = a => Int16Array.from(a.flat(), v => Math.round(clamp(v, -1, 1) * 32767)), u8 = a => Uint8Array.from(a.flat(), v => Math.round(clamp(v, 0, 1) * 255));
const Q = 2.2, qp = a => Uint16Array.from(a.flat(), v => Math.round((v + 1.1) / (Q + 0.2) * 65535)); // -1.1..1.3 → 高さだけは -0.1 ずらす
const sh = p => [p[0], p[1] - 0.95, p[2]];
put('pos', qp(P.map(sh))); put('nor', s16(N)); put('ao', u8(AO)); put('bent', s8(BN)); put('flow', s8(FL)); put('len', u8(LEN.map(v => v / 0.08)));
put('bi', Uint8Array.from(BI.flat())); put('bw', Uint8Array.from(BW.flat())); put('idx', P.length < 65536 ? Uint16Array.from(I) : Uint32Array.from(I));
put('sTri', Uint32Array.from(strands, s => s.t)); put('sUV', Uint8Array.from(strands.flatMap(s => [s.u, s.v]))); put('sClump', s8(strands.map(s => s.c.map(v => v / 0.08)))); put('sGrp', Uint8Array.from(strands, s => s.g));
{ const n = sc.legs.length; sc.legs = sc.legs.filter(l => occl(l.p, l.n, 0.03, 48)[0] > 0.035); log('編み糸', n, '→ 見える分', sc.legs.length); }
const la = sc.legs.map(l => occl(l.p, l.n, 0.03, 48)), lw = sc.legs.map(l => boneWeights(...l.p, l.kind));
put('lPos', qp(sc.legs.map(l => sh(l.p)))); put('lDir', s16(sc.legs.map(l => l.d))); put('lNor', s16(sc.legs.map(l => l.n))); put('lSize', Float32Array.from(sc.legs.flatMap(l => [l.len, l.rad, l.bend, Math.max(la[sc.legs.indexOf(l)][0], l.kind === 3 ? 0.55 : 0.2) * l.ao]))); put('lBent', s8(la.map(a => a[1]))); put('lBi', Uint8Array.from(lw.flatMap(w => w.b))); put('lBw', Uint8Array.from(lw.flatMap(w => w.w)));
put('fPos', Float32Array.from(face.flatMap(f => f.p))); put('fNor', s16(face.map(f => f.n))); put('fAo', u8(face.map(f => f.ao))); put('fBent', s8(face.map(f => f.bn))); put('fIdx', Uint16Array.from(fI));
put('ground', ground);
put('pPos', qp(proxy.map(v => sh(v.q)))); put('pNor', s16(proxy.map(v => v.n))); put('pBi', Uint8Array.from(proxy.flatMap(v => v.w.b))); put('pBw', Uint8Array.from(proxy.flatMap(v => v.w.w))); put('pIdx', Uint16Array.from(mp.I)); if (mp.V.length > 65535) throw new Error('影用の頂点が多すぎる');
fs.mkdirSync('assets', { recursive: true });
fs.writeFileSync('assets/fuwa.bin', Buffer.concat(parts)); fs.writeFileSync('assets/fuwa.json', JSON.stringify({ sec, ranges, ...meta }));
log('完成', (off / 1e6).toFixed(2), 'MB');
