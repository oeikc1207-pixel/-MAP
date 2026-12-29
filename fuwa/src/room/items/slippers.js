import {  } from '../shapes.js';
import { slippers } from '../things.js';

export default { id: 'slippers', name: 'スリッパ', order: 7, soft: true, under: [0.46, 0.44], tuft: [1500, 0.50, 0],  size: [0.95, 0.9], occ: [[0, 0.07, 0, 0.36, 0.07, 0.34]], colors: [['#f7e6d8', '#fbf1e6'], ['#ecc9ba', '#fbf1e0'], ['#cdd6c1', '#fbf1e0']], make(b) { slippers(b); } };
