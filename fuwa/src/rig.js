// 骨組み。ふつうの THREE.Bone なので、回転させれば体・コート・毛・マフラーが全部ついてくる。
import * as THREE from 'three';
import { BONES } from './dims.js';

export function makeRig() {
  const bones = BONES.map(([name, , p]) => { const b = new THREE.Bone(); b.name = name; b.userData.bind = new THREE.Vector3(...p); return b; });
  BONES.forEach(([, parent], i) => { const b = bones[i]; if (parent >= 0) { bones[parent].add(b); b.position.copy(b.userData.bind).sub(bones[parent].userData.bind); } else b.position.copy(b.userData.bind); });
  const root = bones[0]; root.updateMatrixWorld(true);
  const inv = bones.map(b => b.matrixWorld.clone().invert()), mats = bones.map(() => new THREE.Matrix4());
  return {
    root, bones, mats, byName: Object.fromEntries(bones.map(b => [b.name, b])),
    update() { root.updateMatrixWorld(true); bones.forEach((b, i) => mats[i].multiplyMatrices(b.matrixWorld, inv[i])); },
  };
}
