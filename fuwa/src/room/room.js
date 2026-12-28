// ふわの部屋。部屋・家具・光を組み立てて、ふわを置く。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as S from '../shaders.js';
import { createFuwa } from '../fuwa.js';
import { furTexture, feltTexture } from '../data.js';
import { LIGHT } from '../light.js';
import * as W from './world.js';
import { CATALOG, geometryOf, paletteOf } from './furniture.js';
import bytes from '../../assets/fuwa.bin';
import meta from '../../assets/fuwa.json';

const test = /noauto/.test(location.hash), mobile = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
const canvas = document.getElementById('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: test });
renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const camera = new THREE.PerspectiveCamera(30, 1, 3, 130), scene = new THREE.Scene(), sFuwa = new THREE.Scene(), sRoom = new THREE.Scene();
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), F = v => ({ value: v });

// ---- 光。鍵になる光は、部屋の右手前の上から（向きは固定）
const KEY_YAW = 0.62, L = V3(...LIGHT.dir).normalize().applyAxisAngle(V3(0, 1, 0), KEY_YAW);
const U = { uCam: F(camera.position), uKeyDir: F(L), uKeyCol: F(V3()), uSH: F(Array.from({ length: 9 }, () => V3())), uEnvRot: F(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(-KEY_YAW))),
  uShadowMat: F(new THREE.Matrix4()), uShadow: F(null), uShadowSoft: F(0.011), uShadowBias: F(0.0045), uShadowAmt: F(0.8), uFrame: F(0), uPix: F(0.001),
  uSunDir: F(V3(0, 1, 0)), uSunCol: F(V3()), uPtPos: F([V3(0, -9, 0), V3(0, -9, 0), V3(0, -9, 0)]), uPtCol: F([V3(), V3(), V3()]), uRoomLit: F(V3(1, 1, 1)), uHero: F(V3()), uWin: F(new THREE.Vector4(W.WIN.x, W.WIN.y, W.WIN.w, W.WIN.h)) };
const depthRT = n => new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const fuwaRT = depthRT(mobile ? 1024 : 2048), roomRT = depthRT(mobile ? 1536 : 2560); U.uShadow.value = fuwaRT.depthTexture;
const fuwaCam = new THREE.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, 1, 7), roomCam = new THREE.OrthographicCamera(-5.2, 5.2, 5.2, -5.2, 1, 17);
roomCam.position.copy(L).multiplyScalar(9).add(V3(-0.2, 1.4, -0.2)); roomCam.lookAt(-0.2, 1.4, -0.2); roomCam.updateMatrixWorld();

const fuwa = createFuwa(bytes, meta, U, mobile, { ROOM: 1 }); scene.add(fuwa.group); sFuwa.add(fuwa.shadow);

// ---- 部屋の素材
const tex = d => { const t = new THREE.DataTexture(d, 512, 512); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = mobile ? 2 : 8; t.needsUpdate = true; return t; };
const vox = W.makeVoxels(), ground = new THREE.DataTexture(new Uint8Array(bytes.buffer, bytes.byteOffset + meta.sec.ground[0], meta.sec.ground[1]).slice(), 160, 160, THREE.RGFormat); ground.minFilter = ground.magFilter = THREE.LinearFilter; ground.needsUpdate = true;
const R = { ...U, uVox: F(vox), uShadowR: F(roomRT.depthTexture), uShadowRMat: F(new THREE.Matrix4().multiplyMatrices(roomCam.projectionMatrix, roomCam.matrixWorldInverse)), uTex: F(tex(furTexture())), uFelt: F(tex(feltTexture())), uAO: F(ground), uGlow: F(0.2), uFloor: F(0), uFuwa: F(new THREE.Vector4(0, 0, 0, 1)), uFuwaRot: F(new THREE.Vector2(1, 0)), uTime: F(0), uSkyA: F(V3()), uSkyB: F(V3()), uSnow: F(V3()), uStars: F(0) };
const roomMat = (pal, u = {}, frag = W.roomFrag) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.roomVert, fragmentShader: frag, side: THREE.DoubleSide, defines: { ROOM: 1, RT: mobile ? 5 : 14, ...(mobile && { LITE: 1 }) }, uniforms: { ...R, uPal: F(pal), uBad: F(0), uPick: F(0), ...u } });
const depthMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: W.roomVert, fragmentShader: S.depthFrag, side: THREE.DoubleSide, defines: { SHADOW: 1 }, uniforms: U });
const hex = h => { const c = new THREE.Color(h); return V3(c.r, c.g, c.b); };

const hands = []; // 時計の針 [時, 分]
const style = { wall: 0, floor: 0, curtain: 0 }, shellPal = Array.from({ length: 6 }, () => V3());
function applyStyle() { shellPal[0].copy(hex(W.STYLE.wall[style.wall][1])); shellPal[1].copy(hex('#f7f2e8')); shellPal[2].copy(hex(W.STYLE.floor[style.floor][1])); shellPal[4].copy(hex(W.STYLE.curtain[style.curtain])); shellPal[5].copy(hex('#c89f74')); R.uFloor.value = W.STYLE.floor[style.floor][2]; }
applyStyle(); shellPal[3].copy(hex('#ffd98c'));
{ const m = new THREE.Mesh(W.shell(), roomMat(shellPal)); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); const g = new THREE.Mesh(W.garland(), roomMat([hex('#ffdf9e'), hex('#8a7a66'), ...shellPal.slice(2)])); g.renderOrder = 3; scene.add(g);
  const ck = new THREE.Mesh(W.clockFace(), roomMat(shellPal)); ck.position.set(...W.CLOCK); ck.renderOrder = 3; scene.add(ck); hands.push(...[[0.2, 0.026, 0.062], [0.28, 0.018, 0.076]].map(([l, w, z]) => { const h = new THREE.Mesh(W.clockHand(l, w), ck.material); h.position.set(0, 0, z); h.renderOrder = 3; ck.add(h); return h; }));
  const v = new THREE.PlaneGeometry(2 * W.WIN.w, 2 * W.WIN.h); v.setAttribute('aMat', new THREE.Float32BufferAttribute(new Float32Array(16), 4)); const win = new THREE.Mesh(v, roomMat(shellPal, {}, W.viewFrag)); win.position.set(W.WIN.x, W.WIN.y, -W.RS - 0.17); win.renderOrder = 4; scene.add(win); }

// ---- 家具。{ id, x, z, rot, c } の並びがすべて。変えたら refresh()
const items = [];
function addItem(o) { const pal = paletteOf(o.id, o.c), u = { uBad: F(0), uPick: F(0) }, m = new THREE.Mesh(geometryOf(o.id), roomMat(pal, u)), s = new THREE.Mesh(m.geometry, depthMat); m.renderOrder = 2; const it = { ...o, mesh: m, shadow: s, u }; m.userData.item = it; scene.add(m); if (!CATALOG[o.id].flat) sRoom.add(s); items.push(it); place(it); return it; }
function place(it) { for (const m of [it.mesh, it.shadow]) { m.position.set(it.x, 0, it.z); m.rotation.y = it.rot; m.updateMatrixWorld(); } }
let lights = [];
function refresh() { // 家具の影と、まわりの暗さを計算し直す（動かした時だけ）
  W.bakeVoxels(vox, items); renderer.setRenderTarget(roomRT); renderer.clear(); renderer.render(sRoom, roomCam);
  lights = items.filter(i => CATALOG[i.id].light).slice(0, 2).map(i => { const l = CATALOG[i.id].light, p = V3(...l.at).applyAxisAngle(V3(0, 1, 0), i.rot).add(V3(i.x, 0, i.z)); return { ...l, p }; });
  lights.push({ p: V3(-W.RS + 0.5, 3.0, 0), color: [1.0, 0.66, 0.36], power: 1, bulbs: true }); // 壁の豆電球をまとめて1つの光に
  U.uPtPos.value.forEach((v, k) => lights[k] ? v.copy(lights[k].p) : v.set(0, -9, 0));
}
const Q = Math.PI / 2;
export const DEFAULT = [
  { id: 'bed', x: 2.25, z: -1.95, rot: 0, c: 0 }, { id: 'stove', x: -2.85, z: -2.95, rot: Q * 0.0, c: 0 }, { id: 'plant', x: 0.75, z: -3.05, rot: 0.4, c: 0 }, { id: 'shelf', x: -3.28, z: -0.95, rot: Q, c: 0 },
  { id: 'sofa', x: -2.92, z: 1.35, rot: Q, c: 0 }, { id: 'rug', x: -0.45, z: 1.0, rot: 0, c: 0 }, { id: 'table', x: -1.1, z: 1.25, rot: 0, c: 0 }, { id: 'lamp', x: -3.12, z: 3.05, rot: 0, c: 0 },
  { id: 'cushion', x: 0.55, z: 2.35, rot: 0, c: 0 }, { id: 'snowman', x: 2.9, z: 0.45, rot: -0.5, c: 0 }, { id: 'blocks', x: 2.7, z: 2.7, rot: -0.5, c: 0 },
];
DEFAULT.forEach(addItem);

// ---- 時間帯
const cur = { key: V3(), hero: V3(), sun: V3(), sunDir: V3(), lamp: 0, stove: 0, bulbs: 0, sky: [V3(), V3(), V3()], stars: 0, bg: V3(), sh: Array.from({ length: 9 }, () => V3()) }; let hour = 'day';
function setHour(h, k = 1) { hour = h; const a = W.HOURS[h]; cur.key.lerp(a.key, k); cur.hero.lerp(a.hero, k); cur.sun.lerp(a.sun, k); cur.sunDir.lerp(a.sunDir, k).normalize(); cur.lamp += (a.lamp - cur.lamp) * k; cur.stove += (a.stove - cur.stove) * k; cur.stars += (a.stars - cur.stars) * k; cur.bulbs += (a.bulbs - cur.bulbs) * k; cur.bg.lerp(a.bgV, k); cur.sky.forEach((v, i) => v.lerp(a.skyV[i], k)); cur.sh.forEach((v, i) => v.lerp(a.sh[i], k)); }
function applyHour(t) {
  U.uKeyCol.value.copy(cur.key); U.uHero.value.copy(cur.hero); U.uSunCol.value.copy(cur.sun); U.uSunDir.value.copy(cur.sunDir); U.uSH.value.forEach((v, i) => v.copy(cur.sh[i])); R.uGlow.value = cur.lamp; R.uSkyA.value.copy(cur.sky[0]); R.uSkyB.value.copy(cur.sky[1]); R.uSnow.value.copy(cur.sky[2]); R.uStars.value = cur.stars;
  lights.forEach((l, i) => { const f = l.flicker ? cur.stove * (0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 13.7)) : l.bulbs ? cur.bulbs : cur.lamp; U.uPtCol.value[i].set(...l.color).multiplyScalar(l.power * f); });
  for (let i = lights.length; i < 3; i++) U.uPtCol.value[i].set(0, 0, 0);
}
export const hourNow = (d = new Date()) => { const h = d.getHours() + d.getMinutes() / 60; return h < 5.5 || h >= 18.5 ? 'night' : h >= 16 || h < 6.5 ? 'dusk' : 'day'; };

// ---- ふわの位置
const pos = V3(0.55, 0, 0.35); let face = 0.62;
const lit = V3(1, 1, 1), tmp = V3();
const onRug = (x, z) => items.some(i => i.id === 'rug' && Math.hypot(i.x - x, i.z - z) < 1.45) ? 0.036 : 0; // ラグの上では、厚みのぶん上がる
function placeFuwa(k = 1) {
  pos.y = onRug(pos.x, pos.z); const r = fuwa.rig.root; r.position.copy(pos); r.rotation.y = face; R.uFuwa.value.set(pos.x, pos.y, pos.z, 1); R.uFuwaRot.value.set(Math.cos(face), Math.sin(face));
  let a = 0; for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; a += W.voxAt(vox, pos.x + Math.cos(t) * 0.85, 0.7, pos.z + Math.sin(t) * 0.85); }
  const ray = (d, n = 9) => { let v = 1; for (let i = 1; i <= n; i++) v *= 1 - 0.8 * W.voxAt(vox, pos.x + d.x * i * 0.32, 1.05 + d.y * i * 0.32, pos.z + d.z * i * 0.32); return v; };
  lit.lerp(tmp.set(1.1 - 0.4 * a / 8, ray(cur.sunDir), 0.4 + 0.7 * ray(L)), k); U.uRoomLit.value.copy(lit);
}

// ---- 画面
const opt = { type: mobile ? THREE.UnsignedByteType : THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const out = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.quadVert, fragmentShader: S.outFrag, uniforms: { uA: F(null), uExp: F(1) }, depthTest: false, depthWrite: false })), oScene = new THREE.Scene(), oCam = new THREE.Camera(); out.frustumCulled = false; oScene.add(out);
let rt, Wd = 1, Hd = 1, level = 0;
const LEVELS = mobile ? [[0.8, 4], [0.7, 4], [0.62, 2], [0.54, 2], [0.46, 2]] : [[1, 4], [0.8, 4], [0.65, 4], [0.5, 2]]; // [解像度の倍率, ふちのなめらかさ]。重い時だけ1段ずつ下げる
function target() { const [scale, samples] = LEVELS[level]; rt?.dispose(); rt = new THREE.WebGLRenderTarget(Math.round(Wd * scale), Math.round(Hd * scale), { ...opt, samples }); }
const controls = new OrbitControls(camera, canvas); Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.2, minAzimuthAngle: 0.06, maxAzimuthAngle: 1.5, minPolarAngle: 0.62, maxPolarAngle: 1.47, minDistance: 6 });
let whole = 30, near = 14;
function resize() { const w = innerWidth, h = innerHeight; if (w < 2 || h < 2) return; const dpr = Math.min(devicePixelRatio, mobile ? 1.75 : 2); Wd = Math.round(w * dpr); Hd = Math.round(h * dpr); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); target(); camera.aspect = w / h; camera.updateProjectionMatrix(); const t = Math.tan(camera.fov * Math.PI / 360), a = camera.aspect; whole = Math.max(4.6 / t, 5.35 / (t * a)); near = Math.max(2.6 / t, 2.15 / (t * a)); controls.maxDistance = whole * 1.15; }
function look(yaw, pitch, dist, at) { controls.target.copy(at); camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(at); controls.update(); }
// 視点をなめらかに移す
let flyFrom = null, flyT = 0;
function fly(name, sec = 1.8) { const a = camera.position.clone(), b = controls.target.clone(); views[name](); flyFrom = { a, b, a2: camera.position.clone(), b2: controls.target.clone(), sec }; flyT = 0; camera.position.copy(a); controls.target.copy(b); }
function stepFly(dt) { if (!flyFrom) return; flyT = Math.min(1, flyT + dt / flyFrom.sec); const k = flyT * flyT * flyT * (flyT * (flyT * 6 - 15) + 10); controls.target.lerpVectors(flyFrom.b, flyFrom.b2, k); camera.position.lerpVectors(flyFrom.a, flyFrom.a2, k); if (flyT >= 1) flyFrom = null; }
const views = { whole: () => look(0.72, 0.5, whole, V3(-0.35, 1.25, -0.35)), near: () => look(0.62, 0.3, near, V3(pos.x, 1.0, pos.z)) };
const clear = new THREE.Color();
let shadowKey = '';
export function draw(t) {
  R.uTime.value = t; applyHour(t); { const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60; hands[0].rotation.z = -(d.getHours() % 12 + m / 60) * Math.PI / 6; hands[1].rotation.z = -m * Math.PI / 30; } placeFuwa(1); fuwa.rig.update(); camera.updateMatrixWorld();
  const px = 2 / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(tmp.set(pos.x, 1, pos.z))) * rt.height, q = Math.min(1, Math.max(0, (px - 280) / 540)); fuwa.cull(camera, Math.min(mobile ? 36000 : 110000, 30000 + 80000 * q * q * (3 - 2 * q)));
  U.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / rt.height;
  const key = `${pos.x.toFixed(3)},${pos.y.toFixed(3)},${pos.z.toFixed(3)},${face.toFixed(3)}`; // ふわの影は、動いた時だけ描き直す
  if (key !== shadowKey) { shadowKey = key; fuwaCam.position.copy(L).multiplyScalar(4).add(tmp.set(pos.x, pos.y + 0.95, pos.z)); fuwaCam.lookAt(tmp); fuwaCam.updateMatrixWorld(); U.uShadowMat.value.multiplyMatrices(fuwaCam.projectionMatrix, fuwaCam.matrixWorldInverse); renderer.setRenderTarget(fuwaRT); renderer.clear(); renderer.render(sFuwa, fuwaCam); }
  clear.setRGB(...cur.bg.toArray().map(v => Math.sqrt(v * 0.8))); renderer.setRenderTarget(rt); renderer.setClearColor(clear, 1); renderer.clear(); renderer.render(scene, camera);
  out.material.uniforms.uA.value = rt.texture; renderer.setRenderTarget(null); renderer.render(oScene, oCam);
}
addEventListener('resize', resize); resize(); setHour(test ? 'day' : hourNow()); refresh(); views.whole();
document.getElementById('wait')?.remove();
let want = hour, wake = 0; const touch = () => { wake = performance.now(); };
for (const e of ['pointerdown', 'pointermove', 'wheel']) addEventListener(e, ev => { if (e !== 'pointermove' || ev.buttons) { touch(); if (ev.target === canvas) flyFrom = null; } }, { passive: true });
document.querySelectorAll('[data-hour]').forEach(b => b.addEventListener('click', () => { want = b.dataset.hour; })); document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => fly(b.dataset.view)));
window.room = { U, R, W, items, style, applyStyle, refresh, setHour: h => setHour(h), views, look, camera, renderer, fuwa, pos, setFace: v => { face = v; }, draw: t => { draw(t); renderer.getContext().finish(); }, V3, get size() { return [rt.width, rt.height]; }, near: () => near };
// ---- くり返し。さわって10秒たったら、描く回数を減らす。画面を離れたら止める
if (!test) {
  // 下げても速くならない時（省電力で30コマに制限されている等）は、元に戻してもう触らない
  let win = [], before = 0, useless = 0, lock = false; const setLevel = l => { level = l; target(); };
  const adapt = ms => { if (lock || win.push(ms) < 20) return; const avg = win.reduce((a, b) => a + b) / win.length; win = []; if (before) { useless = avg > before * 0.93 ? useless + 1 : 0; before = 0; if (useless >= 2) { lock = true; setLevel(Math.max(0, level - 2)); return; } } if (avg > 20.5 && level < LEVELS.length - 1) { before = avg; setLevel(level + 1); } };
  let last = 0, clock = 0, id = 0; const fps = document.getElementById('fps'); let n = 0, acc = 0;
  const loop = t => {
    id = requestAnimationFrame(loop); const busy = flyFrom || t - wake < 10000, gap = busy ? 0 : 1000 / 15; if (t - last < gap - 4) return;
    const raw = (t - last) / 1000 || 0.016, dt = Math.min(0.1, raw); last = t; if (busy && raw < 1) adapt(raw * 1000); clock += dt; setHour(want, 1 - Math.exp(-dt / 0.6)); stepFly(dt); controls.dampingFactor = 1 - Math.exp(-dt / 0.05); controls.update(); draw(clock);
    if (busy) { n++; acc += raw; if (acc > 0.5) { fps.textContent = Math.round(n / acc) + 'fps'; n = acc = 0; } }
  };
  const start = () => { cancelAnimationFrame(id); last = performance.now(); touch(); id = requestAnimationFrame(loop); };
  document.addEventListener('visibilitychange', () => document.hidden ? cancelAnimationFrame(id) : start()); start(); setTimeout(() => fly('near', 2.6), 1300);
}
