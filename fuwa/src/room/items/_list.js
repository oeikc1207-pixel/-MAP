// 自動で作られるファイル。手で直さない（tools/build.mjs）
import bed from './bed.js';
import chair from './chair.js';
import cushion from './cushion.js';
import desk from './desk.js';
import rug from './rug.js';
import shelf from './shelf.js';
import slippers from './slippers.js';
import stool from './stool.js';
export default [bed, chair, cushion, desk, rug, shelf, slippers, stool].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
