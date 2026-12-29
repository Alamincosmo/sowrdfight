import { expect, test } from 'vitest';
import { PLACES } from '../src/render/place';
import { FOV, room } from '../src/render/painted';
import { RULES } from '../src/sim/moves';

// Every distance the two fighters can have, on screens from a tablet to a long phone, for a man and for the giant.
const cases: { gap: number; aspect: number; near: number }[] = [];
for (const aspect of [4 / 3, 16 / 9, 2.2]) for (const near of [6, 8.2]) for (let gap = 0; gap <= RULES.stageHalf * 2; gap += 1.5) cases.push({ gap, aspect, near });

for (const { name, plan } of PLACES) {
  const o = plan.optics, e = o.e, view = (c: (typeof cases)[0]) => o.lens(o.spreadFor(room(c.gap, c.near > 7 ? 1 : 0), c.aspect, c.near), c.near, 1.75, 1.43);

  test(`${name}: a point on the floor lands on the pixel it was measured from`, () => {
    for (const [px, py, h] of [[290, 870, 0], [2000, 890, 0], [1000, 1100, 0], [630, 833, 0.7]]) {
      const p = o.onFloor(px, py, h), q = o.toPainting(p.x, p.y, p.z);
      expect(p.y).toBe(h); expect(q.x).toBeCloseTo(px, 6); expect(q.y).toBeCloseTo(py, 6);
    }
  });
  test(`${name}: from the painter's own eye the screen shows the whole painting and nothing more`, () => {
    const c = o.corners(o.lens(1, 6, 1.75, 1.43), e.x + ((e.w / 2 - e.cx) / e.f) * e.z, e.w / e.h).map((p) => o.toPainting(p.x, p.y, p.z));
    // The game camera tilts up a little where the painter shifted the picture, which bends the corners: by 2 percent in the courtyard, by 5 in the mine, where the horizon is lowest.
    const want = [[0, e.h], [e.w, e.h], [0, 0], [e.w, 0]];
    c.forEach((p, i) => { expect(Math.abs(p.x - want[i][0])).toBeLessThan(e.w * 0.05); expect(Math.abs(p.y - want[i][1])).toBeLessThan(e.h * 0.05); });
  });
  test(`${name}: the floor at the bottom of the screen is always inside the painting`, () => {
    for (const c of cases) for (const p of o.corners(view(c), 0, c.aspect)) if (p.y === 0) expect(o.toPainting(p.x, 0, p.z).y, JSON.stringify(c)).toBeLessThanOrEqual(e.h + 1);
  });
  test(`${name}: both fighters stay on the screen wherever they stand`, () => {
    for (const c of cases) {
      const v = view(c), half = v.dist * v.tan * c.aspect;
      for (const mid of [-(RULES.stageHalf - c.gap / 2), 0, RULES.stageHalf - c.gap / 2]) {
        const x = o.inside(mid, half);
        for (const f of [mid - c.gap / 2, mid + c.gap / 2]) expect(half - Math.abs(f - x), JSON.stringify({ ...c, mid })).toBeGreaterThan(0.4);
      }
    }
  });
  // Measured with reachOf() in tools/shots.js over every move: 1.56 m is the furthest a man's body or sword goes behind him, 1.96 m the giant's body.
  test(`${name}: nothing stands where a fighter can touch it`, () => {
    expect(-plan.clear.left - RULES.stageHalf).toBeGreaterThan(1.96); expect(plan.clear.right - RULES.stageHalf).toBeGreaterThan(1.96);
    // Towards the back a sword swung round reaches 1.41 m.
    expect(-plan.clear.back).toBeGreaterThan(1.5);
  });
}
test('a fighter fills the same part of the screen in every place', () => {
  for (const { plan } of PLACES) { const v = plan.optics.lens(0, 6, 1.75, 1.43); expect(v.dist).toBe(6); expect((Math.atan(v.tan) * 360) / Math.PI).toBeCloseTo(FOV, 6); }
});
