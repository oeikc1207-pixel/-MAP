// 寝ている時に掛けるブランケット。寝た姿勢のふわの体の高さを測り、その上に布をぴんとかぶせる。
import * as THREE from 'three';
import { makeRig } from '../rig.js';
import { BONE } from '../dims.js';
import { applyPose, ZERO, SLEEP, sleepPose } from './pose.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = u => u * u * (3 - 2 * u), sin = Math.sin, cos = Math.cos;
const C = 0.04, X0 = -1.4, Z0 = -1.0, NX = 71, NZ = 68, EDGE = 1.05, FOOT = 1.50; // 高さの地図のます目、ベッドのはし

export function coverGeometry(pos, bi, bw, knit) { // pos/bi/bw: ふわの粗い体
  const rig = makeRig(), T = ZERO(); sleepPose(T); applyPose(rig, { ...T, y: SLEEP.y, tilt: SLEEP.tilt }, 0, SLEEP.z, 0); rig.update();
  const arms = new Set(['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'].map(n => BONE[n])), raw = new Float32Array(NX * NZ).fill(0.6), p = new THREE.Vector3(), v = new THREE.Vector3();
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const x = Math.abs(X0 + i * C), z = Z0 + k * C; raw[i + k * NX] = x > EDGE - 0.02 || z > FOOT - 0.02 ? 0.3 : z > 0.10 && x < 0.94 ? 0.68 + 0.41 * ease(clamp((z - 0.04) / 0.34, 0, 1)) : 0.68; } // マットと、足元によせた布団
  for (let n = 0; n < pos.length / 3; n++) { let a = 0; p.set(0, 0, 0); for (let k = 0; k < 4; k++) { const b = bi[n * 4 + k], w = bw[n * 4 + k] / 255; if (!w) continue; if (arms.has(b)) a += w; p.addScaledVector(v.fromArray(pos, n * 3).applyMatrix4(rig.mats[b]), w); } if (a > 0.3) continue;
    const i = Math.round((p.x - X0) / C), k = Math.round((p.z - Z0) / C); for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) { const q = i + di + (k + dk) * NX; if (i + di >= 0 && i + di < NX && k + dk >= 0 && k + dk < NZ && Math.abs(p.x) < EDGE) raw[q] = Math.max(raw[q], p.y + 0.045); } }
  // 張った膜: まわりの平均に近づけ、下の物より下がったら持ち上げる
  let H = Float32Array.from(raw, (h, q) => { const x = Math.abs(X0 + (q % NX) * C), z = Z0 + Math.floor(q / NX) * C; return x > EDGE || z > FOOT ? 0.72 : Math.max(h, 0.8); });
  for (let it = 0; it < 90; it++) { const O = H.slice(); for (let k = 0; k < NZ; k++) for (let i = 1; i < NX - 1; i++) { const q = i + k * NX, x = Math.abs(X0 + i * C), z = Z0 + k * C; if (x > EDGE) { H[q] = 0.72; continue; } if (z > FOOT) { H[q] = mix(0.90, 0.72, clamp((x - 0.7) / 0.35, 0, 1)); continue; } const up = O[q + (k ? -NX : NX)], dn = O[q + (k < NZ - 1 ? NX : -NX)]; H[q] = Math.max(raw[q], (O[q - 1] + O[q + 1] + up + dn) / 4 - 0.0012); } }
  const at = (x, z) => { const a = clamp((x - X0) / C, 0, NX - 1.001), b = clamp((z - Z0) / C, 0, NZ - 1.001), i = Math.floor(a), k = Math.floor(b), f = a - i, g = b - k, q = i + k * NX; return mix(mix(H[q], H[q + 1], f), mix(H[q + NX], H[q + NX + 1], f), g); };

  // ---- 布の面。row: 折り返しの端 → 胸のふち → 足元 → 足元の垂れ
  const zE = x => -0.16 - 0.07 * cos(x * 2.4) + 0.03 * sin(x * 5), W = 0.36, rows = [];
  for (let i = 0; i <= 18; i++) { const u = i / 18; rows.push({ z: x => zE(x) + W * (1 - u) + 0.03 * sin(x * 4 + 1) * (1 - u), o: 0.03 + 0.085 * Math.min(1, i / 1.5) + 0.028 * cos(u * 16 + 0.6) * (i > 1 ? 1 : 0), band: 1, top: 1 }); }
  for (let i = 1; i <= 5; i++) { const a = i / 6 * Math.PI; rows.push({ z: x => zE(x) - 0.055 * sin(a), o: 0.055 + 0.055 * cos(a), band: 1, top: 1 }); }
  for (let i = 0; i <= 40; i++) { const u = i / 40; rows.push({ z: x => mix(zE(x), FOOT, u), o: 0.0, band: 0, top: 1 - u }); }
  for (let i = 1; i <= 9; i++) rows.push({ z: () => FOOT, o: 0, down: i / 7, top: 0, band: 0 });
  const NU = 72, SX = 0.79, P = [], M = [], UV = [], I = []; let t = 0;
  const point = (s, r, o) => { const a = Math.abs(s), sg = Math.sign(s) || 1, x = sg * EDGE * Math.min(1, a / SX), z = r.z(x), d = clamp((a - SX) / (1 - SX), 0, 1.12), out = r.band ? 0.030 : 0, wr = 0.016 * sin(x * 3.2 + z * 5.4) + 0.012 * sin(z * 10.5 - x * 2.1 + 1) + 0.010 * sin(x * 9 + z * 3);
    let y = at(x, z) + r.o + wr * (r.band ? 0.4 : 1), px = x, pz = z; if (r.down) { const e = Math.min(1, r.down); pz = FOOT + 0.055 * sin(Math.min(1, e * 2.5) * 1.57) + 0.022 * sin(x * 7 + 1) * e; y = mix(y, 0.47 + 0.05 * sin(x * 3.1 + 0.5) - 0.06 * Math.abs(x), e); if (r.down > 1) { pz -= 0.045; y += 0.02; } }
    if (d > 0) { const e = Math.min(1, d), low = (r.down ? 0.40 : 0.31) + 0.03 * sin(z * 4 + sg) + (r.band ? 0.015 : 0); px = x + sg * (0.055 * sin(Math.min(1, e * 2.5) * 1.57) + out + (0.030 * sin(z * 8 + sg * 1.3) + 0.012 * sin(z * 19)) * e); y = mix(y, low, e); if (d > 1) { px -= sg * 0.045; y += 0.02; } } // はしは、内側へ丸めて厚みを見せる
    return o.set(px, y, pz); };
  const prev = [], q = new THREE.Vector3(); for (const r of rows) { const line = []; for (let j = 0; j <= NU; j++) line.push(point((j / NU * 2 - 1) * 1.025, r, new THREE.Vector3())); if (prev.length) { let L = 0; for (let j = 10; j < NU - 10; j += 4) L += line[j].distanceTo(prev[j]) / Math.ceil((NU - 20) / 4); t += L; } prev.length = 0; prev.push(...line);
    line.forEach((a, j) => { P.push(a.x, a.y, a.z); UV.push((j / NU - 0.5) * 3.35, t); M.push(a.x * 0.80, 0.62 + a.y * 0.14, 0.98 + (a.z - 1) * 0.20, r.top); }); }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < NU; j++) { const a = i * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  void q; const g = new THREE.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('aUv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aFrom', new THREE.Float32BufferAttribute(M, 4)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [4, knit, 0, 1]).flat(), 4)); return g;
}
