import { expect, test } from 'vitest';
import { Life, Spring, gait, gaitFor } from '../src/render/life';

const idle = { state: 'idle' as const, frame: 60, speed: 0, rise: 0, tight: false };
const run = (l: Life, seconds: number, now = idle, dt = 1 / 60) => { const out = []; for (let t = 0; t < seconds; t += dt) out.push({ ...l.update(now, dt) }); return out; };
const spread = (v: number[]) => Math.max(...v) - Math.min(...v);

test('a waiting fighter is never still, and never jumps', () => {
  const frames = run(new Life(1), 20);
  for (const k of ['ribs', 'hipX', 'hipZ', 'twist', 'blade', 'headYaw'] as const) {
    expect(spread(frames.map((f) => f[k])), k).toBeGreaterThan(0.004);
    // Every second something has moved on, and between two frames nothing moves more than an eye can follow.
    for (let i = 60; i < frames.length; i++) expect(Math.abs(frames[i][k] - frames[i - 1][k]), k).toBeLessThan(0.02);
  }
});
test('two fighters do not breathe or sway together', () => {
  const a = run(new Life(1), 30).map((f) => f.ribs), b = run(new Life(2), 30).map((f) => f.ribs);
  const mean = (v: number[]) => v.reduce((x, y) => x + y) / v.length, ma = mean(a), mb = mean(b);
  const link = a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - mb) ** 2, 0));
  expect(Math.abs(link)).toBeLessThan(0.6);
});
const breaths = (v: number[]) => { const m = (Math.max(...v) + Math.min(...v)) / 2; let n = 0; for (let i = 1; i < v.length; i++) if (v[i - 1] < m && v[i] >= m) n++; return n; };
test('hard fighting makes the breath quicker and deeper, and rest calms it again', () => {
  const l = new Life(3), calm = run(l, 20).map((f) => f.ribs);
  for (let i = 0; i < 8; i++) l.strain(0.2);
  const hard = run(l, 6).map((f) => f.ribs); run(l, 40); const rested = run(l, 20).map((f) => f.ribs);
  expect(breaths(hard) / 6).toBeGreaterThan((breaths(calm) / 20) * 1.6);
  expect(spread(hard)).toBeGreaterThan(spread(calm) * 1.25);
  expect(breaths(rested) / 20).toBeLessThan(breaths(hard) / 6);
});
test('the hips stay low enough for the feet to stay where they are', () => {
  for (const f of run(new Life(4), 30)) { expect(f.hipY).toBeLessThanOrEqual(0.001); expect(f.hipY).toBeGreaterThan(-0.06); expect(Math.hypot(f.hipX, f.hipZ)).toBeLessThan(0.06); }
});
test('nothing of this moves someone who lies on the floor, apart from the breath', () => {
  const l = new Life(5); run(l, 3); const f = run(l, 2, { ...idle, state: 'ko' } as never).at(-1)!;
  for (const k of ['hipX', 'hipY', 'hipZ', 'twist', 'lean', 'blade', 'headYaw'] as const) expect(Math.abs(f[k]), k).toBeLessThan(0.002);
});
test('a blow knocks the body back and it settles again', () => {
  const l = new Life(6); run(l, 2); l.flinch(1.6, 1);
  const after = run(l, 1.5).map((f) => f.lean), settled = run(l, 2).map((f) => f.lean);
  expect(Math.max(...after)).toBeGreaterThan(0.08); expect(Math.min(...after)).toBeLessThan(0);
  expect(spread(settled)).toBeLessThan(0.08);
});
test('springs stay calm when a frame takes a tenth of a second', () => {
  const s = new Spring(); let top = 0;
  for (let i = 0; i < 100; i++) top = Math.max(top, Math.abs(s.to(1, 6, 0.4, 0.1)));
  expect(top).toBeLessThan(2.1); expect(s.x).toBeCloseTo(1, 1);
});

test('a foot on the floor stays on its spot while the body passes over it', () => {
  for (const speed of [0.8, 1.9, 3.1, 4.1]) {
    const g = gaitFor(speed), n = 400; let last: ReturnType<typeof gait> | null = null;
    for (let i = 0; i <= n; i++) {
      const now = gait(i / n, g);
      if (last) for (const k of [0, 1] as const) if (now.feet[k].down && last.feet[k].down) expect(now.feet[k].x - last.feet[k].x + g.cycle / n, `speed ${speed}`).toBeCloseTo(0, 5);
      // The leg of a man is 0.815 m from hip to ankle; the heel comes up at the end of a step and makes up the rest.
      for (const f of now.feet) { expect(Math.hypot(f.x, now.hip - f.y), `speed ${speed} at ${i / n}`).toBeLessThan(0.812); expect(f.y).toBeGreaterThanOrEqual(0.0999); }
      last = now;
    }
  }
});
