import { blob, smin, smax, rbox } from '../soft.js';
import { T, box, WOODS, WHITE, PINK } from '../shapes.js';

export default { id: 'bed', name: 'ベッド', order: 3, tap: 'read', under: [1.0, 1.42], tuft: [600, 0.8, 2], size: [2.06, 3.06], occ: [[0, 0.36, 0, 1.0, 0.36, 1.5]], colors: [[WOODS.oak, WHITE, '#fae2cc', '#f5c6ab', '#fbe7d4'], [WOODS.white, WHITE, '#f2ddd2', PINK, '#ecd3c6'], [WOODS.walnut, WHITE, '#e3e6d6', PINK, '#d5dcc6']],
  make(b) { b.add(box(2.02, 0.2, 3.0, 0.05), 0, T.WOOD, { at: [0, 0.24, 0], axis: 2 }).add(box(2.06, 0.26, 0.1, 0.04), 0, T.WOOD, { at: [0, 0.26, 1.48], axis: 0 }); for (const x of [-0.85, 0.85]) for (const z of [-1.3, 1.36]) b.add(box(0.16, 0.16, 0.18, 0.03), 0, T.WOOD, { at: [x, 0.08, z], axis: 1 });
    b.add(box(1.9, 0.3, 2.9, 0.12, 5), 1, T.CLOTH, { at: [0, 0.46, -0.02] });
    const duvet = (x, y, z) => rbox(x, y, z, 0, 0.6, 0.5, 1.06, 0.235, 1.02, 0.2) - 0.03 * Math.sin(x * 3.1 + z * 1.7) * Math.sin(z * 3.3 + 0.6) - 0.012 * Math.sin(x * 9 + z * 5);
    b.add(blob((x, y, z) => smin(duvet(x, y, z), rbox(x, y - 0.03 * Math.sin(x * 2.2 + 1), z + 0.05 * x, 0, 0.72, -0.44, 1.1, 0.23, 0.27, 0.19) - 0.014 * Math.sin(x * 7), 0.02), [-1.24, 0.3, -0.86], [1.24, 1.08, 1.64], 0.082), 2, T.BOUCLE, { axis: 1 });
    // 斜めにかけた、厚い編みのブランケット。布団の形をふくらませ、太いひだを5本つける。両わきは下までたれる
    const body = (x, y, z) => rbox(x, y, z, 0, 0.48, 0.5, 1.06, 0.355, 1.02, 0.2) - 0.03 * Math.sin(x * 3.1 + z * 1.7) * Math.sin(z * 3.3 + 0.6) - 0.012 * Math.sin(x * 9 + z * 5);
    b.add(blob((x, y, z) => { const q = Math.max(-1.05, Math.min(1.05, x)), drop = Math.max(0, 0.7 - y), hw = 0.50 - 0.11 * Math.exp(-(((q + 0.1) / 0.5) ** 2)) + 0.03 * Math.sin(y * 7), w = z - 0.56 - 0.20 * q - 0.03 * Math.sin(q * 4), k = Math.abs(Math.cos(w / hw * 2.5 * Math.PI + 0.5 * Math.sin(q * 2.6 + 0.4))), t = 0.040 + 0.095 * Math.sqrt(k) + 0.02 * Math.sin(q * 5 + w * 6), hem = (x > 0 ? 0.15 : 0.40) + 0.03 * Math.sin(z * 11) - y, d = body(x, y, z); return smax(smax(smax(d - t, Math.abs(w) - hw, 0.12), hem, 0.09), -(d + 0.065), 0.03); }, [-1.3, 0.06, -0.3], [1.3, 1.1, 1.44], 0.062), 4, T.KNIT, { axis: 2 }); } };
