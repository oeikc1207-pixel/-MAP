// 家具のカタログ。items/ フォルダの家具を集める（一覧 items/_list.js は、組み立てる時に自動で作られる）
import * as THREE from 'three';
import list from './items/_list.js';
import { Builder } from './shapes.js';
import { PROPS } from './props.js';
export const CATALOG = Object.fromEntries(list.map(d => [d.id, d]));
export { PROPS };
export * from './shapes.js';
export { books, photo, starLamp, snowflake } from './things.js';
export { DS, KEYS, PC, PC_LIGHT, MONITOR } from './items/desk.js';
export { rugH } from './items/rug.js';

const cache = {};
const src = id => CATALOG[id] || PROPS[id];
export const tuftSource = id => { const b = new Builder(); src(id).make(b, true); return b.build(); }; // 房をばらまく元（ラグは溝がはっきり出る細かい面）
export const geometryOf = id => cache[id] ??= (() => { const b = new Builder(); src(id).make(b); return b.build(); })();
export const paletteOf = (id, c = 0) => { const p = src(id).colors[c % src(id).colors.length]; return Array.from({ length: 10 }, (_, i) => { const k = new THREE.Color(p[Math.min(i, p.length - 1)]); return new THREE.Vector3(k.r, k.g, k.b); }); };
