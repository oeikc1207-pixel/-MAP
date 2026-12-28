// ふわの形。すべて距離関数（その点から表面までの距離を返す式）で書いてある。
import { faceQ, FACE, BONE } from '../src/dims.js';

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
const G = (x, s) => Math.exp(-(x * x) / (s * s));

// ---- ノイズ
function h3(i, j, k) {
  let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647 - 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y, z) { // -1..1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10);
  const a = mix(mix(mix(h3(i, j, k), h3(i + 1, j, k), u), mix(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v),
    mix(mix(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), mix(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
  return a * 2 - 1;
}

// なめらかな補間（Catmull-Rom）で高さごとの値を引く
function curve(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), n = xs.length;
  const m = ys.map((_, i) => i === 0 ? (ys[1] - ys[0]) / (xs[1] - xs[0]) : i === n - 1 ? (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2]) : (ys[i + 1] - ys[i - 1]) / (xs[i + 1] - xs[i - 1]));
  return x => {
    if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0]);
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

function ellipsoid(x, y, z, a, b, c, n = 2) {
  const X = Math.abs(x / a), Y = Math.abs(y / b), Z = Math.abs(z / c);
  if (n === 2) {
    const k0 = Math.hypot(X, Y, Z), k1 = Math.hypot(X / a, Y / b, Z / c);
    return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
  }
  const s = Math.pow(X, n) + Math.pow(Y, n) + Math.pow(Z, n), k0 = Math.pow(s, 1 / n);
  if (k0 < 1e-6) return -Math.min(a, b, c);
  const q = Math.pow(s, 1 / n - 1);
  const g = q * Math.hypot(Math.pow(X, n - 1) / a, Math.pow(Y, n - 1) / b, Math.pow(Z, n - 1) / c);
  return (k0 - 1) / g;
}
function segT(px, py, pz, a, b) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  return clamp(((px - a[0]) * bx + (py - a[1]) * by + (pz - a[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
}
function capsule(px, py, pz, a, b, r0, r1) {
  const t = segT(px, py, pz, a, b);
  return Math.hypot(px - mix(a[0], b[0], t), py - mix(a[1], b[1], t), pz - mix(a[2], b[2], t)) - mix(r0, r1, t);
}

// ---- 腕の中心線（左右対称なので |x| で計算）。胴にぴったり沿わせた「基本の姿勢」で書く
export const ARM = [[0.3, 1.04, -0.005], [0.472, 0.89, 0.0], [0.612, 0.71, 0.02], [0.676, 0.55, 0.05], [0.692, 0.455, 0.065]];
// 形を作るときだけ、肩を中心に腕を LIFT だけ開く。そうしないと、そでと胴がくっついた布になって、腕を上げた時に裂ける。
// できた形は、骨と同じ計算で閉じて「基本の姿勢」に戻す（poseBack）
export const LIFT = 0.36, SHOULDER = [0.34, 1.03];
let lift = 0; export const setLift = a => { lift = a; };
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a), u = x - SHOULDER[0], v = y - SHOULDER[1]; return [SHOULDER[0] + u * c - v * s, SHOULDER[1] + u * s + v * c]; };
const toRest = (ax, y) => (lift ? rot(ax, y, -lift) : [ax, y]);
export function poseBack(p, n, f, w) { // w: 腕の骨の重みの合計
  if (w <= 0) return [p, n, f];
  const sg = p[0] < 0 ? -1 : 1, c = Math.cos(-LIFT), s = Math.sin(-LIFT), q = rot(p[0] * sg, p[1], -LIFT);
  const dir = v => { const a = v[0] * sg, r = [mix(v[0], (a * c - v[1] * s) * sg, w), mix(v[1], a * s + v[1] * c, w), v[2]], l = Math.hypot(...r) || 1, m = Math.hypot(...v); return r.map(k => k / l * m); };
  return [[mix(p[0], q[0] * sg, w), mix(p[1], q[1], w), p[2]], dir(n), dir(f)];
}
const armLen = [0]; for (let i = 1; i < ARM.length; i++) armLen.push(armLen[i - 1] + Math.hypot(...ARM[i].map((v, k) => v - ARM[i - 1][k])));
export const WRIST = armLen[3];
export function armParam(x, y, z) { // [腕の中心線までの距離, 肩からの道のり]
  [x, y] = toRest(Math.abs(x), y); let best = 9, s = 0;
  for (let i = 0; i < ARM.length - 1; i++) {
    const t = segT(x, y, z, ARM[i], ARM[i + 1]);
    const d = Math.hypot(x - mix(ARM[i][0], ARM[i + 1][0], t), y - mix(ARM[i][1], ARM[i + 1][1], t), z - mix(ARM[i][2], ARM[i + 1][2], t));
    if (d < best) { best = d; s = mix(armLen[i], armLen[i + 1], t); }
  }
  return [best, s];
}

// ---- 体（クリーム色の毛の部分。頭・胴・腕・足がひとつながり）
export function headBase(x, y, z) { // 顔のくぼみを付ける前の頭
  return ellipsoid(x, y - 1.475, z, 0.507, 0.49, z > 0 ? 0.487 : 0.508, 2.2 + 0.33 * sstep(0.05, 0.35, -z)); // 後頭部は、背中へまっすぐつながるように少し張らせる
}
export function body(x, y, z) {
  let head = headBase(x, y, z);
  if (z > 0 && head < 0.3 && y > 1.0) {
    const q = faceQ(x, y);
    head += 0.03 * (1 - sstep(0.78, 1.06, q)) * sstep(0, 0.15, z);   // 顔のくぼみ
    head -= 0.013 * G(q - 1.13, 0.11) * sstep(0.05, 0.25, z);        // フードのふち
  }
  const torso = ellipsoid(x, y - 0.74, z - 0.01, 0.415, 0.5, 0.405, 2.1);
  const neck = ellipsoid(x, y - 1.29, z + 0.085, 0.49, 0.23, 0.4, 2.15);
  let d = smin(smin(head, neck, 0.1), torso, 0.14);
  const ax = Math.abs(x);
  // 腕とミトン
  const [ad, as] = armParam(x, y, z);
  d = smin(d, ad - 0.086, 0.07);
  // 手: 少し内向きの、ふっくらしたミトン
  const [rx, ry] = toRest(ax, y), hx = rx - 0.7, hy = ry - 0.432, hz = z - 0.068;
  const c = Math.cos(0.08), s = Math.sin(0.08);
  const palm = ellipsoid(hx * c + hy * s, -hx * s + hy * c, hz, 0.1, 0.137, 0.112, 2.15);
  const thumb = capsule(rx, ry, z, [0.662, 0.492, 0.14], [0.62, 0.42, 0.2], 0.045, 0.045);
  d = smin(d, smin(palm, thumb, 0.045), 0.05);
  // 足: 小さく2つ。底は平ら
  const leg = capsule(ax, y, z, [0.205, 0.42, 0], [0.213, 0.12, 0.005], 0.096, 0.093);
  const foot = ellipsoid(ax - 0.217, y - 0.072, z - 0.03, 0.12, 0.105, 0.205, 2.7);
  let l = smin(leg, foot, 0.09);
  l = smax(l, 0.002 - y, 0.014);   // 足の裏は平ら
  return smin(d, l, 0.05);
}

// ---- コート
const cW = curve([[0.1, 0.65], [0.22, 0.622], [0.4, 0.578], [0.6, 0.525], [0.8, 0.479], [0.95, 0.454], [1.08, 0.437], [1.25, 0.41]]);
const cF = curve([[0.1, 0.605], [0.22, 0.59], [0.4, 0.567], [0.6, 0.534], [0.8, 0.498], [0.95, 0.47], [1.08, 0.45], [1.25, 0.42]]);
const cB = curve([[0.1, 0.545], [0.22, 0.53], [0.4, 0.515], [0.6, 0.505], [0.8, 0.492], [0.95, 0.484], [1.08, 0.482], [1.25, 0.475]]);
export const COAT = { hem: 0.198, top: 1.2, belt: 0.79, buttons: [0.87, 0.67, 0.47], edgeX: 0.098, buttonX: 0.036, thick: 0.04 };

export function coatTorso(x, y, z) {
  const w = cW(y), dz = z > 0 ? cF(y) : cB(y);
  const n = 2.12;
  const X = Math.abs(x) / w, Z = Math.abs(z) / dz;
  const r = Math.hypot(x, z) + 1e-6;
  const k = Math.pow(Math.pow(X, n) + Math.pow(Z, n), 1 / n) + 1e-6;
  const R = r / k; // この向きでの半径
  const th = Math.atan2(x, z);
  // すそに向かって大きくなる、ゆるいひだ
  const f = sstep(0.78, 0.2, y);
  const fold = f * (0.013 * Math.sin(th * 7 + 0.9 + 0.5 * Math.sin(th * 2)) + 0.008 * Math.sin(th * 11 + 2.1 + y * 1.5) + 0.006 * Math.sin(th * 4 - 1.0));
  const fr = z > 0 ? sstep(0.3, 0.12, Math.abs(x - 0.05)) : sstep(0.2, 0.07, Math.abs(x)); // 前と後ろの中央は平らに
  return (r - R - fold * (1 - 0.8 * fr)) * 0.965;
}
function box2(x, y, hx, hy, r) {
  const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
}
export function coatOuter(x, y, z) { // 中身の詰まったコートの外側の面
  let t = coatTorso(x, y, z);
  if (t > 0.45) return t;
  const [ad, as] = armParam(x, y, z);
  // そで: ひじのしわと、折り返した袖口
  const [ax, ry] = toRest(Math.abs(x), y);
  let sr = mix(0.138, 0.121, sstep(0.05, WRIST, as));
  sr += 0.0065 * Math.sin(as * 62 + 2.2 * Math.sin(z * 14)) * G(as - 0.3, 0.1) * sstep(0.12, -0.12, ax - 0.53 + (ry - 0.81) * 0.6);
  sr += 0.014 * sstep(WRIST - 0.098, WRIST - 0.088, as);
  sr -= 0.007 * G(as - (WRIST - 0.1), 0.007);
  let d = smin(t, ad - sr, mix(0.085, 0.008, sstep(0.16, 0.31, as)));   // わきから下は胴と離す
  // 肩の縫い目
  d += 0.005 * G(as - 0.115, 0.008) * sstep(0.03, 0.0, ad - sr) * sstep(0.88, 0.96, y);
  if (z > 0.1 && t < 0.12) {
    // 前の合わせ: 左が上に重なる段差
    const e = x - COAT.edgeX - 0.006 * Math.sin(y * 7);
    d -= 0.016 * sstep(0.006, -0.006, e) * sstep(-0.42, -0.06, e) ;
    d += 0.009 * G(e - 0.008, 0.008);
    d += 0.0035 * G(e + 0.026, 0.0055);              // ふちのステッチ
    // ポケット（ふた付き）
    const px = Math.abs(x) - 0.318, py = y - 0.452 - 0.12 * px;
    const pk = box2(px, py, 0.098, 0.088, 0.032);
    d -= 0.013 * sstep(0.007, -0.007, pk);
    d += 0.005 * G(pk - 0.009, 0.007);
    const fl = box2(px, py - 0.073, 0.106, 0.031, 0.02);
    d -= 0.012 * sstep(0.006, -0.006, fl);
    d += 0.0045 * G(fl - 0.008, 0.006);
  }
  if (z < -0.1 && t < 0.12) {
    // 後ろ: 短いベルトと、下に開くひだ
    const bl = box2(x, y - COAT.belt, 0.2, 0.034, 0.03);
    d -= 0.0105 * sstep(0.007, -0.007, bl);
    d += 0.005 * G(bl - 0.009, 0.007);
    const pl = sstep(COAT.belt - 0.045, COAT.belt - 0.115, y);
    d += pl * (0.013 + 0.02 * sstep(0.6, 0.2, y)) * G(x, 0.013 + 0.012 * sstep(0.6, 0.2, y));
  }
  return d - 0.0035 * noise(x * 7, y * 7, z * 7);
}
// 影を落とす用の、中身の詰まった簡単なコート
export function coatSolid(x, y, z) {
  const o = coatOuter(x, y, z), [ad, as] = armParam(x, y, z), isArm = sstep(0.02, -0.02, ad - 0.19) * sstep(0.35, 0.45, as);
  return smax(smax(smax(o, mix(-1, as - WRIST, isArm), 0.03), COAT.hem - y, 0.03), y - COAT.top, 0.03);
}
export function coatHem(x, y, z) { // すその高さ。前の合わせだけ小さく切れ込む
  const e = Math.abs(x - COAT.edgeX - 0.004);
  const back = z < -0.1 ? 0.03 * sstep(0.03, 0, Math.abs(x)) : 0;
  return COAT.hem + (z > 0.1 ? 0.02 * sstep(0.04, 0.0, e) : 0) + back + 0.006 * Math.sin(Math.atan2(x, z) * 3 + 1);
}
export function coat(x, y, z) {
  const o = coatOuter(x, y, z);
  if (o > 0.3) return o;
  const [ad, as] = armParam(x, y, z);
  const h = COAT.thick / 2;
  let d = Math.abs(o + h) - h;
  // そでは手首で、胴はすそと首で切る。肩の中の余計な壁は残っても見えない
  const sleeveCut = as - (WRIST - 0.012);
  const isArm = sstep(0.02, -0.02, ad - 0.19) * sstep(0.35, 0.45, as);
  d = smax(d, mix(-1, sleeveCut, isArm), 0.022);
  d = smax(d, coatHem(x, y, z) - y, 0.026);
  d = smax(d, y - COAT.top, 0.02);
  return d;
}
// 体の点がコートに隠れているか（隠れた所に毛を生やさないため）
export function underCoat(x, y, z) {
  const o = coatOuter(x, y, z), [ad, as] = armParam(x, y, z);
  if (y < COAT.hem - 0.02 || y > COAT.top) return false;
  if (as > WRIST - 0.045 && ad < 0.2) return false;
  return o < 0.0;
}

export function grad(f, x, y, z, h = 0.003) {
  const gx = f(x + h, y, z) - f(x - h, y, z), gy = f(x, y + h, z) - f(x, y - h, z), gz = f(x, y, z + h) - f(x, y, z - h);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l, l / (2 * h)];
}

// ---- 骨の重み。part: 0 体, 1 コート, 2 マフラーの輪, 3 マフラーの垂れ
export function boneWeights(x, y, z, part) {
  const w = new Map(), add = (b, v) => { if (v > 1e-3) w.set(b, (w.get(b) || 0) + v); };
  const L = x >= 0;
  if (part === 3) {
    const a = sstep(1.1, 0.96, y), b = sstep(0.9, 0.75, y), c = sstep(1.2, 1.1, y);
    add(BONE.chest, 1 - c); add(BONE.tail1, c * (1 - a)); add(BONE.tail2, a * (1 - b)); add(BONE.tail3, a * b);
  } else {
    let arm = 0, as = 0;
    if (part < 2) {
      const ap = armParam(x, y, z); as = ap[1];
      const dArm = ap[0] - (part ? 0.128 : 0.086), dT = part ? coatTorso(x, y, z) : Math.min(ellipsoid(x, y - 0.74, z - 0.01, 0.415, 0.5, 0.405, 2.1), headBase(x, y, z));
      const k = mix(0.08, 0.006, sstep(0.18, 0.32, as)); // わきから下は、そでと胴をはっきり分ける
      arm = sstep(-k, k, dT - dArm) * sstep(0.02, 0.18, as);
    }
    const f = sstep(WRIST * 0.5, WRIST * 0.8, as), h = sstep(WRIST - 0.06, WRIST + 0.03, as);
    add(L ? BONE.armL : BONE.armR, arm * (1 - f)); add(L ? BONE.foreL : BONE.foreR, arm * f * (1 - h)); add(L ? BONE.handL : BONE.handR, arm * f * h);
    let r = 1 - arm;
    if (part === 0) {
      const leg = sstep(0.42, 0.24, y) * sstep(0.0, 0.05, Math.abs(x)) * r, ft = sstep(0.2, 0.08, y);
      add(L ? BONE.legL : BONE.legR, leg * (1 - ft)); add(L ? BONE.footL : BONE.footR, leg * ft); r -= leg;
    }
    if (part === 1) {
      const k = 0.7 * sstep(0.62, 0.24, y) * r, n = Math.hypot(x, z) + 1e-6, cx = x / n, cz = z / n;
      add(cz > 0 ? BONE.skirtF : BONE.skirtB, k * cz * cz); add(cx > 0 ? BONE.skirtL : BONE.skirtR, k * cx * cx); r -= k;
    }
    const s1 = sstep(0.42, 0.68, y), s2 = sstep(0.7, 1.0, y), s3 = part === 1 ? 0 : sstep(1.08, 1.28, y) * (part === 2 ? 0.75 : 1);
    add(BONE.hips, r * (1 - s1)); add(BONE.spine, r * s1 * (1 - s2)); add(BONE.chest, r * s1 * s2 * (1 - s3)); add(BONE.head, r * s1 * s2 * s3);
  }
  const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
  while (top.length < 4) top.push([0, 0]);
  const sum = top.reduce((s, t) => s + t[1], 0) || 1;
  const wi = top.map(t => Math.round(t[1] / sum * 255)); wi[0] += 255 - wi.reduce((a, b) => a + b, 0);
  return { b: top.map(t => t[0]), w: wi };
}
