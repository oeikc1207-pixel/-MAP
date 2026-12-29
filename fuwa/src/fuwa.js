// ふわ本体。createFuwa() が THREE.Group と、毎フレーム呼ぶ update() を返す。
import * as THREE from 'three';
import * as S from './shaders.js';
import { unpack, buildStrands, furTexture, feltTexture, TEX_W, FUR } from './data.js';
import { faceQ, EYE, CHEEK, BONE, MOUTH } from './dims.js';
import { makeRig } from './rig.js';

// 口の線は、はしほど細く
function taper(geo, c, n, m) { const p = geo.attributes.position, q = new THREE.Vector3(), v = new THREE.Vector3(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const k = 1 - 0.26 * Math.pow(Math.abs(i / n * 2 - 1), 4); for (let j = 0; j <= m; j++) { const a = i * (m + 1) + j; v.fromBufferAttribute(p, a).sub(q).multiplyScalar(k).add(q); p.setXYZ(a, v.x, v.y, v.z); } } return geo; }

// lite: スマホ用。毛や編み目の1つ1つを、少ない三角形で描く
// extra: シェーダーに足す目印（部屋の中なら { ROOM: 1 }）  lod: 粗い体の面のつなぎ方（assets/fuwa_lod.bin）
export function createFuwa(bytes, meta, U, lite = false, extra = {}, lod = null) {
  const g = unpack(bytes, meta), rig = makeRig(), group = new THREE.Group(), shadow = new THREE.Group();
  group.add(rig.root);
  Object.assign(U, { uBones: { value: rig.mats }, uOpen: { value: new THREE.Vector3() } });
  const [tex, felt] = [furTexture(), feltTexture()].map(d => { const tex = new THREE.DataTexture(d, 512, 512); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return tex; });
  const V3 = a => ({ value: new THREE.Vector3(...a) }), F = v => ({ value: v });
  const mat = (vs, fs, u = {}, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...U, uTex: { value: tex }, ...u }, ...o, defines: { TAPS: lite ? 4 : 7, ...(lite && { LITE: 1 }), ...extra, ...o.defines } });
  const smat = (vs, u = {}, o = {}) => mat(vs, S.depthFrag, u, { defines: { SHADOW: 1 }, side: THREE.DoubleSide, ...o });
  const put = (parent, geo, m) => { const x = new THREE.Mesh(geo, m); x.frustumCulled = false; parent.add(x); return x; };
  const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm);

  // 地肌（体・コート・マフラーの下地）
  const base = { position: attr(g.pos, 3), normal: attr(g.nor, 3), bent: attr(g.bent, 3), ao: attr(g.ao, 1), len: attr(g.len, 1), bi: attr(g.bi, 4), bw: attr(g.bw, 4, true) };
  const idx = attr(g.idx, 1), sub = ([s, n]) => { const x = new THREE.BufferGeometry(); for (const k in base) x.setAttribute(k, base[k]); x.setIndex(idx); x.setDrawRange(s, n); return x; }, coarse = k => { const x = sub([0, Infinity]); x.setIndex(attr(lod[k], 1)); return x; };
  const skins = [['body', 0, 7.0, 0.84], ['coat', 1, 8.0, 0.92], ['scarf', 2, 5, 0.26]].map(([k, i, sc, b]) => {
    const geo = lod ? coarse(k) : sub(meta.ranges[k]), m = mat(S.skinVert, k === 'coat' ? S.feltFrag : S.skinFrag, { uFelt: F(felt), uAlb: V3(FUR[i].col), uTexScale: F(sc), uBase: F(b), uPuff: F(0) }, { side: k === 'coat' ? THREE.DoubleSide : THREE.FrontSide });
    if (k === 'scarf') put(shadow, geo, smat(S.skinVert, { uPuff: F(0.006) })); // 編み目は細かすぎるので、影は下地の筒で代用
    return put(group, geo, m);
  });

  { const p = new THREE.BufferGeometry(); p.setAttribute('position', attr(g.pPos, 3)); p.setAttribute('normal', attr(g.pNor, 3, true)); p.setAttribute('bi', attr(g.pBi, 4)); p.setAttribute('bw', attr(g.pBw, 4, true)); p.setIndex(attr(g.pIdx, 1)); put(shadow, p, smat(S.skinVert, { uPuff: F(0.009) })); } // 影用の粗い体

  // 編み糸
  let far;
  { const nl = lite ? 4 : 6, na = lite ? 5 : 7, p = [], ix = []; for (let i = 0; i <= nl; i++) for (let j = 0; j < na; j++) p.push((j / (na - 1) - 0.5) * 4.7, Math.sin((i / nl - 0.5) * Math.PI) * 0.995, 0);
    for (let i = 0; i < nl; i++) for (let j = 0; j < na - 1; j++) { const a = i * na + j; ix.push(a, a + na, a + 1, a + 1, a + na, a + na + 1); }
    const full = ix.length; if (nl === 4 && na === 5) for (let i = 0; i < 4; i += 2) for (let j = 0; j < 4; j++) { const a = i * na + j; ix.push(a, a + 2 * na, a + 1, a + 1, a + 2 * na, a + 2 * na + 1); } // うしろに、遠い時用の粗い面
    const y = new THREE.InstancedBufferGeometry(); far = v => { const c = v && ix.length > full; y.setDrawRange(c ? full : 0, c ? ix.length - full : full); }; far(false); y.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); y.setIndex(ix); const I = (a, n, q) => new THREE.InstancedBufferAttribute(a, n, q);
    y.setAttribute('iPos', I(g.lPos, 3)); y.setAttribute('iDir', I(g.lDir, 3, true)); y.setAttribute('iNor', I(g.lNor, 3, true)); y.setAttribute('iBent', I(g.lBent, 3, true)); y.setAttribute('iSize', I(g.lSize, 4)); y.setAttribute('bi', I(g.lBi, 4)); y.setAttribute('bw', I(g.lBw, 4, true)); y.instanceCount = g.lPos.length / 3;
    put(group, y, mat(S.yarnVert, S.yarnFrag, { uAlb: V3(FUR[2].col) }, { side: THREE.DoubleSide })).renderOrder = -1; }

  // 顔
  { const f = new THREE.BufferGeometry(), n = g.fPos.length / 3, q = new Float32Array(n); for (let i = 0; i < n; i++) q[i] = faceQ(g.fPos[i * 3], g.fPos[i * 3 + 1]);
    f.setAttribute('position', attr(g.fPos, 3)); f.setAttribute('normal', attr(g.fNor, 3, true)); f.setAttribute('bent', attr(g.fBent, 3, true)); f.setAttribute('ao', attr(g.fAo, 1, true)); f.setAttribute('q', attr(q, 1)); f.setIndex(attr(g.fIdx, 1));
    put(group, f, mat(S.faceVert, S.faceFrag, { uBone: F(BONE.head), uAlb: V3([0.855, 0.725, 0.55]), uBlush: V3([0.84, 0.41, 0.36]), uCheek: V3([CHEEK.x, CHEEK.y, 0.082]), uEye: { value: new THREE.Vector4(EYE.x, EYE.y, EYE.r, 0) } }, { side: THREE.DoubleSide })); }

  // 目・口（1つの骨に固定される小物）
  const rigid = (geo, b, w) => { const n = geo.attributes.position.count, B = new Uint8Array(n * 4), W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { B.set(b, i * 4); W.set(w, i * 4); } geo.setAttribute('bi', attr(B, 4)); geo.setAttribute('bw', attr(W, 4, true)); return geo; };
  const camR = V3([1, 0, 0]), camU = V3([0, 1, 0]), head = [[BONE.head, 0, 0, 0], [255, 0, 0, 0]], Zp = new THREE.Vector3(0, 0, 1);
  for (const e of meta.eyes) { const m = put(group, rigid(new THREE.SphereGeometry(1, lite ? 28 : 48, lite ? 18 : 32), ...head), mat(S.propVert, S.eyeFrag, { uCamR: camR, uCamU: camU })); const n = new THREE.Vector3(...e.n); m.position.set(e.x, e.y, e.z).addScaledVector(n, 0.002); m.quaternion.setFromUnitVectors(Zp, n); m.scale.set(EYE.r / Math.max(0.7, n.z), EYE.r * 1.05, EYE.r * 0.52); }
  { const c = new THREE.CatmullRomCurve3(meta.mouth.map(p => new THREE.Vector3(...p))), mm = mat(S.propVert, S.mouthFrag); put(group, rigid(taper(new THREE.TubeGeometry(c, 48, MOUTH.r, 10), c, 48, 10), ...head), mm); for (const e of [0, 1]) { const s = put(group, rigid(new THREE.SphereGeometry(MOUTH.r * 0.74, 14, 10), ...head), mm); s.position.copy(c.getPoint(e)); } }

  // 表情（部屋の中だけ）。目: 開き具合・にっこり・寝目、口: 開いた大きさ
  const eyes = group.children.slice(-(meta.eyes.length + 3), -3), mouth = group.children.slice(-3), ex = { arcs: [], open: null };
  if (extra.ROOM) { const mm = mouth[0].material, arc = (h, y0) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return new THREE.Vector3(t * 0.046, h * (1 - t * t) + y0, -0.006 * t * t); })), 20, 0.0072, 8);
    for (const e of meta.eyes) for (const [h, y0] of [[0.028, -0.012], [-0.022, 0.004]]) { const m = put(group, rigid(arc(h, y0), ...head), mm), n = new THREE.Vector3(...e.n); m.position.set(e.x, e.y, e.z).addScaledVector(n, 0.006); m.quaternion.setFromUnitVectors(Zp, n); m.visible = false; ex.arcs.push(m); }
    ex.open = put(group, rigid(new THREE.SphereGeometry(1, 24, 16), ...head), mat(S.propVert, S.mouthInFrag)); ex.open.position.set(0, MOUTH.y - 0.012, meta.mouth[12][2] - 0.002); ex.open.visible = false; }
  const eye0 = eyes.map(m => m.scale.clone());
  // open: 目の開き 0〜1, happy/sleep: 0〜1, w/h: 口の大きさ
  const face = (open, happy, sleep, w, h) => { eyes.forEach((m, i) => { m.visible = open > 0.06; m.scale.set(eye0[i].x * (1 + 0.12 * (1 - open)), eye0[i].y * Math.max(0.08, open), eye0[i].z); }); ex.arcs.forEach((m, i) => { const k = i % 2 ? sleep : happy; m.visible = k > 0.3; m.scale.set(0.7 + 0.3 * k, k, 1); }); const o = h > 0.004; if (ex.open) { ex.open.visible = o; ex.open.scale.set(Math.max(0.006, w), Math.max(0.004, h), 0.012); } mouth.forEach(m => { m.visible = !o; }); };

  // ---- 毛
  const st = buildStrands(g, lite ? 60000 : Infinity), dt = new THREE.DataTexture(st.tex, TEX_W, st.rows, THREE.RGBAFormat, THREE.FloatType); dt.needsUpdate = true;
  const ids = new Float32Array(st.n), idA = new THREE.InstancedBufferAttribute(ids, 1).setUsage(THREE.DynamicDrawUsage), sids = Float32Array.from({ length: st.n }, (_, i) => i);
  const strip = seg => { const p = [], ix = []; for (let i = 0; i < seg; i++) { const t = i / seg; p.push(-1, t, 0, 1, t, 0); } p.push(0, 1, 0); for (let i = 0; i < seg - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const e = (seg - 1) * 2; ix.push(e, e + 1, e + 2); return [new THREE.Float32BufferAttribute(p, 3), ix]; };
  const furGeo = (seg, a) => { const G = new THREE.InstancedBufferGeometry(), [p, ix] = strip(seg); G.setAttribute('position', p); G.setIndex(ix); G.setAttribute('aId', a); return G; };
  const fu = { uData: { value: dt }, uW: F(TEX_W), uWidth: F(1), uMinPx: F(0.36), uRoot: F(0.56), uSpec: F(0.05), uRim: F(0.42), uTrans: F(0.12), uLenMul: F(1) };
  const furG = furGeo(lite ? 3 : 5, idA); if (lite) { const a = [...furG.attributes.position.array], ix = [...furG.index.array], n = a.length / 3, [q, jx] = strip(2); furG.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...q.array], 3)); furG.setIndex([...ix, ...jx.map(i => i + n)]); furG.setDrawRange(0, 15); } // うしろに、点の少ない形（1本5点）
  const thin = v => { if (lite) furG.setDrawRange(v ? 15 : 0, v ? 9 : 15); };
  const fur = put(group, furG, mat(S.furVert, S.furFrag, fu, { side: THREE.DoubleSide }));
  const furS = put(shadow, furGeo(lite ? 2 : 3, new THREE.InstancedBufferAttribute(sids, 1)), smat(S.furVert, { ...fu, uWidth: F(1.7) }));

  fur.renderOrder = -2; // 毛を先に描くと、下に隠れる地肌の計算が省ける

  const C = new THREE.Vector3(), P0 = new THREE.Vector3(), M = new THREE.Matrix4(), cl = new Float32Array(rig.bones.length * 3), pv = new THREE.Matrix4(), fr = new Float32Array(rig.bones.length * 16);
  const stats = { total: st.n, chosen: 0, drawn: 0 };
  return {
    proxy: { pos: g.pPos, bi: g.pBi, bw: g.pBw }, face, group, shadow, rig, stats, fu, skins, fur, furS, far, thin,
    // chosen = 距離で決めた本数。裏側に隠れて見えない毛は、ここで1本ずつ外す
    cull(camera, chosen) {
      chosen = Math.min(st.n, Math.round(chosen));
      // 画面の4つの辺を、骨ごとの座標に直しておく。毛の長さの分（0.13）だけ外側まで残す
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); rig.mats.forEach((m, b) => { C.copy(camera.position).applyMatrix4(M.copy(m).invert()); cl.set([C.x, C.y, C.z], b * 3); const e = M.multiplyMatrices(pv, m).elements; for (let i = 0; i < 4; i++) { const q = i >> 1, g = i & 1 ? -1 : 1, x = e[3] + g * e[q], y = e[7] + g * e[4 + q], z = e[11] + g * e[8 + q], w = e[15] + g * e[12 + q]; fr.set([x, y, z, w + 0.13 * Math.hypot(x, y, z)], b * 16 + i * 4); } });
      let edge = false; for (let b = 1; b < rig.bones.length && !edge; b++) { C.setFromMatrixPosition(rig.bones[b].matrixWorld).applyMatrix4(pv); const r = 0.55 / Math.max(0.1, camera.position.distanceTo(rig.bones[b].getWorldPosition(P0))) * camera.projectionMatrix.elements[5]; edge = Math.abs(C.x) + r * camera.projectionMatrix.elements[0] / camera.projectionMatrix.elements[5] > 1 || Math.abs(C.y) + r > 1; }
      let k = 0; const c = st.cull;
      for (let i = 0, o = 0; i < chosen; i++, o += 6) { const b = st.bone[i] * 3, x = cl[b] - c[o], y = cl[b + 1] - c[o + 1], z = cl[b + 2] - c[o + 2], d = x * c[o + 3] + y * c[o + 4] + z * c[o + 5]; if (d > 0 || d * d < 0.09 * (x * x + y * y + z * z)) { if (!edge) { ids[k++] = i; continue; } const f = st.bone[i] * 16, X = c[o], Y = c[o + 1], Z = c[o + 2]; if (fr[f] * X + fr[f + 1] * Y + fr[f + 2] * Z + fr[f + 3] > 0 && fr[f + 4] * X + fr[f + 5] * Y + fr[f + 6] * Z + fr[f + 7] > 0 && fr[f + 8] * X + fr[f + 9] * Y + fr[f + 10] * Z + fr[f + 11] > 0 && fr[f + 12] * X + fr[f + 13] * Y + fr[f + 14] * Z + fr[f + 15] > 0) ids[k++] = i; } }
      idA.clearUpdateRanges(); idA.addUpdateRange(0, k); idA.needsUpdate = true; fur.geometry.instanceCount = k;
      stats.chosen = chosen; stats.drawn = k;
      // 本数を減らした分だけ太くして、見た目の密度を保つ
      fu.uWidth.value = Math.pow(st.n / chosen, 0.62); const ns = Math.min(chosen, lite ? 6000 : 42000); furS.geometry.instanceCount = ns; furS.material.uniforms.uWidth.value = 1.7 * Math.pow(st.n / ns, 0.3);
      camR.value.setFromMatrixColumn(camera.matrixWorld, 0); camU.value.setFromMatrixColumn(camera.matrixWorld, 1);
    },
  };
}
