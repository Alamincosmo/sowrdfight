import type { Difficulty } from './sim/ai';
import type { Build } from './sim/types';
import { JOURNEY, type Stop } from './story';

/** What is kept between visits. One star for winning on Easy, two on Normal, three on Hard. */
export interface Save { stars: Partial<Record<Build, number>>; level: Difficulty; sound: boolean; music: boolean; flashes: boolean | null }
export const STARS: Record<Difficulty, number> = { easy: 1, normal: 2, hard: 3 };
export const fresh = (): Save => ({ stars: {}, level: 'normal', sound: true, music: true, flashes: null });

export function readSave(text: string | null): Save {
  const out = fresh();
  try {
    const d = JSON.parse(text ?? '');
    for (const { foe } of JOURNEY) { const n = Number(d?.stars?.[foe]); if (n >= 1) out.stars[foe] = Math.min(3, Math.floor(n)); }
    if (d?.level in STARS) out.level = d.level;
    if (typeof d?.sound === 'boolean') out.sound = d.sound;
    if (typeof d?.music === 'boolean') out.music = d.music;
    if (typeof d?.flashes === 'boolean') out.flashes = d.flashes;
  } catch { /* A damaged save starts the road again. */ }
  return out;
}
export const isOpen = (s: Save, i: number) => i === 0 || !!s.stars[JOURNEY[i].foe] || !!s.stars[JOURNEY[i - 1].foe];
/** The furthest enemy who can be fought. */
export const current = (s: Save) => JOURNEY.reduce((at, _, i) => (isOpen(s, i) ? i : at), 0);
export const totalStars = (s: Save) => Object.values(s.stars).reduce((a, b) => a + b, 0);

export function win(s: Save, foe: Build, level: Difficulty): { save: Save; opened: Stop | null } {
  const i = JOURNEY.findIndex((j) => j.foe === foe), next = JOURNEY[i + 1], opens = !!next && !isOpen(s, i + 1);
  return { save: { ...s, stars: { ...s.stars, [foe]: Math.max(s.stars[foe] ?? 0, STARS[level]) } }, opened: opens ? next : null };
}
