import { expect, test } from 'vitest';
import { createAi, type Difficulty } from '../src/sim/ai';
import { createMatch, hitBox, hurtBox, stepMatch } from '../src/sim/match';
import { BUILDS, RULES } from '../src/sim/moves';
import type { Build } from '../src/sim/types';
import { press, run, tap, types } from './helpers';

function against(build: Build, distance = 1.8) {
  const m = createMatch(build);
  run(m, RULES.introFrames + 1);
  m.fighters[0].x = -distance / 2; m.fighters[1].x = distance / 2;
  return m;
}
const VILLAINS: Build[] = ['wrestler', 'traveller', 'beast', 'redgiant'];

test('every villain keeps his own size from round to round', () => {
  for (const b of VILLAINS) {
    const m = against(b);
    expect(hurtBox(m.fighters[1]).y1, b).toBe(BUILDS[b].height);
    m.fighters[1].hp = 0; run(m, RULES.roundEndFrames + 40);
    expect(m.round, b).toBe(2); expect(m.fighters[1].build, b).toBe(b);
  }
});

// Wrestler: grabs and throws. Never try to lift him, kick his legs.
test('the wrestler turns a body slam round on whoever tries it', () => {
  const m = against('wrestler', 1.5);
  expect(types(tap(m, { grab: true }, 14))).toContain('reversal');
  expect(m.fighters[0].state).toBe('grabbed'); expect(m.fighters[1].state).toBe('slam');
  run(m, 50);
  expect(m.fighters[0].hp).toBeLessThan(100); expect(m.fighters[1].hp).toBe(100);
});
test('a staggered wrestler can be lifted', () => {
  const m = against('wrestler', 1.5), w = m.fighters[1];
  w.state = 'stagger'; w.frame = 0; w.stun = 60;
  expect(types(tap(m, { grab: true }, 14))).toContain('grab');
  expect(w.state).toBe('grabbed');
});
test('a cut stops the wrestler while he stands, but not once he is moving', () => {
  const still = against('wrestler');
  tap(still, { light: true }, 14);
  expect(still.fighters[1].state).toBe('hitstun');
  const busy = against('wrestler');
  run(busy, 1, {}, { heavy: true });
  expect(types(tap(busy, { light: true }, 14))).toContain('hit');
  expect(busy.fighters[1].state).toBe('attack');
});
test('a kick at his legs trips the wrestler in the middle of a blow', () => {
  const m = against('wrestler', 1.5);
  run(m, 1, {}, { heavy: true });
  expect(types(tap(m, { kick: true }, 12))).toContain('topple');
  expect(m.fighters[1].state).toBe('stagger');
});

// Traveller: quick, thin, and never where he was.
test('every roll of the traveller can end in a strike from behind', () => {
  const m = against('traveller', 2);
  run(m, 1, {}, { dodge: true }); run(m, 5);
  const seen = run(m, 1, {}, { light: true }).concat(run(m, 8));
  expect(types(seen)).toContain('blink');
  expect(m.fighters[1].x).toBeLessThan(m.fighters[0].x);
});
test('a raised guard holds against the strike from behind, and leaves him open', () => {
  const m = against('traveller', 2);
  run(m, 1, { block: true }, { dodge: true }); run(m, 5, { block: true });
  run(m, 1, { block: true }, { light: true });
  const seen = run(m, 26, { block: true });
  expect(types(seen)).toContain('block'); expect(m.fighters[0].hp).toBeGreaterThan(95);
  const left = BUILDS.traveller.moves.blink.recovery;
  expect(left).toBeGreaterThan(BUILDS.human.moves.light1.startup + BUILDS.human.moves.blink.blockstun - 4);
});
test('the traveller cuts sooner and further than the rival, and each cut on him hurts more', () => {
  const t = BUILDS.traveller, h = BUILDS.human;
  expect(t.moves.light1.startup).toBeLessThan(h.moves.light1.startup); expect(t.moves.light1.reach).toBeGreaterThan(h.moves.light1.reach);
  const a = against('traveller', 1.6), b = against('human', 1.6);
  tap(a, { light: true }, 14); tap(b, { light: true }, 14);
  expect(a.fighters[1].hp).toBeLessThan(b.fighters[1].hp);
});

// Beast: a hide of iron in front, a soft back, and slow to turn.
test('the iron eater needs time to turn round', () => {
  const m = against('beast', 2);
  m.fighters[0].x = 2.6;
  run(m, BUILDS.beast.turn! - 6); expect(m.fighters[1].facing).toBe(-1);
  run(m, 12); expect(m.fighters[1].facing).toBe(1);
});
test('his back is much softer than his front', () => {
  const front = against('beast', 2), back = against('beast', 2);
  tap(front, { light: true }, 14);
  back.fighters[0].x = 2.8; tap(back, { light: true }, 14);
  const a = 100 - front.fighters[1].hp, b = 100 - back.fighters[1].hp;
  expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(a * 1.7);
});
test('he catches a thrown sword and keeps it until he falters', () => {
  const m = against('beast', 5);
  const seen = tap(m, { throw: true }, 40);
  expect(types(seen)).toContain('snatch'); expect(m.fighters[1].hp).toBe(100);
  run(m, 40, { throw: true }); expect(m.blades[0]!.phase).toBe('held');
  run(m, BUILDS.beast.snatch); expect(m.blades[0]?.phase).not.toBe('held');
  const n = against('beast', 2.2);
  tap(n, { throw: true }, 34); expect(n.blades[0]!.phase).toBe('held');
  n.fighters[1].poise = 1; n.fighters[0].x = n.fighters[1].x - 1.3;
  expect(types(tap(n, { kick: true }, 12))).toContain('topple');
  run(n, 2); expect(n.blades[0]?.phase).not.toBe('held');
});
test('his charge dazes him when he runs into the edge of the place', () => {
  const m = against('beast', 6);
  m.fighters[1].meter = 100;
  run(m, 1, {}, { special: true }); run(m, 12);
  m.fighters[0].x = 6; m.fighters[0].prevX = 6;
  expect(types(run(m, 90))).toContain('crash');
  expect(m.fighters[1].state).toBe('stagger'); expect(m.fighters[1].stun).toBeGreaterThan(60);
});
test('his charge stops at the person it hits', () => {
  const m = against('beast', 5);
  m.fighters[1].meter = 100;
  const seen = run(m, 1, {}, { special: true }).concat(run(m, 90));
  expect(types(seen)).toContain('hit'); expect(types(seen)).not.toContain('crash');
  expect(m.fighters[0].hp).toBeLessThan(90);
});
test('jumping clears the shock when he pounds the floor', () => {
  const mv = BUILDS.beast.moves.heavy;
  const stay = against('beast', 3), jump = against('beast', 3);
  run(stay, 1, {}, { heavy: true }); run(stay, mv.startup + 8);
  run(jump, 1, {}, { heavy: true }); run(jump, mv.startup - 12); run(jump, 1, { up: true }); run(jump, 20);
  expect(stay.fighters[0].hp).toBeLessThan(100); expect(jump.fighters[0].hp).toBe(100);
});

// Red giant: leaps, and grows wild when he is hurt.
test('the red giant leaps to where you stood and shakes the floor', () => {
  const m = against('redgiant', 5);
  const seen = run(m, 1, {}, { up: true }).concat(run(m, 90));
  expect(types(seen)).toContain('quake'); expect(types(seen)).toContain('hit');
  expect(Math.abs(m.fighters[1].x + 2.5)).toBeLessThan(2);
});
test('rolling away from the leap leaves him open for a heavy slash', () => {
  const m = against('redgiant', 4), mv = BUILDS.redgiant.moves.meteor;
  run(m, 1, {}, { up: true });
  run(m, mv.startup + 22); run(m, 1, { dodge: true, right: true }); run(m, 24);
  expect(m.fighters[0].hp).toBe(100);
  expect(mv.recovery).toBeGreaterThan(BUILDS.human.moves.heavy.startup + 15);
});
test('nothing is dangerous about the leap on the way up', () => {
  const m = against('redgiant', 1.8), mv = BUILDS.redgiant.moves.meteor;
  run(m, 1, {}, { up: true }); run(m, mv.startup + 6);
  expect(m.fighters[1].y).toBeGreaterThan(0.5); expect(hitBox(m.fighters[1])).toBe(null);
});
test('he gets angry once: quicker, and easier to hurt', () => {
  const m = against('redgiant', 2), g = m.fighters[1];
  const calm = 100 - (tap(m, { light: true }, 16), g.hp);
  g.hp = 41; m.fighters[0].x = -1; g.x = 1; run(m, 20); g.poise = 99;
  expect(types(tap(m, { heavy: true }, 34))).toContain('rage');
  expect(g.angry).toBe(true); g.state = 'idle'; run(m, 40); m.fighters[0].x = -1; g.x = 1; g.hp = 60;
  const seen = tap(m, { light: true }, 16);
  expect(60 - g.hp).toBeGreaterThan(calm); expect(types(seen)).not.toContain('rage');
  const quick = BUILDS.redgiant.angry!, slow = BUILDS.redgiant.moves;
  for (const id of ['light1', 'heavy', 'meteor'] as const) expect(quick[id].startup).toBeLessThan(slow[id].startup);
});

test('the big ones never jump, duck, roll or throw their weapon', () => {
  for (const b of ['wrestler', 'beast'] as const) {
    const m = against(b, 4);
    run(m, 20, {}, { up: true, dodge: true, throw: true, down: true });
    expect(m.fighters[1].y, b).toBe(0); expect(m.fighters[1].state, b).toBe('idle'); expect(m.fighters[1].armed, b).toBe(true);
  }
  expect(types(tap(against('beast', 1.8), { grab: true }, 14))).toContain('tooheavy');
  expect(types(tap(against('redgiant', 1.6), { grab: true }, 14))).toContain('tooheavy');
});

const rate = (n: number, play: (seed: number) => boolean) => { let w = 0; for (let s = 0; s < n; s++) if (play(s)) w++; return w / n; };
const wins = (foe: Build, player: Difficulty, level: Difficulty, n = 16) => rate(n, (s) => {
  const m = createMatch(foe), a = createAi(0, player, s), b = createAi(1, level, s + 500);
  for (let f = 0; m.phase !== 'matchEnd' && f < 30000; f++) stepMatch(m, [a.think(m), b.think(m)]);
  return m.wins[0] === 2;
});
const mash = (foe: Build, level: Difficulty, n = 16) => rate(n, (s) => {
  const m = createMatch(foe), b = createAi(1, level, s);
  for (let f = 0; m.phase !== 'matchEnd' && f < 30000; f++) stepMatch(m, [press({ right: m.fighters[1].x > m.fighters[0].x, left: m.fighters[1].x < m.fighters[0].x, light: f % 8 === 0 }), b.think(m)]);
  return m.wins[0] === 2;
});
test.each(VILLAINS)('%s can be beaten by a good player, and not by mashing', (foe) => {
  const r = { easy: wins(foe, 'hard', 'easy'), normal: wins(foe, 'hard', 'normal', 48), hard: wins(foe, 'hard', 'hard'), mashNormal: mash(foe, 'normal'), mashHard: mash(foe, 'hard') };
  if (import.meta.env.VITE_SHOW) console.log(foe, JSON.stringify(r));
  expect(r.easy).toBeGreaterThan(0.65);
  expect(r.normal).toBeGreaterThan(0.35); expect(r.normal).toBeLessThan(0.95);
  expect(r.hard).toBeGreaterThan(0.1);
  expect(r.mashNormal).toBeLessThan(0.45); expect(r.mashHard).toBeLessThan(0.3);
}, 60000);
test.each(VILLAINS)('%s fights in his own way', (foe) => {
  const count: Record<string, number> = {};
  for (let s = 0; s < 8; s++) {
    const m = createMatch(foe), a = createAi(0, 'normal', s), b = createAi(1, 'hard', s + 90); let last = -1;
    for (let f = 0; m.phase !== 'matchEnd' && f < 20000; f++) {
      stepMatch(m, [a.think(m), b.think(m)]);
      const v = m.fighters[1]; if (v.state === 'attack' && v.attackId !== last && v.frame > 9) { last = v.attackId; count[v.move!] = (count[v.move!] ?? 0) + 1; }
    }
  }
  const all = Object.values(count).reduce((x, y) => x + y, 0), share = (id: string) => (count[id] ?? 0) / all;
  if (import.meta.env.VITE_SHOW) console.log(foe, JSON.stringify(count));
  if (foe === 'wrestler') expect(share('grab') + share('special')).toBeGreaterThan(0.3);
  if (foe === 'traveller') expect(share('blink')).toBeGreaterThan(0.1);
  if (foe === 'beast') expect(share('special')).toBeGreaterThan(0.06);
  if (foe === 'redgiant') expect(share('meteor')).toBeGreaterThan(0.12);
}, 60000);
