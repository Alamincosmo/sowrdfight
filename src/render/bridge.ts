import { OVER, Optics, behind, type Plan, type Set3 } from './painted';

const EYE = 3.6, Z = 12.7, F = 1200, BACK = -60;
const o = new Optics({ w: 2000, h: 1125, f: F, cx: 1000, horizon: 530, eye: EYE, x: 0, z: Z, back: BACK });
/** The bridge from its front edge, where the stones are seen from the side, to the kerb at the back. */
const EDGE = o.onFloor(1000, 1000).z, KERB = o.onFloor(1000, 822).z, HIGH = 0.2, BEHIND = o.onFloor(1000, 800, HIGH).z;

/** The stone bridge in the mountains. Beyond its kerb there is only air, then a pavilion on the left, a pine on the right, and hills in the mist. */
export const bridge: Plan = {
  id: 'bridge', optics: o, pictures: { scene: true, back: true, left: false, right: false },
  clear: { left: -Infinity, right: Infinity, back: KERB },
  gain: 0.94, flicker: 0, wet: 0.2, shadow: 0.62, shade: 0x1b1f1c,
  mist: [
    { z: -4.6, x: [-15, 15], y: -2.6, high: 3.6, thick: 0.75, speed: 0.01 }, { z: -20, x: [-34, 34], y: -9, high: 11, thick: 0.7, speed: -0.007 }, { z: -34, x: [-52, 52], y: -14, high: 19, thick: 0.6, speed: 0.004 },
  ], mistColor: 0xf0f2ee, splash: [-10, 10, KERB, 3.3, 70],
  build,
};
function build(set: Set3) {
  const floor = set.paint('scene', [0, 780, 2000, 345], { floor: 0.4, over: true }), stone = set.paint('scene', [0, 780, 2000, 345]), back = set.paint('back', [0, 0, 2000, 1125]);
  set.add(floor, OVER, set.across(-24, 24, { y: 0, z: EDGE }, { y: 0, z: KERB }));
  // The side of the bridge under the front edge, and the kerb at the back.
  set.add(stone, 1, [...set.across(-24, 24, { y: -3, z: EDGE }, { y: 0, z: EDGE }), ...set.across(-24, 24, { y: 0, z: KERB }, { y: HIGH, z: KERB }), ...set.across(-24, 24, { y: HIGH, z: KERB }, { y: HIGH, z: BEHIND })]);
  set.add(back, 2, set.across(-110, 110, { y: -46, z: BACK }, { y: 80, z: BACK }));
  // Both banks stand well behind the bridge, their feet in the mist. They are moved in from where they were painted, so a close camera still sees them.
  const bank = (name: string, side: -1 | 1, box: [number, number, number, number], px0: number, px1: number, z: number, x: number) => {
    const faces = set.sheet([o.at(px0, Z - z, 0), o.at(px1, Z - z, 0)], o.heightAt(804, z), set.row(box[1] + 2));
    set.add(set.paint(name, box, { side, sink: ['y', o.heightAt(804, z), o.heightAt(774, z)] }), behind(z), set.moved(faces, x), faces);
  };
  bank('left', -1, [0, 200, 660, 605], -900, 660, -16, 2.5); bank('right', 1, [1400, 170, 600, 635], 1400, 2900, -15, -1.9);
}
