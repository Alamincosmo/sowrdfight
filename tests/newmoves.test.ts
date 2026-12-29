import { describe, expect, test } from 'vitest';
import { MOVES, RULES } from '../src/sim/moves';
import type { GameEvent, Match } from '../src/sim/types';
import { fight, run, tap, types } from './helpers';

const hits = (e: GameEvent[]) => e.filter((x) => x.type === 'hit').map((h) => h.move);

describe('meteor slam', () => {
  test('up then down flips and crashes onto the enemy', () => {
    const m = fight(1.6);
    const e = [...run(m, 1, { up: true, right: true }), ...run(m, 3, { right: true }), ...tap(m, { down: true }, 60)];
    expect(types(e)).toContain('quake');
    expect(hits(e)).toEqual(['meteor']);
    expect(m.fighters[1].state).toBe('down');
  });
  test('the shockwave also hits an enemy behind', () => {
    const m = fight(1.2);
    run(m, 1, { up: true }); run(m, 3);
    const p = m.fighters[0]; tap(m, { down: true }, 8);
    m.fighters[1].x = p.x - 1.2;
    expect(hits(run(m, 40))).toEqual(['meteor']);
  });
  test('crouching on the ground never starts it', () => {
    const m = fight();
    expect(types(run(m, 40, { down: true }))).not.toContain('swing');
    expect(m.fighters[0].state).toBe('crouch');
  });
  test('a held block stops it', () => {
    const m = fight(1.6);
    const e = [...run(m, 4, { up: true, right: true }, { block: true }), ...run(m, 1, { down: true }, { block: true }), ...run(m, 60, {}, { block: true })];
    expect(types(e)).toContain('block');
    expect(hits(e)).toEqual([]);
  });
});

describe('sword throw and recall', () => {
  test('the thrown sword hits from far away and leaves the thrower unarmed', () => {
    const m = fight(5);
    const e = tap(m, { throw: true }, 50);
    expect(hits(e)).toEqual(['throw']);
    expect(m.fighters[0].armed).toBe(false);
  });
  test('pressing throw again brings it back and it cuts on the way', () => {
    const m = fight(5);
    tap(m, { throw: true }, 60);
    m.fighters[1].x = m.fighters[0].x + 1.5; m.fighters[1].state = 'idle';
    const e = tap(m, { throw: true }, 70);
    expect(types(e)).toEqual(expect.arrayContaining(['recall', 'catch']));
    expect(hits(e)).toEqual(['throw']);
    expect(m.fighters[0].armed).toBe(true);
  });
  test('the sword cannot cut someone standing right next to it as it leaves the floor', () => {
    const m = fight(5);
    tap(m, { throw: true }, 70);
    m.fighters[1].x = m.blades[0]!.x - 0.4; m.fighters[1].state = 'idle';
    const hp = m.fighters[1].hp;
    tap(m, { throw: true }, 60);
    expect(m.fighters[1].hp).toBe(hp);
  });
  test('a click without the sword calls it back instead of slashing', () => {
    const m = fight(5);
    tap(m, { throw: true }, 50);
    const e = tap(m, { light: true }, 5);
    expect(types(e)).toContain('recall');
    expect(types(e)).not.toContain('swing');
  });
  test('crouching ducks the thrown sword', () => {
    const m = fight(5);
    tap(m, { throw: true }, 60, {}, { down: true });
    expect(m.fighters[1].hp).toBe(RULES.hp);
  });
  test('a forgotten sword comes back by itself', () => {
    const m = fight(5);
    tap(m, { throw: true }, 420);
    expect(m.fighters[0].armed).toBe(true);
  });
});

describe('shadow strike', () => {
  const dodgeInto = (m: Match) => {
    tap(m, { light: true }, 5);
    return [...run(m, 1, {}, { dodge: true }), ...run(m, 8)];
  };
  test('dodging through an attack is a perfect dodge', () => {
    expect(types(dodgeInto(fight(1.5)))).toContain('perfect');
  });
  test('dodging when nothing is coming is not', () => {
    const m = fight(1.5);
    expect(types(tap(m, { dodge: true }, 30))).not.toContain('perfect');
  });
  test('a click after a perfect dodge appears behind the enemy and cuts', () => {
    const m = fight(1.5); dodgeInto(m);
    const facing = m.fighters[0].facing;
    const e = [...run(m, 1, {}, { light: true }), ...run(m, 9)];
    expect(types(e)).toContain('blink');
    expect(Math.sign(m.fighters[1].x - m.fighters[0].x)).toBe(-facing);
    expect(hits([...e, ...run(m, 20)])).toEqual(['blink']);
  });
  test('without a perfect dodge the click is a normal slash', () => {
    const m = fight(1.5);
    tap(m, { dodge: true }, 30);
    expect(types(tap(m, { light: true }, 20))).not.toContain('blink');
  });
});

describe('finishers', () => {
  const lastRound = (d = 1.4) => { const m = fight(d); m.wins = [1, 0]; m.fighters[1].hp = 1; return m; };
  test('a final slash holds the enemy up until the sword is sheathed', () => {
    const m = lastRound();
    const e = tap(m, { light: true }, 90);
    expect(m.finish?.style).toBe('sheathe');
    expect(m.fighters[1].state).toBe('doomed');
    expect(types(e)).not.toContain('ko');
    const later = run(m, 120);
    expect(types(later).indexOf('click')).toBeGreaterThanOrEqual(0);
    expect(types(later).indexOf('ko')).toBeGreaterThan(types(later).indexOf('click') - 1);
    expect(m.fighters[1].state).toBe('ko');
  });
  test('a final special passes through and the cut shows a second later', () => {
    const m = lastRound(2.4); m.fighters[0].meter = RULES.meter;
    tap(m, { special: true }, 75);
    expect(m.finish?.style).toBe('delayed');
    expect(m.fighters[0].x).toBeGreaterThan(m.fighters[1].x);
    expect(types(run(m, 140))).toEqual(expect.arrayContaining(['click', 'latecut', 'ko']));
  });
  test('a final slam ends with the winner turning away', () => {
    const m = lastRound(1.1); m.fighters[1].hp = 5;
    tap(m, { grab: true }, 120);
    expect(m.finish?.style).toBe('backturn');
  });
  test('a round that does not end the match has no finisher', () => {
    const m = fight(); m.fighters[1].hp = 1;
    tap(m, { light: true }, 60);
    expect(m.finish).toBeNull();
    expect(m.fighters[1].state).toBe('ko');
  });
  test('every finisher reaches the end of the match', () => {
    const m = lastRound();
    tap(m, { light: true }, RULES.finishFrames + 40);
    expect(m.phase).toBe('matchEnd');
    expect(m.wins).toEqual([2, 0]);
  });
  test('a click skips the rest of the finisher', () => {
    const m = lastRound();
    tap(m, { light: true }, 100);
    tap(m, { light: true }, 2);
    expect(m.phase).toBe('matchEnd');
  });
});

test('the numbers agree: a heavy hurts more than any single light', () => {
  expect(MOVES.heavy.damage).toBeGreaterThan(MOVES.light3.damage);
});
