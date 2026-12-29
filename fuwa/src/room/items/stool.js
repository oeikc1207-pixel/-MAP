import { T, cyl, ring, WOODS, CREAM, PINK, WHITE } from '../shapes.js';
import { blob, smax } from '../soft.js';

// まるいスツール。家具を足す時の、いちばん短い見本
export default { id: 'stool', name: 'スツール', order: 20,
  size: [0.98, 0.98], round: 0.50, under: [0.34, 0.34],
  occ: [[0, 0.21, 0, 0.42, 0.21, 0.42]],
  colors: [[WOODS.oak, '#f6e2d0', CREAM], [WOODS.white, '#cfd9c4', WHITE], [WOODS.walnut, PINK, CREAM]],
  use: { seat: [0, 0.34, 0], at: [0, 1.15], face: 0, now: 'スツールにちょこん' },
  make(b) {
    // 脚4本と、つなぐ輪
    for (let i = 0; i < 4; i++) b.group({ rot: [0, 45 + i * 90, 0] }, () => b.add(cyl(0.036, 0.048, 0.22, 14, 0.012), 0, T.WOOD, { at: [0, 0.11, 0.31], rot: [9, 0, 0], axis: 1 }));
    b.add(cyl(0.40, 0.40, 0.05, 40, 0.018), 0, T.WOOD, { at: [0, 0.225, 0] });
    // もこもこの座面と、まん中のくぼみ
    b.add(blob((x, y, z) => smax(Math.hypot(Math.max(Math.hypot(x, z) - 0.32, 0), Math.max(Math.abs(y - 0.325) - 0.02, 0)) - 0.10 + 0.020 * Math.exp(-(x * x + z * z) / 0.05), 0.235 - y, 0.03), [-0.52, 0.18, -0.52], [0.52, 0.52, 0.52], 0.05), 1, T.BOUCLE);
    b.add(ring(0.405, 0.013, 44), 2, T.CLOTH, { at: [0, 0.262, 0], rot: [90, 0, 0] });
  } };
