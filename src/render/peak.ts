import { OVER, Optics, behind, up, type Plan, type Point, type Set3 } from './painted';

const EYE = 2.8, Z = 12, F = 1200, HZ = 650, BACK = -70, FRONT = 7;
const o = new Optics({ w: 2000, h: 1125, f: F, cx: 1000, horizon: HZ, eye: EYE, x: 0, z: Z, back: BACK });
const RAIL = o.onFloor(1000, 829).z, POST = [o.onFloor(1470, 873), o.onFloor(1725, 850)];

/** The terrace on the storm peak: a broken stone rail, a ruined watchtower behind it, and a sea of clouds under the moon. */
export const peak: Plan = {
  id: 'peak', optics: o, pictures: { scene: true, back: true, rail: false, tower: false, wood: false },
  clear: { left: -Infinity, right: Infinity, back: POST[0].z },
  gain: 1.15, flicker: 0, wet: 0.26, shadow: 0.95, shade: 0x020507,
  mist: [
    { z: -8, x: [-20, 20], y: -1.6, high: 3.6, thick: 0.5, speed: 0.014 }, { z: -20, x: [-34, 34], y: -6, high: 9, thick: 0.55, speed: -0.01 }, { z: -42, x: [-62, 62], y: -12, high: 17, thick: 0.5, speed: 0.006 }, { z: -4, x: [-14, 14], high: 1.1, thick: 0.16, speed: -0.03 },
  ], mistColor: 0x9db4c8, splash: [-10, 10, -6, 4.5, 60],
  build,
};
function build(set: Set3) {
  set.add(set.paint('scene', [0, 815, 2000, 310], { floor: 0.5, over: true }), OVER, set.across(-26, 26, { y: 0, z: FRONT }, { y: 0, z: RAIL }));
  set.add(set.paint('back', [0, 0, 2000, 1125]), 2, set.across(-130, 130, { y: -60, z: BACK }, { y: 110, z: BACK }));
  // The tower is moved in from where it was painted, so a close camera still sees it.
  const tower = set.sheet([o.at(82, Z + 14, 0), o.at(458, Z + 14, 0)], -1.4, set.row(82));
  set.add(set.paint('tower', [80, 80, 380, 770], { side: 1, sink: ['y', -1.1, 1.2] }), behind(-14), set.moved(tower, 4.6), tower);
  set.add(set.paint('rail', [0, 690, 2000, 150], { side: 0 }), -4, set.sheet([{ x: -26, y: 0, z: RAIL }, { x: 26, y: 0, z: RAIL }], 0, set.row(692)));

  // The broken post stands where it was painted. The gallows stood in the way of the fight, so it is moved back, with its feet on the ground.
  const wood = set.paint('wood', [1460, 70, 540, 900], { side: 1 });
  set.add(wood, -4, set.sheet([POST[0], o.onFloor(1640, 858)], 0, set.row(72))); set.rest(POST, 0.9, 0.7);
  const d = o.e.z - o.onFloor(1000, 955).z, shift = { x: 13.75 - o.at(2000, d, 0).x, z: -4.6 - (Z - d) }, move = (p: Point): Point => ({ x: p.x + shift.x, y: p.y, z: p.z + shift.z });
  const part = (x0: number, x1: number, y0: number, y1: number) => { const a = o.at(x0, d, 0), b = o.at(x1, d, 0), lo = Math.max(0, o.heightAt(y1, a.z)), hi = o.heightAt(y0, a.z); return [up(a, lo), up(b, lo), up(b, hi), up(a, hi)]; };
  const frame = [part(1630, 1868, 72, 318), part(1868, 1999, 72, 955), part(1838, 1868, 700, 955)];
  set.add(wood, -4, frame.map((f) => f.map(move)), frame);
  // The basket hangs from its rope and turns a little in the wind.
  const pivot = move(up(o.at(1770, d, 0), o.heightAt(318, Z - d))), basket = part(1668, 1868, 318, 690), hung = set.add(wood, -3, [basket.map(move).map((p) => ({ x: p.x - pivot.x, y: p.y - pivot.y, z: 0 }))], [basket]);
  hung.position.set(pivot.x, pivot.y, pivot.z);
  set.moving.push((t) => { hung.rotation.z = 0.035 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 2.3); });
}
