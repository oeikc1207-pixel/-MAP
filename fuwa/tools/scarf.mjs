// 二重に巻いたニットマフラー。帯の面 → 編み目（V字の毛糸）の並び、の順に作る。
import { clamp, mix, sstep, noise, body, coatOuter, coatHem, COAT } from './shape.mjs';

const PI = Math.PI, TAU = PI * 2;
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const add = (a, b, s = 1) => a.map((c, i) => c + b[i] * s);
const sub = (a, b) => a.map((c, i) => c - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const solid = (x, y, z) => {
  let d = body(x, y, z);
  if (y < COAT.top) d = Math.min(d, coatOuter(x, y, z));
  return d;
};
// 外から内へ進んで、表面までの半径を測る
function surfR(th, y, from = 0.85) {
  let r = from; const s = Math.sin(th), c = Math.cos(th);
  for (let i = 0; i < 60; i++) { const d = solid(r * s, y, r * c); if (d < 0.0015) break; r -= Math.max(d * 0.8, 0.001); }
  return r;
}
function blur(a, sigma, loop = true) {
  const n = a.length, R = Math.ceil(sigma * 3), out = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, w = 0;
    for (let k = -R; k <= R; k++) { const j = loop ? (i + k + n * 4) % n : clamp(i + k, 0, n - 1), g = Math.exp(-k * k / (2 * sigma * sigma)); s += a[j] * g; w += g; }
    out[i] = s / w;
  }
  return out;
}
const sp = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

// 断面（角の丸い平たい楕円）を、周の長さで等間隔に引けるようにする
function section(a, b) {
  const N = 256, pts = [], L = [0];
  for (let i = 0; i <= N; i++) { const t = -PI + TAU * i / N; pts.push([a * sp(Math.cos(t), 0.72), b * sp(Math.sin(t), 0.86)]); }
  for (let i = 1; i <= N; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { per: L[N], at(u) { const s = (u - Math.floor(u)) * L[N]; let i = 1; while (L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [mix(pts[i - 1][0], pts[i][0], t), mix(pts[i - 1][1], pts[i][1], t)]; } };
}

function makeRing({ y0, tilt, phase, a, b, push, seed, under, bump = 0 }) {
  const N = 240, rows = [];
  for (let i = 0; i < N; i++) {
    const th = TAU * i / N;
    const dt = Math.atan2(Math.sin(th + 0.27), Math.cos(th + 0.27)), gb = Math.exp(-dt * dt / 0.06);
    const y = y0 + tilt * Math.cos(th - phase) + 0.006 * Math.sin(th * 3 + seed) - bump * 0.4 * gb;
    const us = [-0.8, -0.4, 0, 0.4, 0.8], rs = us.map(u => Math.max(surfR(th, y + u * b), under ? under.outer(th, y + u * b) : 0));
    // 接触面の傾き（最小二乗）と、食い込まない最小の半径
    let sl = 0; us.forEach((u, k) => { sl += u * b * rs[k]; }); sl /= us.reduce((s, u) => s + (u * b) ** 2, 0);
    sl = clamp(sl * 0.6, -0.4, 0.4);
    const r0 = Math.max(...us.map((u, k) => rs[k] - sl * u * b));
    rows.push([r0 + bump * gb, sl, y]); // 垂れの付け根の上にかぶさる分だけ、ふくらませる
  }
  const R = blur(rows.map(r => r[0]), 5), S = blur(rows.map(r => r[1]), 8), Y = rows.map(r => r[2]);
  const at = (arr, th) => { let t = ((th / TAU) % 1 + 1) % 1 * N; const i = Math.floor(t); return mix(arr[i % N], arr[(i + 1) % N], t - i); };
  const sec = section(a, b);
  const pos = (th, u) => {
    const [n, h] = sec.at(u), er = [Math.sin(th), 0, Math.cos(th)], sl = at(S, th), il = 1 / Math.hypot(1, sl);
    const U = [er[0] * sl * il, il, er[2] * sl * il], Nn = [er[0] * il, -sl * il, er[2] * il];
    const v = h / b, outer = clamp(n / a, 0, 1);
    // ふんわりしたたるみ・しわ
    const fold = outer * (0.013 * Math.sin(v * 3.6 + 1.6 * noise(Math.sin(th) * 1.7, Math.cos(th) * 1.7, seed) * 2.2 + seed) + 0.007 * noise(Math.sin(th) * 5, v * 1.2, Math.cos(th) * 5 + seed));
    const c = [er[0] * (at(R, th) + push + a * 0.8), at(Y, th), er[2] * (at(R, th) + push + a * 0.8)];
    const hh = h * (1 + 0.07 * noise(Math.sin(th) * 2.3, seed + 4, Math.cos(th) * 2.3));
    return add(add(c, U, hh), Nn, n + fold);
  };
  return {
    kind: 2, pos, sec, len: TAU * (R.reduce((s, r) => s + r, 0) / N + push + a), loop: true, t: s => s * TAU,
    outer(th, y) { const dy = (y - at(Y, th)) / b; return Math.abs(dy) > 1.05 ? 0 : at(R, th) + push + a * 1.7 * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(dy)), 3)), 0.5); },
    centers() { const o = []; for (let i = 0; i < 150; i++) for (let k = -2; k <= 2; k++) { const th = TAU * i / 150, sl = at(S, th), er = [Math.sin(th), Math.cos(th)], h = k / 2 * (b - a), r = at(R, th) + push + a * 0.8 + sl * h; o.push([er[0] * r, at(Y, th) + h, er[1] * r, a]); } return o; },
  };
}

function makeTail(ringB, ringA, { a, b0, b1, y0, y1, x0, x1 }) {
  const N = 120, X = [], Y = [], Z = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, y = mix(y0, y1, s), x = mix(x0, x1, sstep(0, 0.9, s)) + 0.008 * Math.sin(s * 5 + 0.6);
    let z = 0;
    for (const dx of [-0.05, 0, 0.05]) {
      let r = 0.9; for (let k = 0; k < 70; k++) { const d = solid(x + dx, y, r); if (d < 0.0015) break; r -= Math.max(d * 0.8, 0.001); }
      const th = Math.atan2(x + dx, r); r = Math.max(r, ringB.outer(th, y) * Math.cos(th));
      const ra = ringA.outer(th, y); if (ra) r = Math.min(r, ra * Math.cos(th) - 0.07);
      z = Math.max(z, r);
    }
    X.push(x); Y.push(y); Z.push(z);
  }
  // 輪を越えたら、内側に急に落ちず自然に垂れる
  const ds = (y0 - y1) / N;
  for (let i = 1; i <= N; i++) Z[i] = Math.max(Z[i], Z[i - 1] - ds * 1.25);
  for (let i = N - 1; i >= 0; i--) Z[i] = Math.max(Z[i], Z[i + 1] - ds * 2.2);
  const Zs = blur(Z, 5, false);
  const at = (arr, s) => { const t = clamp(s, 0, 1) * N, i = Math.min(N - 1, Math.floor(t)); return mix(arr[i], arr[i + 1], t - i); };
  const C = s => { const e = s > 1 ? s - 1 : s < 0 ? s : 0; return [at(X, s), at(Y, s) - e * (y0 - y1), at(Zs, s) + a * 0.72]; };
  const width = s => mix(b0, b1, sstep(0.08, 0.45, s)) * (1 + 0.03 * Math.sin(s * 9));
  const sec = section(a, b1);
  const frame = s => {
    const T = norm(sub(C(s + 0.01), C(s - 0.01))), c = C(s), yaw = Math.atan2(c[0], c[2]) * 0.7;
    let W = [Math.cos(yaw), 0, -Math.sin(yaw)]; const Nn = norm(cross(W, T).map(v => -v)); const Nf = Nn[2] < 0 ? Nn.map(v => -v) : Nn; W = norm(cross(T, Nf).map(v => -v));
    if (W[0] < 0) W = W.map(v => -v);
    return { T, W, N: Nf, c };
  };
  const pos = (s, u) => {
    const [n, h] = sec.at(u), f = frame(s), w = width(s) / b1, v = h / b1, o = clamp(n / a * 0.5 + 0.5, 0, 1);
    const curl = 0.012 * (v * v) * -1 + 0.007 * noise(v * 1.3, s * 6, 3.3) + 0.01 * Math.sin(v * 3 + 0.8) * sstep(0.35, 0.05, s);
    return add(add(f.c, f.W, h * w), f.N, n + curl * o);
  };
  return {
    kind: 3, pos, sec, len: Math.abs(y0 - y1) * 1.04, loop: false, t: s => s, frame, width,
    centers() { const o = []; for (let i = 0; i <= 60; i++) for (let k = -3; k <= 3; k++) { const f = frame(i / 60), p = add(f.c, f.W, k / 3 * (width(i / 60) - a)); o.push([...p, a]); } return o; },
  };
}

export function buildScarf(rand) {
  const ringA = makeRing({ y0: 1.203, tilt: 0.014, phase: 2.55, a: 0.035, b: 0.043, push: -0.038, seed: 1.7, bump: 0.034 });
  const ringB = makeRing({ y0: 1.132, tilt: 0.016, phase: 3.6, a: 0.037, b: 0.046, push: -0.044, seed: 5.2, under: { outer: (t, y) => ringA.outer(t, y) - 0.045 } });
  const tail = makeTail(ringB, ringA, { a: 0.026, b0: 0.062, b1: 0.076, y0: 1.2, y1: 0.63, x0: -0.125, x1: -0.18 });
  const parts = [ringA, ringB, tail];

  // 下地のチューブ
  const V = [], I = [], K = [];
  for (const p of parts) {
    const nu = 18, ns = p.loop ? 110 : 40, base = V.length, un = p.loop ? ns : ns + 1;
    for (let i = 0; i < un; i++) for (let j = 0; j < nu; j++) { V.push(p.pos(p.t(i / ns), j / nu)); K.push(p.kind); }
    const id = (i, j) => base + (p.loop ? i % ns : i) * nu + (j % nu);
    const c0 = p.pos(p.t(0.3), 0.5), dS = sub(p.pos(p.t(0.301), 0.5), c0), dU = sub(p.pos(p.t(0.3), 0.51), c0), cc = p.loop ? [0, c0[1], 0] : add(c0, [0, 0, -1]);
    const flip = dot(cross(dS, dU), sub(c0, cc)) < 0;
    for (let i = 0; i < ns; i++) for (let j = 0; j < nu; j++) {
      const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
      if (flip) I.push(q[0], q[2], q[1], q[0], q[3], q[2]); else I.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    if (!p.loop) { // 端のふた
      const c = V.length; V.push(p.frame(1).c); K.push(3);
      for (let j = 0; j < nu; j++) { const x = id(ns, j), y = id(ns, j + 1); flip ? I.push(c, y, x) : I.push(c, x, y); }
    }
  }

  // 編み目。1目 = V字の2本の毛糸
  const legs = []; // {p, d(長い軸), n, len, rad, ao(畝の谷), bend, kind}
  const WALE = 0.0222, ROW = 0.0198;
  for (const p of parts) {
    const nw = Math.round(p.sec.per / WALE / 4) * 4, nr = Math.round(p.len / ROW), wale = p.sec.per / nw;
    for (let j = 0; j < nw; j++) {
      const rib = ((j + 1) % 4) < 2 ? 1 : 0;
      for (let i = 0; i < nr; i++) {
        const s = p.t((i + 0.5) / nr), u = (j + 0.5) / nw, e = 0.35 / nr, eu = 0.35 / nw;
        const c = p.pos(s, u), T = norm(sub(p.pos(p.t((i + 0.5) / nr + e), u), p.pos(p.t((i + 0.5) / nr - e), u)));
        const Au = sub(p.pos(s, u + eu), p.pos(s, u - eu)), wl = Math.hypot(...Au) / (0.7 / nw) / nw, A = norm(Au);
        let n = norm(cross(T, A)); const inside = p.loop ? [0, c[1], 0] : p.frame((i + 0.5) / nr).c;
        // 断面の中心から外向き
        const cs = p.loop ? (() => { const m = p.pos(s, 0.0), q = p.pos(s, 0.5); return m.map((v, k) => (v + q[k]) / 2); })() : inside;
        if (dot(n, sub(c, cs)) < 0) n = n.map(v => -v);
        if (p.loop) { const er = norm([c[0], 0, c[2]]); if (dot(n, er) < -0.45) continue; } else if (n[2] < -0.75) continue;
        const jit = () => (rand() - 0.5);
        const lift = (rib ? 0.0045 : -0.0035) + jit() * 0.002;
        for (const sd of [-1, 1]) {
          const ang = 0.44 + jit() * 0.12;
          const d = norm(add(T.map(v => v * Math.cos(ang)), A, sd * Math.sin(ang)));
          const q = add(add(add(c, A, sd * wl * 0.245), n, lift), T, jit() * 0.002);
          legs.push({ p: q, d, n, len: ROW * (1.16 + jit() * 0.1), rad: wl * (0.35 + jit() * 0.04), ao: rib ? 1 : 0.7, bend: 0.0042, kind: p.kind });
        }
      }
    }
  }
  // 房（フリンジ）
  const f = tail.frame(1.0), w = tail.width(1);
  const NT = 8;
  for (let k = 0; k < NT; k++) {
    const x = ((k + 0.5) / NT * 2 - 1) * (w - 0.008), base = add(add(f.c, f.W, x), f.T, -0.002);
    legs.push({ p: add(base, f.T, 0.006), d: f.W, n: f.N, len: 0.0105, rad: 0.0085, ao: 1, bend: 0.0, kind: 3 });
    const TL = 0.04 + rand() * 0.012, sw = (rand() - 0.5) * 0.22; // 房ごとに、長さと向きを変える
    for (let m = 0; m < 9; m++) {
      const j = () => rand() - 0.5, L = TL + rand() * 0.007;
      const d = norm(add(add(f.T, f.W, j() * 0.3 + x * 0.7 + sw), f.N, j() * 0.36 - 0.02));
      const o = add(add(base, f.W, j() * 0.011), f.N, j() * 0.018);
      legs.push({ p: add(o, d, L + 0.004), d, n: f.N, len: L, rad: 0.0032, ao: 0.95, bend: j() * 0.012, kind: 3 });
    }
  }
  return { V, I, K, legs, centers: parts.flatMap(p => p.centers()) };
}
