// 太い毛糸の幅広マフラー。首にひと回しして前で交差し、2本の端が垂れる。
// 帯の面 → 編み目（V字の毛糸）の並び、の順に作る。
import { clamp, mix, sstep, noise, body, coatOuter, coatTop } from './shape.mjs';

const TAU = Math.PI * 2;
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const add = (a, b, s = 1) => a.map((c, i) => c + b[i] * s);
const sub = (a, b) => a.map((c, i) => c - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const solid = (x, y, z) => { let d = body(x, y, z); if (y < coatTop(z)) d = Math.min(d, coatOuter(x, y, z)); return d; };

// 点を通るなめらかな曲線。pts: [位置, 値...]
function spline(pts) {
  const n = pts.length, X = pts.map(p => p[0]);
  return x => { x = clamp(x, X[0], X[n - 1]); let i = 0; while (i < n - 2 && x > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (x - X[i]) / h;
    return pts[0].slice(1).map((_, k) => { k++; const d = j => j <= 0 ? (pts[1][k] - pts[0][k]) / (X[1] - X[0]) : j >= n - 1 ? (pts[n - 1][k] - pts[n - 2][k]) / (X[n - 1] - X[n - 2]) : (pts[j + 1][k] - pts[j - 1][k]) / (X[j + 1] - X[j - 1]);
      const a = pts[i][k], b = pts[i + 1][k], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * d(i) + (3 * t2 - 2 * t3) * b + (t3 - t2) * h * d(i + 1); }); };
}
const blur = (a, s) => a.map((_, i) => { let v = 0, w = 0; for (let k = -Math.ceil(s * 3); k <= s * 3; k++) { const g = Math.exp(-k * k / (2 * s * s)); v += a[clamp(i + k, 0, a.length - 1)] * g; w += g; } return v / w; });

// 断面（ふっくらした平たい帯）を、周の長さで等間隔に引けるようにする
function section(a, b) {
  const N = 256, sp = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p), pts = [], L = [0];
  for (let i = 0; i <= N; i++) { const t = -Math.PI + TAU * i / N; pts.push([a * sp(Math.cos(t), 0.62), b * sp(Math.sin(t), 0.9)]); }
  for (let i = 1; i <= N; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { per: L[N], at(u) { const s = (u - Math.floor(u)) * L[N]; let i = 1; while (L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [mix(pts[i - 1][0], pts[i][0], t), mix(pts[i - 1][1], pts[i][1], t)]; } };
}

// ---- 首に巻く帯。右前（垂れの下）から後ろを回って、左前から中央へ下がってくる
function neckBand() {
  const a = 0.037, b = 0.13, t0 = 0.26, t1 = TAU + 0.2, N = 260;
  const Y = spline([[0.26, 1.105], [0.6, 1.135], [1.0, 1.17], [1.57, 1.193], [2.4, 1.197], [3.14, 1.195], [3.9, 1.195], [4.71, 1.185], [5.3, 1.14], [5.85, 1.075], [6.28, 1.035], [6.6, 1.01]]);
  const surfR = (th, y) => { let r = 0.95; const s = Math.sin(th), c = Math.cos(th); for (let i = 0; i < 70; i++) { const d = solid(r * s, y, r * c); if (d < 0.0015) break; r -= Math.max(d * 0.8, 0.001); } return r; };
  let R = [], SL = [];
  for (let i = 0; i <= N; i++) {
    const th = mix(t0, t1, i / N), y = Y(th)[0], us = [-0.85, -0.45, 0, 0.45, 0.85], rs = us.map(u => surfR(th, y + u * b));
    let sl = 0, w = 0; us.forEach((u, k) => { sl += u * b * rs[k]; w += (u * b) ** 2; }); sl = clamp(sl / w * 0.85, -0.75, 0.45);
    R.push(Math.max(...us.map((u, k) => rs[k] - sl * u * b))); SL.push(sl);
  }
  R = blur(R, 6); SL = blur(SL, 9);
  const at = (A, s) => { const t = clamp(s, 0, 1) * N, i = Math.min(N - 1, Math.floor(t)); return mix(A[i], A[i + 1], t - i); };
  const C = s => { const th = mix(t0, t1, s), r = at(R, s) + a * mix(0.5, -0.8, sstep(0.35, -0.75, Math.cos(th))) + 0.012 * Math.exp(-((th - 5.9) ** 2) / 0.12); return [Math.sin(th) * r, Y(clamp(th, t0, 6.6))[0], Math.cos(th) * r]; };
  const frame = s => { const T = norm(sub(C(s + 0.004), C(s - 0.004))), th = mix(t0, t1, s), sl = at(SL, s), er = [Math.sin(th), 0, Math.cos(th)]; let n = norm([er[0], -sl, er[2]]); n = norm(add(n, T, -dot(n, T))); return { T, N: n, W: norm(cross(n, T)), c: C(s) }; };
  const sec = section(a, b);
  const pos = (s, u) => { const [n, h] = sec.at(u), f = frame(s), v = h / b, o = clamp(n / a, 0, 1), W = f.W[1] < 0 ? f.W.map(k => -k) : f.W, th = mix(t0, t1, s);
    const fold = o * (0.015 * Math.sin(v * 2.6 + 1.5 * noise(Math.sin(th) * 1.4, Math.cos(th) * 1.4, 2) + 0.6) + 0.011 * noise(Math.sin(th) * 4, v * 1.3, Math.cos(th) * 4)); return add(add(f.c, W, h), f.N, n + fold); };
  let len = 0; for (let i = 0; i < 200; i++) len += Math.hypot(...sub(C((i + 1) / 200), C(i / 200)));
  return { kind: 2, a, b, pos, frame, sec, len, end: false };
}

// ---- 前から見た高さの地図（x, y → いちばん手前の z）。垂れは、この上に布のように乗せる
const GX = 151, GY = 116, H0 = 0.01, X0 = -0.75, Y0 = 0.3;
function heightMap() { const m = new Float32Array(GX * GY); for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const x = X0 + i * H0, y = Y0 + j * H0; let z = 1; for (let k = 0; k < 70 && z > 0; k++) { const d = solid(x, y, z); if (d < 0.0015) break; z -= Math.max(d * 0.8, 0.002); } m[j * GX + i] = Math.max(z, 0); } return m; }
function splat(m, p, n = 700) { const o = m.slice(); for (let i = 0; i <= n; i++) for (let k = 0; k < 64; k++) { const [x, y, z] = p.pos(i / n, k / 64); if (z < 0) continue; const a = (x - X0) / H0, b = (y - Y0) / H0; for (const q of [Math.floor(a), Math.ceil(a)]) for (const r of [Math.floor(b), Math.ceil(b)]) if (q >= 0 && r >= 0 && q < GX && r < GY && o[r * GX + q] < z) o[r * GX + q] = z; } return o; }
function soften(m, drop, s, side = 9) { // drop, side: 布が下・横へ落ちこめる急さの上限
  const o = m.slice(); for (let j = GY - 2; j >= 0; j--) for (let i = 0; i < GX; i++) o[j * GX + i] = Math.max(o[j * GX + i], o[(j + 1) * GX + i] - H0 * drop);
  const mid = Math.round(-X0 / H0); for (let j = 0; j < GY; j++) { for (let i = mid; i < GX - 1; i++) o[j * GX + i + 1] = Math.max(o[j * GX + i + 1], o[j * GX + i] - H0 * side); for (let i = mid; i > 0; i--) o[j * GX + i - 1] = Math.max(o[j * GX + i - 1], o[j * GX + i] - H0 * side); }
  const R = Math.ceil(s * 2.5), pass = (src, dx, dy) => { const t = new Float32Array(GX * GY); for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { let v = 0, w = 0; for (let k = -R; k <= R; k++) { const g = Math.exp(-k * k / (2 * s * s)); v += src[clamp(j + dy * k, 0, GY - 1) * GX + clamp(i + dx * k, 0, GX - 1)] * g; w += g; } t[j * GX + i] = v / w; } return t; };
  return pass(pass(o, 1, 0), 0, 1);
}
const sample = m => (x, y) => { const a = clamp((x - X0) / H0, 0, GX - 1.001), b = clamp((y - Y0) / H0, 0, GY - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, q = j * GX + i; return mix(mix(m[q], m[q + 1], u), mix(m[q + GX], m[q + GX + 1], u), v); };

function tail(map, kind, a, path, sink = () => 0, skew = null) { // path: [x, y, 半分の幅]。skew: 横方向の角度を直接決める（折り返しは斜めになる）
  const Z = sample(map), acc = [0]; for (let i = 1; i < path.length; i++) acc.push(acc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const len = acc.at(-1), S = spline(path.map((p, i) => [acc[i] / len, ...p])), b = Math.max(...path.map(p => p[2])), sec = section(a, b);
  const C = s => { const e = s > 1 ? s - 1 : 0, p = S(s); if (!e) return p; const q = S(0.98); return [p[0] + (p[0] - q[0]) * e / 0.02, p[1] + (p[1] - q[1]) * e / 0.02, p[2]]; };
  const nor = (x, y) => norm([-(Z(x + 0.02, y) - Z(x - 0.02, y)) / 0.04, -(Z(x, y + 0.02) - Z(x, y - 0.02)) / 0.04, 1]);
  const pos = (s, u) => { const [n, h] = sec.at(u), c = C(s), p = S(Math.min(1, s + 0.02)), q = S(Math.max(0, Math.min(1, s + 0.02) - 0.04)), l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, wx = skew ? Math.cos(skew(s)) : -(p[1] - q[1]) / l, wy = skew ? Math.sin(skew(s)) : (p[0] - q[0]) / l, k = h * c[2] / b, x = c[0] + wx * k, y = c[1] + wy * k, N = nor(x, y), v = h / b;
    return add([x, y, Z(x, y)], N, a * 1.05 + n + sink(s) + clamp(n / a * 0.5 + 0.5, 0, 1) * (0.006 * noise(v * 1.4, s * 4, kind) - 0.006 * v * v)); };
  const frame = s => { const c0 = pos(s, 0.0), c1 = pos(s, 0.5), c = c0.map((v, i) => (v + c1[i]) / 2), T = norm(sub(pos(s + 0.01, 0.5), pos(s - 0.01, 0.5))), N = nor(c[0], c[1]); return { T, N, W: norm(cross(N, T)), c }; };
  return { kind, a, b, pos, frame, sec, len: len * 1.04, end: true, width: s => C(s)[2] };
}

export function buildScarf(rand) {
  const band = neckBand(), h0 = heightMap();
  const right = tail(soften(h0, 9, 1.5), 4, 0.028, [[-0.12, 1.08, 0.115], [-0.17, 0.955, 0.122], [-0.245, 0.77, 0.127], [-0.322, 0.585, 0.127]], s => -0.05 * (1 - sstep(0.2, 0.5, s)));
  const h1 = soften(splat(splat(h0, right, 200), band), 0.7, 3.4, 0.5);
  const left = tail(h1, 3, 0.031, [[0.03, 1.225, 0.15], [0.1, 1.105, 0.146], [0.182, 0.955, 0.132], [0.25, 0.82, 0.122], [0.31, 0.7, 0.118]], s => -0.085 * (1 - Math.min(1, s / 0.13)) ** 2, s => mix(0.02, 0.3, sstep(0, 0.8, s)));
  const parts = [band, right, left];

  // 下地の帯
  const V = [], I = [], K = [], centers = [];
  const inset = (p, s, u) => { const c = p.pos(s, u), t = sub(p.pos(s, u + 0.02), p.pos(s, u - 0.02)), f = p.frame(s); let n = norm(cross(t, f.T)); if (dot(n, sub(c, f.c)) < 0) n = n.map(v => -v); return add(c, n, -0.0125); }; // 編み目より少し内側に置いて、はみ出さないようにする
  for (const p of parts) {
    const nu = 18, ns = p.end ? 44 : 120, base = V.length;
    for (let i = 0; i <= ns; i++) for (let j = 0; j < nu; j++) { V.push(inset(p, i / ns, j / nu)); K.push(p.kind); }
    const id = (i, j) => base + i * nu + (j % nu), c0 = p.pos(0.5, 0.5), c1 = p.pos(0.5, 0), flip = dot(cross(sub(p.pos(0.501, 0.5), c0), sub(p.pos(0.5, 0.51), c0)), sub(c0, c1)) < 0;
    for (let i = 0; i < ns; i++) for (let j = 0; j < nu; j++) { const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]; if (flip) I.push(q[0], q[2], q[1], q[0], q[3], q[2]); else I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    if (p.end) { const c = V.length; V.push(p.frame(1).c); K.push(p.kind); for (let j = 0; j < nu; j++) { const x = id(ns, j), y = id(ns, j + 1); flip ? I.push(c, y, x) : I.push(c, x, y); } }
    const m = p.end ? 60 : 160; for (let i = 0; i <= m; i++) for (let k = 0; k <= 8; k++) { const t = 0.29 + k / 8 * 0.42, A = p.pos(i / m, t), B = p.pos(i / m, 1.5 - t); centers.push([...A.map((v, q) => (v + B[q]) / 2), p.a * 0.9]); }
  }

  // 編み目。1目 = V字の2本の毛糸
  const legs = [], WALE = 0.0362, ROW = 0.031, jit = () => rand() - 0.5;
  for (const p of parts) {
    const nw = Math.round(p.sec.per / WALE / 2) * 2, nr = Math.round(p.len / ROW), e = 0.35 / nr, eu = 0.35 / nw;
    for (let j = 0; j < nw; j++) for (let i = 0; i < nr; i++) {
      const s = (i + 0.5) / nr, u = (j + 0.5) / nw, c = p.pos(s, u), Tu = sub(p.pos(s + e, u), p.pos(s - e, u)), row = clamp(Math.hypot(...Tu) / 0.7, ROW * 0.9, ROW * 1.7), T = norm(Tu), Au = sub(p.pos(s, u + eu), p.pos(s, u - eu)), f = p.frame(s);
      let n = norm(cross(T, Au)); const A = norm(add(Au, T, -dot(Au, T))), wl = Math.abs(dot(Au, A)) / 0.7; if (dot(n, sub(c, f.c)) < 0) n = n.map(v => -v);
      if (dot(n, f.N) < -0.88) continue; // 体に接する側は見えない
      const lift = jit() * 0.006, big = 1 + jit() * 0.18, tw = jit() * 0.13;
      for (const sd of [-1, 1]) {
        const ang = 0.41 + jit() * 0.19 + sd * tw, d = norm(add(T.map(v => v * Math.cos(ang)), A, sd * Math.sin(ang)));
        legs.push({ p: add(add(add(c, A, sd * wl * 0.235), n, lift), T, jit() * 0.007), d, n, len: row * (1.06 + jit() * 0.18), rad: clamp(wl, WALE * 0.8, WALE * 1.5) * (0.275 + jit() * 0.05) * big, ao: p.kind === 4 ? mix(0.62, 1, sstep(0.3, 0.5, s)) : 1, bend: 0.0095, kind: p.kind });
      }
    }
    if (p.end) { // 編み終わりのふち: 端の厚みを包む、太めの1段
      const w = p.width(1), m = Math.round(w * 2 / 0.027), edge = v => { const u = 0.25 + v * 0.5, A = p.pos(1, u), B = p.pos(1, 1.5 - u); return A.map((k, q) => (k + B[q]) / 2); }, f = p.frame(1);
      for (let i = 0; i < m; i++) { const a = edge(0.04 + 0.92 * i / m), b = edge(0.04 + 0.92 * (i + 1) / m), d = sub(b, a), l = Math.hypot(...d); legs.push({ p: add(add(a, d, 0.5), f.T, 0.002), d: norm(add(norm(d), f.N, 0.38 + jit() * 0.12)), n: norm(add(f.N, f.T, 0.8)), len: l * 0.95, rad: p.a * 0.56, ao: 1, bend: 0.002, kind: p.kind }); }
    }
  }
  return { V, I, K, legs, centers };
}
