import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Build } from '../sim/types';
import { LOOKS } from './look';

/** Order of the bones in the models. hero.glb comes from tools/build_hero.py and uses the first 15; warlord.glb from tools/build_warlord.py uses all, and so do the four from tools/build_villains.py. */
export const JOINTS = ['hips', 'torso', 'head', 'shR', 'elR', 'hand', 'shL', 'elL', 'handL', 'legR', 'kneeR', 'legL', 'kneeL', 'skirtF', 'skirtB', 'sideR', 'sideL', 'padR', 'padL',
  // From tools/finish.py: the four first finger bones move as one, the rest of the fingers as another, then the thumb. Then the upper body and the feet.
  'fingR', 'tipsR', 'thumbR', 'fingL', 'tipsL', 'thumbL', 'chest', 'footR', 'footL',
  // Bones that only shape the skin: collar bones, helpers that turn half as far as the shoulder and the elbow, the upper arm without its twist, the wrist end of the forearm, and the ribs.
  'clavR', 'clavL', 'capR', 'capL', 'twistR', 'twistL', 'bendR', 'bendL', 'wristR', 'wristL', 'ribs',
  // Only some have these: a trunk and a tail in pieces, and long hair.
  'trunkA', 'trunkB', 'trunkC', 'tailA', 'tailB', 'hair'] as const;
export type Joint = (typeof JOINTS)[number];

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Points in the right hand, measured from the wrist with the forearm pointing straight down. grip is the middle of the handle. */
export interface Hand { grip: THREE.Vector3; knuckle: THREE.Vector3; mid: THREE.Vector3; thumb: THREE.Vector3 }
/** The angle between the forearm line and the handle in the fist. It is part of the model and never changes. */
export const HANDLE_ANGLE = 1.05;
/** The handle's direction in hand space, which is also the axis the fingers curl round. */
export const HANDLE_AXIS = v(Math.sin(HANDLE_ANGLE), -Math.cos(HANDLE_ANGLE), 0);
/** Where the right side joints sit in a model as it was made, in metres. The left side mirrors z. */
export interface Body {
  hip: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3; chest: THREE.Vector3; torso: THREE.Vector3; head: THREE.Vector3;
  shoulder: THREE.Vector3; elbow: THREE.Vector3; wrist: THREE.Vector3; hand: Hand;
  /** How far the toes reach in front of the ankle. */
  toe: number;
  /** Size in the game compared with the model. */
  scale: number;
  eye?: THREE.Vector3; mouth: THREE.Vector3;
  /** Where the pieces of the trunk and the tail begin, and where the hair hangs from. */
  trunk?: THREE.Vector3[]; tail?: THREE.Vector3[]; hair?: THREE.Vector3;
}
const BIG_HAND: Hand = { grip: v(0.009, -0.105, -0.0488), knuckle: v(-0.0068, -0.1326, 0.003), mid: v(-0.0188, -0.1535, -0.0566), thumb: v(0.0623, -0.0664, -0.015) };
export const BODIES: Record<Build, Body> = {
  human: {
    hip: v(-0.0192, 0.9139, 0.096), knee: v(-0.0288, 0.4723, 0.1152), ankle: v(-0.06, 0.1, 0.158), toe: 0.17, chest: v(-0.0192, 1.24, 0), torso: v(-0.0192, 1.0579, 0), head: v(-0.0192, 1.4899, 0),
    shoulder: v(-0.0528, 1.4227, 0.1728), elbow: v(-0.0336, 1.2259, 0.3312), wrist: v(0.0288, 1.0339, 0.48),
    hand: { grip: v(0.0064, -0.0742, -0.0308), knuckle: v(-0.0048, -0.0937, 0.0021), mid: v(-0.0115, -0.1054, -0.0359), thumb: v(0.044, -0.0469, -0.0106) }, scale: 1, mouth: v(0.125, 1.575, 0),
  },
  wrestler: {
    hip: v(0, 0.7896, 0.144), knee: v(-0.0144, 0.4344, 0.2016), ankle: v(-0.0288, 0.1272, 0.216), toe: 0.27, chest: v(-0.0192, 1.2024, 0), torso: v(-0.0192, 0.9912, 0), head: v(0.0192, 1.5096, 0),
    shoulder: v(-0.048, 1.3944, 0.312), elbow: v(-0.048, 1.1304, 0.4848), wrist: v(0, 0.8616, 0.6336), hand: BIG_HAND, scale: 1.18, mouth: v(0.2304, 1.5528, 0),
  },
  traveller: {
    hip: v(-0.0288, 0.8742, 0.0864), knee: v(-0.048, 0.471, 0.1296), ankle: v(-0.0528, 0.1158, 0.1392), toe: 0.18, chest: v(-0.0288, 1.2582, 0), torso: v(-0.0288, 1.0854, 0), head: v(-0.0192, 1.551, 0),
    shoulder: v(-0.0432, 1.4406, 0.1968), elbow: v(-0.0048, 1.2006, 0.3408), wrist: v(0.0576, 1.0038, 0.4589),
    hand: { grip: v(0.0064, -0.0742, -0.0308), knuckle: v(-0.0048, -0.0937, 0.0021), mid: v(-0.0115, -0.1054, -0.0359), thumb: v(0.044, -0.0469, -0.0106) }, scale: 1.02, mouth: v(0.096, 1.623, 0),
  },
  beast: {
    hip: v(-0.0288, 0.7989, 0.1536), knee: v(-0.0192, 0.4533, 0.2352), ankle: v(-0.0672, 0.1173, 0.2544), toe: 0.24, chest: v(-0.0576, 1.2405, 0), torso: v(-0.048, 1.0293, 0), head: v(0.0288, 1.6053, 0),
    shoulder: v(-0.0864, 1.3941, 0.3552), elbow: v(-0.0432, 1.0965, 0.4656), wrist: v(0, 0.8181, 0.576), hand: BIG_HAND, scale: 1.54, eye: v(0.2448, 1.7061, 0.0624), mouth: v(0.2304, 1.5477, 0),
    trunk: [v(0.2592, 1.6426, 0), v(0.3696, 1.489, 0), v(0.3168, 1.3546, 0)], tail: [v(-0.2112, 0.865, 0), v(-0.3648, 0.5962, 0)],
  },
  redgiant: {
    hip: v(0, 0.8463, 0.1344), knee: v(0, 0.4719, 0.1968), ankle: v(0, 0.1263, 0.216), toe: 0.22, chest: v(-0.0288, 1.2687, 0), torso: v(-0.0192, 1.1055, 0), head: v(0, 1.4895, 0),
    shoulder: v(-0.0288, 1.3839, 0.2592), elbow: v(-0.0288, 1.1631, 0.4032), wrist: v(0.0288, 0.9423, 0.528),
    hand: { grip: v(0.0084, -0.098, -0.0464), knuckle: v(-0.0064, -0.1237, 0.0028), mid: v(-0.018, -0.1441, -0.0539), thumb: v(0.0581, -0.062, -0.014) }, scale: 1.65, eye: v(0.1872, 1.6066, 0.0384), mouth: v(0.192, 1.5423, 0), hair: v(-0.096, 1.5466, 0),
  },
  giant: {
    hip: v(0, 0.8945, 0.096), knee: v(0, 0.4625, 0.1104), ankle: v(-0.05, 0.11, 0.155), toe: 0.2, chest: v(-0.0096, 1.2, 0), torso: v(-0.0096, 1.0289, 0), head: v(-0.0192, 1.4129, 0),
    shoulder: v(-0.0096, 1.2977, 0.2064), elbow: v(0, 1.0865, 0.3312), wrist: v(0.0576, 0.9425, 0.4656),
    hand: { grip: v(0.0097, -0.1134, -0.0505), knuckle: v(-0.0074, -0.1432, 0.0032), mid: v(-0.0193, -0.1639, -0.0587), thumb: v(0.0673, -0.0717, -0.0162) }, scale: 2.2,
    eye: v(0.142, 1.5242, 0.0346), mouth: v(0.16, 1.4609, 0),
  },
};
/** Where a collar bone starts, at the top of the breastbone, for the right side. */
export const collarOf = (b: Body) => v(b.shoulder.x + 0.03, b.shoulder.y - 0.02, 0.03);
export const hipsOf = (b: Body) => v(b.hip.x, b.hip.y + 0.05, 0);
const DOWN = v(0, -1, 0);
export const flip = (p: THREE.Vector3, side: number) => v(p.x, p.y, p.z * side);
/** The turn that takes a limb from hanging straight down to how the model holds it. */
export const along = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(DOWN, b.clone().sub(a).normalize());

/** The models stand with their arms out. These matrices turn each limb so that zero in a pose means hanging straight down. */
export function restInverses(b: Body): THREE.Matrix4[] {
  const none = new THREE.Quaternion(), one = v(1, 1, 1);
  const m = (p: THREE.Vector3, q = none) => new THREE.Matrix4().compose(p, q, one).invert();
  const arm = (s: number) => {
    const [sh, el, wr] = [flip(b.shoulder, s), flip(b.elbow, s), flip(b.wrist, s)];
    return [m(sh, along(sh, el)), m(el, along(el, wr)), m(wr, along(el, wr))];
  };
  const leg = (s: number) => [m(flip(b.hip, s)), m(flip(b.knee, s))];
  const skirt = () => m(v(b.hip.x, b.hip.y, 0));
  const fingers = (s: number) => {
    const wr = flip(b.wrist, s), q = along(flip(b.elbow, s), wr);
    return [b.hand.knuckle, b.hand.mid, b.hand.thumb].map((p) => m(flip(p, s).applyQuaternion(q).add(wr), q));
  };
  return [m(hipsOf(b)), m(b.torso), m(b.head), ...arm(1), ...arm(-1), ...leg(1), ...leg(-1), skirt(), skirt(), m(flip(b.hip, 1)), m(flip(b.hip, -1)), m(flip(b.shoulder, 1)), m(flip(b.shoulder, -1)), ...fingers(1), ...fingers(-1), m(b.chest), m(flip(b.ankle, 1)), m(flip(b.ankle, -1)),
    ...[1, -1].map((s) => m(flip(collarOf(b), s))), ...[1, -1].map((s) => m(flip(b.shoulder, s))), ...[1, -1].map((s) => m(flip(b.shoulder, s), along(flip(b.shoulder, s), flip(b.elbow, s)))),
    ...[1, -1].map((s) => m(flip(b.elbow, s))), ...[1, -1].map((s) => m(flip(b.elbow, s), along(flip(b.elbow, s), flip(b.wrist, s)))), m(b.chest),
    ...[0, 1, 2].map((i) => m(b.trunk?.[i] ?? b.head)), ...[0, 1].map((i) => m(b.tail?.[i] ?? b.head)), m(b.hair ?? b.head)];
}

export interface FighterModel { geometry: THREE.BufferGeometry; normal: THREE.Texture; skins: THREE.Texture[]; weapon?: { geometry: THREE.BufferGeometry; map: THREE.Texture } }

const base = `${import.meta.env.BASE_URL}models/`;
const images = new THREE.TextureLoader();
async function picture(name: string, color: boolean) {
  const t = await images.loadAsync(base + name);
  t.flipY = false; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
async function shape(name: string): Promise<THREE.BufferGeometry> {
  let geometry: THREE.BufferGeometry | null = null;
  (await new GLTFLoader().loadAsync(base + name)).scene.traverse((o) => { if (o instanceof THREE.Mesh) geometry = o.geometry; });
  if (!geometry) throw new Error(`${name} has no mesh`);
  return geometry;
}
export async function loadModel(build: Build): Promise<FighterModel> {
  if (build === 'human') {
    const [geometry, normal, ...skins] = await Promise.all([shape('hero.glb'), picture('hero-normal.webp', false), picture('hero.webp', true), picture('rival.webp', true)]);
    return { geometry, normal, skins };
  }
  const file = build === 'giant' ? 'warlord' : build, { weapon } = LOOKS[build];
  const [geometry, normal, skin, own] = await Promise.all([shape(`${file}.glb`), picture(`${file}-normal.webp`, false), picture(`${file}.webp`, true),
    typeof weapon === 'object' ? Promise.all([shape(`${weapon.model}.glb`), picture(`${weapon.model}.webp`, true)]) : null]);
  return { geometry, normal, skins: [skin], weapon: own ? { geometry: own[0], map: own[1] } : undefined };
}
