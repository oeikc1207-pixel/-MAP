// ふわの姿勢。手と足の「行き先」を決めると、うで・足の骨の向きを計算する。
import * as THREE from 'three';
import { BONES, BONE } from '../dims.js';
export const SIZE = 0.88; // 部屋の中での、ふわの大きさ。体の中の数字（骨、姿勢、手の行き先）は元の大きさのままで、外の世界とつながる所だけ SIZE をかける
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), bind = i => V(...BONES[i][2]);
const REST = { hL: [0.672, 0.575, -0.072], hR: [-0.672, 0.575, -0.072], fL: [0.23, 0.12, 0.02], fR: [-0.23, 0.12, 0.02] };
// 1つの姿勢 = 数字の集まり。角度はラジアン
export const ZERO = () => ({ y: 0, tilt: 0, roll: 0, sq: 1, hip: [0, 0, 0], hipR: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], hL: [...REST.hL], hR: [...REST.hR], el: 0.35, wL: [0, 0, 0], wR: [0, 0, 0], fL: [...REST.fL], fR: [...REST.fR], tL: [0, 0, 0], tR: [0, 0, 0], knee: [0, 0, 0], sk: [0, 0, 0, 0], arch: 0 });
const e = new THREE.Euler(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a = V(), b = V(), c = V(), d = V(), m = new THREE.Matrix4();
const LEN = { up: [], fo: [] }, DIR = { up: [], fo: [], leg: [] };
for (const [i, [A, F, H, L, T]] of [['armL', 'foreL', 'handL', 'legL', 'footL'], ['armR', 'foreR', 'handR', 'legR', 'footR']].entries()) { const u = bind(BONE[F]).sub(bind(BONE[A])), f = bind(BONE[H]).sub(bind(BONE[F])), l = bind(BONE[T]).sub(bind(BONE[L])); LEN.up[i] = u.length(); LEN.fo[i] = f.length(); DIR.up[i] = u.normalize(); DIR.fo[i] = f.normalize(); DIR.leg[i] = l.normalize(); }

// p: 姿勢, x/z/yaw: 床の上の場所と向き。hand: 世界の座標で手の行き先を決めたい時 {L: Vector3, R: Vector3, kL, kR}
const elbow = [V(0.6, -0.6, -0.5), V(-0.6, -0.6, -0.5)]; // 前のコマの、ひじの向き。急にひっくり返らないように、少しずつ動かす
export function applyPose(rig, p, x, z, yaw, hand = null, foot = null, dt = 1) {
  const B = rig.byName, set = (n, r) => B[n].quaternion.setFromEuler(e.set(r[0], r[1], r[2], 'YXZ'));
  const root = rig.root; root.position.set(x, p.y, z); root.quaternion.setFromAxisAngle(a.set(0, 1, 0), yaw).multiply(q.setFromAxisAngle(b.set(1, 0, 0), -p.tilt)).multiply(q.setFromAxisAngle(b.set(0, 0, 1), p.roll)); const s = 1 / Math.sqrt(p.sq); root.scale.set(s * SIZE, p.sq * SIZE, s * SIZE);
  B.hips.position.copy(bind(BONE.hips)).add(a.set(...p.hip)); set('hips', p.hipR); set('spine', p.spine); set('chest', p.chest); set('head', p.head);
  root.updateMatrixWorld(true); if (typeof hand === 'function') hand = hand(B.chest.matrixWorld);
  for (const [i, sd] of ['L', 'R'].entries()) { // うで: 肩と手の位置から、ひじを決める
    const sg = i ? -1 : 1, arm = B['arm' + sd], fore = B['fore' + sd], h = B['hand' + sd], S = arm.getWorldPosition(a), Tg = b.set(...p['h' + sd]).applyMatrix4(rig.byName.chest.matrixWorld.clone().multiply(m2.makeTranslation(0, -0.98, 0))); if (hand && hand['k' + sd] > 0) { Tg.lerp(hand[sd], hand['k' + sd]); Tg.y += hand.lift || 0; } // lift: 物に手をのばす時、上から回りこむ
    const D = c.copy(Tg).sub(S), L0 = LEN.up[i] * SIZE, L1 = LEN.fo[i] * SIZE, full = L0 + L1, dist = D.length(), st = Math.max(1, Math.min(1.35, dist / (full * 0.985))), A1 = L0 * st, A2 = L1 * st, len = Math.max(Math.abs(A1 - A2) + 0.02, Math.min(dist, (A1 + A2) * 0.999)); D.normalize();
    const cq = rig.byName.chest.getWorldQuaternion(q2), pole = d.set(sg * (0.55 + p.el), -0.75, -0.55).applyQuaternion(cq); pole.addScaledVector(D, -pole.dot(D)).normalize(); { const o = elbow[i].clone().applyQuaternion(cq); o.addScaledVector(D, -o.dot(D)); if (o.lengthSq() > 1e-4) { o.normalize(); const an = o.angleTo(pole), mx = dt * 5; if (an > mx) pole.lerp(o, 1 - mx / an).normalize(); } elbow[i].copy(pole).applyQuaternion(cq.clone().invert()); }
    const ca = (A1 * A1 + len * len - A2 * A2) / (2 * A1 * len), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), E = pole.multiplyScalar(sa * A1).addScaledVector(D, ca * A1); // 肩から見た、ひじ
    const W = S.clone().addScaledVector(D, len), up = DIR.up[i].clone().applyQuaternion(cq), qu = new THREE.Quaternion().setFromUnitVectors(up, E.clone().normalize()).multiply(cq);
    arm.quaternion.copy(cq).invert().multiply(qu); arm.scale.setScalar(1); fore.position.copy(bind(BONE['fore' + sd]).sub(bind(BONE['arm' + sd]))).multiplyScalar(st);
    const fd = W.sub(S).sub(E).normalize(), qf = new THREE.Quaternion().setFromUnitVectors(DIR.fo[i].clone().applyQuaternion(qu), fd).multiply(qu); fore.quaternion.copy(qu).invert().multiply(qf); h.position.copy(bind(BONE['hand' + sd]).sub(bind(BONE['fore' + sd]))).multiplyScalar(st); set('hand' + sd, p['w' + sd]);
  }
  for (const [i, sd] of ['L', 'R'].entries()) { // 足: 足首の場所を決める。foot があれば、床に固定した場所
    const leg = B['leg' + sd], ft = B['foot' + sd]; leg.position.copy(bind(BONE['leg' + sd])).sub(bind(BONE.hips)).add(d.set(...p.knee)); leg.updateWorldMatrix(false, false); const T = foot?.[sd] ? a.copy(foot[sd]) : a.set(...p['f' + sd]).applyMatrix4(root.matrixWorld); const hq = B.hips.getWorldQuaternion(q2), S = leg.getWorldPosition(b), D = c.copy(T).sub(S), len = D.length(); D.normalize();
    const ql = new THREE.Quaternion().setFromUnitVectors(DIR.leg[i].clone().applyQuaternion(hq), D).multiply(hq); leg.quaternion.copy(hq).invert().multiply(ql); ft.position.copy(DIR.leg[i]).multiplyScalar(len / root.scale.x);
    const rq = foot?.['q' + sd] ? foot['q' + sd] : root.getWorldQuaternion(new THREE.Quaternion()).multiply(q.setFromEuler(e.set(p['t' + sd][0], p['t' + sd][1], p['t' + sd][2], 'YXZ'))); ft.quaternion.copy(ql).invert().multiply(rq);
  }
  B.skirtF.rotation.set(-p.sk[0], 0, 0); B.skirtB.rotation.set(p.sk[1], 0, 0); B.skirtL.rotation.set(0, 0, p.sk[2]); B.skirtR.rotation.set(0, 0, -p.sk[3]);
}
const m2 = new THREE.Matrix4();

// ---- 決まった姿勢（T を書きかえる）
export const SLEEP = { y: 0.77, z: 0.26, tilt: 1.13 }, READ = { x: 1.00, y: 0.755, z: 0.27, turn: 0.22 }; // ベッドの中での場所と傾き。READ: 本を読む時に座る、ふちの場所。turn: 足元の方へ少し体を向ける
export function sleepPose(T) { T.fL = [0.19, 0.11, 0.05]; T.fR = [-0.19, 0.11, 0.05]; T.head = [0.36, 0, 0.05]; T.chest = [0.06, 0, 0]; T.hL = [0.42, 0.62, 0.46]; T.hR = [-0.42, 0.62, 0.46]; T.el = 1.8; T.sk = [0, 0, 0, 0]; }
// 腰かける: すそが、ひざの上に広がって前に出る。足はその先
export function sitPose(T, { z = 0.62, y = 0.13, toe = -0.75, lap = 0.95 } = {}) { T.fL = [0.185, y, z]; T.fR = [-0.185, y, z]; T.tL = [toe, 0.10, 0]; T.tR = [toe, -0.10, 0]; T.knee = [0, y - 0.13 + 0.16 * Math.sin(-toe), z - 0.05 - 0.17 * Math.sin(-toe)]; T.sk = [lap, 0, 0.16, 0.16]; T.hL = [0.50, 0.58, 0.30]; T.hR = [-0.50, 0.58, 0.30]; T.sq = 0.97; }
// ベッドのふちに座って、足を下ろす
// すねが、布団ではなくコートのすそから出て見える高さにする
export function edgePose(T) { sitPose(T, { z: 0.55, y: 0.19, toe: -0.50, lap: 0.92 }); }
