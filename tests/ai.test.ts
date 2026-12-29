import { expect, test } from 'vitest';
import { createAi, type Difficulty } from '../src/sim/ai';
import { NEUTRAL, createMatch, stepMatch } from '../src/sim/match';
import type { Fighter, GameEvent, Input } from '../src/sim/types';

function play(a: Difficulty | null, b: Difficulty, seed: number) {
  const m = createMatch();
  const ai0 = a && createAi(0, a, seed), ai1 = createAi(1, b, seed + 1000);
  const events: GameEvent[] = [];
  let frames = 0;
  while (m.phase !== 'matchEnd' && frames < 60 * 60 * 10) {
    stepMatch(m, [ai0 ? ai0.think(m) : { ...NEUTRAL }, ai1.think(m)]);
    events.push(...m.events); frames++;
  }
  return { m, events, frames };
}

test('even the easy enemy beats a player who does nothing', () => {
  expect(play(null, 'easy', 1).m.wins[1]).toBe(2);
});
test('the same seed plays the same match', () => {
  const a = play('normal', 'normal', 7), b = play('normal', 'normal', 7);
  expect(a.frames).toBe(b.frames);
  expect(a.events).toEqual(b.events);
});
test('hard beats easy in most matches', () => {
  let wins = 0;
  for (let s = 0; s < 20; s++) if (play('hard', 'easy', s).m.wins[0] === 2) wins++;
  expect(wins).toBeGreaterThanOrEqual(16);
});
test('the enemy uses every kind of attack and defence', () => {
  const seen = new Set<string>();
  for (let s = 0; s < 20; s++) for (const e of play('normal', 'hard', s).events) if (e.who === 1) { seen.add(e.type); if (e.move) seen.add(e.move); }
  for (const k of ['light1', 'light2', 'light3', 'heavy', 'kick', 'dive', 'grab', 'special', 'meteor', 'airkick', 'throw', 'smash', 'recall', 'blink', 'block', 'parry', 'dodge'])
    expect([...seen]).toContain(k);
});

/** A player who only walks forward and clicks as fast as possible. */
function masher(enemy: Difficulty, seed: number) {
  const m = createMatch(), ai = createAi(1, enemy, seed);
  let blocks = 0;
  for (let f = 0; m.phase !== 'matchEnd' && f < 36000; f++) {
    stepMatch(m, [{ ...NEUTRAL, right: m.fighters[1].x > m.fighters[0].x, left: m.fighters[1].x < m.fighters[0].x, light: f % 8 === 0 }, ai.think(m)]);
    for (const e of m.events) if (e.who === 1 && (e.type === 'block' || e.type === 'parry')) blocks++;
  }
  return { won: m.wins[0] === 2, blocks };
}
const mashWins = (d: Difficulty) => Array.from({ length: 30 }, (_, s) => masher(d, s)).filter((r) => r.won).length;

test('click mashing does not beat the normal enemy most of the time', () => {
  expect(mashWins('normal')).toBeLessThanOrEqual(12);
});
test('click mashing almost never beats the hard enemy', () => {
  expect(mashWins('hard')).toBeLessThanOrEqual(4);
});
test('a beginner who mashes can still beat the easy enemy sometimes', () => {
  expect(mashWins('easy')).toBeGreaterThanOrEqual(8);
});

/** Wins out of 30 for a player who walks in and repeats one plan. */
function spamWins(enemy: Difficulty, plan: (frame: number, gap: number, me: Fighter) => Partial<Input>) {
  let wins = 0;
  for (let s = 0; s < 30; s++) {
    const m = createMatch(), ai = createAi(1, enemy, s);
    for (let f = 0; m.phase !== 'matchEnd' && f < 36000; f++) {
      const [a, b] = m.fighters;
      stepMatch(m, [{ ...NEUTRAL, right: b.x > a.x, left: b.x < a.x, ...plan(f, Math.abs(a.x - b.x), a) }, ai.think(m)]);
    }
    if (m.wins[0] === 2) wins++;
  }
  return wins;
}
const slamOnly = (f: number, gap: number) => ({ grab: f % 10 === 0 && gap < 1.3 });
const diveOnly = (_: number, gap: number, me: Fighter) => ({ up: gap < 3, light: me.state === 'air' && me.frame === 14 });

test.each([['normal', 14], ['hard', 6]] as const)('repeating only the slam does not beat the %s enemy', (d, most) => {
  expect(spamWins(d, slamOnly)).toBeLessThanOrEqual(most);
});
test.each([['normal', 14], ['hard', 6]] as const)('repeating only the dive does not beat the %s enemy', (d, most) => {
  expect(spamWins(d, diveOnly)).toBeLessThanOrEqual(most);
});
const meteorOnly = (_: number, gap: number, me: Fighter) => ({ up: gap < 2.4 && me.state !== 'air', down: me.state === 'air' && me.frame > 4 });
const throwOnly = (f: number) => ({ throw: f % 25 === 0, left: true, right: false });
const dodgeAndClick = (f: number, gap: number, me: Fighter) => ({ dodge: f % 30 === 0 && gap < 2.2, light: me.perfectLeft > 0 });

test.each([['normal', 14], ['hard', 6]] as const)('no new move beats the %s enemy when repeated alone', (d, most) => {
  expect(spamWins(d, meteorOnly)).toBeLessThanOrEqual(most);
  expect(spamWins(d, throwOnly)).toBeLessThanOrEqual(most);
  expect(spamWins(d, dodgeAndClick)).toBeLessThanOrEqual(most);
}, 30000);
const flyingKickOnly = (_: number, gap: number, me: Fighter) => ({ up: gap < 3, kick: me.state === 'air' && me.frame === 12 });
const smashOnly = (f: number, gap: number, me: Fighter) => ({ up: me.armed && gap < 4, throw: me.state === 'air' ? me.frame === 12 : !me.armed && f % 20 === 0 });
const kickThenSmash = (_: number, gap: number, me: Fighter) => ({ up: gap < 3, kick: me.state === 'air' && me.frame === 12, throw: (me.move === 'airkick' && me.connected) || !me.armed });
test.each([
  ['flying kick', flyingKickOnly, 'normal', 14], ['flying kick', flyingKickOnly, 'hard', 6],
  ['smash throw', smashOnly, 'normal', 14], ['smash throw', smashOnly, 'hard', 6],
  ['kick into smash', kickThenSmash, 'normal', 14], ['kick into smash', kickThenSmash, 'hard', 6],
] as const)('repeating only the %s does not beat the enemy', (_, plan, d, most) => {
  expect(spamWins(d, plan)).toBeLessThanOrEqual(most);
}, 30000);
