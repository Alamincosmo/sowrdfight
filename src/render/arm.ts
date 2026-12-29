import * as THREE from 'three';
import { HANDLE_ANGLE, HANDLE_AXIS, type Hand } from './model';

const { clamp, smoothstep } = THREE.MathUtils;
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), OUT = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);
const m = new THREE.Matrix4(), step = new THREE.Matrix4(), basis = new THREE.Matrix4(), scale = new THREE.Vector3();
const wrist = new THREE.Vector3(), handQ = new THREE.Quaternion(), upperQ = new THREE.Quaternion(), foreQ = new THREE.Quaternion(), want = new THREE.Quaternion(), none = new THREE.Quaternion();
const reach = new THREE.Vector3(), pole = new THREE.Vector3(), upper = new THREE.Vector3(), fore = new THREE.Vector3(), handle = new THREE.Vector3(), palm = new THREE.Vector3();

export interface ArmBones { shoulder: THREE.Object3D; elbow: THREE.Object3D; hand: THREE.Object3D }

/**
 * Closes a hand on a handle and bends the arm to suit. `weapon` is the weapon's place in the space of the chest, with its handle along y.
 * `back` is how far behind the weapon's origin this hand holds it. Returns how firmly it holds: 0 when the handle is out of reach.
 */
export function holdHandle(bones: ArmBones, side: 1 | -1, hand: Hand, weapon: THREE.Matrix4, back: number, weight: number): number {
  const a = bones.elbow.position.length(), b = bones.hand.position.length();
  let roll = 0, d = 0;
  // The hand may turn round the handle. The first pass finds the turn that leaves the wrist straightest, the second uses it.
  for (let pass = 0; pass < 2; pass++) {
    m.copy(weapon).multiply(step.makeTranslation(0, back, 0)).multiply(step.makeRotationY(roll)).multiply(step.makeRotationZ(-HANDLE_ANGLE)).multiply(step.makeTranslation(-hand.grip.x, -hand.grip.y, -hand.grip.z * side));
    m.decompose(wrist, handQ, scale);
    reach.copy(wrist).sub(bones.shoulder.position);
    d = reach.length(); reach.divideScalar(d);
    const near = clamp(d, Math.abs(a - b) + 0.02, (a + b) * 0.998), along = (a * a - b * b + near * near) / (2 * near), off = Math.sqrt(Math.max(0, a * a - along * along));
    pole.set(-0.45, -1, 0.42 * side).addScaledVector(reach, -pole.dot(reach)).normalize();
    upper.copy(reach).multiplyScalar(along).addScaledVector(pole, off);
    fore.copy(reach).multiplyScalar(near).sub(upper).normalize(); upper.normalize();
    if (pass) break;
    handle.setFromMatrixColumn(weapon, 1).normalize(); palm.copy(DOWN).applyQuaternion(handQ);
    X.copy(palm).addScaledVector(handle, -palm.dot(handle)); Y.copy(fore).addScaledVector(handle, -fore.dot(handle));
    roll = clamp(Math.atan2(Z.crossVectors(X, Y).dot(handle), X.dot(Y)), -0.9, 0.9);
  }
  palm.copy(DOWN).applyQuaternion(handQ);
  weight *= (1 - smoothstep(d / (a + b), 1.0, 1.12)) * (1 - smoothstep(Math.acos(clamp(palm.dot(fore), -1, 1)), 1.15, 1.6));
  if (weight <= 0.001) return 0;

  const bend = Math.acos(clamp(upper.dot(fore), -1, 1));
  Z.crossVectors(upper, fore); if (Z.lengthSq() < 1e-6) Z.copy(OUT); Z.normalize();
  Y.copy(upper).negate(); X.crossVectors(Y, Z).normalize();
  upperQ.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  bones.shoulder.quaternion.slerp(upperQ, weight);
  bones.elbow.rotation.z += (bend - bones.elbow.rotation.z) * weight;
  foreQ.copy(upperQ).multiply(want.setFromAxisAngle(OUT, bend));
  bones.hand.quaternion.slerp(want.copy(foreQ).invert().multiply(handQ), weight);
  return weight;
}

const axis = new THREE.Vector3();
/** Opens the fingers from the closed fist they were made in. 0 is closed, 1 is a flat hand. */
export function openFingers(first: THREE.Object3D, rest: THREE.Object3D, thumb: THREE.Object3D, side: 1 | -1, amount: number) {
  axis.copy(HANDLE_AXIS);
  first.quaternion.setFromAxisAngle(axis, -side * amount * 1.25);
  rest.quaternion.setFromAxisAngle(axis, -side * amount * 1.7);
  thumb.quaternion.setFromAxisAngle(axis, side * amount * 0.7);
  if (amount === 0) for (const b of [first, rest, thumb]) b.quaternion.copy(none);
}

/** The skin round one arm. All of these hang on the chest, next to the arm's own three bones. */
export interface Flesh { clav: THREE.Object3D; cap: THREE.Object3D; twist: THREE.Object3D; bend: THREE.Object3D; wrist: THREE.Object3D }
/** How the model holds this arm: shoulder and collar bone in the chest's space, and the resting turn of the upper arm and the forearm. */
export interface ArmRest { side: 1 | -1; shoulder: THREE.Vector3; collar: THREE.Vector3; upper: THREE.Quaternion; fore: THREE.Quaternion }
const aim = new THREE.Vector3(), rest = new THREE.Vector3(), half = new THREE.Vector3(), turn = new THREE.Quaternion(), roll = new THREE.Quaternion(), lift = new THREE.Euler();

/**
 * Moves the collar bone, and the shoulder on its end. In a living body the arm does about two thirds of a raise and the collar bone
 * and shoulder blade the rest, and the shoulder goes forward with a reach and back with a draw. shrug lifts it for breath and strain.
 */
export function moveCollar(bones: ArmBones, flesh: Flesh, r: ArmRest, shrug: number) {
  aim.copy(DOWN).applyQuaternion(bones.shoulder.quaternion);
  const raise = smoothstep(Math.acos(clamp(-aim.y, -1, 1)), 0.9, 2.7) * 0.5 + shrug;
  const forward = clamp(aim.x * 0.16 - aim.z * r.side * 0.24 + 0.05, -0.24, 0.32);
  flesh.clav.quaternion.setFromEuler(lift.set(-raise * r.side, forward * r.side, 0, 'YXZ'));
  bones.shoulder.position.copy(r.shoulder).sub(r.collar).applyQuaternion(flesh.clav.quaternion).add(r.collar);
}
/** Puts the helper bones where the finished arm needs them. */
export function dress(bones: ArmBones, flesh: Flesh, r: ArmRest) {
  const { shoulder, elbow, hand } = bones;
  flesh.cap.position.copy(shoulder.position); flesh.twist.position.copy(shoulder.position);
  // The upper arm without its own twist: the shortest way from hanging at rest to where it points now.
  rest.copy(DOWN).applyQuaternion(r.upper); aim.copy(DOWN).applyQuaternion(shoulder.quaternion);
  // Half way there. An arm goes up past the front and the side, never through the body, so the half way point is pushed out there.
  half.copy(rest).add(aim); half.x += 0.35; half.z += 0.3 * r.side; half.normalize();
  flesh.cap.quaternion.setFromUnitVectors(rest, half);
  turn.setFromUnitVectors(half, aim).multiply(flesh.cap.quaternion);
  flesh.twist.quaternion.copy(turn).multiply(r.upper);
  // The elbow's helper turns half way between the skin above it and the skin below it.
  half.set(0, elbow.position.y, 0).applyQuaternion(shoulder.quaternion).add(shoulder.position);
  flesh.bend.position.copy(half); flesh.wrist.position.copy(half);
  want.copy(r.upper).invert().premultiply(shoulder.quaternion);
  foreQ.copy(shoulder.quaternion).multiply(elbow.quaternion);
  turn.copy(r.fore).invert().premultiply(foreQ);
  flesh.bend.quaternion.copy(want).slerp(turn, 0.5);
  // The wrist end of the forearm rolls most of the way with the hand.
  roll.set(0, hand.quaternion.y, 0, hand.quaternion.w); if (roll.lengthSq() < 1e-6) roll.identity(); roll.normalize();
  flesh.wrist.quaternion.copy(foreQ).multiply(turn.identity().slerp(roll, 0.75));
}
