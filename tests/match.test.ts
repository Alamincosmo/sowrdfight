import { expect, test } from 'vitest';
import { createMatch } from '../src/sim/match';
import { RULES } from '../src/sim/moves';
import { fight, run, tap, types } from './helpers';

const finishRound = (m: ReturnType<typeof fight>) => {
  m.fighters[0].x = -0.7; m.fighters[1].x = 0.7; m.fighters[1].hp = 1;
  return tap(m, { light: true }, 30);
};

test('nobody can act during the intro', () => {
  const m = createMatch();
  run(m, 30, { right: true, light: true });
  expect(m.fighters[0].x).toBe(-RULES.startX);
  expect(m.fighters[0].state).toBe('idle');
});
test('a knockout ends the round and scores it', () => {
  const m = fight();
  expect(types(finishRound(m))).toContain('ko');
  expect(m.phase).toBe('roundEnd');
  expect(m.wins).toEqual([1, 0]);
});
test('the next round starts with full health and keeps the meter', () => {
  const m = fight(); finishRound(m);
  const meter = m.fighters[0].meter;
  run(m, RULES.roundEndFrames);
  expect(m.round).toBe(2);
  expect(m.phase).toBe('intro');
  expect(m.fighters[1].hp).toBe(RULES.hp);
  expect(m.fighters[0].meter).toBe(meter);
});
test('two rounds win the match and it stays over', () => {
  const m = fight(); finishRound(m);
  run(m, RULES.roundEndFrames + RULES.introFrames + 2);
  finishRound(m);
  run(m, RULES.finishFrames + 40);
  expect(m.phase).toBe('matchEnd');
  expect(m.wins).toEqual([2, 0]);
  run(m, 600);
  expect(m.phase).toBe('matchEnd');
});
test('when time runs out the healthier fighter wins', () => {
  const m = fight(5); m.timer = 3; m.fighters[0].hp = 40;
  run(m, 5);
  expect(m.wins).toEqual([0, 1]);
});
test('equal health at time out is a draw that scores nobody', () => {
  const m = fight(5); m.timer = 3;
  run(m, 5);
  expect(m.roundWinner).toBe(-1);
  expect(m.wins).toEqual([0, 0]);
});
test('blocking alone can never cause a knockout', () => {
  const m = fight(); m.fighters[1].hp = 1;
  run(m, 30, {}, { block: true });
  tap(m, { heavy: true }, 40, {}, { block: true });
  expect(m.fighters[1].hp).toBe(1);
  expect(m.phase).toBe('fight');
});
