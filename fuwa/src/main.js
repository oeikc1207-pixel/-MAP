import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as S from './shaders.js';
import { createFuwa } from './fuwa.js';
import { LIGHT, computeSH } from './light.js';
import bytes from '../assets/fuwa.bin';
import meta from '../assets/fuwa.json';

const BG = 0xf1f0ee, canvas = document.getElementById('view'), mobile = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: /noauto/.test(location.hash) });
renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const camera = new THREE.PerspectiveCamera(15, 1, 2, 60), scene = new THREE.Scene(), sScene = new THREE.Scene();
const bg = new THREE.Color(BG); // 線形の値で持つ

const U = { uCam: { value: camera.position }, uKeyDir: { value: new THREE.Vector3() }, uKeyCol: { value: new THREE.Vector3(...LIGHT.key) }, uSH: { value: computeSH(LIGHT.env) }, uEnvRot: { value: new THREE.Matrix3() },
  uShadowMat: { value: new THREE.Matrix4() }, uShadow: { value: null }, uShadowSoft: { value: 0.011 }, uShadowBias: { value: 0.0045 }, uShadowAmt: { value: 0.8 }, uFrame: { value: 0 }, uPix: { value: 0.001 } };
const SM = mobile ? 1280 : 2048, shadowRT = new THREE.WebGLRenderTarget(SM, SM, { depthTexture: new THREE.DepthTexture(SM, SM, THREE.FloatType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
U.uShadow.value = shadowRT.depthTexture;
const lightCam = new THREE.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, 1, 7);

const fuwa = createFuwa(bytes, meta, U, mobile);
const shift = new THREE.Vector2();
scene.add(fuwa.group); sScene.add(fuwa.shadow);
{ const ao = new THREE.DataTexture(new Uint8Array(bytes.buffer, bytes.byteOffset + meta.sec.ground[0], meta.sec.ground[1]).slice(), 160, 160, THREE.RGFormat); ao.minFilter = ao.magFilter = THREE.LinearFilter; ao.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.CircleGeometry(1.9, 64), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.groundVert, fragmentShader: S.groundFrag, uniforms: { ...U, uBg: { value: new THREE.Vector3(bg.r, bg.g, bg.b) }, uAO: { value: ao }, uShift: { value: shift }, uGroundKey: { value: 0.17 } }, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); }

// ---- 画面まわり: 止まっている間は、少しずつずらした絵を重ねてなめらかにする
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const qCam = new THREE.Camera(), quad = (f, u) => { const m = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.quadVert, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return { s, u }; };
const acc = quad(S.accFrag, { uA: { value: null }, uB: { value: null }, uK: { value: 1 } }), out = quad(S.outFrag, { uA: { value: null }, uExp: { value: 1 } });
let rt, rtM, a, b, W = 1, H = 1, level = 0;
// 動かしている間の画質。重ければ1段ずつ下げる（s: 解像度の倍率, ms: ふちのなめらかさ, n: 毛の本数）
const LEVELS = mobile ? [{ s: 0.75, ms: 4, n: 36000 }, { s: 0.65, ms: 4, n: 32000 }, { s: 0.6, ms: 2, n: 27000 }, { s: 0.5, ms: 2, n: 22000 }] : [{ s: 1, ms: 4, n: 110000 }, { s: 0.8, ms: 4, n: 90000 }, { s: 0.65, ms: 4, n: 60000 }, { s: 0.55, ms: 2, n: 36000 }];
const opt = { type: THREE.HalfFloatType, // 重ね合わせ用。1枚ずつ描く先は、スマホでは軽い8ビット 
  minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, optDraw = { ...opt, type: mobile ? THREE.UnsignedByteType : THREE.HalfFloatType };
function moveRT() { const q = LEVELS[level]; rtM?.dispose(); rtM = new THREE.WebGLRenderTarget(Math.round(W * q.s), Math.round(H * q.s), { ...optDraw, samples: q.ms }); }
function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, mobile ? 1.75 : 2); W = Math.round(w * dpr); H = Math.round(h * dpr);
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); for (const t of [rt, a, b]) t?.dispose();
  rt = new THREE.WebGLRenderTarget(W, H, { ...optDraw, samples: 4 }); a = new THREE.WebGLRenderTarget(W, H, { ...opt, depthBuffer: false }); b = a.clone(); moveRT();
  camera.aspect = w / h; camera.updateProjectionMatrix(); fit(); dirty();
}
// 縦長の画面でも全身が入る距離
const target = new THREE.Vector3(0, 1.0, 0); let base = 6;
function fit() { const t = Math.tan(camera.fov * Math.PI / 360); base = Math.max(1.17 / t, 1.06 / (t * camera.aspect)); }

const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 2.8; controls.maxDistance = 26; controls.maxPolarAngle = 1.62; controls.minPolarAngle = 0.5;
let still = 0, moved = true; const MAXN = mobile ? 10 : 48; function dirty() { still = 0; moved = true; }
let lastMove = -1e9; controls.addEventListener('change', () => { dirty(); lastMove = performance.now(); });

const VIEWS = { left: [Math.PI / 2, 0.05, 1, 1.0], front: [0, 0.07, 1, 1.0], side: [-Math.PI / 2, 0.05, 1, 1.0], back: [Math.PI, 0.07, 1, 1.0], q: [-0.62, 0.12, 1, 1.0], face: [0, 0.02, 0.46, 1.5], chest: [0.12, 0.05, 0.4, 0.98] };
function setView(n) { const [yaw, pitch, z, ty] = VIEWS[n]; target.set(0, ty, 0); controls.target.copy(target); const d = base * z; camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, ty + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d); controls.update(); dirty(); lastMove = -1e9; }

// ---- 本数: 画面に映る大きさで 3万〜11万本（スマホは3.6万本まで）
let force = 0, last = 0;
function wanted(moving) {
  const budget = moving ? LEVELS[level].n : mobile ? 36000 : fuwa.stats.total;
  if (force) return force;
  const px = 2 / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(controls.target)) * H, t = Math.min(1, Math.max(0, (px - 280) / (820 - 280)));
  return Math.min(budget, 30000 + (110000 - 30000) * t * t * (3 - 2 * t));
}
// 動かしている間のコマ数を見て、画質の段を選ぶ。下げても速くならない（省電力モードで30コマに制限されている等）なら、下げるのをやめる
let win = [], before = 0, useless = 0, calm = 0, lock = false, noUp = false, fps = 0;
function setLevel(l) { level = l; moveRT(); moved = true; }
function adapt(dt) {
  win.push(dt); if (win.length < 10) return;
  const avg = win.reduce((s, v) => s + v, 0) / win.length; win.length = 0; fps = Math.round(1000 / avg); if (lock) return;
  if (before) { useless = avg > before * 0.93 ? useless + 1 : 0; before = 0; if (useless >= 2) { lock = true; setLevel(Math.max(0, level - 2)); return; } }
  if (avg > 19.5) { calm = 0; if (level < LEVELS.length - 1) { before = avg; if (level > 0) noUp = true; setLevel(level + 1); } }
  else if (avg < 17.6 && level > 0 && !noUp && ++calm > 12) { calm = 0; setLevel(level - 1); }
}

const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const L0 = new THREE.Vector3(...LIGHT.dir).normalize(), L = new THREE.Vector3(), tx = new THREE.Vector3(), ty = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const clear = new THREE.Color(...[bg.r, bg.g, bg.b].map(v => Math.sqrt(v * 0.8)));
let shYaw = 1e9, skip = 0;
function frame(moving = false) {
  const i = moving ? 0 : still, h = moving ? rtM.height : H, w = moving ? rtM.width : W, jx = i ? hal(i, 2) - 0.5 : 0, jy = i ? hal(i, 3) - 0.5 : 0, yaw = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  // 光はカメラと一緒に回る（撮影台の照明）。毎回少しずらして、影のふちをぼかす
  tx.crossVectors(Y, L0).normalize(); ty.crossVectors(L0, tx); const lr = Math.sqrt(hal(i, 5)) * LIGHT.spread, la = i * 2.399963; L.copy(L0).addScaledVector(tx, Math.cos(la) * lr).addScaledVector(ty, Math.sin(la) * lr).normalize().applyAxisAngle(Y, yaw);
  U.uKeyDir.value.copy(L); U.uEnvRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(-yaw)); U.uFrame.value = i;
  shift.set(Math.cos(yaw), -Math.sin(yaw)).multiplyScalar(0.13);
  lightCam.position.copy(L).multiplyScalar(4).add(tx.set(0, 0.95, 0)); lightCam.lookAt(0, 0.95, 0); lightCam.updateMatrixWorld();
  if (moved) { fuwa.rig.update(); camera.updateMatrixWorld(); fuwa.cull(camera, wanted(moving)); moved = false; }
  U.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / h;
  // 影の地図: 動かしている間は、向きが変わった時だけ、1コマおきに作り直す
  if (moving ? Math.abs(yaw - shYaw) > 0.012 && (skip = (skip + 1) % (mobile ? 3 : 2)) === 1 : !mobile || i % 2 === 0) { U.uShadowMat.value.multiplyMatrices(lightCam.projectionMatrix, lightCam.matrixWorldInverse); renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(sScene, lightCam); shYaw = yaw; }
  camera.setViewOffset(w, h, jx, jy, w, h);
  renderer.setRenderTarget(moving ? rtM : rt); renderer.setClearColor(clear, 1); renderer.clear(); renderer.render(scene, camera); camera.clearViewOffset();
  if (moving) { out.u.uA.value = rtM.texture; renderer.setRenderTarget(null); renderer.render(out.s, qCam); still = 0; return; }
  acc.u.uA.value = a.texture; acc.u.uB.value = rt.texture; acc.u.uK.value = 1 / (i + 1); renderer.setRenderTarget(b); renderer.render(acc.s, qCam); [a, b] = [b, a];
  out.u.uA.value = a.texture; renderer.setRenderTarget(null); renderer.render(out.s, qCam); still++;
}
const info = document.getElementById('info'), auto = !/noauto/.test(location.hash);
let prev = 0, wasMoving = false;
function loop(t) {
  requestAnimationFrame(loop);
  // 指への追いつき方を、コマ数によらず一定にする（約0.05秒で追いつく）
  controls.dampingFactor = 1 - Math.exp(-Math.min(100, t - prev || 16) / 50); prev = t; controls.update();
  const moving = performance.now() - lastMove < 110;
  if (moving) { if (last && t - last < 400) adapt(t - last); last = t; } else last = 0;
  if (moving !== wasMoving) { moved = true; wasMoving = moving; }
  if (moving ? moved : still < MAXN) { frame(moving); info.textContent = `毛 ${fuwa.stats.chosen.toLocaleString()}本 / 見えている ${fuwa.stats.drawn.toLocaleString()}本${fps ? ` / ${fps}fps` : ''}`; }
}
addEventListener('resize', resize);
document.querySelectorAll('[data-view]').forEach(e => e.addEventListener('click', () => setView(e.dataset.view)));
resize(); setView('front'); document.getElementById('wait')?.remove();
window.fuwa = { ...fuwa, get rt() { return rt; }, scene, U, LIGHT, camera, renderer, setView, dirty, setForce: n => { force = n; dirty(); }, render(n) { dirty(); for (let i = 0; i < n; i++) frame(); renderer.getContext().finish(); return { ...fuwa.stats }; }, renderMove() { dirty(); frame(true); }, get level() { return level; }, setLevel, setSH: () => { U.uSH.value = computeSH(LIGHT.env); } };
if (auto) requestAnimationFrame(loop);
