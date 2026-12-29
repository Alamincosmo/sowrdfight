import { describe, expect, test } from 'vitest';
import { MOVES, RULES } from '../src/sim/moves';
import { fight, run, tap, types } from './helpers';

describe('movement', () => {
  test('right walks toward the enemy, left walks away', () => {
    const m = fight(6);
    run(m, 20, { right: true });
    expect(m.fighters[0].x).toBeGreaterThan(-2.2);
    const x = m.fighters[0].x;
    run(m, 20, { left: true });
    expect(m.fighters[0].x).toBeLessThan(x);
  });
  test('up jumps above head height and lands again', () => {
    const m = fight(6);
    let top = 0;
    for (let i = 0; i < 60; i++) { run(m, 1, { up: i === 0 }); top = Math.max(top, m.fighters[0].y); }
    expect(top).toBeGreaterThan(1.5);
    expect(m.fighters[0].y).toBe(0);
    expect(m.fighters[0].state).toBe('idle');
  });
  test('fighters cannot walk through each other', () => {
    const m = fight(2);
    run(m, 120, { right: true });
    expect(m.fighters[1].x - m.fighters[0].x).toBeGreaterThanOrEqual(RULES.bodyWidth - 0.01);
  });
  test('fighters stay inside the stage', () => {
    const m = fight(2);
    run(m, 400, { left: true }, { right: true });
    expect(m.fighters[0].x).toBeGreaterThanOrEqual(-RULES.stageHalf);
    expect(m.fighters[1].x).toBeLessThanOrEqual(RULES.stageHalf);
  });
  test('a forward dodge passes through and both turn to face each other', () => {
    const m = fight(1.2);
    tap(m, { dodge: true }, 50, { right: true });
    run(m, 5);
    expect(m.fighters[0].x).toBeGreaterThan(m.fighters[1].x);
    expect(m.fighters[0].facing).toBe(-1);
    expect(m.fighters[1].facing).toBe(1);
  });
});

describe('attacks', () => {
  test('a click lands one light hit once', () => {
    const m = fight();
    const hits = tap(m, { light: true }, 50).filter((e) => e.type === 'hit');
    expect(hits).toHaveLength(1);
    expect(m.fighters[1].hp).toBe(RULES.hp - MOVES.light1.damage);
  });
  test('a light attack misses from far away', () => {
    const m = fight(4);
    tap(m, { light: true }, 50);
    expect(m.fighters[1].hp).toBe(RULES.hp);
  });
  test('three quick clicks land as one unbroken 3-hit combo', () => {
    const m = fight();
    const e = [...tap(m, { light: true }, 14), ...tap(m, { light: true }, 24), ...tap(m, { light: true }, 60)];
    const hits = e.filter((x) => x.type === 'hit');
    expect(hits.map((h) => h.move)).toEqual(['light1', 'light2', 'light3']);
    expect(hits.map((h) => h.combo)).toEqual([1, 2, 3]);
  });
  test('holding the click turns it into a heavy that knocks down', () => {
    const m = fight();
    const e = [...run(m, 1, { light: true, attackHeld: true }), ...run(m, 45, { attackHeld: true })];
    expect(e.filter((x) => x.type === 'hit').map((h) => h.move)).toEqual(['heavy']);
    expect(m.fighters[1].state).toBe('down');
  });
  test('a kick shoves the enemy much further than a light', () => {
    const kick = fight(1.2); tap(kick, { kick: true }, 45);
    const light = fight(1.2); tap(light, { light: true }, 45);
    expect(kick.fighters[1].x).toBeGreaterThan(light.fighters[1].x + 1);
  });
  test('clicking in the air does a dive strike that hits', () => {
    const m = fight(2.4);
    const e = [...run(m, 14, { up: true, right: true }), ...tap(m, { light: true }, 40)];
    expect(e.filter((x) => x.type === 'hit').map((h) => h.move)).toEqual(['dive']);
  });
  test('crouching goes under the first light but not the heavy', () => {
    const a = fight(); tap(a, { light: true }, 40, {}, { down: true });
    expect(a.fighters[1].hp).toBe(RULES.hp);
    const b = fight(); tap(b, { heavy: true }, 50, {}, { down: true });
    expect(b.fighters[1].hp).toBeLessThan(RULES.hp);
  });
  test('an attack without enough stamina does not start', () => {
    const m = fight(); m.fighters[0].stamina = 3;
    const e = tap(m, { heavy: true }, 3);
    expect(types(e)).toContain('tired');
    expect(m.fighters[0].state).not.toBe('attack');
  });
  test('two fighters who strike on the same frame both get hit', () => {
    const m = fight();
    run(m, 1, { light: true }, { light: true }); run(m, 30);
    expect(m.fighters[0].hp).toBeLessThan(RULES.hp);
    expect(m.fighters[0].hp).toBe(m.fighters[1].hp);
  });
});

describe('defence', () => {
  test('a held block stops the damage and costs stamina', () => {
    const m = fight();
    run(m, 30, {}, { block: true });
    const e = tap(m, { light: true }, 16, {}, { block: true });
    expect(types(e)).toContain('block');
    expect(m.fighters[1].hp).toBe(RULES.hp);
    expect(m.fighters[1].stamina).toBeLessThan(RULES.stamina);
  });
  test('a block pressed just before the hit is a parry that staggers the attacker', () => {
    const m = fight();
    tap(m, { light: true }, 6);
    const e = run(m, 10, {}, { block: true });
    expect(types(e)).toContain('parry');
    expect(m.fighters[0].state).toBe('stagger');
  });
  test('mashing block does not parry', () => {
    const m = fight();
    run(m, 3, {}, { block: true }); run(m, 3);
    tap(m, { light: true }, 6);
    const e = run(m, 10, {}, { block: true });
    expect(types(e)).not.toContain('parry');
    expect(types(e)).toContain('block');
  });
  test('blocking with no stamina left breaks the guard', () => {
    const m = fight();
    run(m, 30, {}, { block: true });
    m.fighters[1].stamina = 5;
    const e = tap(m, { heavy: true }, 40, {}, { block: true });
    expect(types(e)).toContain('guardbreak');
    expect(m.fighters[1].state).toBe('stagger');
  });
  test('the start of a dodge cannot be hit', () => {
    const m = fight(1.2);
    tap(m, { light: true }, 5);
    run(m, 1, {}, { dodge: true });
    run(m, 20);
    expect(m.fighters[1].hp).toBe(RULES.hp);
  });
});

describe('sumo slam and special', () => {
  test('the slam beats a block, deals damage and knocks down', () => {
    const m = fight(1.1);
    run(m, 30, {}, { block: true });
    const e = tap(m, { grab: true }, 60, {}, { block: true });
    expect(types(e)).toContain('slam');
    expect(m.fighters[1].hp).toBe(RULES.hp - MOVES.grab.damage);
    expect(['down', 'getup']).toContain(m.fighters[1].state);
  });
  test('pressing slam right after being grabbed escapes it', () => {
    const m = fight(1.1);
    const e = [...tap(m, { grab: true }, 12), ...run(m, 1, {}, { grab: true }), ...run(m, 40)];
    expect(types(e)).toContain('grab');
    expect(types(e)).toContain('tech');
    expect(m.fighters[1].hp).toBe(RULES.hp);
    expect(m.fighters[1].x - m.fighters[0].x).toBeGreaterThan(1.5);
  });
  test('pressing it too late does not escape', () => {
    const m = fight(1.1);
    tap(m, { grab: true }, 32);
    run(m, 1, {}, { grab: true }); run(m, 40);
    expect(m.fighters[1].hp).toBe(RULES.hp - MOVES.grab.damage);
  });
  test('the slam misses an enemy in the air', () => {
    const m = fight(1.1);
    run(m, 8, {}, { up: true });
    tap(m, { grab: true }, 14);
    expect(m.fighters[1].hp).toBe(RULES.hp);
  });
  test('the special needs a full meter and spends it', () => {
    const m = fight(2.5);
    tap(m, { special: true }, 5);
    expect(m.fighters[0].state).not.toBe('attack');
    m.fighters[0].meter = RULES.meter;
    const e = tap(m, { special: true }, 40);
    expect(e.filter((x) => x.type === 'hit').map((h) => h.move)).toEqual(['special']);
    expect(m.fighters[0].meter).toBeLessThan(RULES.meter);
  });
  test('landing hits fills the meter', () => {
    const m = fight(); tap(m, { light: true }, 30);
    expect(m.fighters[0].meter).toBeGreaterThan(0);
  });
});
