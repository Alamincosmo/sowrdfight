import { Optics, type Plan, type Point, type Set3 } from './painted';

const EYE = 2.75, Z = 12, F = 1200, HZ = 650, BACK = -58, FRONT = 7, NEAR = 14;
const o = new Optics({ w: 2000, h: 1125, f: F, cx: 1010, horizon: HZ, eye: EYE, x: 0.7, z: Z, back: BACK });
/** The two rows of houses stand along straight lines. */
const LEFT = o.onFloor(0, 871).x, RIGHT = o.onFloor(1800, 850).x;
const lamp = o.onFloor(1893, 901);

/** The snowed-in street: two rows of houses, the empty road between them, and the hills behind. */
export const snow: Plan = {
  id: 'snow', optics: o, pictures: { scene: true, back: true, houses: false, lantern: false },
  clear: { left: LEFT, right: lamp.x - 0.8, back: -Infinity },
  gain: 1.06, flicker: 0.16, wet: 0, shadow: 0.7, shade: 0x101a30, lamp: { at: [LEFT + 1.2, 3.2, -4], color: 0xffb765, power: 26, reach: 15 },
  mist: [{ z: -26, x: [-13, 13], high: 4.6, thick: 0.5, speed: 0.01 }, { z: -9, x: [-12, 12], high: 1.5, thick: 0.26, speed: -0.02 }], mistColor: 0xa9c0dc,
  build,
};
function build(set: Set3) {
  const ground = set.paint('scene', [0, 680, 2000, 445], { floor: 0.3 }), back = set.paint('back', [0, 0, 2000, 720]), houses = set.paint('houses', [0, 0, 2000, 1125], { side: 0 });
  set.add(ground, 3, set.across(-24, 24, { y: 0, z: FRONT }, { y: 0, z: BACK }));
  set.add(back, 2, set.across(-125, 125, { y: 0, z: BACK }, { y: 90, z: BACK }));
  // Nearer than the painting shows, a house wears its own boards again, turned round.
  for (const [x, edge] of [[LEFT, 0], [RIGHT, 2000]]) {
    const line = (z: number): Point => ({ x, y: 0, z }), end = Z - ((x - o.e.x) * F) / (edge - o.e.cx), turn = end - 0.05;
    const strip = (a: number, b: number) => set.sheet([line(a), line(b)], 0, 24);
    set.add(houses, -9, [...strip(BACK, turn), ...strip(turn, NEAR)], [...strip(BACK, turn), ...strip(turn, 2 * turn - NEAR)]);
  }
  const l = Z - lamp.z; set.add(set.paint('lantern', [1800, 580, 190, 330], { side: 0 }), -4, set.sheet([o.at(1802, l, 0), o.at(1988, l, 0)], 0, set.row(582))); set.rest([o.at(1825, l, 0), o.at(1965, l, 0)], 1.2, 0.6);
  const wall = o.at(286, ((LEFT - o.e.x) * F) / (286 - o.e.cx), 0); set.glow({ x: LEFT + 0.2, y: o.heightAt(620, wall.z), z: wall.z }, 3.4, 0xffb050);
}
