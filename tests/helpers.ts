import { NEUTRAL, createMatch, stepMatch } from '../src/sim/match';
import { RULES } from '../src/sim/moves';
import type { GameEvent, Input, Match } from '../src/sim/types';

export const press = (p: Partial<Input> = {}): Input => ({ ...NEUTRAL, ...p });

/** Steps n frames with the same input held, and returns every event seen. */
export function run(m: Match, n: number, a: Partial<Input> = {}, b: Partial<Input> = {}): GameEvent[] {
  const seen: GameEvent[] = [];
  for (let i = 0; i < n; i++) {
    stepMatch(m, [press(a), press(b)]);
    seen.push(...m.events);
  }
  return seen;
}

/** One-frame press, then n frames with the after-inputs held. */
export function tap(m: Match, a: Partial<Input>, n: number, afterA: Partial<Input> = {}, b: Partial<Input> = {}) {
  return [...run(m, 1, { ...afterA, ...a }, b), ...run(m, n, afterA, b)];
}

/** A match already in the fight phase with the fighters this far apart. */
export function fight(distance = 1.5): Match {
  const m = createMatch();
  run(m, RULES.introFrames + 1);
  m.fighters[0].x = -distance / 2;
  m.fighters[1].x = distance / 2;
  return m;
}
export const types = (e: GameEvent[]) => e.map((x) => x.type);
