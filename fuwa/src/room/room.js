// ふわの部屋。部屋・家具・光を組み立てて、ふわを置く。
import * as THREE from 'three';
import { makeView } from './view.js';
import { makeBaker } from './bake.js';
import { makeLayout, boxes } from './layout.js';
import { makeEditor } from './edit.js';
import { makePower } from './power.js';
import { makeBench } from './bench.js';
import * as S from '../shaders.js';
import { createFuwa } from '../fuwa.js';
import { furTexture, feltTexture, rng } from '../data.js';
import { boucleTexture, knitTexture } from './soft.js';
import { LIGHT } from '../light.js';
import { applyPose, ZERO, SIZE } from './pose.js';
import { makeActor } from './act.js';
import { coverGeometry } from './cover.js';
import * as W from './world.js';
import { CATALOG, PROPS, geometryOf, paletteOf, rugH, tufts, tuftSource, MONITOR, PC_LIGHT, PC, DS } from './furniture.js';
import bytes from '../../assets/fuwa.bin';
import meta from '../../assets/fuwa.json';
import lodBytes from '../../assets/fuwa_lod.bin';
import farBytes from '../../assets/room_lod.bin'; import farMap from '../../assets/room_lod.json';
import lodMap from '../../assets/fuwa_lod.json';

const test = /noauto/.test(location.hash), mobile = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
const TUFTS = +(new URLSearchParams(location.search).get('tufts') ?? (mobile ? 0.65 : 1));
const canvas = document.getElementById('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: test });
renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const camera = new THREE.PerspectiveCamera(30, 1, 1, 130), scene = new THREE.Scene(), sFuwa = new THREE.Scene(), sRoom = new THREE.Scene();
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), F = v => ({ value: v });

// ---- 光。鍵になる光は、部屋の右手前の上から（向きは固定）
const KEY_YAW = 0.62, L = V3(...LIGHT.dir).normalize().applyAxisAngle(V3(0, 1, 0), KEY_YAW);
const U = { uCam: F(camera.position), uKeyDir: F(L), uKeyCol: F(V3()), uSH: F(Array.from({ length: 9 }, () => V3())), uEnvRot: F(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(-KEY_YAW))),
  uShadowMat: F(new THREE.Matrix4()), uShadow: F(null), uShadowSoft: F(0.011), uShadowBias: F(0.0045), uShadowAmt: F(0.8), uFrame: F(0), uPix: F(0.001),
  uSunDir: F(V3(0, 1, 0)), uSunCol: F(V3()), uPtPos: F([0, 1, 2, 3].map(() => V3(0, -9, 0))), uPtCol: F([0, 1, 2, 3].map(() => V3())), uRoomLit: F(V3(1, 1, 1)), uHero: F(V3()), uWin: F(new THREE.Vector4(W.WIN.z, W.WIN.y, W.WIN.w, W.WIN.h)) };
const depthRT = n => new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const fuwaRT = depthRT(mobile ? 1024 : 2048), roomRT = depthRT(mobile ? 1536 : 2560); { const d = roomRT.depthTexture; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; } U.uShadow.value = fuwaRT.depthTexture;
const fuwaCam = new THREE.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, 1, 7), roomCam = new THREE.OrthographicCamera(-5.2, 5.2, 5.2, -5.2, 1, 17);
roomCam.position.copy(L).multiplyScalar(9).add(V3(-0.2, 1.4, -0.2)); roomCam.lookAt(-0.2, 1.4, -0.2); roomCam.updateMatrixWorld();

const lodIdx = Object.fromEntries(Object.entries(lodMap).map(([k, [o, n]]) => [k, new Uint32Array(lodBytes.buffer.slice(lodBytes.byteOffset + o * 4, lodBytes.byteOffset + (o + n) * 4))]));
const fuwa = createFuwa(bytes, meta, U, mobile, { ROOM: 1 }, mobile ? lodIdx : null); scene.add(fuwa.group); sFuwa.add(fuwa.shadow); if (mobile) fuwa.furS.visible = false; // スマホの部屋では、影は体の形だけで落とす

// ---- 部屋の素材
const tex = d => { const t = new THREE.DataTexture(d, 512, 512); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = mobile ? 2 : 8; t.needsUpdate = true; return t; };
const vox = W.makeVoxels(), ground = new THREE.DataTexture(new Uint8Array(bytes.buffer, bytes.byteOffset + meta.sec.ground[0], meta.sec.ground[1]).slice(), 160, 160, THREE.RGFormat); ground.minFilter = ground.magFilter = THREE.LinearFilter; ground.needsUpdate = true;
const R = { ...U, uTime: F(3.2), uVox: F(vox), uShadowR: F(roomRT.depthTexture), uShadowRMat: F(new THREE.Matrix4().multiplyMatrices(roomCam.projectionMatrix, roomCam.matrixWorldInverse)), uTex: F(tex(furTexture())), uFelt: F(tex(feltTexture())), uAO: F(ground), uHalo: F(new THREE.Vector2()), uBoucle: F(tex(boucleTexture(rng(41)))), uKnit: F(tex(knitTexture(rng(42)))), uScreen: F(null), uBed: F(V3()), uDesk: F(new THREE.Matrix4()), uDark: F(3.4), uBaked: F(0), uOn: F([1, 1, 1, 1, 1, 1]), uStar: F(new THREE.Vector2(3.473, -2.74)), uMon: F(new THREE.Vector4(...MONITOR.rect)), uGlow: F(0.2), uFloor: F(0), uFuwa: F(new THREE.Vector4(0, 0, 0, 1)), uFuwaRot: F(new THREE.Vector2(1, 0)), uSkyA: F(V3()), uSkyB: F(V3()), uSnow: F(V3()), uStars: F(0) };
const roomMat = (pal, u = {}, frag = W.roomFrag, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.roomVert, fragmentShader: frag, side: THREE.DoubleSide, defines: { ROOM: 1, RT: mobile ? 5 : 14, ...(mobile && { LITE: 1 }), ...o.defines }, uniforms: { ...R, uPal: F(pal), uBad: F(0), uPick: F(0), ...u }, ...(o.glass && { transparent: true, depthWrite: false }) });
const depthMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.roomVert, fragmentShader: S.depthFrag, side: THREE.DoubleSide, defines: { SHADOW: 1 }, uniforms: U });
const bedDepth = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.roomVert, fragmentShader: S.depthFrag, side: THREE.DoubleSide, defines: { SHADOW: 1, BED: 1 }, uniforms: R });
const hex = h => { const c = new THREE.Color(h); return V3(c.r, c.g, c.b); };

const raw = (v, f, u, o) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: f, uniforms: u, transparent: true, depthWrite: false, ...o });
function halo(P, C) { const H = new THREE.InstancedBufferGeometry(); H.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); H.setIndex([0, 1, 2, 0, 2, 3]); H.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); H.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4)); H.instanceCount = P.length / 4; const h = new THREE.Mesh(H, raw(W.haloVert, W.haloFrag, { uCam: U.uCam, uHalo: R.uHalo }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); h.frustumCulled = false; h.renderOrder = 8; return h; }
let wallShadow = null; const style = { wall: 0, floor: 0, curtain: 0 }, shellPal = Array.from({ length: 10 }, () => V3());
function applyStyle() { const set = (i, h) => shellPal[i].copy(hex(h)); set(0, W.STYLE.wall[style.wall][1]); set(1, '#fbf4ee'); set(2, W.STYLE.floor[style.floor][1]); set(3, '#b9c4d6'); set(4, W.STYLE.curtain[style.curtain]); set(5, '#e9bb87'); set(8, '#f7dfc3'); set(9, '#f3bba9'); set(6, '#ffe0a0'); set(7, '#93b05c'); R.uFloor.value = W.STYLE.floor[style.floor][2]; }
applyStyle();
// 壁。カメラが壁の裏に回ったら、その壁と、そこについている物をまとめて消す
const walls = { left: { set: [], fade: 1 }, back: { set: [], fade: 1 } };
function wallMesh(g, w, pal, frag) { const m = new THREE.Mesh(g, roomMat(pal, {}, frag)); m.renderOrder = 3; scene.add(m); if (w) { const u = F(1); m.userData = { ...m.userData, solid: m.material, clear: roomMat(pal, { uFade: u }, frag, { defines: { FADE: 1 } }), u }; walls[w].set.push(m); } return m; }
function stepWalls(dt) { for (const [k, axis] of [['left', 'x'], ['back', 'z']]) { const w = walls[k], to = camera.position[axis] < -W.RS - 0.02 ? 0 : 1; w.fade += Math.max(-dt / 0.28, Math.min(dt / 0.28, to - w.fade)); for (const m of w.set) { m.visible = w.fade > 0.01; if (m.userData.u) { m.material = w.fade < 1 ? m.userData.clear : m.userData.solid; m.userData.u.value = w.fade; } else m.visible = w.fade > 0.5; } } }
{ const sh = W.shell(), gl = W.garland(); wallMesh(sh.floor, null, shellPal); wallMesh(sh.left, 'left', shellPal).userData.lodKey = 'wall_left'; wallMesh(sh.back, 'back', shellPal); wallShadow = new THREE.Mesh(W.wallThings(sh.left), depthMat); wallShadow.updateMatrixWorld(); sRoom.add(wallShadow); wallMesh(gl, 'left', [hex('#ffe6bf'), hex('#e8d5bd'), ...shellPal.slice(2)]);
  const P = [], C = [], spot = (p, r, c, kind, k) => { P.push(...p, r); C.push(...c, kind + k); }, warm = [1.0, 0.66, 0.30], deep = [1.0, 0.72, 0.40]; // [場所, 大きさ, 色, 種類, 強さ]
  gl.userData.spots.forEach((p, i) => { spot(p, 0.16, warm, 0, 0.36); if (i % 5 === 2) spot(p, 0.66, deep, 0, 0.26); }); // 1つずつの光と、まわりの大きなにじみ
  spot([-W.RS + 0.2, W.WIN.y - W.WIN.h + 0.42, W.WIN.z + W.WIN.w - 0.14], 0.95, deep, 1, 0.42); spot([-W.RS + 0.2, W.WIN.y - W.WIN.h + 0.42, W.WIN.z + W.WIN.w - 0.14], 0.31, warm, 1, 0.30); spot([-W.RS + 0.24, 3.47, -2.74], 1.0, deep, 1, 0.34); spot([-W.RS + 0.24, 3.47, -2.74], 0.31, [1.0, 0.70, 0.36], 1, 0.10);
  { const h = halo(P, C); scene.add(h); walls.left.set.push(h); h.userData = {}; }
  const fs = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2).translate(0, -0.31, 0), raw(W.floorShadowVert, W.floorShadowFrag, { uK: F(1) }, {})); fs.frustumCulled = false; fs.renderOrder = 0; scene.add(fs);
  const v = new THREE.PlaneGeometry(2 * W.WIN.w, 2 * W.WIN.h); v.setAttribute('aMat', new THREE.Float32BufferAttribute(new Float32Array(16), 4)); const win = wallMesh(v, 'left', shellPal, W.viewFrag); win.position.set(-W.RS - 0.12, W.WIN.y, W.WIN.z); win.rotation.y = Math.PI / 2; win.renderOrder = 4; }

// ---- 家具。{ id, x, z, rot, c } の並びがすべて。変えたら refresh()
let actor = null; const items = [], stash = [], props = {}, layout = makeLayout(CATALOG); let uid = 0; // items: 部屋にある家具, stash: しまってある家具
const mark = (it, name, v) => it.mesh.traverse(o => { const u = o.material?.uniforms?.[name]; if (u) u.value = v; });
function build(id, c) { const bed = id === 'bed' ? { BED: 1 } : {}, g = geometryOf(id), pal = paletteOf(id, c), u = { uBad: F(0), uPick: F(0) }, m = new THREE.Mesh(g, roomMat(pal, u, W.roomFrag, { defines: bed })); m.renderOrder = 2; m.userData.pal = [id, pal];
  if (g.userData.glass) { const q = g.clone(); g.setDrawRange(0, g.userData.solid); q.setDrawRange(g.userData.solid, g.userData.glass); const k = new THREE.Mesh(q, roomMat(pal, u, W.roomFrag, { glass: true })); k.renderOrder = 6; m.add(k); }
  if (CATALOG[id]?.halos) { const P = [], C = []; for (const [x, y, z, r, a, b, c, k] of CATALOG[id].halos) { P.push(x, y, z, r); C.push(a, b, c, k); } m.add(halo(P, C)); }
  if (CATALOG[id]?.tuft && TUFTS) { const [per, size, slot] = CATALOG[id].tuft, t = tufts(tuftSource(id), per * TUFTS, size / Math.sqrt(TUFTS)), G = new THREE.InstancedBufferGeometry(), a = 0.029, h = 0.042, ring = (r, y, o, ny) => [0, 1, 2].map(k => { const t = (k * 2 + o) * Math.PI / 3; return [[Math.cos(t) * r, y, Math.sin(t) * r], [Math.cos(t), ny, Math.sin(t)]]; }), V = [...ring(a * 0.9, 0, 0, 0.3), ...ring(a * 0.92, h * 0.55, 1, 0.7), [[0, h, 0], [0, 1, 0]]], P = V.map(v => v[0]), N = V.map(v => v[1]), I = []; for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; I.push(k, k + 3, n, n, k + 3, n + 3, k + 3, 6, n + 3); } I.push(0, 6, 1, 1, 6, 2, 2, 6, 0); // 丸い房
    G.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N.flat(), 3)); G.setAttribute('aMat', new THREE.Float32BufferAttribute(P.flatMap(() => [slot, 2, 0, 1]), 4)); G.setIndex(I); G.setAttribute('iA', new THREE.InstancedBufferAttribute(t.A, 4)); G.setAttribute('iN', new THREE.InstancedBufferAttribute(t.Q, 3)); G.setAttribute('iB', new THREE.InstancedBufferAttribute(t.B, 3)); G.instanceCount = t.n; g.computeBoundingSphere(); G.boundingSphere = g.boundingSphere.clone(); G.boundingSphere.radius += 0.15;
    const rows = Math.ceil(t.n / 256), lt = new THREE.WebGLRenderTarget(256, rows, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), sz = F(new THREE.Vector2(1, 0)), k = new THREE.Mesh(G, roomMat(pal, { ...u, uLight: F(lt.texture), uSz: sz }, W.tuftFrag, { defines: { TUFT: 1, ...bed } })); k.renderOrder = 1.5; m.add(k);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(t.A, 4)); pg.setAttribute('iN', new THREE.BufferAttribute(t.Q, 3)); pg.setAttribute('iB', new THREE.BufferAttribute(t.B, 3));
    const p = new THREE.Points(pg, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.lightVert, fragmentShader: W.lightFrag, defines: { ROOM: 1, RT: 5, LITE: 1, ...bed }, uniforms: { ...R, uPal: F(pal), uRows: F(rows), uSlot: F(slot) }, depthTest: false, depthWrite: false })), ps = new THREE.Scene(); p.frustumCulled = false; p.matrixAutoUpdate = false; ps.add(p); m.userData.tuft = { G, lt, sz, p, ps, pg, src: { A: t.A.slice(), Q: t.Q.slice(), B: t.B.slice() }, cur: t, all: t.n, n: t.n, size: size * 0.06 / Math.sqrt(TUFTS) }; }
  if (id === 'desk') { const pc = ['pcHi', 'pcLo'].map(n => build(n, c).m); m.add(...pc); m.userData.pc = pc; }
  return { m, u }; }
function addItem(o) { const { m, u } = build(o.id, o.c), s = new THREE.Mesh(m.geometry, o.id === 'bed' ? bedDepth : depthMat), it = { ...o, uid: ++uid, lift: 0, mesh: m, shadow: s, u }; m.userData.item = it; if (m.userData.pc) s.add(new THREE.Mesh(m.userData.pc[1].geometry, depthMat)); putBack(it); return it; }
function putBack(it) { rev++; scene.add(it.mesh); if (!CATALOG[it.id].flat) sRoom.add(it.shadow); items.push(it); place(it); }
function takeOut(it) { rev++; scene.remove(it.mesh); sRoom.remove(it.shadow); items.splice(items.indexOf(it), 1); it.lift = 0; }
function recolor(it, c) { it.c = c; const set = o => { if (o.userData.pal) paletteOf(o.userData.pal[0], c).forEach((v, i) => o.userData.pal[1][i].copy(v)); }; it.mesh.traverse(set); for (const n in PARENT) if (PARENT[n][0] === it.id) props[n]?.g.traverse(set); if (it.id === 'bed') cover[0].material.uniforms.uPal.value.forEach((v, i) => v.copy(paletteOf('bed', c)[i])); rev++; }
// 手に持てる小物: うさぎ、じょうろ、マグ、本。world = 今ある場所。parts は本のように、部品が分かれている物
function addProp(id, home, k = 1, ids = [id]) { const g = new THREE.Group(), sg = new THREE.Group(), parts = ids.map(n => { const { m } = build(n, 0), s = new THREE.Mesh(m.geometry, depthMat); g.add(m); sg.add(s); return [m, s]; }); g.matrixAutoUpdate = sg.matrixAutoUpdate = false; scene.add(g); sRoom.add(sg); const p = props[id] = { g, sg, k, parts, home: home.clone(), world: new THREE.Matrix4(), set(m4) { p.world.copy(m4); g.matrix.copy(m4); sg.matrix.copy(m4); g.matrixWorldNeedsUpdate = sg.matrixWorldNeedsUpdate = true; } }; p.set(home); return p; }
const show = (id, on) => { props[id].g.visible = props[id].sg.visible = on; };
const spot = (x, y, z, rx, ry, rz, k) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(k, k, k));
function place(it) { for (const m of [it.mesh, it.shadow]) { m.position.set(it.x, it.lift || 0, it.z); m.rotation.y = it.rot; m.updateMatrixWorld(); } }
let lights = [];
const footprint = id => CATALOG[id].under; // 下が見えない範囲 [半幅, 半奥行]。そこのラグの毛は描かない
function hideTufts() { for (const it of items) { const f = it.mesh.userData.tuft; if (!f || !CATALOG[it.id].flat) continue; const on = items.filter(o => footprint(o.id)), c = Math.cos(it.rot), s = Math.sin(it.rot), under = i => { const a = f.src.A[i * 4], b = f.src.A[i * 4 + 2], X = it.x + a * c + b * s, Z = it.z - a * s + b * c; return on.some(o => { const C = Math.cos(o.rot), Q = Math.sin(o.rot), dx = X - o.x, dz = Z - o.z; return Math.abs(dx * C - dz * Q) < footprint(o.id)[0] && Math.abs(dx * Q + dz * C) < footprint(o.id)[1]; }); }; let k = 0; const put = i => { for (const [n, q] of [['A', 4], ['Q', 3], ['B', 3]]) for (let e = 0; e < q; e++) f.cur[n][k * q + e] = f.src[n][i * q + e]; k++; }; for (let i = 0; i < f.all; i++) if (!under(i)) put(i); f.n = k; for (const [g, n] of [[f.G, 'iA'], [f.G, 'iN'], [f.G, 'iB'], [f.pg, 'position'], [f.pg, 'iN'], [f.pg, 'iB']]) g.attributes[n].needsUpdate = true; } }
function refresh() { actor?.remap(); // 家具の影と、まわりの暗さを計算し直す（動かした時だけ）
  rev++; hideTufts(); W.bakeVoxels(vox, items); renderer.setRenderTarget(roomRT); renderer.clear(); renderer.render(sRoom, roomCam);
  lights = [{ p: V3(-W.RS + 0.42, W.WIN.y - W.WIN.h + 0.5, W.WIN.z + W.WIN.w - 0.14), color: [1.0, 0.52, 0.19], power: 0.8 }, { p: V3(-W.RS + 0.42, 3.42, -2.74), color: [1.0, 0.52, 0.19], power: 0.55 }, { p: V3(-W.RS + 0.6, W.WIN.y + 0.3, W.WIN.z), color: [1.0, 0.52, 0.19], power: 0.38, bulbs: true }]; // 窓台のランプ、星のランプ、豆電球
  const pc = items.find(i => i.id === 'desk'); U.uPtPos.value[3].set(0, -9, 0); if (pc) lights.push({ p: V3(...PC_LIGHT).applyAxisAngle(V3(0, 1, 0), pc.rot).add(V3(pc.x, 0, pc.z)), color: [0.30, 0.58, 1.0], power: 1.15, always: true }); // PCの青白い光。机と一緒に動く
  lights.forEach((l, k) => U.uPtPos.value[k].copy(l.p));
}
// ---- 遠い時の軽い形（tools/roomlod.mjs が作る）。点は同じ物を使い、三角形のつなぎ方だけを替える
const FAR = [0.0013, 0.0040], farMesh = [], farIndex = (at, n) => { const o = new Uint32Array(n); let p = 0; for (let i = 0; i < n; i++) { let d = 0, m = 1, b; do { b = farBytes[at++]; d += (b & 127) * m; m *= 128; } while (b & 128); p += d % 2 ? -(d + 1) / 2 : d / 2; o[i] = p; } return o; };
function addFar(m, g) { const e = farMap[m.userData.lodKey ?? m.userData.pal?.[0]]; if (!e || e.v !== g.attributes.position.count || e.i !== g.index.count) return; const like = I => { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(new THREE.BufferAttribute(I, 1)); q.boundingBox = g.boundingBox; q.boundingSphere = g.boundingSphere; q.userData = g.userData; return q; }; m.userData.far = [g, ...e.l.map(([a, n]) => like(farIndex(a, n)))]; m.userData.step = 0; farMesh.push(m); }
const eye = V3(), inv = new THREE.Matrix4(); let farMost = false; function stepFar() { for (const m of farMesh) { if (!m.visible || !m.parent) continue; const d = m.userData.far[0].boundingBox.distanceToPoint(eye.copy(camera.position).applyMatrix4(inv.copy(m.matrixWorld).invert())), px = Math.max(0.3, d) * U.uPix.value * 0.34, was = m.userData.step; let k = 0; for (let i = 0; i < 2; i++) if (px > FAR[i] * (was > i ? 0.9 : 1)) k = i + 1; if (farMost) k = 2; if (k !== was) { m.userData.step = k; m.geometry = m.userData.far[k]; rev++; } } }
// ---- 動かない物の影を焼きこむ。家具を置きかえたら、もう一度（bake() のあと、毎コマ少しずつ進む）
const PROP_ID = ['bunny', 'mug', 'book', 'pillow', 'face'], baker = makeBaker(renderer, sRoom, mobile, +(new URLSearchParams(location.search).get('ao') ?? (test ? 0.1 : 1)));
function bake(now) { const targets = [], add = (m, own) => { if (!m.isMesh || !(m.material.vertexShader || '').includes('bakedAO()') || !m.geometry.attributes.aMat || m.geometry.isInstancedBufferGeometry || m.material.defines?.COVER) return; if (!m.userData.baked) { const g = m.geometry, q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(g.index); q.setDrawRange(g.drawRange.start, g.drawRange.count); q.boundingBox = g.boundingBox; q.boundingSphere = g.boundingSphere; q.userData = g.userData; q.setAttribute('aAO', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).fill(255).map((v, i) => i % 4 ? 0 : 255), 4, true)); m.geometry = q; m.userData.baked = q; if (!q.boundingBox) q.computeBoundingBox(); addFar(m, q); } const q = m.userData.baked; targets.push({ geo: q, matrix: m.matrixWorld.clone(), out: q.attributes.aAO, own }); };
  scene.updateMatrixWorld(true); const mine = new Map(); PROP_ID.forEach((n, i) => props[n]?.g.traverse(m => mine.set(m, i))); if (props.can) props.can.g.traverse(m => mine.set(m, 5)); scene.traverse(m => add(m, mine.get(m)));
  for (const it of items) { const f = it.mesh.userData.tuft; if (!f) continue; if (!f.pg.attributes.aAO) f.pg.setAttribute('aAO', new THREE.BufferAttribute(new Uint8Array(f.pg.attributes.position.count * 4).fill(255).map((v, i) => i % 4 ? 0 : 255), 4, true)); targets.push({ geo: f.pg, matrix: it.mesh.matrixWorld.clone(), out: f.pg.attributes.aAO }); }
  if (!baker.start({ targets, solids: [wallShadow, ...items.map(i => i.shadow)], movers: PROP_ID.map(n => props[n].sg), homes: PROP_ID.map(n => V3().setFromMatrixPosition(props[n].home)) })) return; if (now) { while (!baker.step(8)); R.uBaked.value = 1; rev++; } }
function stepBake(dt) { if (baker.busy && baker.step(4)) { R.uBaked.value = 1; rev++; } PROP_ID.forEach((n, i) => { const p = props[n], a = p.world.elements, b = p.home.elements, on = p.g.visible && Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) < 0.03 ? 1 : 0, v = R.uOn.value, o = v[i]; v[i] = Math.abs(on - o) < 0.01 ? on : o + (on - o) * Math.min(1, dt * 9); if (v[i] !== o) rev++; }); }
const Q = Math.PI / 2;
export const DEFAULT = [ // もらった部屋の絵の配置
  { id: 'desk', x: -2.64, z: -1.0, rot: Q, c: 0 }, { id: 'chair', x: -2.2, z: 1.92, rot: Q - 0.2, c: 0 }, { id: 'rug', x: 0.61, z: 0.62, rot: 0, c: 0 }, { id: 'shelf', x: 2.28, z: -3.28, rot: 0, c: 0 }, { id: 'bed', x: 2.28, z: -1.46, rot: 0, c: 0 }, { id: 'cushion', x: -2.3, z: 3.02, rot: 0.08, c: 0 }, { id: 'slippers', x: -0.42, z: 3.14, rot: 0.2, c: 0 },
];
const saved = test && !/saved/.test(location.hash) ? { items: DEFAULT, stash: [], saved: false } : layout.load(DEFAULT); saved.items.forEach(addItem); saved.stash.forEach(i => stash.push(i)); if (test) for (const id in CATALOG) if (!items.some(i => i.id === id) && !stash.some(i => i.id === id)) stash.push({ id, c: 0 });
// 小物 → [のっている家具, その家具から見た場所 x, y, z, 向き(前後, 左右), 大きさ]
const PARENT = { bunny: ['cushion', 0, 0.29, 0, -0.06, 0.64, 0.62], mug: ['desk', -1.463, 0.932, 0.572, 0, -0.59, 1], book: ['bed', -0.68, 0.965, 0.78, 0, -1.4416, 0.9], pillow: ['bed'], face: ['bed'] };
function homeOf(n) { let [id, x, y, z, rx, ry, k] = PARENT[n]; if (n === 'book' && actor?.bedSide() > 0) { x = 0.62; z = 1.23; ry = -ry; } const i = items.find(o => o.id === id); if (!i) return null; const c = Math.cos(i.rot), s = Math.sin(i.rot); return spot(i.x + x * c + z * s, y + (i.lift || 0), i.z - x * s + z * c, rx, i.rot + ry, 0, k); }
// 家具を動かしたあと、上の小物・ベッドの掛け布も一緒に動かす。家具をしまったら、小物も隠す
function relayout() { const has = id => items.some(i => i.id === id); for (const n in PARENT) { const on = has(PARENT[n][0]); show(n, on); if (on && PARENT[n].length > 1) { const m = homeOf(n); props[n].home.copy(m); props[n].set(m); } } if (has('bed')) { actor.relayout(); const b = items.find(i => i.id === 'bed'); if (b.lift) for (const n of ['pillow', 'face']) { const m = props[n].home.clone(); m.elements[13] += b.lift; props[n].set(m); } for (const q of cover) { q.position.set(b.x, 0, b.z); q.rotation.y = b.rot; q.updateMatrixWorld(); } } roomDirty = true; }
addProp('bunny', homeOf('bunny') ?? spot(0, -5, 0, 0, 0, 0, 0.62), 0.62); addProp('can', spot(0, -5, 0, 0, 0, 0, 1.05), 1.05); show('can', false); addProp('pillow', spot(0, 0, 0, 0, 0, 0, 1)); addProp('face', spot(0, 0, 0, 0, 0, 0, 1)); addProp('mug', homeOf('mug') ?? spot(0, -5, 0, 0, 0, 0, 1), 1);
{ const b = addProp('book', homeOf('book') ?? spot(0, -5, 0, 0, 0, 0, 0.9), 0.9, ['bookR', 'bookL', 'bookP']), [R1, L1, P1] = b.parts, tilt = (q, a) => { for (const m of q) { m.rotation.z = a; m.updateMatrix(); } }; let o = 0, pg = 0; const upd = () => { tilt(R1, 0.16 * o); tilt(L1, -Math.PI * (1 - o) - 0.16 * o); tilt(P1, 0.17 * o + (Math.PI - 0.34 * o) * pg); for (const m of P1) m.visible = o > 0.5; }; b.open = v => { o = v; upd(); }; b.page = v => { pg = v; upd(); }; upd(); } // 本は背で折れる。o: 開き具合, pg: めくっている1枚


// ---- 時間帯
const cur = { key: V3(), hero: V3(), sun: V3(), sunDir: V3(), lamp: 0, bulbs: 0, sky: [V3(), V3(), V3()], stars: 0, bg: V3(), sh: Array.from({ length: 9 }, () => V3()) }; let hour = 'day';
function setHour(h, k = 1) { hour = h; const a = W.HOURS[h]; cur.key.lerp(a.key, k); cur.hero.lerp(a.hero, k); cur.sun.lerp(a.sun, k); cur.sunDir.lerp(a.sunDir, k).normalize(); cur.lamp += (a.lamp - cur.lamp) * k; cur.stars += (a.stars - cur.stars) * k; cur.bulbs += (a.bulbs - cur.bulbs) * k; cur.bg.lerp(a.bgV, k); cur.sky.forEach((v, i) => v.lerp(a.skyV[i], k)); cur.sh.forEach((v, i) => v.lerp(a.sh[i], k)); }
function applyHour(t) {
  U.uKeyCol.value.copy(cur.key); U.uHero.value.copy(cur.hero); U.uSunCol.value.copy(cur.sun); U.uSunDir.value.copy(cur.sunDir); U.uSH.value.forEach((v, i) => v.copy(cur.sh[i])); R.uGlow.value = cur.lamp; R.uHalo.value.set(cur.bulbs, cur.lamp); R.uSkyA.value.copy(cur.sky[0]); R.uSkyB.value.copy(cur.sky[1]); R.uSnow.value.copy(cur.sky[2]); R.uStars.value = cur.stars;
  lights.forEach((l, i) => { const f = l.always ? 1 : l.bulbs ? cur.bulbs : cur.lamp; U.uPtCol.value[i].set(...l.color).multiplyScalar(l.power * f); });
  for (let i = lights.length; i < 4; i++) U.uPtCol.value[i].set(0, 0, 0);
}
export const hourNow = (d = new Date()) => { const h = d.getHours() + d.getMinutes() / 60; return h < 5.5 || h >= 18.5 ? 'night' : h >= 16 || h < 6.5 ? 'dusk' : 'day'; };

// ---- ふわの位置
const pos = V3(-0.1, 0, 0.75); let face = 0.62;
const lit = V3(1, 1, 1), tmp = V3();
const onRug = (x, z) => { const i = items.find(i => i.id === 'rug'); if (!i) return 0; const c = Math.cos(i.rot), s = Math.sin(i.rot), a = x - i.x, b = z - i.z; return Math.max(0, rugH(a * c - b * s, a * s + b * c)) * 0.7; }; // ラグの上では、毛に少し沈む
const deform = { fold: 0, bump: 0, breath: 0 };
let roomDirty = false;
actor = makeActor({ fuwa, items, props, CATALOG, floorY: onRug, deform, puff: p => { if (puffs.length < 48) puffs.push({ ...p, t: 0 }); }, onSay: s => bubble(s), onShow: show, onMove: () => { roomDirty = true; }, onHold(id, on) { const p = props[id]; (on ? sFuwa : sRoom).add(p.sg); roomDirty = true; } }); // 持っている物の影は、ふわと一緒に描く
// 寝る時に掛けるブランケット。普段は足元にしまってあって見えない
const cover = (() => { const b = items.find(i => i.id === 'bed') ?? { x: 0, z: 0, rot: 0, c: 0 }, { pos: a, bi, bw } = fuwa.proxy, g = coverGeometry(a, bi, bw, 10), m = new THREE.Mesh(g, roomMat(paletteOf('bed', b.c), {}, W.roomFrag, { defines: { COVER: 1 } })), s = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.roomVert, fragmentShader: S.depthFrag, side: THREE.DoubleSide, defines: { SHADOW: 1, COVER: 1 }, uniforms: R })); for (const q of [m, s]) { q.frustumCulled = false; q.position.set(b.x, 0, b.z); q.rotation.y = b.rot; q.updateMatrixWorld(); } m.renderOrder = 2; scene.add(m); sRoom.add(s); return [m, s]; })();
const center = V3(0, 1, 0);
const puffs = [], PN = 48, pP = new Float32Array(PN * 4), pC = new Float32Array(PN * 4), puffMesh = halo(pP, pC); scene.add(puffMesh); // 湯気と水のつぶ
function stepPuffs(dt) { for (let i = puffs.length; i--;) { const p = puffs[i]; p.t += dt; if (p.t > p.life) { puffs.splice(i, 1); continue; } if (p.g) p.v[1] += p.g * dt; for (let k = 0; k < 3; k++) p.p[k] += p.v[k] * dt; } puffs.forEach((p, i) => { pP.set([...p.p, p.r + (p.grow || 0) * p.t], i * 4); const f = p.g ? 1 : Math.sin(Math.min(1, p.t / p.life) * Math.PI); pC.set([...p.c, 2 + Math.min(0.95, p.k * f)], i * 4); }); puffMesh.geometry.instanceCount = puffs.length; puffMesh.visible = puffs.length > 0; for (const n of ['iP', 'iC']) { const a = puffMesh.geometry.attributes[n]; a.array.set(n === 'iP' ? pP : pC); a.needsUpdate = true; } }
function placeFuwa(dt = 1) {
  const { A, C } = actor, k = 1 - Math.exp(-dt * 5), B = fuwa.rig.byName; pos.set(A.x, A.y, A.z); face = A.yaw; center.setFromMatrixPosition(B.spine.matrixWorld).lerp(tmp.setFromMatrixPosition(B.head.matrixWorld), 0.35); R.uFuwa.value.set(center.x, A.y, center.z, Math.max(0, A.ground)); R.uFuwaRot.value.set(Math.cos(face), Math.sin(face));
  const Hd = s => (actor.hands || [C.hL, C.hR])[s === 'L' ? 0 : 1], op = s => Math.min(1, Math.max(0, (Math.hypot(Hd(s)[0] - (s === 'L' ? 0.672 : -0.672), Hd(s)[1] - 0.575, Hd(s)[2] + 0.072) - 0.08) / 0.22)), hd = actor.hold ? 1 : 0; U.uOpen.value.set(Math.max(hd, op('L')), Math.max(hd, op('R')), A.y > 0.2 ? 1 : 0);
  let a = 0; for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; a += W.voxAt(vox, center.x + Math.cos(t) * 0.85, center.y - 0.3, center.z + Math.sin(t) * 0.85); }
  const ray = (d, n = 9) => { let v = 1; for (let i = 1; i <= n; i++) v *= 1 - 0.8 * W.voxAt(vox, center.x + d.x * (0.45 + i * 0.3), center.y + 0.1 + d.y * (0.45 + i * 0.3), center.z + d.z * (0.45 + i * 0.3)); return v; };
  lit.lerp(tmp.set(1.1 - 0.4 * a / 8, ray(cur.sunDir), 0.4 + 0.7 * ray(L)), k); U.uRoomLit.value.copy(lit); U.uCamR; }
// 1コマ進める: 動き → 光の受け方 → 布団
const wasAt = [0, 0, 0, 0, 0]; let quiet = 0; // quiet: 座る・寝るで、体の場所が動いていない時間
function stepActor(dt) { actor.update(dt, hour); { const A = actor.A, a = [A.x, A.y, A.z, A.yaw, A.tilt]; quiet = !actor.planted && a.every((v, i) => Math.abs(v - wasAt[i]) < 1e-4) ? quiet + dt : 0; a.forEach((v, i) => { wasAt[i] = v; }); } stepBake(dt); placeFuwa(dt); stepPuffs(dt); const b = R.uBed.value; if (Math.abs(b.x - deform.fold) + Math.abs(b.y - deform.bump) > 1e-4) roomDirty = true; b.set(deform.fold, deform.bump, deform.breath); for (const m of cover) m.visible = deform.bump > 0.004; { const p = props.book, h = p.home.elements; if (actor.hold?.id !== 'book') { const m = tm.makeRotationZ(0.40 * deform.bump).multiply(tm2.copy(p.home).setPosition(0, 0, 0)); m.setPosition(h[12], h[13] + deform.bump * 0.27, h[14]); p.set(m); /* ふくらんだ布団の斜面に沿わせる */ } } shadowTick++; }
let shadowTick = 0; const tm = new THREE.Matrix4(), tm2 = new THREE.Matrix4(); function sim(name, sec, dt = 1 / 30) { if (name) { actor.auto = false; actor.do(name); } for (let t = 0; t < sec; t += dt) stepActor(dt); }
const bubble = s => { const e = document.getElementById('say'); if (!e) return; e.textContent = s; e.classList.add('on'); clearTimeout(bubble.t); bubble.t = setTimeout(() => e.classList.remove('on'), 2200); };

// ---- 画面
const opt = { type: mobile ? THREE.UnsignedByteType : THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const out = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.quadVert, fragmentShader: S.outFrag, uniforms: { uA: F(null), uExp: F(1) }, depthTest: false, depthWrite: false })), oScene = new THREE.Scene(), oCam = new THREE.Camera(); out.frustumCulled = false; oScene.add(out);
let paintScreen = null; { const s = new THREE.WebGLRenderTarget(768, 448, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }), q = new THREE.Scene(), k = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.screenVert, fragmentShader: W.screenFrag, depthTest: false })); k.frustumCulled = false; q.add(k); paintScreen = () => { renderer.setRenderTarget(s); renderer.render(q, oCam); renderer.setRenderTarget(null); s.texture.anisotropy = 4; R.uScreen.value = s.texture; }; paintScreen(); } // モニターの絵は、最初に1回だけ描く（WebGLが戻った時も）
let rt, Wd = 1, Hd = 1, level = 0;
const LEVELS = mobile ? [[0.85, 4, 1], [0.76, 4, 0.85], [0.68, 4, 0.7], [0.6, 4, 0.55]] : [[1, 4, 1], [0.8, 4, 0.8], [0.65, 4, 0.6]]; // [解像度の倍率, ふちのなめらかさ, 毛と房の量]。重い時だけ1段ずつ下げる
let trial = {}; // 測る時だけ、条件を変える
function target() { const [scale, samples] = LEVELS[level]; rt?.dispose(); rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(Wd * scale * (trial.scale ?? 1))), Math.max(1, Math.round(Hd * scale * (trial.scale ?? 1))), { ...opt, samples: trial.samples ?? samples }); box2.on = false; }
const setLevel = l => { level = l; target(); };
// 画面のその場所にある物の位置。軽くするため、家具はおおまかな箱で調べる
const ray = new THREE.Raycaster(), aim = (x, y) => ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera), rb = new THREE.Box3(), rl = new THREE.Ray(), up = V3(0, 1, 0);
function pick(x, y) { aim(x, y); const { origin: o, direction: d } = ray.ray; let t = 1e9; const at = k => { if (k > 0.5 && k < t) t = k; }; const inside = (k, f) => { const p = V3().copy(d).multiplyScalar(k).add(o); if (f(p)) at(k); }, E = W.RS + 0.05;
  if (d.y < 0) inside(-o.y / d.y, p => Math.abs(p.x) < E && Math.abs(p.z) < E); inside((-W.RS - o.x) / d.x, p => p.y > 0 && p.y < W.WALL_H && Math.abs(p.z) < E); inside((-W.RS - o.z) / d.z, p => p.y > 0 && p.y < W.WALL_H && Math.abs(p.x) < E);
  for (const i of items) { rl.origin.copy(o).sub(V3(i.x, 0, i.z)).applyAxisAngle(up, -i.rot); rl.direction.copy(d).applyAxisAngle(up, -i.rot); for (const [a, b, c, w, h, l] of CATALOG[i.id].occ) { const q = rl.intersectBox(rb.set(V3(a - w, b - h, c - l), V3(a + w, b + h, c + l)), V3()); if (q) at(q.distanceTo(rl.origin)); } }
  const f = ray.ray.intersectSphere(new THREE.Sphere(center, 0.72 * SIZE), V3()); if (f) at(f.distanceTo(o)); return t < 1e8 ? V3().copy(d).multiplyScalar(t).add(o) : null; }
let follow = true, seeing = 'near'; // seeing: near=ふわを追う, whole=全体, free=自分で動かした（ここからは勝手に動かさない）
const controls = makeView({ camera, canvas, pick, onTap: (x, y) => editor?.on ? editor.tap(x, y) : tap(x, y), onFree: () => { follow = false; seeing = 'free'; flyFrom = null; }, grab: (x, y) => editor?.grab(x, y), drag: (x, y) => editor?.drag(x, y), drop: ok => editor?.drop(ok) }); let editor = null;
let whole = 30, near = 14;
function resize() { const w = innerWidth, h = innerHeight; if (w < 2 || h < 2) return; const dpr = Math.min(devicePixelRatio, mobile ? 1.75 : 2); Wd = Math.round(w * dpr); Hd = Math.round(h * dpr); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); target(); camera.aspect = w / h; camera.updateProjectionMatrix(); const t = Math.tan(camera.fov * Math.PI / 360), a = camera.aspect; whole = Math.max(4.6 / t, 5.35 / (t * a)); near = Math.max(2.6 / t, 2.15 / (t * a)); controls.maxDistance = whole * 1.15; }
const look = (yaw, pitch, dist, at) => controls.set(yaw, pitch, dist, at);
// 視点をなめらかに移す
let flyFrom = null, flyT = 0; const orb = () => ({ at: controls.cur.T.clone(), r: controls.cur.r, yaw: controls.cur.yaw, pitch: controls.cur.pitch }), keep = V3();
function fly(name, sec = 1.6) { const a = orb(); views[name](); const b = orb(); b.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)); flyFrom = { a, b, sec }; flyT = 0; stepFly(0); } // 近い方へ回りながら移る
function stepFly(dt) { if (!flyFrom) return; flyT = Math.min(1, flyT + dt / flyFrom.sec); const k = flyT * flyT * flyT * (flyT * (flyT * 6 - 15) + 10), { a, b } = flyFrom, mix = (p, q) => p + (q - p) * k; look(mix(a.yaw, b.yaw), mix(a.pitch, b.pitch), a.r * Math.pow(b.r / a.r, k), keep.copy(a.at).lerp(b.at, k)); if (flyT >= 1) flyFrom = null; }
const views = { whole: () => look(0.72, 0.5, whole, V3(-0.35, 1.25, -0.35)), edit: () => look(0.76, 0.86, whole * 0.92, V3(0, 0.3, 0)), near: () => look(0.62, 0.3, near * SIZE, V3(center.x, Math.max(1.0 * SIZE, center.y), center.z)) };
const clear = new THREE.Color();
let shadowKey = '';
// 毛の房の光。光・家具・ふわの位置が変わった時だけ計算し直す
let lightKey = '', rev = 0; const lightCam = new THREE.Camera();
function lightTufts() { const key = [cur.key.x, cur.key.z, cur.sun.x, cur.sunDir.x, cur.sunDir.z, cur.lamp, cur.bulbs, cur.sh[0].x, cur.sh[0].z].map(v => v.toFixed(4)).join() + shadowKey + rev; if (key === lightKey) return; lightKey = key; for (const it of items) { const f = it.mesh.userData.tuft; if (!f) continue; it.mesh.updateMatrixWorld(); f.p.matrix.copy(it.mesh.matrixWorld); f.p.matrixWorldNeedsUpdate = true; renderer.setRenderTarget(f.lt); renderer.render(f.ps, lightCam); } }
// 遠くて小さく見える時は、房を減らして、そのぶん大きくする
function tuftLod(it, pxAt, dens) { const f = it.mesh.userData.tuft; if (!f) return; const px = f.size / (pxAt * Math.max(2, camera.position.distanceTo(it.mesh.position))), k = Math.min(1, Math.max(0.85, px / 8)) * (0.35 + 0.65 * dens); f.G.instanceCount = Math.max(1, Math.round(f.n * k)); f.sz.value.set(Math.pow(k, -0.5), 1 - Math.min(1, Math.max(0, (px - 2.5) / 3.5))); const far = px < 5; f.G.setDrawRange(far ? 27 : 0, far ? 9 : 27); }
let dense = false, PC_NEAR = 230, warm = 2; // warm: 最初の2コマで細かい方を1度描いておき、切り替わる時に引っかからないようにする
// 視点も部屋も動いていない時は、ふわと影のある四角の中だけ描き直す（ほかの所は、前の絵をそのまま使う）
const box2 = { on: false, x0: 0, y0: 0, x1: 0, y1: 0 }, seenCam = new THREE.Matrix4(), dot = V3(); let seenKey = '', drawn = 0, full = true, partial = true, skipped = 0;
function fuwaRect() { let x0 = 9, y0 = 9, x1 = -9, y1 = -9; const put = p => { p.project(camera); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }, wide = actor.planted ? 1.15 : 1.5, beam = () => { const d = cur.sunDir, k = (-W.RS - center.x) / d.x; return cur.sun.x + cur.sun.y > 0.01 && k > 0 && Math.abs(center.y + d.y * k - W.WIN.y) < W.WIN.h + 1.5 && Math.abs(center.z + d.z * k - W.WIN.z) < W.WIN.w + 1.4; }, suns = beam() ? [L, cur.sunDir] : [L]; // 窓からの日ざしの影は、ふわが光の中にいる時だけ
  for (const X of [-wide, wide]) for (const Z of [-wide, wide]) for (const Y of [-1.5, 1.75]) { const px = center.x + X, pz = center.z + Z, py = Math.max(0, center.y + Y); put(dot.set(px, py, pz)); for (const l of suns) { const k = py / Math.max(0.2, l.y); put(dot.set(Math.max(-W.RS, Math.min(W.RS, px - l.x * k)), 0, Math.max(-W.RS, Math.min(W.RS, pz - l.z * k)))); put(dot.set(Math.max(-W.RS, px - l.x * k), py * 0.5, Math.max(-W.RS, pz - l.z * k))); } }
  for (const p of puffs) for (const s of [-0.2, 0.2]) put(dot.set(p.p[0] + s, p.p[1] + s, p.p[2] + s)); const w = rt.width, h = rt.height, m = 10; return { x0: Math.max(0, Math.floor((x0 * 0.5 + 0.5) * w) - m), y0: Math.max(0, Math.floor((y0 * 0.5 + 0.5) * h) - m), x1: Math.min(w, Math.ceil((x1 * 0.5 + 0.5) * w) + m), y1: Math.min(h, Math.ceil((y1 * 0.5 + 0.5) * h) + m) }; }
// 描き直す四角に、画面の上でかからない家具と壁は、丸ごと飛ばす
const spots2 = new Map(), hidden = [], wb = new THREE.Box3(); let spotKey = '';
function skipFar(x0, y0, x1, y1) { hidden.length = 0; if (spotKey !== seenKey) { spots2.clear(); spotKey = seenKey; } for (const m of scene.children) { const g = m.userData.baked; if (!g || !m.visible) continue; let q = spots2.get(m); if (!q) { let a0 = 9, b0 = 9, a1 = -9, b1 = -9, grow = 0.2; wb.copy(g.boundingBox); m.traverse(c => { if (c !== m && c.userData.baked) wb.union(inv.copy(m.matrixWorld).invert().multiply(c.matrixWorld) && new THREE.Box3().copy(c.userData.baked.boundingBox).applyMatrix4(inv)); if (c.material?.vertexShader === W.haloVert) grow = 1.6; }); wb.applyMatrix4(m.matrixWorld).expandByScalar(grow); for (let i = 0; i < 8; i++) { dot.set(i & 1 ? wb.min.x : wb.max.x, i & 2 ? wb.min.y : wb.max.y, i & 4 ? wb.min.z : wb.max.z).applyMatrix4(camera.matrixWorldInverse); if (dot.z > -camera.near) { a0 = b0 = -9; a1 = b1 = 9; break; } dot.applyMatrix4(camera.projectionMatrix); a0 = Math.min(a0, dot.x); a1 = Math.max(a1, dot.x); b0 = Math.min(b0, dot.y); b1 = Math.max(b1, dot.y); } q = [(a0 + 1) / 2 * rt.width, (b0 + 1) / 2 * rt.height, (a1 + 1) / 2 * rt.width, (b1 + 1) / 2 * rt.height]; spots2.set(m, q); } if (q[0] > x1 || q[2] < x0 || q[1] > y1 || q[3] < y0) { m.visible = false; hidden.push(m); } } }
export function draw(t) {
  applyHour(t); if (test) stepWalls(9);
  camera.near = Math.min(3, Math.max(0.4, camera.position.distanceTo(controls.target) * 0.12)); camera.updateProjectionMatrix();
  const px = 2 / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(center)) * rt.height * SIZE, dens = LEVELS[level][2]; fuwa.cull(camera, mobile ? Math.min(36000, Math.max(8000, 36000 * Math.pow(px / 420, 1.25))) * (0.4 + 0.6 * dens) : Math.min(110000, Math.max(24000, 110000 * Math.pow(px / 820, 1.1)))); fuwa.far(px < 160);
  U.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / rt.height; for (const it of items) { tuftLod(it, U.uPix.value, dens); if (it.mesh.userData.pc) { const [hi, lo] = it.mesh.userData.pc; R.uDesk.value.copy(it.mesh.matrixWorld); const out = Math.max(Math.abs(camera.position.x), Math.abs(camera.position.z)) - W.RS, px = 1.25 / (camera.position.distanceTo(tmp.set(PC.x * DS, 1.5 * DS, PC.z * DS).applyMatrix4(it.mesh.matrixWorld)) * U.uPix.value), was = hi.visible; hi.visible = warm-- > 0 || out < (was ? 0.5 : 0.25) || px > PC_NEAR * (was ? 0.88 : 1); lo.visible = !hi.visible; } } // 目（カメラ）の真下が床に入ったら、必ず細かいPC。床の外でも、画面で大きく映る時は細かい方。境目でちらつかないように、戻る時は少し余裕を持たせる
  stepFar();
  if (roomDirty) { roomDirty = false; rev++; renderer.setRenderTarget(roomRT); renderer.clear(); renderer.render(sRoom, roomCam); } // 持ち上げた・布団が動いた時は、部屋の影も描き直す
  const key = `${shadowTick >> (dense ? 1 : 0)}`; // ふわの影は、動いた時だけ描き直す。60コマの時は1コマおき
  if (key !== shadowKey) { shadowKey = key; fuwaCam.position.copy(L).multiplyScalar(4).add(tmp.copy(center)); fuwaCam.lookAt(tmp); fuwaCam.updateMatrixWorld(); U.uShadowMat.value.multiplyMatrices(fuwaCam.projectionMatrix, fuwaCam.matrixWorldInverse); renderer.setRenderTarget(fuwaRT); renderer.clear(); renderer.render(sFuwa, fuwaCam); }
  lightTufts();
  clear.setRGB(...cur.bg.toArray().map(v => Math.sqrt(v * 0.8))); const now = [rev, rt.id ?? rt.texture.id, walls.left.fade.toFixed(3), walls.back.fade.toFixed(3), cur.key.x.toFixed(4), cur.sun.x.toFixed(4), cur.lamp.toFixed(3), cur.bg.x.toFixed(4), U.uPix.value].join(), still = partial && now === seenKey && camera.matrixWorld.equals(seenCam) && !flyFrom && !editor?.on; seenKey = now; seenCam.copy(camera.matrixWorld);
  const r = fuwaRect(); full = !still || !box2.on; if (full) rt.scissorTest = false; else { const x0 = Math.min(r.x0, box2.x0), y0 = Math.min(r.y0, box2.y0), x1 = Math.max(r.x1, box2.x1), y1 = Math.max(r.y1, box2.y1); rt.scissor.set(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)); rt.scissorTest = true; skipFar(x0, y0, x1, y1); } Object.assign(box2, r, { on: true });
  renderer.setRenderTarget(rt); renderer.setClearColor(clear, 1); renderer.clear(); renderer.render(scene, camera); drawn = renderer.info.render.triangles; for (const m of hidden) m.visible = true; hidden.length = 0;
  out.material.uniforms.uA.value = rt.texture; renderer.setRenderTarget(null); renderer.render(oScene, oCam);
}
addEventListener('resize', resize); resize(); setHour(test ? 'day' : hourNow()); refresh(); bake(test); views.whole();
const ready = () => { const w = document.getElementById('wait'); if (w) w.remove(); }; if (test) ready();
let want = hour, wake = 0; const touch = () => { wake = performance.now(); }, focus = center.clone(), delta = V3();
// 「ふわ」の時だけ、カメラがふわを追いかけて、見やすい角度へゆっくり回る
const ANGLE = { pc: [-0.16, 0.52], cocoa: [0.62, 0.22], read: [-0.25, 0.26], water: [-0.22, 0.20], dance: [0.55, 0.24], sleep: [0.62, 0.50], sofa: [0.72, 0.24] }; // 行動ごとの、見やすい角度 [向き, 見下ろす角度]
function stepCamera(dt) { delta.copy(center); delta.y = Math.max(SIZE, center.y); delta.sub(focus).multiplyScalar(1 - Math.exp(-dt * 2.2)); focus.add(delta); if (!follow || flyFrom) return; controls.shift(delta); const y = ANGLE[actor.doing]; if (y === undefined) return; const g = controls.goal, k = 1 - Math.exp(-dt * 0.9); g.yaw += Math.max(-0.5 * dt, Math.min(0.5 * dt, (y[0] - g.yaw) * k)); g.pitch += (y[1] - g.pitch) * k * 0.6; }
// タップ: ふわなら返事、家具や小物なら、そこへ行く
const TAP = { ...Object.fromEntries(Object.values(CATALOG).map(d => [d.id, d.tap ?? 'use'])), bunny: 'sleep', mug: 'cocoa', book: 'read' }, PLANT = V3(1.6 * DS, 1.2, 0.56 * DS); // 机のはしの植物をタップしたら、水やり
function tap(x, y) { aim(x, y); const s = new THREE.Sphere(center.clone(), 0.72 * SIZE), h = ray.ray.intersectSphere(s, V3()), me = h ? h.distanceTo(camera.position) : 1e9; let best = 1e9, id = '', hitAt = null; let hitItem = null; for (const [n, o, it] of [...items.map(i => [i.id, i.mesh, i]), ...Object.entries(props).filter(([, p]) => p.g.visible).map(([n, p]) => [n, p.g])]) { if (!TAP[n] || actor.hold?.id === n) continue; const r = ray.intersectObject(o, true).filter(q => !q.object.geometry.isInstancedBufferGeometry)[0]; if (r && r.distance < best + (CATALOG[n] ? 0 : 0.15)) { best = r.distance; id = n; hitAt = r.point; hitItem = it; } } if (me < best) actor.poke(); else if (id && TAP[id] === 'use') { const w = actor.use(hitItem); actor.auto = true; if (w) bubble(w); touch(); } else if (id) command(id === 'desk' && PLANT.clone().applyMatrix4(items.find(i => i.id === 'desk').mesh.matrixWorld).distanceTo(hitAt) < 0.55 ? 'water' : TAP[id]); }
function command(n) { const w = actor.trouble(n); if (w) { bubble(w); touch(); return; } if (n === 'auto') { actor.auto = true; if (actor.doing !== 'idle') actor.do('idle'); } else { actor.auto = true; actor.do(n); } touch(); }
document.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => { command(b.dataset.do); if (seeing === 'free') { seeing = 'near'; follow = true; fly('near'); } }));
const nowEl = document.getElementById('now'), sayEl = document.getElementById('say'); let nowText = ''; const q3 = V3();
function stepUI() { if (actor.now !== nowText) { nowText = actor.now; if (nowEl) nowEl.textContent = nowText; } if (sayEl?.classList.contains('on')) { q3.setFromMatrixPosition(fuwa.rig.byName.head.matrixWorld).addScaledVector(V3(0, 1, 0), 0.95 * SIZE).project(camera); sayEl.style.transform = `translate(${(q3.x * 0.5 + 0.5) * innerWidth}px,${(0.5 - q3.y * 0.5) * innerHeight}px) translate(-50%,-100%)`; } }
for (const e of ['pointerdown', 'pointermove', 'wheel']) addEventListener(e, ev => { if (e !== 'pointermove' || ev.buttons) { touch(); } }, { passive: true });
// ---- 時計。光は、いまの時刻に合わせる。ボタンで、昼・夕方・夜に固定もできる
const LIGHTS = [['', 'いま'], ['day', '昼'], ['dusk', '夕方'], ['night', '夜']], clockEl = document.getElementById('clock'), dateEl = document.getElementById('date'), lightEl = document.getElementById('light'); let lamp = 0, clockText = '';
function stepClock(d = new Date()) { const t = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; if (t !== clockText) { clockText = t; clockEl.textContent = t; dateEl.textContent = `${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`; } want = LIGHTS[lamp][0] || hourNow(d); }
lightEl.addEventListener('click', () => { lamp = (lamp + 1) % LIGHTS.length; lightEl.textContent = `光: ${LIGHTS[lamp][1]}`; lightEl.setAttribute('aria-label', `部屋の光: ${LIGHTS[lamp][1]}。押すと切りかわる`); if (!test) stepClock(); }); stepClock();
// ---- もようがえ
editor = makeEditor({ items, stash, CATALOG, layout, boxes, actor, place, putBack, takeOut, addItem, recolor, mark, relayout, commit() { refresh(); relayout(); bake(false); }, ray: (x, y) => { aim(x, y); return ray.ray; }, fly, DEFAULT, thumb, touch, onEnd() { seeing = 'whole'; follow = false; fly('whole'); showActs(); } });
function showActs() { document.querySelectorAll('[data-do]').forEach(b => { const w = b.dataset.do === 'auto' ? '' : actor.trouble(b.dataset.do); b.classList.toggle('off', !!w); b.title = w; }); }
showActs(); 
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { seeing = b.dataset.view; follow = seeing === 'near'; fly(b.dataset.view); }));
window.room = { get partial() { return partial; }, set partial(v) { partial = v; }, get full() { return full; }, farMesh, get rect() { return box2; }, CATALOG, place, editor, layout, stash, thumb, relayout, stepClock, showActs, bakeAll: () => bake(true), applyPose, ZERO, actor, sim, deform, setLevel, walls, fly, samples: () => rt.samples, scene, U, R, W, items, props, style, controls, applyStyle, refresh, setHour: h => setHour(h), views, look, camera, renderer, fuwa, pos, setFace: v => { face = v; }, draw: t => { draw(t); renderer.getContext().finish(); }, V3, get size() { return [rt.width, rt.height]; }, near: () => near };
// 家具を1つだけ描いた小さな絵（しまってある物の一覧に使う）
const thumbs = {}; function thumb(id, c) { const key = id + c; if (thumbs[key]) return thumbs[key]; applyHour(0); const n = 176, sc = new THREE.Scene(), add = (k, bed) => { const g = geometryOf(k), q = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'aMat']) q.setAttribute(a, g.attributes[a]); q.setIndex(g.index); q.setDrawRange(0, g.userData.solid); q.setAttribute('aAO', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).fill(255).map((v, i) => i % 4 ? 0 : 255), 4, true)); const m = new THREE.Mesh(q, roomMat(paletteOf(k, c), {}, W.roomFrag, { defines: bed ? { BED: 1 } : {} })); m.frustumCulled = false; sc.add(m); return new THREE.Box3().setFromBufferAttribute(g.attributes.position); }; const b = add(id, id === 'bed'); if (id === 'desk') b.union(add('pcLo'));
  const at = V3(40, 0, 40); for (const m of sc.children) { m.position.copy(at); m.updateMatrixWorld(); } const mid = b.getCenter(V3()).add(at), r = b.getSize(V3()).length() / 2, cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100); cam.position.copy(mid).add(V3(0.62, 0.55, 1).normalize().multiplyScalar(r / Math.sin(12 * Math.PI / 180) * 0.94)); cam.lookAt(mid); cam.updateMatrixWorld(); const t = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4), eye = U.uCam.value; U.uCam.value = cam.position; renderer.setRenderTarget(t); renderer.setClearColor(0xffffff, 0); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(t, 0, 0, n, n, px); U.uCam.value = eye; renderer.setRenderTarget(null); t.dispose(); sc.children.forEach(m => m.material.dispose());
  const cv = document.createElement('canvas'), h = n / 2; cv.width = cv.height = h; const x = cv.getContext('2d'), im = x.createImageData(h, h); for (let j = 0; j < h; j++) for (let i = 0; i < h; i++) { let A = 0; const o = [0, 0, 0]; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((n - 1 - j * 2 - q) * n + i * 2 + p) * 4, a = px[k + 3] / 255; A += a; for (let e = 0; e < 3; e++) o[e] += px[k + e] * a; } const k = (j * h + i) * 4; for (let e = 0; e < 3; e++) im.data[k + e] = A ? Math.min(255, o[e] / A * 1.04) : 0; im.data[k + 3] = A / 4 * 255; } x.putImageData(im, 0, 0); return thumbs[key] = cv.toDataURL(); }
// ---- くり返し。さわって10秒たったら、描く回数を減らす。画面を離れたら止める
if (!test) {
  // 下げても速くならない時（省電力で30コマに制限されている等）は、元に戻してもう触らない
  let win = [], before = 0, useless = 0, lock = false;
  const adapt = ms => { if (lock || win.push(ms) < 20) return; const avg = win.reduce((a, b) => a + b) / win.length; win = []; if (before) { useless = avg > before * 0.93 ? useless + 1 : 0; before = 0; if (useless >= 2) { lock = true; setLevel(Math.max(0, level - 2)); return; } } if (avg > 18.4 && level < LEVELS.length - 1) { before = avg; setLevel(level + 1); } };
  let last = 0, clock = 0, id = 0; const fps = document.getElementById('fps'); let n = 0, acc = 0;
  const loop = t => {
    if (baker.busy && !R.uBaked.value) { id = requestAnimationFrame(loop); if (baker.step(4)) { R.uBaked.value = 1; rev++; } last = t; return; } ready(); // 最初の影の計算。1コマに少しずつ進めて、終わるまでは「あたためてるところ」
    id = requestAnimationFrame(loop); const busy = flyFrom || t - wake < 10000 || editor.on || bench.on, rest = quiet > 0.8, gap = busy ? 0 : rest ? 1000 / 15 : 1000 / 30; if (t - last < gap - 4) return;
    const raw = (t - last) / 1000 || 0.016, dt = Math.min(0.1, raw); last = t; if (busy && raw < 1 && !bench.on) adapt(raw * 1000); const j0 = performance.now(); clock += dt; stepClock(); editor.step(dt); setHour(want, 1 - Math.exp(-dt / 0.6)); dense = busy; if (!bench.on) { stepActor(dt); stepFly(dt); stepCamera(dt); } else shadowTick++; if (!flyFrom) controls.update(dt); stepWalls(dt); draw(clock); stepUI(); if (bench.on) bench.step(raw * 1000, performance.now() - j0);
    if (busy) { n++; acc += raw; if (acc > 0.5) { fps.textContent = Math.round(n / acc) + 'fps'; n = acc = 0; } }
  };
  // 測る: 右上の fps を押す
  const bench = makeBench({ el: document.getElementById('bench'), renderer, setCase(c) { trial = c; target(); farMost = !!c.far; partial = false; fuwa.group.visible = c.fuwa !== false; const fur = c.fur !== false; scene.traverse(m => { if (m.geometry?.isInstancedBufferGeometry) m.layers.set(fur ? 0 : 1); }); const parts = [...items.map(i => i.mesh), ...Object.values(props).map(p => p.g)]; for (const m of parts) m.traverse(q => { if (!q.geometry?.isInstancedBufferGeometry || fur) q.layers.set(c.room === false ? 1 : 0); }); for (const w of [...walls.left.set, ...walls.back.set]) w.layers.set(c.room === false ? 1 : 0); rev++; }, info: () => `絵の大きさ ${rt.width}×${rt.height}  画質 ${level + 1}段目  三角形 ${(drawn / 1000).toFixed(0)}k`, onEnd() { partial = true; } });
  fps.addEventListener('click', () => bench.start());
  // 止める・動かす
  const waitEl = document.getElementById('wait'), run = () => { cancelAnimationFrame(id); last = performance.now(); touch(); id = requestAnimationFrame(loop); };
  const power = makePower({ canvas, renderer, run, halt: () => cancelAnimationFrame(id), onBack(sec) { win = []; before = 0; stepClock(); box2.on = false; if (sec > 60) setHour(want, 1); resize(); }, onLost() { if (!document.body.contains(waitEl)) { waitEl.textContent = 'もどしてるところ…'; document.body.append(waitEl); } }, onRestore() { lightKey = shadowKey = ''; roomDirty = true; box2.on = false; paintScreen(); target(); if (!R.uBaked.value) bake(false); } });
  if (power.running) run(); setTimeout(() => fly('near', 2.6), 1300);
}
