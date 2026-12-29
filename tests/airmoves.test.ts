import { describe, expect, test } from 'vitest';
import { GUIDES, MOVE_NAMES } from '../src/guide';
import { createMatch, stepMatch } from '../src/sim/match';
import { MOVES, RULES } from '../src/sim/moves';
import type { Build, GameEvent, Match } from '../src/sim/types';
import { fight, press, run, tap, types } from './helpers';

const hits = (e: GameEvent[]) => e.filter((x) => x.type === 'hit').map((h) => h.move);
/** Jumps, forward if asked, and waits until he is up in the air. */
const jump = (m: Match, wait = 10, ahead = true) => run(m, wait, { up: true, right: ahead });
function against(foe: Build, gap: number) {
  const m = createMatch(foe); run(m, RULES.introFrames + 1);
  m.fighters[0].x = -gap / 2; m.fighters[1].x = gap / 2; return m;
}

describe('flying kick', () => {
  test('kick in the air flies at the enemy, stuns him and shoves him away', () => {
    const m = fight(2.2), e = [...jump(m), ...tap(m, { kick: true }, 25)];
    expect(hits(e)).toEqual(['airkick']);
    expect(m.fighters[1].x - 1.1).toBeGreaterThan(0.4);
  });
  test('on the floor the same key is still the short kick', () => {
    expect(hits(tap(fight(1.1), { kick: true }, 20))).toEqual(['kick']);
  });
  test('it carries him further than a plain jump', () => {
    const far = (kick: boolean) => { const m = fight(12); jump(m); tap(m, { kick }, 60); return m.fighters[0].x + 6; };
    expect(far(true)).toBeGreaterThan(far(false) + 0.4);
  });
  test('when it lands he springs back up off the enemy', () => {
    const m = fight(2.2); jump(m); run(m, 1, { kick: true });
    for (let i = 0; i < 40 && m.fighters[1].hp === RULES.hp; i++) run(m, 1);
    const from = m.fighters[0].y; run(m, MOVES.airkick.hitstop + 5);
    expect(m.fighters[0].y).toBeGreaterThan(from);
  });
  test('a held block stops it', () => {
    const m = fight(2.2); run(m, 10, { up: true, right: true }, { block: true });
    const e = [...run(m, 1, { kick: true }, { block: true }), ...run(m, 50, {}, { block: true })];
    expect(types(e)).toContain('block'); expect(hits(e)).toEqual([]);
  });
  test('off a guard he does not spring away: he drops in front of it, and a cut catches him', () => {
    const m = fight(2.2); run(m, 10, { up: true, right: true }, { block: true }); run(m, 1, { kick: true }, { block: true });
    for (let i = 0; i < 40 && m.fighters[1].state !== 'blockstun'; i++) run(m, 1, {}, { block: true });
    for (let i = 0; i < 60 && m.fighters[1].state === 'blockstun'; i++) run(m, 1);
    expect(m.fighters[0].move).toBe('airkick');
    const e = run(m, 24, { block: true }, { light: true });
    expect(e.some((x) => x.type === 'hit' && x.who === 1)).toBe(true);
  });
});

describe('smash throw', () => {
  test('throw in the air hurls the sword down, knocks the enemy over and leaves it in the floor', () => {
    const m = fight(3), e = [...jump(m, 10, false), ...tap(m, { throw: true }, 60)];
    expect(hits(e)).toEqual(['smash']);
    expect(types(e)).toEqual(expect.arrayContaining(['throw', 'quake', 'stick']));
    expect(m.fighters[0].armed).toBe(false);
    expect(m.blades[0]!.phase).toBe('stuck');
  });
  test('ducking does not save anybody from it, but a block does', () => {
    const duck = fight(3); run(duck, 10, { up: true }, { down: true }); run(duck, 1, { throw: true }, { down: true });
    expect(hits(run(duck, 50, {}, { down: true }))).toEqual(['smash']);
    const guard = fight(3); run(guard, 10, { up: true }, { block: true }); run(guard, 1, { throw: true }, { block: true });
    const e = run(guard, 50, {}, { block: true });
    expect(types(e)).toContain('block'); expect(hits(e)).toEqual([]);
  });
  test('it goes where the enemy was, so stepping away beats it', () => {
    const m = fight(3); jump(m, 10, false); run(m, 1, { throw: true });
    for (let i = 0; i < 40 && m.fighters[0].armed; i++) run(m, 1);
    m.fighters[1].x += 2.2;
    const e = run(m, 50);
    expect(types(e)).toContain('quake'); expect(hits(e)).toEqual([]);
  });
  test('it sits deeper in the floor than a plain throw, so it takes longer to come back', () => {
    const wait = (up: boolean) => {
      const m = fight(12); if (up) jump(m, 10, false); tap(m, { throw: true }, 80); run(m, 1, { throw: true });
      const from = m.blades[0]!.x; let n = 0; while (m.blades[0]!.x === from && n < 90) { run(m, 1); n++; } return n;
    };
    expect(wait(true)).toBeGreaterThan(wait(false) + 12);
  });
  test('called back, it cuts like any thrown sword', () => {
    const m = fight(3); jump(m, 10, false); tap(m, { throw: true }, 60);
    m.fighters[1].x = 0; m.fighters[1].state = 'idle'; m.blades[0]!.x = 2;
    const e = tap(m, { throw: true }, 60);
    expect(hits(e)).toEqual(['throw']); expect(types(e)).toContain('catch');
    expect(m.fighters[1].state).not.toBe('down');
  });
  test('without the sword the same key in the air calls it back', () => {
    const m = fight(5); tap(m, { throw: true }, 70);
    const e = [...jump(m, 10, false), ...tap(m, { throw: true }, 60)];
    expect(types(e)).toEqual(expect.arrayContaining(['recall', 'catch']));
    expect(hits(e)).not.toContain('smash');
  });
  test('the iron eater can catch a thrown sword, but not one smashed down at him', () => {
    const m = against('beast', 4), e = [...jump(m, 10, false), ...tap(m, { throw: true }, 60)];
    expect(hits(e)).toEqual(['smash']); expect(types(e)).not.toContain('snatch');
  });
});

test('a flying kick that lands can go straight on into the smash, all in one jump', () => {
  const m = fight(2.2), e = [...jump(m), ...run(m, 1, { kick: true })];
  for (let i = 0; i < 40 && !hits(e).length; i++) e.push(...run(m, 1));
  e.push(...run(m, 9), ...tap(m, { throw: true }, 60));
  expect(hits(e)).toEqual(['airkick', 'smash']);
  const smashed = e.findIndex((x) => x.type === 'throw');
  expect(e.slice(0, smashed).some((x) => x.type === 'land' && x.who === 0)).toBe(false);
});
test('a flying kick that misses cannot', () => {
  const m = fight(9), e = [...jump(m), ...tap(m, { kick: true }, 8), ...tap(m, { throw: true }, 12)];
  expect(types(e)).not.toContain('throw');
});
test('nobody is left hanging: both moves end on the floor, ready to fight', () => {
  for (const key of ['kick', 'throw'] as const) for (const gap of [1, 2.2, 6]) {
    const m = fight(gap); jump(m); tap(m, { [key]: true }, 90);
    expect(m.fighters[0].y).toBe(0); expect(m.fighters[0].state).toBe('idle');
  }
});

test('both are in the move list with a demo that really shows them', () => {
  for (const [id, name] of [['airkick', 'Flying kick'], ['smash', 'Smash throw']] as const) {
    expect(MOVE_NAMES[id]).toBe(name);
  }
  for (const name of ['Flying kick', 'Smash throw', 'Kick into smash']) {
    const g = GUIDES.find((x) => x.name === name)!, m = fight(g.gap); let done = false;
    for (let f = 0; f < g.length; f++) { stepMatch(m, [press(g.demo(f)), press(g.demoFoe?.(f) ?? {})]); if (m.events.some(g.done)) done = true; }
    expect(done, name).toBe(true);
  }
});
