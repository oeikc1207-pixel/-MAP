// 白いスタジオの光。向きごとの明るさを、9個の数（球面調和関数）にまとめて軽く計算する。
import * as THREE from 'three';

export const LIGHT = {
  dir: [0.64, 0.76, 0.74], key: [0.60, 0.575, 0.535], spread: 0.13,
  env(x, y, z) {
    const s = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    let e = 0.51 + 0.26 * s(-0.2, 1, y);                         // 天井ほど明るい
    e += 0.20 * s(0.0, 1, x) - 0.05 * s(0.0, 1, -x);             // 右が明るく、左が少し暗い
    e += 0.12 * s(0.2, 1, z) + 0.10 * s(0.3, 1, -z);
    const fl = s(0.05, -0.5, y); e = e * (1 - fl) + 0.40 * fl;   // 白い床の照り返し
    const w = Math.min(1, 0.75 * s(0.1, 1, -x) + 0.8 * fl + 0.3 * s(0.3, -0.6, y)); // 影になる側ほど、桃色がかった照り返し
    return [e * (1 + 0.03 * w), e * (0.985 - 0.045 * w), e * (0.965 - 0.105 * w)];
  },
};

export function computeSH(env) {
  const B = [() => 1, (x, y) => y, (x, y, z) => z, x => x, (x, y) => x * y, (x, y, z) => y * z, (x, y, z) => 3 * z * z - 1, (x, y, z) => x * z, (x, y) => x * x - y * y];
  const A = [1, 2 / 3, 2 / 3, 2 / 3, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4], c = B.map(() => [0, 0, 0]), n2 = B.map(() => 0), N = 4096;
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), t = i * 2.399963, x = r * Math.cos(t), z = r * Math.sin(t), e = env(x, y, z); B.forEach((f, k) => { const v = f(x, y, z); n2[k] += v * v; for (let q = 0; q < 3; q++) c[k][q] += e[q] * v; }); }
  return c.map((v, k) => new THREE.Vector3(...v.map(q => q / n2[k] * A[k])));
}
