import { describe, expect, test } from 'vitest';
import { MUSIC, cues, needsVoice, takeAt } from '../src/mix';
import { fresh, readSave } from '../src/progress';
import { createMatch } from '../src/sim/match';
import type { Build, EventType, GameEvent, MoveId } from '../src/sim/types';
import data from '../src/sounds.json';
import { JOURNEY } from '../src/story';

const cuts = data.cuts as unknown as Record<string, [number, number][]>, loops = data.loops as unknown as Record<string, number[]>;
const BUILDS: Build[] = ['human', 'wrestler', 'traveller', 'beast', 'redgiant', 'giant'];
const event = (type: EventType, who: 0 | 1 | -1 = 0, more: Partial<GameEvent> = {}): GameEvent => ({ type, who, x: 0, y: 1, ...more });
const TYPES: EventType[] = ['swing', 'hit', 'block', 'parry', 'guardbreak', 'slam', 'grab', 'jump', 'land', 'dodge', 'special', 'ko', 'round', 'fight', 'quake', 'throw', 'recall', 'catch', 'stick', 'perfect', 'blink', 'topple', 'reversal', 'snatch', 'crash', 'rage', 'lastcut', 'flick', 'dash', 'latecut'];
const names = (e: GameEvent, foe: Build = 'human', move: MoveId | null = null) => { const m = createMatch(foe); if (e.who >= 0) m.fighters[e.who as 0 | 1].move = move; return cues(e, m).map((c) => c.s); };

const files = Object.keys(import.meta.glob('../public/sounds/*.mp3'));

describe('sounds', () => {
  test('every sound asked for by any event of any fighter has been cut', () => {
    for (const foe of BUILDS) for (const t of TYPES) for (const who of [0, 1] as const) for (const damage of [5, 20]) for (const s of names(event(t, who, { damage }), foe)) expect(cuts[s], `${t} ${foe} ${s}`).toBeDefined();
  });
  test('a blade cuts, a foot and a club thump', () => {
    expect(names(event('hit', 0, { damage: 6 }), 'human', 'light1')).toContain('cut');
    expect(names(event('hit', 0, { damage: 6 }), 'human', 'kick')).not.toContain('cut');
    expect(names(event('hit', 1, { damage: 20 }), 'giant', 'heavy')).not.toContain('cut');
    expect(names(event('hit', 1, { damage: 20 }), 'giant', 'heavy')).toContain('heavy');
  });
  test('the one who is hit cries out, not the one who strikes', () => {
    const m = createMatch('beast'), voices = cues(event('hit', 0, { damage: 9 }), m).filter((c) => c.voice !== undefined);
    expect(voices.map((v) => [v.voice, v.s])).toEqual([[1, 'toot']]);
  });
  test('every kind of enemy has his own voice when he falls', () => {
    const heard = BUILDS.map((b) => { const c = cues(event('ko', 1), createMatch(b)).find(needsVoice)!; return `${c.s} ${c.r}`; });
    expect(new Set(heard).size).toBe(BUILDS.length);
  });
  test('the same recording is not played twice in a row', () => {
    let last = -1; for (let i = 0; i < 40; i++) { const n = takeAt(3, last, (i * 0.37) % 1); expect(n).not.toBe(last); expect(n).toBeLessThan(3); last = n; }
    expect(takeAt(1, 0, 0.5)).toBe(0);
  });
  test('every place has its own air and some music, and the files are there', () => {
    for (const { place } of JOURNEY) for (const l of [place, MUSIC[place]]) { expect(loops[l], l).toBeDefined(); expect(files.includes(`../public/sounds/loop-${l}.mp3`)).toBe(true); }
    expect(files.includes('../public/sounds/fight.mp3')).toBe(true);
  });
  test('music can be turned off by itself and an old save keeps it on', () => {
    expect(fresh().music).toBe(true); expect(readSave('{"sound":true}').music).toBe(true); expect(readSave('{"music":false}').music).toBe(false);
  });
});
