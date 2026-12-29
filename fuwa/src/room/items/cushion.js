import { T, cushionGeo, WHITE } from '../shapes.js';
import { piping } from '../things.js';

export default { id: 'cushion', name: 'クッション', order: 6, under: [0.36, 0.36], size: [1.1, 1.1], occ: [[0, 0.1, 0, 0.44, 0.1, 0.44]], colors: [[WHITE], ['#f0d6c8'], ['#d9e0cd']], make(b) { b.add(cushionGeo(1.06, 0.36), 0, T.CLOTH, { at: [0, 0.17, 0] }); piping(b, 1.06, 0, 0.17); } };
