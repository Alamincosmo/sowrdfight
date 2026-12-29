import { expect, test } from 'vitest';
import { LOOKS } from '../src/render/look';
import { BODIES, JOINTS, restInverses } from '../src/render/model';
import { room } from '../src/render/painted';
import { PLACES } from '../src/render/place';
import { poseFor, type Pose } from '../src/render/poses';
import { createFighter, createMatch, stepMatch } from '../src/sim/match';
import { BUILDS, RULES } from '../src/sim/moves';
import type { Build, MoveId } from '../src/sim/types';
import { JOURNEY } from '../src/story';
import { press } from './helpers';

const ALL = Object.keys(BUILDS) as Build[];
test('the journey meets every enemy once, each in a place that exists, and ends with the warlord', () => {
  expect(JOURNEY.map((s) => s.foe).sort()).toEqual([...ALL].sort());
  for (const s of JOURNEY) { expect(PLACES.map((p) => p.id)).toContain(s.place); expect(s.name.length).toBeGreaterThan(2); expect(s.hint.length).toBeGreaterThan(20); }
  expect(JOURNEY.at(-1)!.foe).toBe('giant');
});
test('every fighter is drawn as tall as the sim says he is', () => {
  for (const b of ALL) if (b !== 'giant') expect(Math.abs(BODIES[b].scale * 1.82 - BUILDS[b].height), b).toBeLessThan(0.12);
  for (const b of ALL) { expect(restInverses(BODIES[b])).toHaveLength(JOINTS.length); expect(LOOKS[b]).toBeTruthy(); }
});
test('a bigger enemy never gets less room on the screen', () => {
  for (const gap of [0, 4, 9, 15]) for (let k = 0; k < 1; k += 0.25) expect(room(gap, k + 0.25)).toBeGreaterThan(room(gap, k) - 1e-9);
});
/** Largest jump of any joint between two frames, in radians, over a whole move. */
function jump(build: Build, id: MoveId) {
  const m = createMatch(build), f = m.fighters[1]; m.phase = 'fight'; m.fighters[0].x = -7; f.x = 5; f.meter = 100; let before: Pose | null = null, most = 0, seen = 0;
  const want = id === 'meteor' ? { up: true } : id === 'light1' ? { light: true } : { [id]: true };
  for (let i = 0; i < 200; i++) {
    stepMatch(m, [press(), press(i === 0 ? want : {})]);
    if (f.state !== 'attack') { if (seen) break; continue; }
    seen++; const { pose } = poseFor(f, f.frame, 0, 1, null);
    if (before) for (const k of Object.keys(pose) as (keyof Pose)[]) if (k !== 'two') most = Math.max(most, Math.abs(pose[k] - before[k]));
    before = pose;
  }
  return { most, seen };
}
test('no villain jerks more than the hero does in his quickest move', () => {
  const limit = Math.max(...(['light1', 'light2', 'heavy', 'kick', 'grab', 'special', 'meteor'] as MoveId[]).map((id) => jump('human', id).most)); expect(limit).toBeLessThan(1.6);
  for (const b of ['wrestler', 'traveller', 'beast', 'redgiant'] as Build[]) for (const id of ['light1', 'heavy', 'kick', 'grab', 'special'] as MoveId[]) {
    const { most, seen } = jump(b, id); expect(seen, `${b} ${id}`).toBeGreaterThan(20); expect(most, `${b} ${id}`).toBeLessThanOrEqual(limit);
  }
  expect(jump('redgiant', 'meteor').most).toBeLessThanOrEqual(limit);
});
test('the angry giant is drawn with the timing of his angry blows', () => {
  const f = createFighter(0, 1, 'redgiant'); f.state = 'attack'; f.move = 'heavy';
  const at = BUILDS.redgiant.angry!.heavy.startup, calm = poseFor(f, at, 0, 0, null).pose; f.angry = true; const angry = poseFor(f, at, 0, 0, null).pose;
  expect(angry.lean).toBeLessThan(calm.lean - 0.3);
});
test('each villain stands in his own way', () => {
  const stance = (b: Build) => { const f = createFighter(0, 1, b); f.state = 'idle'; return poseFor(f, 60, 0, 0, null).pose; };
  const list = ALL.filter((b) => b !== 'giant').map(stance);
  for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) expect(['shR', 'elR', 'shL', 'elL', 'lean', 'twist'].reduce((s, q) => s + Math.abs(list[i][q as keyof Pose] - list[k][q as keyof Pose]), 0)).toBeGreaterThan(0.8);
  expect(RULES.standHeight).toBe(1.8);
});
