import * as THREE from 'three';
import { Optics, extend, up, type Plan, type Point, type Set3 } from './painted';

/** SIZE makes the whole courtyard larger. It leaves a man's length of free floor between the ends of the stage and the walls, so nobody can stand in them. */
const SIZE = 1.2, F = 1200, HZ = 632, EYE = 2.4 * SIZE, Z = 10 * SIZE;
/** Height of the hall's stone platform, and how far away the end wall stands. */
const STEP = 0.706 * SIZE, BACK = Z - (EYE * F) / 115;
const o = new Optics({ w: 2000, h: 1125, f: F, cx: 1000, horizon: HZ, eye: EYE, x: -0.92 * SIZE, z: Z, back: BACK, give: [-0.15, 0.7] });
const onFloor = (px: number, py: number, h = 0) => o.onFloor(px, py, h), at = (px: number, d: number, y: number) => o.at(px, d, y);
/** How near to the camera the ground and the walls are built, and how far the bamboo hangs off its wall. */
const FRONT = 6 * SIZE, LEAF = 0.25;

/** The rain courtyard: floor, walls, hall, gate and bamboo. */
export const court: Plan = {
  id: 'court', optics: o, pictures: { scene: true, back: true, hall: false, bamboo: false },
  // The platform's edge, the bamboo before the right wall, and the foot of the steps behind.
  clear: { left: onFloor(290, 800, STEP).x + 0.05, right: extend(onFloor(1490, 752), onFloor(1992, 887.8), 2 * SIZE).x - LEAF, back: onFloor(415, 875).z },
  gain: 1.18, flicker: 0.13, wet: 0.34, shadow: 1, shade: 0x020406, lamp: { at: [-7.6, 3.4, -1.4], color: 0xffa85c, power: 20, reach: 13 * SIZE },
  mist: [{ z: -13.8, x: [-8.7, 11.2], high: 2.5, thick: 0.34, speed: 0.012 }, { z: -6, x: [-6.5, 10.8], high: 1.4, thick: 0.2, speed: -0.018 }], mistColor: 0xadc0cb, splash: [-8.2, 9.4, -10.5, 4.3, 160],
  build,
};
function build(set: Set3) {
  const all: [number, number, number, number] = [0, 0, 2000, 1125], add = set.add.bind(set), sheet = set.sheet.bind(set);
  const floor = set.paint('scene', all, { floor: 0.55 }), stone = set.paint('scene', all), end = set.paint('back', [0, 0, 2000, 850]);
  const front = set.paint('hall', [0, 0, 800, 850], { side: -1 }), leaves = set.paint('bamboo', [1380, 0, 620, 900], { side: 1 });

  // Drawn after the fighters, so nothing is painted where they already stand.
  add(floor, 3, [[{ x: -16, y: 0, z: FRONT }, { x: 18, y: 0, z: FRONT }, { x: 18, y: 0, z: BACK }, { x: -16, y: 0, z: BACK }]]);
  add(end, 2, [[{ x: -55, y: 0, z: BACK }, { x: 55, y: 0, z: BACK }, { x: 55, y: 41, z: BACK }, { x: -55, y: 41, z: BACK }]]);

  // Right wall: its foot and its ridge are two straight lines in the painting.
  const wallFar = onFloor(1490, 752), wallNear = onFloor(1992, 887.8);
  const crown = (foot: Point, py: number) => up(foot, EYE + ((HZ - py) / F) * (Z - foot.z));
  const ridgeFar = crown(wallFar, 508), ridgeNear = crown(wallNear, 343.6), wall = (z: number) => [extend(wallFar, wallNear, z), extend(ridgeFar, ridgeNear, z)];
  // Nearer than the painting shows, the wall wears its own stones again, turned round.
  const strip = (a: number, b: number) => { const [p, q] = wall(a), [r, s] = wall(b); return [p, r, s, q]; }, z = wallNear.z;
  add(stone, 1, [strip(BACK, z), strip(z, FRONT)], [strip(BACK, z), strip(z, 2 * z - FRONT)]);

  // Platform with its steps. Like the wall, it wears its own stones again where it comes nearer than the painting.
  const e1 = onFloor(290, 800, STEP), e2 = onFloor(485, 765, STEP), e3 = onFloor(637, 732.4, STEP), edgeAt = (z: number): Point => ({ x: e1.x + 0.05, y: STEP, z }), turn = 1.2 * SIZE;
  const s1 = onFloor(415, 875), s2 = onFloor(580, 808), edge = [edgeAt(turn), e1, e2, e3], deep = (p: Point): Point => ({ ...p, x: p.x - 7 * SIZE });
  const step3 = (a: Point, b: Point) => [...sheet([a, b], 0, STEP), [a, b, deep(b), deep(a)]];
  add(stone, 1, step3(edgeAt(FRONT), edgeAt(turn)), step3(edgeAt(2 * turn - FRONT), edgeAt(turn)));
  add(stone, 1, [...sheet([...edge, deep(e3)], 0, STEP), ...edge.slice(1).map((b, i) => [edge[i], b, deep(b), deep(edge[i])]), [e1, e2, s2, s1], [e1, up(e1, 0), s1], [e2, up(e2, 0), s2]]);

  // Hall wall, then the columns, beams and lanterns that stand in front of it, then the eave that reaches out to the gate.
  const h1 = onFloor(60, 782, STEP), h2 = onFloor(436, 729.5, STEP);
  const hallAt = (z: number) => extend(h2, h1, z * SIZE), roof = 5.6 * SIZE;
  add(stone, 1, [...sheet([hallAt(4.4), hallAt(-2.6)], STEP, roof), ...sheet([hallAt(-2.6), h2], STEP, roof)], [...sheet([hallAt(-9.6), hallAt(-2.6)], STEP, roof), ...sheet([hallAt(-2.6), h2], STEP, roof)]);
  const c1 = onFloor(197, 790, STEP), c2 = onFloor(442, 757, STEP), c3 = onFloor(553, 738, STEP);
  add(front, -4, sheet([extend(c2, c1, FRONT), c1, c2, c3, at(800, Z - c3.z, STEP)], STEP * 0.6, 14 * SIZE));
  // The porch ceiling. The painter's eye never sees it, but from the left it closes the gap above the beams.
  add(new THREE.MeshBasicMaterial({ color: 0x0b0e12, side: THREE.DoubleSide, fog: false }), 1, [[extend(h2, h1, FRONT), extend(c2, c1, FRONT), c1, h1], [h1, c1, c2, h2], [h2, c2, c3, c3]].map((f) => f.map((p) => up(p, roof))));
  // Bamboo: a sheet facing the fight that bends along the wall, so its stems never sink into the plaster.
  const b1 = at(1380, 13 * SIZE, 0), b2 = at(1840, 13 * SIZE, 0), near = extend(wallFar, wallNear, 2 * SIZE);
  add(leaves, -4, sheet([b1, b2, { ...near, x: near.x - LEAF }], 0, 14 * SIZE));

  // Lantern glow.
  const lamp = (px: number, py: number, a: Point, b: Point) => {
    const s = (px - o.e.cx) / F, k = (b.x - a.x) / (b.z - a.z), d = (a.x - o.e.x + k * (Z - a.z)) / (s + k), g = at(px, d, EYE + ((HZ - py) / F) * d);
    set.glow({ x: g.x + 0.15, y: g.y, z: g.z + 0.1 }, 3.6 * SIZE, 0xffa040);
  };
  lamp(247, 448, c1, c2); lamp(480, 498, c2, c3);
}
