import { OVER, Optics, type Plan, type Point, type Set3 } from './painted';

/** SIZE leaves a man's length of free floor between the ends of the stage and the heap. */
const SIZE = 1.05, EYE = 2.8 * SIZE, Z = 12 * SIZE, F = 1200, HZ = 690, BACK = -38, FRONT = 7;
const o = new Optics({ w: 2000, h: 1125, f: F, cx: 1050, horizon: HZ, eye: EYE, x: 0.35 * SIZE, z: Z, back: BACK });
/** The heap of old armour and the broken furnace, along the lines where they touch the ground. */
const HEAP = [[-40, 928], [120, 926], [300, 912], [460, 893], [640, 868]].map(([x, y]) => o.onFloor(x, y));
const OVEN = [[1560, 868], [1600, 884], [1680, 899], [1790, 908], [1900, 908], [2010, 900]].map(([x, y]) => o.onFloor(x, y));
/** Where the rock walls end and the scaffolds stand across the cave. */
const MID = o.onFloor(560, 800);

/** The dead iron mine: two rock walls, scaffolds, a shaft of light far behind, old armour and a cold furnace. */
export const mine: Plan = {
  id: 'mine', optics: o, pictures: { scene: true, back: true, rock: false, heap: false, oven: false },
  clear: { left: HEAP[2].x, right: 13, back: OVEN[3].z },
  gain: 1.25, flicker: 0.05, wet: 0, shadow: 0.95, shade: 0x050302, lamp: { at: [10, 1.6, -2.4], color: 0xff7a34, power: 16, reach: 12 },
  mist: [{ z: -24, x: [-13, 13], high: 5, thick: 0.4, speed: 0.008 }, { z: -9, x: [-12, 12], high: 1.6, thick: 0.18, speed: -0.014 }], mistColor: 0xa39a8c,
  build,
};
function build(set: Set3) {
  const rock = set.paint('rock', [0, 0, 2000, 900], { side: 0 });
  set.add(set.paint('scene', [0, 740, 2000, 385], { floor: 0.5, sink: ['z', BACK, BACK + 22] }), OVER, set.across(-24, 24, { y: 0, z: FRONT }, { y: 0, z: BACK }));
  set.add(set.paint('back', [0, 0, 2000, 850]), 2, set.across(-75, 75, { y: -2, z: BACK }, { y: 70, z: BACK }));
  // A rock wall on each side, then the scaffolds across the cave. Nearer than the painting shows, the rock runs on turned round.
  for (const [near, far, edge, last] of [[-13.4, 560, 0, 960], [13.6, 1480, 2000, 1180]]) {
    const a: Point = { x: near, y: 0, z: 0 }, b = o.at(far, Z - MID.z, 0), at = (z: number): Point => ({ x: a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z), y: 0, z });
    let turn = 0; while (Math.abs(o.toPainting(at(turn).x, 0, turn).x - o.e.cx) > Math.abs(edge - o.e.cx) - 2) turn -= 0.1;
    const strip = (p: number, q: number) => set.sheet([at(p), at(q)], 0, 26);
    set.add(rock, -9, [...set.sheet([o.at(last, Z - MID.z, 0), b], 0, 26), ...strip(b.z, turn), ...strip(turn, FRONT)], [...set.sheet([o.at(last, Z - MID.z, 0), b], 0, 26), ...strip(b.z, turn), ...strip(turn, 2 * turn - FRONT)]);
  }
  set.add(set.paint('heap', [0, 290, 660, 680], { side: -1 }), -4, set.sheet(HEAP, 0, set.row(292))); set.rest(HEAP, 1.5, 0.8);
  set.add(set.paint('oven', [1560, 190, 440, 740], { side: 1 }), -4, set.sheet(OVEN, 0, set.row(192))); set.rest(OVEN, 1.5, 0.85);
  // A last glow in the furnace's mouth.
  set.glow({ x: OVEN[3].x - 0.2, y: 1.1, z: OVEN[3].z + 0.25 }, 3.4, 0xff5a1e);
}
