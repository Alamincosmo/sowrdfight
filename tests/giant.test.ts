import { expect, test } from 'vitest';
import { createAi, type Difficulty } from '../src/sim/ai';
import { createMatch, hurtBox, stepMatch } from '../src/sim/match';
import { BUILDS, RULES } from '../src/sim/moves';
import { press, run, tap, types } from './helpers';

function giantFight(distance = 2) {
  const m = createMatch('giant');
  run(m, RULES.introFrames + 1);
  m.fighters[0].x = -distance / 2; m.fighters[1].x = distance / 2;
  return m;
}
test('a light cut hurts the giant but does not stop his blow', () => {
  const m = giantFight();
  run(m, 1, {}, { heavy: true }); 
  const seen = tap(m, { light: true }, 24);
  expect(types(seen)).toContain('hit');
  expect(m.fighters[1].hp).toBeLessThan(100);
  expect(m.fighters[1].state).toBe('attack');
});
test('enough damage in a short time makes the giant stagger', () => {
  const m = giantFight(); m.fighters[1].poise = 3;
  expect(types(tap(m, { light: true }, 16))).toContain('topple');
  expect(m.fighters[1].state).toBe('stagger');
});
test('a parry leaves the giant open for longer than a person', () => {
  const m = giantFight(2.4);
  run(m, 1, {}, { light: true });
  run(m, 18);
  expect(types(run(m, 8, { block: true }))).toContain('parry');
  expect(m.fighters[1].stun).toBe(BUILDS.giant.parryStagger);
});
test('the giant cannot be lifted, and he can lift a person', () => {
  const a = giantFight(1.6);
  expect(types(tap(a, { grab: true }, 14))).toContain('tooheavy');
  expect(a.fighters[1].state).not.toBe('grabbed');
  const b = giantFight(1.8);
  const seen = run(b, 1, {}, { grab: true }).concat(run(b, 26));
  expect(types(seen)).toContain('grab');
  let top = 0;
  for (let i = 0; i < 30; i++) { run(b, 1); top = Math.max(top, b.fighters[0].y); }
  expect(top).toBeGreaterThan(2.5);
});
test('ducking goes under the first sweep', () => {
  const m = giantFight(2.6);
  run(m, 1, { down: true }, { light: true }); run(m, 30, { down: true });
  expect(m.fighters[0].hp).toBe(100);
});
test('he never leaves the ground and stays a giant in the next round', () => {
  const m = giantFight();
  run(m, 20, {}, { up: true, dodge: true, throw: true });
  expect(m.fighters[1].y).toBe(0); expect(m.fighters[1].state).toBe('idle'); expect(m.fighters[1].armed).toBe(true);
  m.fighters[1].hp = 0; run(m, RULES.roundEndFrames + 40);
  expect(m.round).toBe(2); expect(hurtBox(m.fighters[1]).y1).toBe(BUILDS.giant.height);
});

function wins(player: Difficulty, giant: Difficulty, n = 16) {
  let w = 0;
  for (let s = 0; s < n; s++) {
    const m = createMatch('giant'), a = createAi(0, player, s), b = createAi(1, giant, s + 500);
    for (let f = 0; m.phase !== 'matchEnd' && f < 30000; f++) stepMatch(m, [a.think(m), b.think(m)]);
    if (m.wins[0] === 2) w++;
  }
  return w / n;
}
function mashWins(giant: Difficulty, n = 16) {
  let w = 0;
  for (let s = 0; s < n; s++) {
    const m = createMatch('giant'), b = createAi(1, giant, s);
    for (let f = 0; m.phase !== 'matchEnd' && f < 30000; f++) stepMatch(m, [press({ right: m.fighters[1].x > m.fighters[0].x, left: m.fighters[1].x < m.fighters[0].x, light: f % 8 === 0 }), b.think(m)]);
    if (m.wins[0] === 2) w++;
  }
  return w / n;
}
test('he is the hardest enemy, but a good player can beat him', () => {
  const r = { hardVsEasy: wins('hard', 'easy'), hardVsNormal: wins('hard', 'normal'), hardVsHard: wins('hard', 'hard'), mashEasy: mashWins('easy'), mashNormal: mashWins('normal'), mashHard: mashWins('hard') };
  expect(r.hardVsEasy).toBeGreaterThan(0.6);
  expect(r.hardVsNormal).toBeGreaterThan(0.3);
  expect(r.mashNormal).toBeLessThan(0.4);
  expect(r.mashHard).toBeLessThan(0.2);
}, 30000);
