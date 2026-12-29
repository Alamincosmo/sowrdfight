import type { GameEvent, Input, Match, MoveId } from './sim/types';

/** One move: how to do it, a script that shows it, and how training knows you did it. */
export interface Guide {
  name: string;
  /** Each part is a key cap, except plain words such as "then" and "hold". */
  keys: string[];
  text: string;
  gap: number;
  length: number;
  setup?: (m: Match) => void;
  demo: (frame: number) => Partial<Input>;
  demoFoe?: (frame: number) => Partial<Input>;
  /** What the training partner does. It stands still by default. */
  partner?: (m: Match, frame: number) => Partial<Input>;
  done: (e: GameEvent) => boolean;
}

const at = (f: number, ...frames: number[]) => frames.includes(f);
const hitBy = (id: MoveId) => (e: GameEvent) => e.type === 'hit' && e.who === 0 && e.move === id;
const mine = (type: GameEvent['type']) => (e: GameEvent) => e.type === type && e.who === 0;
/** Slashes every couple of seconds, once you are close enough to be hit. */
const slashing = (m: Match, f: number) => ({ light: f % 105 === 0 && Math.abs(m.fighters[0].x - m.fighters[1].x) < 2.1 });
const closeIn = (m: Match, reach: number) => {
  const [a, b] = m.fighters, gap = Math.abs(a.x - b.x);
  return gap > reach ? { left: b.x > a.x, right: b.x < a.x } : {};
};

export const GUIDES: Guide[] = [
  {
    name: 'Slash combo', keys: ['Left click', '×3'], text: 'Click three times in rhythm. The third cut pushes the enemy back.',
    gap: 1.6, length: 120, demo: (f) => ({ light: at(f, 10, 26, 52) }), done: (e) => hitBy('light3')(e),
  },
  {
    name: 'Heavy slash', keys: ['hold', 'Left click'], text: 'Slow, but it knocks the enemy down. Slashes can also end in one.',
    gap: 1.6, length: 130, demo: (f) => ({ light: f === 10, attackHeld: f >= 10 && f < 30 }), done: hitBy('heavy'),
  },
  {
    name: 'Kick', keys: ['Q'], text: 'Fast and short. Shoves the enemy away when they crowd you.',
    gap: 1.2, length: 90, demo: (f) => ({ kick: f === 10 }), done: hitBy('kick'),
  },
  {
    name: 'Block', keys: ['hold', 'Right click'], text: 'Stops sword cuts and costs stamina. Body slams go straight through it.',
    gap: 1.6, length: 130, demo: (f) => ({ block: f > 5 && f < 90 }), demoFoe: (f) => ({ light: at(f, 15, 31, 57) }), partner: slashing, done: mine('block'),
  },
  {
    name: 'Parry', keys: ['tap', 'Right click'], text: 'Tap block just before a cut lands. The enemy is stunned and open.',
    gap: 1.6, length: 140, demo: (f) => ({ block: f > 24 && f < 36, light: f === 58, attackHeld: f >= 58 && f < 72 }), demoFoe: (f) => ({ light: f === 20 }), partner: slashing, done: mine('parry'),
  },
  {
    name: 'Dodge roll', keys: ['Space', 'with', 'A', 'or', 'D'], text: 'Rolls through attacks, and through the enemy.',
    gap: 1.8, length: 90, demo: (f) => ({ dodge: f === 15, right: f >= 15 && f < 30 }), demoFoe: (f) => ({ light: f === 14 }), done: mine('dodge'),
  },
  {
    name: 'Shadow strike', keys: ['Space', 'then', 'Left click'], text: 'Roll at the last moment so a cut passes through you, then click. You appear behind the enemy.',
    gap: 1.6, length: 130, demo: (f) => ({ dodge: f === 21, light: f === 36 }), demoFoe: (f) => ({ light: f === 15 }), partner: slashing, done: hitBy('blink'),
  },
  {
    name: 'Body slam', keys: ['E'], text: 'Lift the enemy and drop them. Beats a block, loses to a slash.',
    gap: 1.1, length: 130, demo: (f) => ({ grab: f === 10 }), demoFoe: (f) => ({ block: f < 20 }), partner: () => ({ block: true }), done: mine('slam'),
  },
  {
    name: 'Break a slam', keys: ['E', 'when grabbed'], text: 'Press it the moment you are caught and you both break apart.',
    gap: 1.1, length: 100, demo: (f) => ({ grab: f === 28 }), demoFoe: (f) => ({ grab: f === 12 }),
    partner: (m, f) => ({ ...closeIn(m, 1.05), grab: f % 110 === 0 }), done: (e) => e.type === 'tech',
  },
  {
    name: 'Dive strike', keys: ['W', 'then', 'Left click'], text: 'Jump toward the enemy and click in the air.',
    gap: 2.5, length: 100, demo: (f) => ({ up: f === 8, right: f < 22, light: f === 22 }), done: hitBy('dive'),
  },
  {
    name: 'Flying kick', keys: ['W', 'then', 'Q'], text: 'Jump toward the enemy and kick in the air. Hit, and you spring back up off them.',
    gap: 2.6, length: 110, demo: (f) => ({ up: f === 8, right: f >= 8 && f < 20, kick: f === 19 }), done: hitBy('airkick'),
  },
  {
    name: 'Smash throw', keys: ['W', 'then', 'R'], text: 'Jump and hurl the sword down at the enemy. It ends stuck in the floor, so press R again to call it back.',
    gap: 3.2, length: 150, demo: (f) => ({ up: f === 8, throw: at(f, 19, 105) }), done: hitBy('smash'),
  },
  {
    name: 'Kick into smash', keys: ['W', 'then', 'Q', 'then', 'R'], text: 'When the flying kick lands you are up in the air again. Press R there to smash the sword down.',
    gap: 2.6, length: 160, demo: (f) => ({ up: f === 8, right: f >= 8 && f < 20, kick: f === 19, throw: at(f, 38, 120) }), done: hitBy('smash'),
  },
  {
    name: 'Meteor slam', keys: ['W', 'then', 'S'], text: 'Jump, flip, and crash down. The shockwave hits on both sides.',
    gap: 1.7, length: 120, demo: (f) => ({ up: f === 8, right: f >= 8 && f < 20, down: f === 15 }), done: hitBy('meteor'),
  },
  {
    name: 'Sword throw', keys: ['R', 'then', 'R'], text: 'Throw your sword, then call it back. Until it returns you can only kick, slam, roll and block.',
    gap: 4.4, length: 170, demo: (f) => ({ throw: at(f, 10, 85) }), done: mine('catch'),
  },
  {
    name: 'Ember rush', keys: ['F'], text: 'Needs a full gold meter. Fill it by landing hits and perfect dodges.',
    gap: 2.6, length: 140, setup: (m) => { m.fighters[0].meter = 100; }, demo: (f) => ({ special: f === 12 }), done: hitBy('special'),
  },
];

/** Shown on screen when you do it, so each key gets tied to a name. */
export const MOVE_NAMES: Record<MoveId, string> = {
  light1: 'Slash', light2: 'Rising slash', light3: 'Lunge', heavy: 'Heavy slash', kick: 'Kick', dive: 'Dive strike',
  grab: 'Body slam', special: 'Ember rush', meteor: 'Meteor slam', throw: 'Sword throw', blink: 'Shadow strike',
  airkick: 'Flying kick', smash: 'Smash throw',
};
