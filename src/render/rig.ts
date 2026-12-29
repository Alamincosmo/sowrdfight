import * as THREE from 'three';
import { reflection } from './painted';
import { movesOf } from '../sim/match';
import { RULES } from '../sim/moves';
import type { Build, Fighter, FinishStyle } from '../sim/types';
import { dot } from './place';
import { dress, holdHandle, moveCollar, openFingers, type ArmBones, type ArmRest, type Flesh } from './arm';
import { BODIES, HANDLE_ANGLE, JOINTS, along, collarOf, flip, hipsOf, restInverses, type Body, type FighterModel, type Joint } from './model';
import { Life, Spring, gait, gaitFor, type Living } from './life';
import { LOOKS, type Air, type Look } from './look';
import { LAND, follow, guardOf, mix, poseFor, sheathSlide, still, type Pose } from './poses';

const { clamp, smoothstep } = THREE.MathUtils;
const box = new THREE.BoxGeometry(1, 1, 1);
/** How far the wrist gives each way. The rest of a weapon's turn comes from the elbow and the shoulder. */
const WRIST = [-0.65, 0.5] as const;
/** tools/finish.py stores its colours this much darker. */
const SHADE = 0.52;

/** A thin curved strip pointing down from y = -top. The edge is on the outside of the curve. */
function curved(half: number, depth: number, top: number, end: number, point: number) {
  const s = new THREE.Shape(), n = 12, bend = (t: number) => 0.075 * t * t, wide = (t: number) => half * (1 - point * t ** 9), y = (t: number) => -top - t * (end - top);
  for (let i = 0; i <= n; i++) s[i ? 'lineTo' : 'moveTo'](bend(i / n) - wide(i / n), y(i / n));
  for (let i = n - 1; i >= 0; i--) s.lineTo(bend(i / n) + wide(i / n), y(i / n) * (i === n - 1 ? 0.995 : 1));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth / 2, bevelSize: 0.004, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}
const bladeShape = curved(0.017, 0.006, 0.055, 1.12, 1), sheathShape = curved(0.024, 0.02, 0.068, 1.15, 0.25);
const guardShape = new THREE.CylinderGeometry(0.044, 0.044, 0.012, 16), collarShape = new THREE.CylinderGeometry(0.02, 0.02, 0.022, 10);
const gripShape = new THREE.CylinderGeometry(0.0165, 0.0165, 0.205, 10), capShape = new THREE.CylinderGeometry(0.0185, 0.0175, 0.018, 10);

/** Handle, guard and blade, pointing down from the origin. Used in the hand, in the scabbard and in flight. */
export function makeSword(blade: THREE.Material, grip: THREE.Material, guard: THREE.Material) {
  const g = new THREE.Group();
  const add = (shape: THREE.BufferGeometry, m: THREE.Material, y: number) => { const mesh = new THREE.Mesh(shape, m); mesh.position.y = y; mesh.castShadow = true; g.add(mesh); };
  add(gripShape, grip, 0.05); add(capShape, guard, 0.155); add(guardShape, guard, -0.055); add(collarShape, guard, -0.069); add(bladeShape, blade, 0);
  return g;
}

/** The height of the lower foot sole under the hips for a pose, for legs of these lengths with stiff ankles. */
function lowest(p: Pose, thigh: number, shin: number) {
  const reach = (a: number, k: number) => Math.min(-Math.cos(a + p.roll) * thigh - Math.cos(a + k + p.roll) * shin, -Math.cos(a + p.roll) * thigh);
  return Math.min(reach(p.legR, p.kneeR), reach(p.legL, p.kneeL));
}
const glow = dot(), FACE = new THREE.Vector3();
/** Breath that drifts out of the mouth, and burning eyes for those who have them. */
class Breath {
  private eyes: THREE.Sprite[] = [];
  private puffs: { s: THREE.Sprite; age: number; vx: number; vy: number }[] = [];
  private from = new THREE.Object3D();
  private group = new THREE.Group();
  private next = 0;
  constructor(head: THREE.Object3D, private air: Air, mouth: THREE.Vector3, eye?: THREE.Vector3) {
    if (eye) for (const side of [1, -1]) {
      for (const [size, color] of [[0.085, 0xff2a10], [0.034, 0xffb27a]] as const) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        s.position.set(eye.x, eye.y, eye.z * side); s.scale.setScalar(size); head.add(s); this.eyes.push(s);
      }
    }
    this.from.position.copy(mouth); head.add(this.from);
    for (let i = 0; i < air.puffs; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: air.color, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      s.renderOrder = 3; s.visible = false; this.group.add(s); this.puffs.push({ s, age: 9, vx: 0, vy: 0 });
    }
  }
  show(on: boolean) { this.group.visible = on; this.eyes.forEach((e) => { e.visible = on; }); }
  update(dt: number, time: number, strength: number, burning: boolean) {
    // The puffs live in the world, not on the head, so they stay behind when he moves.
    let world: THREE.Object3D = this.from;
    while (world.parent) world = world.parent;
    if (this.group.parent !== world) world.add(this.group);
    this.eyes.forEach((e, i) => { e.material.opacity = burning ? (i % 2 ? 0.95 : 0.7 + Math.sin(time * 9 + i) * 0.15) : 0; });
    const air = this.air;
    this.next -= dt * strength;
    if (this.next <= 0 && strength > 0.05) {
      this.next = air.every;
      const p = this.puffs.reduce((a, b) => (a.age > b.age ? a : b));
      this.from.getWorldPosition(p.s.position);
      const out = Math.sign(p.s.position.x - this.from.parent!.getWorldPosition(FACE).x) || 1;
      p.age = 0; p.vx = out * air.speed * (1 + Math.random() * 0.7); p.vy = 0.1 + Math.random() * 0.2;
    }
    for (const p of this.puffs) {
      p.age += dt;
      const t = Math.min(1, p.age / air.life);
      p.s.visible = t < 1; if (t >= 1) continue;
      p.vx *= 1 - dt * 1.6; p.vy += dt * 0.35;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt;
      p.s.scale.setScalar(air.size[0] + t * (air.size[1] - air.size[0]));
      p.s.material.opacity = air.strength * Math.min(1, t * 8) * (1 - t) ** 1.3;
    }
  }
}

/** How much a move or a state takes out of him. */
const EFFORT: Partial<Record<string, number>> = { light1: 0.05, light2: 0.05, light3: 0.09, kick: 0.07, heavy: 0.16, special: 0.22, meteor: 0.2, dive: 0.12, airkick: 0.11, smash: 0.2, blink: 0.18, throw: 0.12, grab: 0.1, slam: 0.2, dodge: 0.09, air: 0.05, getup: 0.12, hitstun: 0.08 };
const FEET = [new THREE.Vector3(), new THREE.Vector3()], LINE = new THREE.Vector3(), FOOT = new THREE.Quaternion(), HIPS = new THREE.Quaternion(), LEVEL = new THREE.Euler();
/** How far each foot is turned out while he waits: the back one more, as in any fighting stance. */
const TURNED = [-0.42, 0.14] as const;
const TIP = new THREE.Vector3(), SPOT = new THREE.Matrix4(), MOUTH = new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(0, -0.13, 0);
/** Everyone breathes and shifts his weight in his own rhythm. */
const SEEDS: Record<Build, number> = { human: 2, giant: 5, wrestler: 3, traveller: 7, beast: 11, redgiant: 13 };
const LAID: Fighter['state'][] = ['down', 'ko', 'grabbed', 'dodge'];
/** A fighter: a tree of joints that the poses turn, with the skinned model hung on it. The sim knows nothing about it. */
export class Rig {
  readonly root = new THREE.Group();
  readonly bladeBase = new THREE.Object3D();
  readonly bladeTip = new THREE.Object3D();
  private body = new THREE.Group();
  private j = Object.fromEntries(JOINTS.map((n) => [n, new THREE.Bone()])) as Record<Joint, THREE.Bone>;
  private pose: Pose; private made: Look;
  private speed: Pose = still();
  /** 1 while the feet carry the body, 0 in the air or lying down. */
  private ground = 1;
  private life: Life; private walk = 0; private phase = 0; private last = ''; private legs = { r: 0, l: 0 };
  /** The angle up to the other fighter's head, and whether time stands still on a hit. Set by the stage. */
  look = 0; frozen = false;
  private landed = 9; private wasUp = false; private onHilt = 0; private onMouth = 0; private open = { r: 0, l: 0 };
  private yaw: number;
  private flash = 0;
  private flashColor = new THREE.Color();
  private mats: (THREE.MeshLambertMaterial | THREE.MeshPhongMaterial)[] = [];
  private bladeMat: THREE.MeshPhongMaterial;
  private held: THREE.Group;
  private stowed: THREE.Group;
  private tails: { joint: THREE.Group; swing: Spring }[] = [];
  private silhouetteOn = false;
  private skin: THREE.MeshLambertMaterial;
  private baseColors: THREE.Color[] = [];
  private skirt = { f: 0, b: 0, r: 0, l: 0 };
  private at: Body;
  private regrip = 0;
  private weapon: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> | null = null;
  private breath: Breath | null = null;
  /** Upside down copies for a wet floor, shown only where the floor is wet. */
  private mirrored: THREE.Mesh[] = []; private wet = false;
  private arms: { bones: ArmBones; flesh: Flesh; rest: ArmRest; pad: THREE.Object3D }[] = [];
  /** Goes up by one each time a foot comes down while walking. */
  steps = 0;

  constructor(accent: number, private startFacing: 1 | -1, readonly build: Build = 'human') {
    const at = this.at = BODIES[build], hipsAt = hipsOf(at);
    this.root.scale.setScalar(at.scale); this.life = new Life(startFacing === 1 ? 1 : SEEDS[build]);
    this.made = LOOKS[build]; this.pose = { ...guardOf(build) };
    const mat = (color: number) => { const m = new THREE.MeshLambertMaterial({ color }); this.mats.push(m); return m; };
    const cloth = mat(accent), dark = mat(0x2a2724), iron = mat(0x4a4643);
    this.skin = mat(0xffffff); this.skin.vertexColors = true; this.skin.color.setScalar(1 / SHADE);
    this.bladeMat = new THREE.MeshPhongMaterial({ color: 0xc9d2d8, specular: 0xffffff, shininess: 90 });

    const { hips, torso, head, shR, elR, hand, shL, elL, handL, legR, kneeR, legL, kneeL, skirtF, skirtB, sideR, sideL, padR, padL, chest, footR, footL } = this.j;
    this.root.add(this.body); this.body.add(hips);
    torso.position.copy(at.torso).sub(hipsAt); chest.position.copy(at.chest).sub(at.torso); head.position.copy(at.head).sub(at.chest);
    hips.add(torso, legR, legL, skirtF, skirtB, sideR, sideL); torso.add(chest); chest.add(head, shR, shL, padR, padL);
    const upper = at.shoulder.distanceTo(at.elbow), fore = at.elbow.distanceTo(at.wrist);
    for (const [sh, el, wr, side] of [[shR, elR, hand, 1], [shL, elL, handL, -1]] as const) {
      sh.position.copy(at.shoulder).sub(at.chest); sh.position.z *= side; sh.rotation.order = 'YXZ';
      el.position.y = -upper; wr.position.y = -fore; sh.add(el); el.add(wr);
    }
    for (const [leg, knee, side] of [[legR, kneeR, 1], [legL, kneeL, -1]] as const) {
      leg.rotation.order = 'YXZ'; leg.position.copy(at.hip).sub(hipsAt); leg.position.z = at.hip.z * side;
      knee.position.copy(at.knee).sub(at.hip); knee.position.z *= side; leg.add(knee);
      const foot = side === 1 ? footR : footL; foot.position.copy(at.ankle).sub(at.knee); foot.position.z *= side; knee.add(foot);
    }
    skirtF.position.y = skirtB.position.y = at.hip.y - hipsAt.y;
    sideR.position.copy(legR.position); sideL.position.copy(legL.position); padR.position.copy(shR.position); padL.position.copy(shL.position);

    this.arms = ([1, -1] as const).map((side) => {
      const k = side === 1 ? 'R' : 'L', j = this.j, s = flip(at.shoulder, side), e = flip(at.elbow, side);
      const flesh = { clav: j[`clav${k}`], cap: j[`cap${k}`], twist: j[`twist${k}`], bend: j[`bend${k}`], wrist: j[`wrist${k}`] };
      const rest = { side, shoulder: s.clone().sub(at.chest), collar: flip(collarOf(at), side).sub(at.chest), upper: along(s, e), fore: along(e, flip(at.wrist, side)) };
      flesh.clav.position.copy(rest.collar); chest.add(...Object.values(flesh));
      return { bones: { shoulder: j[`sh${k}`], elbow: j[`el${k}`], hand: side === 1 ? hand : handL }, flesh, rest, pad: j[`pad${k}`] };
    });
    chest.add(this.j.ribs);
    const string = (parent: THREE.Object3D, from: THREE.Vector3, bones: THREE.Bone[], points: THREE.Vector3[]) => bones.forEach((b, i) => { b.position.copy(points[i]).sub(i ? points[i - 1] : from); (i ? bones[i - 1] : parent).add(b); });
    const { trunkA, trunkB, trunkC, tailA, tailB, hair } = this.j;
    string(head, at.head, [trunkA, trunkB, trunkC], at.trunk ?? [at.head, at.head, at.head]); string(hips, hipsAt, [tailA, tailB], at.tail ?? [hipsAt, hipsAt]); string(head, at.head, [hair], [at.hair ?? at.head]);

    this.held = makeSword(this.bladeMat, cloth, iron);
    // The weapon is part of the hand: it is set once here and never turned or moved again.
    this.held.position.copy(at.hand.grip); this.held.rotation.z = HANDLE_ANGLE; this.held.updateMatrix(); hand.add(this.held);
    for (const [first, rest, thumb, wrist, side] of [[this.j.fingR, this.j.tipsR, this.j.thumbR, hand, 1], [this.j.fingL, this.j.tipsL, this.j.thumbL, handL, -1]] as const) {
      first.position.copy(at.hand.knuckle); rest.position.copy(at.hand.mid).sub(at.hand.knuckle); thumb.position.copy(at.hand.thumb);
      for (const b of [first, rest, thumb]) b.position.z *= side;
      wrist.add(first, thumb); first.add(rest);
    }
    const { weapon, edge } = this.made;
    // Only the hero's sword is curved. Claws are part of the hand, so their edge hangs from the hand itself.
    this.bladeBase.position.y = edge[0]; this.bladeTip.position.set(weapon === 'sword' ? 0.075 : 0, edge[1], 0);
    (weapon === 'claws' ? hand : this.held).add(this.bladeBase, this.bladeTip);

    // Scabbard through the sash: the mouth sits in front where the sword hand can reach it, the tip goes back past the left hip.
    const scabbard = new THREE.Group();
    scabbard.position.set(0.1, 0.1, -0.205); scabbard.rotation.set(0, -0.3, -1.0, 'YXZ');
    hips.add(scabbard); scabbard.visible = weapon === 'sword';
    const sheath = new THREE.Mesh(sheathShape, dark); sheath.castShadow = true; scabbard.add(sheath);
    this.stowed = makeSword(this.bladeMat, cloth, iron);
    this.stowed.visible = false; scabbard.add(this.stowed);

    // Loose ends of the sash.
    for (const z of weapon === 'sword' ? [0.05, -0.03] : []) {
      let parent: THREE.Object3D = torso;
      for (let i = 0; i < 3; i++) {
        const joint = new THREE.Group();
        joint.position.set(i ? -0.13 : -0.13, i ? 0 : 0.0, i ? 0 : z);
        const strip = new THREE.Mesh(box, cloth); strip.scale.set(0.14, 0.05 - i * 0.006, 0.008); strip.position.x = -0.07; strip.castShadow = true; joint.add(strip);
        parent.add(joint); parent = joint; this.tails.push({ joint, swing: new Spring() });
      }
    }
    this.yaw = startFacing === 1 ? 0 : Math.PI;
    this.baseColors = [...this.mats, this.bladeMat].map((m) => m.color.clone());
  }

  /** Hangs the model on the joints. */
  wear(model: FighterModel, skin: number) {
    this.skin.map = model.skins[skin]; this.skin.normalMap = model.normal; this.skin.normalScale.set(1, 1); this.skin.needsUpdate = true;
    const mesh = new THREE.SkinnedMesh(model.geometry, this.skin);
    mesh.castShadow = true; mesh.frustumCulled = false;
    this.root.add(mesh);
    mesh.bind(new THREE.Skeleton(JOINTS.map((n) => this.j[n]), restInverses(this.at)), new THREE.Matrix4());
    if (model.weapon) {
      const m = new THREE.MeshLambertMaterial({ map: model.weapon.map, emissiveMap: model.weapon.map, side: THREE.DoubleSide });
      this.weapon = new THREE.Mesh(model.weapon.geometry, m); this.weapon.castShadow = true;
      this.held.children.forEach((c) => { if (c instanceof THREE.Mesh) c.visible = false; });
      this.held.add(this.weapon); this.weapon.position.y = typeof this.made.weapon === 'object' ? this.made.weapon.at : 0;
    }
    this.breath = new Breath(this.j.head, this.made.air, this.at.mouth.clone().sub(this.at.head), this.at.eye?.clone().sub(this.at.head));
    // The bones already carry the world position, so the mesh must not add its own.
    mesh.bindMode = THREE.DetachedBindMode; mesh.bindMatrixInverse.identity();
    mesh.matrixWorldAutoUpdate = false; mesh.matrixWorld.identity();
    const twin = reflection(mesh, model.skins[skin], 0xffffff) as THREE.SkinnedMesh;
    twin.bind(mesh.skeleton, mesh.bindMatrix); twin.bindMode = THREE.DetachedBindMode; twin.bindMatrixInverse.identity();
    twin.matrixWorldAutoUpdate = false; twin.matrixWorld.identity(); this.root.add(twin); this.mirrored.push(twin);
    for (const part of [...this.held.children]) if (part instanceof THREE.Mesh && part.visible) {
      const m = reflection(part, model.weapon?.map ?? null, model.weapon ? 0xffffff : (part.material as THREE.MeshLambertMaterial).color.getHex());
      m.position.copy(part.position); m.quaternion.copy(part.quaternion); m.scale.copy(part.scale); this.held.add(m); this.mirrored.push(m);
    }
  }

  /** Paints the whole body one flat colour for an impact frame, or null for normal. */
  silhouette(color: number | null) {
    this.silhouetteOn = color !== null;
    [...this.mats, this.bladeMat].forEach((m, i) => {
      if (color === null) { m.color.copy(this.baseColors[i]); m.emissive.setHex(0); } else { m.color.setHex(0); m.emissive.setHex(color); }
    });
    if (this.weapon) { this.weapon.material.color.setHex(color === null ? 0xffffff : 0); this.weapon.material.emissive.setHex(color ?? 0); this.weapon.material.emissiveMap = color === null ? this.weapon.material.map : null; this.weapon.material.needsUpdate = true; }
    if (this.breath) this.breath.show(color === null);
    this.setWet(this.wet);
  }

  /** Shows or hides the reflection in the floor. */
  setWet(on: boolean) { this.wet = on; this.mirrored.forEach((m) => { m.visible = on && !this.silhouetteOn; }); }
  /** Where something in his right hand would be. */
  palm(at: THREE.Vector3) { this.held.getWorldPosition(at); }
  /** Where the two ankles are in the world. */
  feet(right: THREE.Vector3, left: THREE.Vector3) { this.j.footR.getWorldPosition(right); this.j.footL.getWorldPosition(left); }

  /** Taken off the stage for another enemy. */
  leave() { this.breath?.show(false); }

  reset() { this.breath?.show(true); this.life.reset(); this.walk = 0; this.last = ''; this.pose = { ...guardOf(this.build) }; this.speed = still(); this.ground = 1; this.landed = 9; this.wasUp = false; this.onHilt = 0; this.yaw = this.startFacing === 1 ? 0 : Math.PI; this.flash = 0; }

  /** A blow at this height in the world. It throws the body about as well as lighting it up. */
  hit(color: number, height?: number, power = 1) {
    this.flash = 1; this.flashColor.setHex(color);
    if (height !== undefined) this.jolt(height, power);
  }
  jolt(height: number, power: number) { this.life.flinch((height - this.root.position.y) / this.at.scale, power / Math.sqrt(this.at.scale)); }

  /** Legs and feet. While standing, the lower sole is exactly on the floor and the front foot lies flat on it. */
  private stand(p: Pose, standing: boolean, dt: number, l: Living, speed: number, walking: boolean) {
    const { j, at } = this, thigh = at.hip.y - at.knee.y, shin = at.knee.y - at.ankle.y, h = at.ankle.y;
    this.ground += ((standing ? 1 : 0) - this.ground) * (1 - Math.exp(-dt * 22));
    const sole = (tilt: number) => Math.max(h * Math.cos(tilt) - at.toe * Math.sin(tilt), h * Math.cos(tilt) + 0.07 * Math.sin(tilt));
    const legs = [[p.legR, p.kneeR, j.legR, j.kneeR, j.footR], [p.legL, p.kneeL, j.legL, j.kneeL, j.footL]] as const, pitch = [0, 0];
    const ankles = legs.map(([a, k]) => Math.cos(a) * thigh + Math.cos(a + k) * shin), deep = Math.max(...ankles);
    let low = 0;
    legs.forEach(([a, k, leg, knee, foot], i) => {
      const tilt = a + k, near = this.ground * (1 - smoothstep(deep - ankles[i], 0.06, 0.3));
      // Toes stay up a little on a heel strike. The heel of the back foot stays off the ground.
      const flat = tilt > 0 ? tilt * 0.15 : tilt * 0.42, want = near * (flat - tilt) + (1 - near) * -0.25;
      const bend = clamp(want, -0.75, 0.8);
      leg.rotation.set(0, 0, a); knee.rotation.z = k; foot.rotation.set(0, 0, bend); pitch[i] = tilt + bend;
      low = Math.max(low, ankles[i] + sole(tilt + bend), Math.cos(a) * thigh + 0.07);
    });
    const loose = p.hipY + lowest(p, 0.41, 0.435) - lowest(p, thigh, at.knee.y);
    const g = this.ground, height = loose + (low + 0.05 - loose) * g;
    j.hips.position.set(0, height, 0); j.hips.rotation.set(0, 0, p.roll);
    this.walk += ((walking ? 1 : 0) - this.walk) * (1 - Math.exp(-dt * (walking ? 15 : 10)));
    this.legs.r = p.legR; this.legs.l = p.legL;
    if (g < 0.01) return;

    // The body sways, breathes and walks over feet that stay where they were put, so from here the legs are worked out from the feet.
    const w = this.walk * g, size = (thigh + shin) / 0.814, under = h - 0.1 * size, now = gait(this.phase, gaitFor(speed)), s = Math.cos(this.phase * 2 * Math.PI);
    legs.forEach(([a, , leg, knee, foot], i) => {
      const side = i ? -1 : 1, t = FEET[i].copy(foot.position).applyEuler(knee.rotation).add(knee.position).applyEuler(LEVEL.set(0, 0, a + p.roll)).add(leg.position), step = now.feet[i];
      t.y += height; t.x += (step.x * size - t.x) * w; t.y += (step.y * size + under - t.y) * w; pitch[i] += (step.tilt - pitch[i]) * w;
      const stay = g * (1 - w), own = l.feet[i];
      t.x += own.x * stay; t.y += own.lift * stay; t.z += own.z * stay + side * 0.03 * stay;
    });
    j.hips.position.set(l.hipX * g, height + ((now.hip * size + under + 0.05) - height) * w + l.hipY * g, l.hipZ * g);
    j.hips.rotation.set(l.tip * g + Math.sin(this.phase * 2 * Math.PI) * 0.03 * w, l.yaw * g + s * 0.13 * w, p.roll);
    HIPS.setFromEuler(j.hips.rotation).invert();
    legs.forEach(([, , leg, knee, foot], i) => {
      const out = TURNED[i] * g * (1 - w * 0.75), u = knee.position, v = foot.position, d = LINE.copy(FEET[i]).sub(j.hips.position).applyQuaternion(HIPS).sub(leg.position);
      LEVEL.set(0, -out * 0.6, 0); d.applyEuler(LEVEL);
      // The knee bends until the leg is as long as the way to the foot. Then the hip turns it there, first in the side plane, then outwards.
      const A = u.x * v.x + u.y * v.y, B = u.y * v.x - u.x * v.y, want = (d.lengthSq() - u.lengthSq() - v.lengthSq()) / 2 - u.z * v.z;
      const k = Math.min(-0.02, Math.atan2(B, A) - Math.acos(clamp(want / Math.hypot(A, B), -1, 1))), c = Math.cos(k), n = Math.sin(k);
      const ex = u.x + c * v.x - n * v.y, ey = u.y + n * v.x + c * v.y, ez = u.z + v.z, r = Math.hypot(ex, ey), x = clamp(d.x, -r, r), y = -Math.sqrt(r * r - x * x);
      let turn = Math.atan2(y, x) - Math.atan2(ey, ex); if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI;
      leg.rotation.set(Math.atan2(d.z, d.y) - Math.atan2(ez, y), out * 0.6, turn); if (leg.rotation.x > Math.PI) leg.rotation.x -= 2 * Math.PI; else if (leg.rotation.x < -Math.PI) leg.rotation.x += 2 * Math.PI;
      knee.rotation.z = k; this.legs[i ? 'l' : 'r'] = turn;
      // The foot keeps its own angle to the floor, whatever the leg does above it.
      FOOT.setFromEuler(j.hips.rotation).multiply(leg.quaternion).multiply(knee.quaternion).invert();
      foot.quaternion.setFromEuler(LEVEL.set(0, out, pitch[i], 'YXZ')).premultiply(FOOT); LEVEL.order = 'XYZ';
    });
  }

  /** Swings the sword arm out sideways just far enough to keep the weapon off the floor. The grip itself never changes. */
  private clearFloor() {
    const { shR, elR, hand } = this.j, keep = this.made.thick * this.at.scale, start = shR.rotation.x;
    const height = () => { this.held.matrixWorld.multiplyMatrices(hand.matrixWorld, this.held.matrix); return TIP.copy(this.bladeTip.position).applyMatrix4(this.held.matrixWorld).y - keep; };
    this.held.updateWorldMatrix(true, false);
    let y = height();
    for (let out = 0; y < 0 && out < 1.4;) {
      const before = y; out += 0.14; shR.rotation.x = start - out;
      for (const b of [shR, elR, hand]) { b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent!.matrixWorld, b.matrix); }
      y = height();
      // Stop exactly where it touches, so the arm moves evenly from frame to frame.
      if (y >= 0) shR.rotation.x = start - out + 0.14 * (y / (y - before));
    }
  }

  /** Whether he fights with something in his hand. */
  private get holds() { return this.made.weapon !== 'claws'; }
  private loose = { trunk: [new Spring(), new Spring(), new Spring()], tail: [new Spring(), new Spring()], hair: new Spring() };
  /** Trunk, tail and long hair: they keep hanging down while the body moves above them, and each piece follows later than the one before. */
  private hang(own: Living, p: Pose, f: Fighter, speed: number, dt: number, time: number) {
    const { j, at, loose } = this, rise = f.y > 0 ? clamp(f.vy * 3, -0.5, 0.5) : 0, still = f.state === 'ko' || f.state === 'down' ? 0.15 : 1;
    const back = j.hips.rotation.z + j.torso.rotation.z + j.chest.rotation.z, head = back + j.head.rotation.z;
    if (at.trunk) {
      // He lifts it when he roars and swings it when he charges. Otherwise it hangs from the head and curls by itself.
      const lift = f.state === 'win' ? 0.9 : f.state === 'attack' && f.move === 'light3' ? 0.7 : 0, straight = clamp(-head, -1.1, 1.1);
      [j.trunkA, j.trunkB, j.trunkC].forEach((b, i) => {
        const curl = (Math.sin(time * 0.9 - i * 0.9) * 0.07 + Math.sin(time * 1.7 - i * 1.3) * 0.035) * still;
        b.rotation.z = loose.trunk[i].to((straight * 0.4 + lift * 0.6 - speed * 0.03 - rise * 0.3) * (1 - i * 0.2) + curl, 2.3 - i * 0.45, 0.34, dt);
        b.rotation.x = Math.sin(time * 0.7 - i) * 0.05 * still - own.headYaw * 0.5;
      });
    }
    if (at.tail) [j.tailA, j.tailB].forEach((b, i) => {
      const sway = Math.sin(time * 1.1 - i * 1.2) * 0.1 * still;
      b.rotation.z = loose.tail[i].to(clamp(-j.hips.rotation.z, -1.2, 1.2) * (i ? 0.2 : 0.5) - Math.abs(speed) * 0.05 - rise * 0.6 + sway * 0.5, 2 - i * 0.5, 0.3, dt); b.rotation.x = sway;
    });
    if (at.hair) j.hair.rotation.z = loose.hair.to(clamp(-(p.lean + p.head) * 0.35 - Math.max(0, speed) * 0.05 - rise * 0.5, -0.45, 0.22), 2.2, 0.3, dt);
  }

  /** Puts the second hand on the handle, or the sword hand on the sword as it slides home. */
  private hands(p: Pose, f: Fighter, dt: number) {
    const { j, at } = this, ease = 1 - Math.exp(-dt * 18);
    for (const b of [j.shR, j.elR, j.hand]) b.updateMatrix();
    if (this.onMouth > 0) {
      const scabbard = this.stowed.parent!;
      for (const b of [j.torso, j.chest, scabbard, this.stowed]) b.updateMatrix();
      SPOT.copy(j.torso.matrix).multiply(j.chest.matrix).invert().multiply(scabbard.matrix).multiply(this.stowed.matrix);
      if (this.onHilt > 0) holdHandle({ shoulder: j.shR, elbow: j.elR, hand: j.hand }, 1, at.hand, SPOT, 0, this.onHilt);
      // The other hand holds the mouth of the scabbard, from the other side.
      SPOT.copy(j.torso.matrix).multiply(j.chest.matrix).invert().multiply(scabbard.matrix).multiply(MOUTH);
      holdHandle({ shoulder: j.shL, elbow: j.elL, hand: j.handL }, -1, at.hand, SPOT, 0, this.onMouth);
    }
    let hold = 0;
    if (p.two > 0.01 && this.holds && f.armed && this.onMouth === 0) {
      SPOT.copy(j.shR.matrix).multiply(j.elR.matrix).multiply(j.hand.matrix).multiply(this.held.matrix);
      hold = holdHandle({ shoulder: j.shL, elbow: j.elL, hand: j.handL }, -1, at.hand, SPOT, this.made.back, Math.min(1, p.two));
    }
    this.open.l += ((hold > 0.6 ? this.regrip : this.onMouth > 0 ? 0.1 : 0.42) - this.open.l) * ease; this.open.r += ((f.armed ? 0 : 0.42) - this.open.r) * ease;
    openFingers(j.fingL, j.tipsL, j.thumbL, -1, this.open.l); openFingers(j.fingR, j.tipsR, j.thumbR, 1, this.open.r);
  }

  update(f: Fighter, x: number, y: number, frame: number, dt: number, time: number, shake: number, finish: FinishStyle | null) {
    const speed = ((f.x - f.prevX) * f.facing * 60) / this.at.scale, rush = f.state === 'attack' && f.move === 'special' && this.made.runs ? movesOf(f).special : null, walking = f.state === 'walk' || (!!rush && frame >= rush.startup && frame < rush.startup + rush.active), key = f.state === 'attack' ? f.move ?? '' : f.state;
    if (key !== this.last) {
      // Starts a walk on the foot that is ready to go: the back one forward, the front one back.
      if (walking && this.walk < 0.3) this.phase = speed < 0 ? 0.52 : gaitFor(speed).duty * 0.9;
      this.life.strain(EFFORT[key] ?? 0); this.last = key;
    }
    if (walking && !this.frozen) { const before = Math.floor(this.phase * 2); this.phase += (speed * dt) / (gaitFor(speed).cycle * ((this.at.hip.y - this.at.ankle.y) / 0.814)); if (Math.floor(this.phase * 2) !== before) this.steps++; }
    const { pose, rate } = poseFor(f, frame, this.phase, time, finish);
    // From the middle of the wind-up until the blow has landed, the sword arm is exactly where the move puts it.
    const blow = f.state === 'attack' && f.move ? movesOf(f)[f.move] : null, tight = f.state === 'slam' || (!!blow && frame > blow.startup * 0.35 && frame < blow.startup + blow.active + 2);
    this.landed = this.wasUp && f.y === 0 ? 0 : this.landed + dt; this.wasUp = f.y > 0;
    const free = f.state === 'idle' || f.state === 'walk', give = free ? smoothstep(this.landed, -0.02, 0.05) * (1 - smoothstep(this.landed, 0.08, 0.34)) * 0.8 : 0;
    follow(this.pose, this.speed, give ? mix(pose, LAND, give) : pose, give ? 26 : rate, dt, tight);
    const j = this.j, own = this.life.update({ state: f.state, frame, speed: walking || f.y > 0 ? speed : 0, rise: f.y > 0 ? (f.vy * 60) / this.at.scale : 0, tight, turning: this.speed.twist, bending: this.speed.lean, look: this.look }, dt * (this.frozen ? 0.15 : 1) * this.made.pace);
    this.regrip = own.regrip;
    const p: Pose = { ...this.pose };
    p.lean += own.lean; p.twist += own.twist; p.shR += own.shR; p.shRy += own.shRy; p.elR += own.elR; p.blade += own.blade; p.shL += own.shL; p.shLy += own.shLy; p.elL += own.elL;

    // In a finisher the winner opens up toward the camera, or turns right round.
    const turn = f.state !== 'finish' ? 0 : finish === 'backturn' ? (frame > 12 ? 2.45 : 0) : finish === 'sheathe' ? (frame > 24 ? 0.75 : 0) : frame > 14 ? 0.6 : 0;
    const targetYaw = (f.facing === 1 ? 0 : Math.PI) - f.facing * turn;
    this.yaw += (targetYaw - this.yaw) * (1 - Math.exp(-dt * (f.state === 'finish' ? 5 : 18)));

    if (!this.holds) { const strikes = f.move === 'light2' ? j.handL : j.hand; if (this.bladeTip.parent !== strikes) strikes.add(this.bladeBase, this.bladeTip); }
    const slide = f.state === 'finish' && finish ? sheathSlide(finish, frame) : null;
    this.held.visible = this.holds && f.armed && slide === null;
    this.onHilt = slide === null ? 0 : Math.min(1, this.onHilt + dt * 7);
    // The free hand is at the mouth of the scabbard before the sword gets there.
    this.onMouth = f.state === 'finish' && finish && sheathSlide(finish, frame + 12) !== null ? Math.min(1, this.onMouth + dt * 6) : 0;
    this.stowed.visible = slide !== null;
    if (slide !== null) this.stowed.position.y = slide * 0.36;
    this.root.visible = !(f.state === 'attack' && f.move === 'blink' && frame >= 2 && frame < RULES.blinkAt + 1);

    this.root.position.set(x + (shake ? Math.sin(time * 95) * shake : 0), y, 0);
    this.body.rotation.y = this.yaw;
    this.stand(p, f.y === 0 && !LAID.includes(f.state), dt, own, speed, walking);
    const { x: tip, y: hipYaw } = j.hips.rotation;
    // The back bends in two places, the upper half a little more than the lower.
    j.torso.rotation.set(own.side * 0.4 - tip * 0.6, p.twist * 0.42 - hipYaw * 0.6, p.lean * 0.45, 'ZYX'); j.chest.rotation.set(own.side * 0.6 - tip * 0.4, p.twist * 0.58 - hipYaw * 0.4, p.lean * 0.55, 'ZYX');
    j.head.rotation.set(own.headTilt - own.side * 0.7, -p.twist * 0.8 + own.headYaw, p.head + own.headPitch - own.lean * 0.6);
    j.ribs.scale.set(1 + own.ribs, 1 + own.ribs * 0.25, 1 + own.ribs * 0.7);
    // Each shoulder follows where its arm was pointing a moment ago.
    for (const a of this.arms) { moveCollar(a.bones, a.flesh, a.rest, own.shrug); a.pad.position.copy(a.bones.shoulder.position); }
    // The fist holds the handle at one fixed angle. The wrist gives as far as a wrist can, then the elbow turns, then the shoulder.
    const wantTurn = p.blade - HANDLE_ANGLE, wrist = clamp(wantTurn, WRIST[0], WRIST[1]), bent = p.elR + wantTurn - wrist, elbow = clamp(bent, 0, 2.6);
    j.hand.rotation.set(0, 0, wrist); j.elR.rotation.z = elbow;
    const shoulder = p.shR + bent - elbow;
    // A sword hand that hangs beside the hip swings out a little, so the end of the handle stays off the robe.
    const ahead = Math.sin(shoulder) + Math.sin(shoulder + elbow), below = Math.cos(shoulder) + Math.cos(shoulder + elbow), aside = smoothstep(below, 0.9, 1.5) * (1 - smoothstep(Math.abs(ahead), 0.9, 1.5)) * (1 - p.two);
    // Arms that hang down beside a thick body stay clear of it.
    const { apart } = this.made, hangs = (a: number) => apart * smoothstep(Math.cos(a), 0.1, 0.8);
    j.shR.rotation.set(-0.42 * aside * (this.holds ? 1 : 0) - Math.max(p.wide, hangs(shoulder)), p.shRy, shoulder);
    j.shL.rotation.set(hangs(p.shL) * (1 - p.two), p.shLy, p.shL); j.elL.rotation.z = p.elL; j.handL.rotation.set(0, 0, 0);
    if (this.held.visible && !LAID.includes(f.state)) this.clearFloor();
    this.hands(p, f, dt);
    for (const a of this.arms) dress(a.bones, a.flesh, a.rest);
    // The front of the robe rides on the leading thigh and the back on the trailing one, so no leg comes through it.
    const sway = own.hem, e = 1 - Math.exp(-dt * 22), { r: legR, l: legL } = this.legs;
    const front = Math.max(legR, legL, 0) + 0.03 + Math.max(0, sway), back = Math.min(legR, legL, 0) - 0.03 + Math.min(0, sway);
    // Up at once, down softly, like cloth.
    this.skirt.f = Math.max(front, this.skirt.f + (front - this.skirt.f) * e); this.skirt.b = Math.min(back, this.skirt.b + (back - this.skirt.b) * e);
    j.skirtF.rotation.z = this.skirt.f; j.skirtB.rotation.z = this.skirt.b;
    // Side plates swing half way with the leg beside them. Shoulder plates lift part of the way with the arm.
    const { coat } = this.made, panel = (leg: number) => (coat ? leg : clamp(leg * 0.45, -0.5, 0.6)), flare = coat ? -0.08 : 0.05, quick = coat ? 1 - Math.exp(-dt * 45) : e;
    this.skirt.r += (panel(legR) - this.skirt.r) * quick; this.skirt.l += (panel(legL) - this.skirt.l) * quick;
    j.sideR.rotation.set(flare, 0, this.skirt.r); j.sideL.rotation.set(-flare, 0, this.skirt.l);
    j.padR.rotation.z = clamp(p.shR * 0.3, -0.3, 0.75); j.padL.rotation.z = clamp(p.shL * 0.3, -0.3, 0.75);
    const lying = f.state === 'ko' || f.state === 'down', { always } = this.made.air;
    this.breath?.update(dt, time, lying ? 0 : always ? always + own.out * 1.6 : own.out * (f.angry ? 1.8 : 1), !lying && (this.made.eyes === 'always' || f.angry));
    this.hang(own, p, f, speed, dt, time);
    // What hangs from the belt lies on the ground when he is near it, and never goes through. The scabbard turns to whichever side is closer.
    const roll = j.hips.rotation.z, belt = Math.max(0, f.y + j.hips.position.y + 0.1 * (Math.sin(roll) + Math.cos(roll)) - 0.03);
    const steep = Math.acos(Math.min(1, belt / 1.18)), points = Math.atan2(Math.sin(roll - 1), Math.cos(roll - 1)), lift = Math.abs(points) < steep ? (points < 0 ? -steep : steep) - points : 0;
    const scabbard = this.stowed.parent!; scabbard.rotation.z += (lift - 1 - scabbard.rotation.z) * e;
    // The loose ends of the sash hang, stream behind him when he moves, and swing on: each piece follows later than the one before.
    const gust = f.state === 'finish' ? 1.5 : 1, back2 = Math.min(-0.22, -0.3 * gust - speed * 0.2), fall = 1 + (f.y > 0 ? clamp(f.vy * 60 * 0.16, -1.5, 1.2) : 0);
    const hang = Math.atan2(fall, -back2), tilted = j.hips.rotation.z + j.torso.rotation.z; let above = tilted;
    this.tails.forEach(({ joint, swing }, i) => {
      const n = i % 3; if (n === 0) above = tilted;
      const flutter = (Math.sin(time * 3.7 * gust - n * 1.1 + (i > 2 ? 0.8 : 0)) + 0.6 * Math.sin(time * 6.3 * gust - n * 1.7 + (i > 2 ? 2.1 : 0))) * (0.05 + n * 0.05) * gust * (1 + Math.min(1.5, Math.abs(speed) * 0.3));
      const now = swing.to(Math.min(clamp(hang, -0.6, 1.5) + flutter, Math.asin(Math.min(1, belt / 0.62))), 2.5 - n * 0.55, 0.32, dt); joint.rotation.z = now - above; above = now;
    });

    this.flash = Math.max(0, this.flash - dt * 7);
    if (this.silhouetteOn) return;
    for (const m of this.mats) m.emissive.copy(this.flashColor).multiplyScalar(this.flash * 0.7);
    const power = f.state === 'attack' && (f.move === 'special' || f.move === 'meteor' || f.move === 'blink' || f.move === 'smash') ? 1.4 : 0;
    this.bladeMat.emissive.setRGB(1, 0.72, 0.2).multiplyScalar(power);
    if (this.weapon) this.weapon.material.emissive.setRGB(1, 0.3, 0.06).multiplyScalar(this.made.glow && f.state === 'attack' && (f.move === 'special' || f.move === 'meteor') ? 0.4 : 0);
  }
}
