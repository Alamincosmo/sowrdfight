import type { Build, GameEvent, Match, MoveId } from './sim/types';

/** One sound to play: which, how loud, how fast (lower is bigger), how much later. voice says whose throat it comes from. */
export interface Cue { s: string; v: number; r: number; at: number; voice?: 0 | 1; chance?: number; first?: boolean }
const cue = (s: string, v: number, r = 1, at = 0): Cue => ({ s, v, r, at });
/** The music of each place. */
export const MUSIC: Record<string, string> = { court: 'east', mine: 'east', bridge: 'road', snow: 'road', peak: 'boss' };

type Throat = Record<'effort' | 'pain' | 'die' | 'roar', [string, number, number] | null>;
/** Sound, speed and loudness. The same grunt played slower belongs to a bigger body. */
const THROATS: Record<Build, Throat> = {
  human: { effort: ['effort', 0.8, 0.4], pain: ['pain', 0.78, 0.5], die: ['die', 0.84, 0.75], roar: null },
  wrestler: { effort: ['effort', 0.66, 0.6], pain: ['pain', 0.64, 0.65], die: ['strain', 0.72, 0.9], roar: ['laugh', 0.78, 0.8] },
  traveller: { effort: ['effort', 0.92, 0.35], pain: ['pain', 0.88, 0.45], die: ['die', 0.94, 0.7], roar: null },
  beast: { effort: ['growl', 1.12, 0.5], pain: ['toot', 1.04, 0.5], die: ['trumpet', 0.8, 0.8], roar: ['trumpet', 1, 0.8] },
  redgiant: { effort: ['growl', 0.94, 0.6], pain: ['growl', 1.2, 0.6], die: ['snarl', 0.8, 0.9], roar: ['roar', 0.92, 0.9] },
  giant: { effort: ['growl', 0.68, 0.7], pain: ['growl', 0.8, 0.6], die: ['dragon', 0.7, 0.8], roar: ['dragon', 0.86, 0.85] },
};
const HERO: Throat = { effort: ['effort', 0.94, 0.4], pain: ['pain', 0.86, 0.5], die: ['die', 0.95, 0.75], roar: null };
const throat = (m: Match, who: 0 | 1) => (who === 0 ? HERO : THROATS[m.fighters[1].build]);
function say(m: Match, who: number, what: keyof Throat, chance = 1, at = 0): Cue[] {
  if (who !== 0 && who !== 1) return [];
  const t = throat(m, who)[what]; if (!t) return [];
  return [{ s: t[0], r: t[1], v: t[2], at, voice: who, chance, first: what === 'die' || what === 'roar' }];
}
export const needsVoice = (c: Cue) => c.voice !== undefined;

const FEET: (MoveId | null)[] = ['kick', 'airkick', 'grab'], STRONG: (MoveId | null | undefined)[] = ['heavy', 'special', 'meteor', 'blink', 'dive', 'light3'];
const big = (b: Build) => b === 'giant' || b === 'redgiant' || b === 'beast';
const steel = (b: Build) => b === 'human' || b === 'traveller';

/** What an event of the fight sounds like. A blow is built from layers: the weapon, the body it meets, and the throat of the one it hurts. */
export function cues(e: GameEvent, m: Match): Cue[] {
  const who = e.who === 1 ? 1 : 0, other = who ? 0 : 1, me = m.fighters[who], heavyBody = big(me.build), low = heavyBody ? 0.78 : 1, move = e.move ?? me.move;
  switch (e.type) {
    case 'swing': return [STRONG.includes(move) || heavyBody || !steel(me.build) ? cue('whoosh', 0.55, 1.25 * low) : cue('swish', FEET.includes(move) ? 0.25 : 0.42, FEET.includes(move) ? 0.8 : 1.08), ...say(m, who, 'effort', STRONG.includes(move) ? 0.8 : 0.3)];
    case 'hit': {
      const hard = (e.damage ?? 0) >= 12, foot = FEET.includes(move) || !steel(me.build);
      return [...(foot ? [cue('body', 0.9, low)] : [cue('cut', 0.75), cue('body', 0.4)]), ...(hard ? [cue('heavy', 0.65, low)] : []), ...say(m, other, 'pain', hard ? 1 : 0.55, 0.05)];
    }
    case 'block': return [cue('clash', 0.6, low)];
    case 'parry': return [cue('clash', 0.95, 1.22), cue('clash', 0.35, 1.7, 0.03)];
    case 'guardbreak': return [cue('clash', 0.7, 0.75), cue('heavy', 0.7), ...say(m, other, 'pain', 1, 0.08)];
    case 'grab': return [cue('body', 0.45, 0.85), ...say(m, who, 'effort')];
    case 'reversal': return [cue('body', 0.8), ...say(m, who, 'effort')];
    case 'slam': return [cue('fall', 0.95, low), cue('boom', 0.5), ...say(m, other, 'pain', 1, 0.06)];
    case 'topple': return [cue('fall', 0.8, big(m.fighters[other].build) ? 0.75 : 1, 0.25)];
    case 'jump': return [cue('swish', 0.14, 0.75), ...say(m, who, 'effort', 0.3)];
    case 'land': return [heavyBody ? cue('boom', 0.45, 1.1) : cue('body', 0.22, 0.75)];
    case 'dodge': return [cue('swish', 0.2, 0.7), cue('fall', 0.16, 1.3, 0.12)];
    case 'special': return [cue('whoosh', 0.6, 0.8), ...say(m, who, heavyBody ? 'roar' : 'effort')];
    case 'dash': return [cue('whoosh', 0.7, 1.4)];
    case 'blink': return [cue('whoosh', 0.55, 1.7)];
    case 'perfect': return [cue('whoosh', 0.4, 0.6)];
    case 'flick': return [cue('swish', 0.5, 1.25)];
    case 'throw': return [cue('whoosh', 0.6, 1.35), ...say(m, who, 'effort', 0.8)];
    case 'recall': return [cue('swish', 0.35, 0.8)];
    case 'catch': return [cue('clash', 0.22, 1.5)];
    case 'snatch': return [cue('clash', 0.65, 0.9), ...say(m, who, 'effort')];
    case 'stick': return [cue('clatter', 0.4, 0.9)];
    case 'quake': return e.move === 'smash' ? [cue('boom', 0.6, 1.15), cue('clatter', 0.5, 0.8)] : [cue('boom', 0.95, 0.95), cue('heavy', 0.4, 0.8)];
    case 'crash': return [cue('boom', 1, 0.9), cue('fall', 0.7), ...say(m, who, 'pain', 1, 0.1)];
    case 'rage': return say(m, who, 'roar');
    // The enemy makes himself heard before the first round.
    case 'round': return m.round === 1 ? [...say(m, 1, 'roar', 1, 0.35), ...(m.fighters[1].build === 'giant' ? [cue('demon', 0.5, 0.9)] : [])] : [];
    case 'fight': return [cue('final', 0.5, 1.3)];
    case 'lastcut': return [cue('cut', 0.95, 0.85), cue('final', 0.9)];
    case 'latecut': return [cue('cut', 0.95, 0.9), cue('final', 0.8, 1.1)];
    case 'ko': return [cue('final', 0.85, 0.95), cue('fall', 0.8, big(me.build) ? 0.7 : 1, 0.55), ...say(m, who, 'die', 1, 0.08)];
    default: return [];
  }
}

/** Which of n recordings comes next. The same one twice in a row would sound like a machine. */
export function takeAt(n: number, last: number, random: number) {
  if (n < 2) return 0;
  const i = Math.floor(random * (n - (last >= 0 ? 1 : 0)));
  return last >= 0 && i >= last ? i + 1 : i;
}
