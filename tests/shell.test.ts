import { describe, expect, test } from 'vitest';
import { GUIDES } from '../src/guide';
import { BUTTONS, padLayout, stickKeys, touchKeys, touchText } from '../src/pad';
import { current, fresh, isOpen, readSave, totalStars, win } from '../src/progress';
import { JOURNEY } from '../src/story';

describe('the road', () => {
  test('only the first enemy is open at the start', () => {
    expect(JOURNEY.map((_, i) => isOpen(fresh(), i))).toEqual([true, false, false, false, false, false]);
    expect(current(fresh())).toBe(0);
  });
  test('beating somebody opens the next one, and the harder the level the more stars', () => {
    const a = win(fresh(), 'human', 'normal');
    expect(a.opened?.foe).toBe('wrestler'); expect(a.save.stars.human).toBe(2);
    expect(isOpen(a.save, 1)).toBe(true); expect(isOpen(a.save, 2)).toBe(false); expect(current(a.save)).toBe(1);
  });
  test('beating him again on an easier level takes nothing away and opens nothing new', () => {
    const hard = win(fresh(), 'human', 'hard').save, again = win(hard, 'human', 'easy');
    expect(again.save.stars.human).toBe(3); expect(again.opened).toBeNull(); expect(totalStars(again.save)).toBe(3);
  });
  test('after the last one there is nobody left to open', () => {
    let save = fresh(); for (const s of JOURNEY) save = win(save, s.foe, 'easy').save;
    expect(win(fresh(), 'giant', 'easy').opened).toBeNull(); expect(current(save)).toBe(5); expect(totalStars(save)).toBe(6);
  });
  test('a save survives writing and reading, and a broken one starts fresh', () => {
    const { save } = win(fresh(), 'human', 'hard');
    expect(readSave(JSON.stringify(save))).toEqual(save);
    for (const bad of [null, '', '{', '[]', '7', '{"stars":{"human":99,"nobody":3},"level":"odd"}']) expect(totalStars(readSave(bad))).toBeLessThanOrEqual(3);
    expect(readSave('{"level":"odd"}').level).toBe('normal');
  });
});

describe('touch controls', () => {
  const phones: [number, number][] = [[568, 320], [640, 360], [667, 375], [740, 360], [844, 390], [874, 402], [932, 430], [956, 440], [1024, 768], [1180, 820], [1366, 1024]];
  test.each(phones)('on %i x %i every button is whole, big enough, apart from the others and near the thumb', (w, h) => {
    const at = padLayout(w, h), all = BUTTONS.map((b) => at[b.id]);
    for (const b of all) {
      expect(b.d).toBeGreaterThanOrEqual(44);
      expect(b.x + b.d / 2).toBeLessThanOrEqual(w); expect(b.y + b.d / 2).toBeLessThanOrEqual(h);
      expect(b.x - b.d / 2).toBeGreaterThan(w * 0.55); expect(b.y - b.d / 2).toBeGreaterThan(h * 0.2);
      expect(Math.hypot(w - b.x, h - b.y)).toBeLessThan(400);
    }
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.d + b.d) / 2 + 3)));
    expect(at.slash.d).toBe(Math.max(...all.map((b) => b.d)));
  });
  test('the stick walks, jumps, ducks and mixes them, and rests in the middle', () => {
    const on = (x: number, y: number) => Object.entries(stickKeys(x, y)).filter(([, v]) => v).map(([k]) => k).sort();
    expect(on(0.1, 0.1)).toEqual([]); expect(on(1, 0)).toEqual(['right']); expect(on(-1, 0.1)).toEqual(['left']);
    expect(on(0, -1)).toEqual(['up']); expect(on(0, 1)).toEqual(['down']); expect(on(0.7, -0.7)).toEqual(['right', 'up']);
    // A thumb that walks is never perfectly level, and that must not make him jump.
    expect(on(0.9, -0.35)).toEqual(['right']);
  });
  test('no lesson talks about a mouse or a key', () => {
    for (const g of GUIDES) expect(touchText(g.text)).not.toMatch(/click|press [A-Z]\b/i);
    expect(touchText('Click three times.')).toBe('Tap three times.');
  });
  test('every key in the move list has a name on the touch screen', () => {
    for (const g of GUIDES) for (const k of touchKeys(g.keys)) expect(k).not.toMatch(/^[A-Z]$|click|Space/);
  });
});
