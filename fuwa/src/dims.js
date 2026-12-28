// ふわの寸法。bake（形づくり）とビューアの両方がここを見る。
// 単位: 足の裏 y=0、頭のてっぺん y≈2.0。正面が +z、キャラの左手が +x。

export const FACE = { cx: 0, cy: 1.545, ax: 0.398, ay: 0.282, n: 2.7 };

// 顔の楕円の内側なら q<1。上がわずかに狭い、横長の角丸。
export function faceQ(x, y) {
  const dy = (y - FACE.cy) / FACE.ay;
  const ax = FACE.ax * (1 - 0.048 * Math.max(-1.3, Math.min(1.3, dy)));
  const a = Math.abs((x - FACE.cx) / ax), b = Math.abs(dy), n = FACE.n + 0.2 * Math.max(-1, Math.min(1, -dy * 1.5)); // 下の角は、ふっくら
  return Math.pow(Math.pow(a, n) + Math.pow(b, n), 1 / n);
}

export const EYE = { x: 0.189, y: 1.545, r: 0.0398 };
export const MOUTH = { y: 1.468, w: 0.055, sag: 0.0235, r: 0.0055 };
export const CHEEK = { x: 0.217, y: 1.459 };

// 骨（親の番号, 位置）。あとで動かすとき用。
export const BONES = [
  ['root', -1, [0, 0, 0]],
  ['hips', 0, [0, 0.42, 0]],
  ['spine', 1, [0, 0.68, 0]],
  ['chest', 2, [0, 0.98, 0]],
  ['head', 3, [0, 1.19, 0]],
  ['armL', 3, [0.34, 1.03, 0]],
  ['foreL', 5, [0.592, 0.74, 0.02]],
  ['handL', 6, [0.675, 0.552, 0.05]],
  ['armR', 3, [-0.34, 1.03, 0]],
  ['foreR', 8, [-0.592, 0.74, 0.02]],
  ['handR', 9, [-0.675, 0.552, 0.05]],
  ['legL', 1, [0.205, 0.34, 0]],
  ['footL', 11, [0.205, 0.12, 0.02]],
  ['legR', 1, [-0.205, 0.34, 0]],
  ['footR', 13, [-0.205, 0.12, 0.02]],
  ['tail1', 3, [-0.13, 1.13, 0.49]],
  ['tail2', 15, [-0.145, 0.97, 0.52]],
  ['tail3', 16, [-0.165, 0.81, 0.56]],
  ['skirtF', 1, [0, 0.55, 0.3]],
  ['skirtB', 1, [0, 0.55, -0.3]],
  ['skirtL', 1, [0.3, 0.55, 0]],
  ['skirtR', 1, [-0.3, 0.55, 0]],
];
export const BONE = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
