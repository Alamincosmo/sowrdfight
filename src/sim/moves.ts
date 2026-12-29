import type { Build, MoveId } from './types';

/** All times are in frames at 60 per second. Distances are in metres. */
export interface Move {
  startup: number; active: number; recovery: number;
  damage: number; chip: number;
  reach: number; yMin: number; yMax: number;
  hitstun: number; blockstun: number;
  push: number; pushBlock: number;
  stamina: number;
  /** Stamina the defender loses by blocking it. */
  guard: number;
  hitstop: number; knockdown: boolean;
  /** Forward speed during startup and active frames. */
  lunge: number;
}

export const MOVES: Record<MoveId, Move> = {
  light1:  { startup: 10, active: 4,  recovery: 12, damage: 6,  chip: 0, reach: 1.9,  yMin: 1.15, yMax: 1.6, hitstun: 20, blockstun: 12, push: 0.05, pushBlock: 0.05, stamina: 9,  guard: 4,  hitstop: 6,  knockdown: false, lunge: 0.04 },
  light2:  { startup: 10, active: 4,  recovery: 13, damage: 7,  chip: 0, reach: 1.95, yMin: 0.5,  yMax: 1.6, hitstun: 24, blockstun: 13, push: 0.05, pushBlock: 0.05, stamina: 9,  guard: 5,  hitstop: 6,  knockdown: false, lunge: 0.045 },
  light3:  { startup: 12, active: 5,  recovery: 25, damage: 11, chip: 1, reach: 2.2,  yMin: 0.7,  yMax: 1.5, hitstun: 28, blockstun: 15, push: 0.2,  pushBlock: 0.11, stamina: 13, guard: 8,  hitstop: 9,  knockdown: false, lunge: 0.06 },
  heavy:   { startup: 23, active: 5,  recovery: 25, damage: 20, chip: 3, reach: 2.2,  yMin: 0,    yMax: 2.3, hitstun: 32, blockstun: 18, push: 0.16, pushBlock: 0.14, stamina: 20, guard: 26, hitstop: 12, knockdown: true,  lunge: 0.035 },
  kick:    { startup: 8,  active: 4,  recovery: 17, damage: 6,  chip: 0, reach: 1.4,  yMin: 0.5,  yMax: 1.3, hitstun: 24, blockstun: 16, push: 0.32, pushBlock: 0.24, stamina: 10, guard: 16, hitstop: 7,  knockdown: false, lunge: 0.03 },
  dive:    { startup: 6,  active: 4,  recovery: 22, damage: 13, chip: 2, reach: 1.3,  yMin: -0.5, yMax: 1.2, hitstun: 26, blockstun: 16, push: 0.1,  pushBlock: 0.1,  stamina: 14, guard: 18, hitstop: 9,  knockdown: true,  lunge: 0 },
  grab:    { startup: 9,  active: 3,  recovery: 27, damage: 16, chip: 0, reach: 1.2,  yMin: 0.4,  yMax: 1.6, hitstun: 0,  blockstun: 0,  push: 0,    pushBlock: 0,    stamina: 16, guard: 0,  hitstop: 5,  knockdown: true,  lunge: 0.035 },
  special: { startup: 14, active: 12, recovery: 27, damage: 30, chip: 8, reach: 2.0,  yMin: 0.2,  yMax: 1.9, hitstun: 36, blockstun: 22, push: 0.22, pushBlock: 0.16, stamina: 0,  guard: 35, hitstop: 15, knockdown: true,  lunge: 0.17 },
  // Startup is the flip. It falls until it reaches the floor, then the active frames are the shockwave.
  meteor:  { startup: 16, active: 6,  recovery: 27, damage: 17, chip: 3, reach: 1.55, yMin: 0,    yMax: 0.8, hitstun: 30, blockstun: 20, push: 0.12, pushBlock: 0.13, stamina: 20, guard: 24, hitstop: 12, knockdown: true,  lunge: 0.05 },
  throw:   { startup: 13, active: 1,  recovery: 17, damage: 8,  chip: 0, reach: 6,    yMin: 1.15, yMax: 1.4, hitstun: 26, blockstun: 14, push: 0.07, pushBlock: 0.05, stamina: 18, guard: 6,  hitstop: 6,  knockdown: false, lunge: 0 },
  blink:   { startup: 14, active: 4,  recovery: 20, damage: 18, chip: 2, reach: 1.9,  yMin: 0.4,  yMax: 1.7, hitstun: 32, blockstun: 18, push: 0.16, pushBlock: 0.12, stamina: 0,  guard: 20, hitstop: 13, knockdown: true,  lunge: 0.05 },
  // Startup is the tuck. Then the leg stays out until it meets somebody or he lands. Recovery is the landing.
  airkick: { startup: 6,  active: 8,  recovery: 21, damage: 7,  chip: 1, reach: 1.1,  yMin: 0.85, yMax: 1.05, hitstun: 34, blockstun: 17, push: 0.17, pushBlock: 0.2,  stamina: 13, guard: 20, hitstop: 10, knockdown: false, lunge: 0.14 },
  // The sword does the hitting: reach is only how close somebody has to be to worry about it.
  smash:   { startup: 13, active: 2,  recovery: 27, damage: 12, chip: 2, reach: 3.6,  yMin: 0,    yMax: 0.6, hitstun: 30, blockstun: 20, push: 0.13, pushBlock: 0.13, stamina: 24, guard: 20, hitstop: 13, knockdown: true,  lunge: 0 },
};

export const RULES = {
  fps: 60,
  hp: 100, stamina: 100, meter: 100,
  stageHalf: 7.5, startX: 2.2,
  walkForward: 0.068, walkBack: 0.052,
  jumpSpeed: 0.215, gravity: 0.0138, airSpeed: 0.085,
  bodyWidth: 0.9, hurtHalf: 0.35, standHeight: 1.8, crouchHeight: 1.05,
  friction: 0.86,
  bufferFrames: 14,
  /** A click still held on this frame of a light attack turns it into a heavy. */
  holdFrame: 9,
  /** Frames after the active window ends when the next light can start. */
  chainDelay: 4,
  dodgeFrames: 24, dodgeSpeed: 0.128, dodgeCost: 18, dodgeSafeFrom: 3, dodgeSafeTo: 17,
  parryWindow: 8, parryLock: 20, parryStagger: 48, parryMeter: 20,
  guardBreakStagger: 50,
  slamFrames: 46, slamImpact: 30,
  /** Frames after being grabbed in which pressing slam escapes. */
  techWindow: 12,
  downFrames: 40, getupFrames: 20,
  staminaRegen: 0.5, staminaRegenBlocking: 0.15, staminaDelay: 28,
  meterDealt: 1.2, meterTaken: 0.7,
  counterBonus: 1.2, comboScale: 0.88, comboFloor: 0.5,
  /** A dodge is perfect if an attack would have landed by this frame of it. */
  perfectTo: 13, perfectWindow: 40, perfectMeter: 12, blinkAt: 6, blinkGap: 1.15,
  /** The smash: metres a frame, how far it can be aimed, and how near the point where it strikes the floor is still a hit. */
  smashSpeed: 0.4, smashNear: 0.9, smashFar: 4.2, smashShock: 0.55,
  /** Frames it takes to work the smashed sword loose from the floor before it flies back. */
  smashDeep: 26,
  bladeSpeed: 0.24, bladeRange: 7, bladeWait: 240, bladeWake: 8,
  finishFrames: 250,
  introFrames: 90, roundEndFrames: 170, roundSeconds: 60, winsNeeded: 2,
} as const;

const M = MOVES;
/** The giant's blows: easy to see coming, hard to survive. He never jumps, throws or rolls. */
const GIANT_MOVES: Record<MoveId, Move> = {
  ...M,
  light1:  { ...M.light1,  startup: 22, active: 5,  recovery: 24, damage: 12, chip: 1, reach: 3.1, yMin: 1.12, yMax: 2.8, hitstun: 26, blockstun: 16, push: 0.16, pushBlock: 0.13, guard: 14, hitstop: 9, lunge: 0.03 },
  light2:  { ...M.light2,  startup: 20, active: 5,  recovery: 26, damage: 12, chip: 1, reach: 3.1, yMin: 0.2,  yMax: 2.8, hitstun: 28, blockstun: 17, push: 0.16, pushBlock: 0.13, guard: 15, hitstop: 9, lunge: 0.035 },
  light3:  { ...M.light3,  startup: 26, active: 6,  recovery: 36, damage: 17, chip: 3, reach: 3.5, yMin: 0.5,  yMax: 2.4, blockstun: 20, push: 0.24, pushBlock: 0.18, guard: 20, hitstop: 12, knockdown: true, lunge: 0.05 },
  heavy:   { ...M.heavy,   startup: 42, active: 6,  recovery: 44, damage: 28, chip: 6, reach: 3.3, yMin: 0,    yMax: 3.4, blockstun: 24, push: 0.18, pushBlock: 0.2,  guard: 42, hitstop: 15, lunge: 0.02 },
  kick:    { ...M.kick,    startup: 19, active: 5,  recovery: 28, damage: 10, reach: 2.3, yMin: 0.2,  yMax: 2.2, push: 0.4, pushBlock: 0.3, guard: 22, hitstop: 9, lunge: 0.03 },
  grab:    { ...M.grab,    startup: 23, active: 4,  recovery: 36, damage: 24, reach: 2.0, yMin: 0.3,  yMax: 2.4, lunge: 0.04 },
  special: { ...M.special, startup: 34, active: 16, recovery: 42, damage: 36, chip: 10, reach: 2.9, yMin: 0.2,  yMax: 2.8, push: 0.3, pushBlock: 0.24, guard: 45, hitstop: 17, lunge: 0.14 },
};

/** The wrestler: long arms that grab, a club, and a charge with the shoulder. */
const WRESTLER_MOVES: Record<MoveId, Move> = {
  ...M,
  light1:  { ...M.light1,  startup: 14, active: 4,  recovery: 17, damage: 9,  reach: 2.3, yMin: 1.0,  yMax: 1.9, hitstun: 23, blockstun: 14, push: 0.1,  pushBlock: 0.08, guard: 9,  hitstop: 7 },
  light2:  { ...M.light2,  startup: 14, active: 4,  recovery: 18, damage: 10, reach: 2.3, yMin: 0.3,  yMax: 1.9, hitstun: 25, blockstun: 14, push: 0.1,  pushBlock: 0.08, guard: 9,  hitstop: 7 },
  light3:  { ...M.light3,  startup: 19, active: 5,  recovery: 29, damage: 13, reach: 2.25, yMin: 0.5,  yMax: 1.8, blockstun: 17, push: 0.24, pushBlock: 0.15, guard: 14, hitstop: 10, knockdown: true },
  heavy:   { ...M.heavy,   startup: 30, active: 5,  recovery: 33, damage: 22, chip: 4, reach: 2.25, yMin: 0, yMax: 2.6, guard: 32, hitstop: 13 },
  kick:    { ...M.kick,    startup: 13, active: 4,  recovery: 22, damage: 8,  reach: 1.7, yMin: 0.3,  yMax: 1.5, push: 0.36, pushBlock: 0.28, guard: 19 },
  grab:    { ...M.grab,    startup: 15, active: 4,  recovery: 31, damage: 21, reach: 1.85, yMin: 0.3, yMax: 1.7, stamina: 14, lunge: 0.055 },
  special: { ...M.special, startup: 26, active: 26, recovery: 34, damage: 22, chip: 5, reach: 1.25, yMin: 0.3, yMax: 1.7, push: 0.32, pushBlock: 0.24, guard: 34, hitstop: 14, lunge: 0.15 },
};
/** The traveller: a long thin sword, quicker than anybody, with little weight behind it. */
const TRAVELLER_MOVES: Record<MoveId, Move> = {
  ...M,
  light1:  { ...M.light1,  startup: 8,  recovery: 12, damage: 8,  reach: 2.05, lunge: 0.05 },
  light2:  { ...M.light2,  startup: 9,  recovery: 12, damage: 9,  reach: 2.05,  lunge: 0.055 },
  light3:  { ...M.light3,  startup: 11, recovery: 25, damage: 14, reach: 2.3,  lunge: 0.08 },
  heavy:   { ...M.heavy,   startup: 21, recovery: 28, damage: 17, reach: 2.25,  guard: 20 },
  blink:   { ...M.blink,   startup: 20, active: 4,  recovery: 30, damage: 17, reach: 2.05, stamina: 14, guard: 14 },
};
/** The iron eater: claws, a trunk that lifts people, a pound that runs along the floor, and a blind charge. */
const BEAST_MOVES: Record<MoveId, Move> = {
  ...M,
  light1:  { ...M.light1,  startup: 20, active: 5,  recovery: 24, damage: 11, chip: 1, reach: 2.1, yMin: 1.12, yMax: 2.4, hitstun: 25, blockstun: 16, push: 0.16, pushBlock: 0.12, guard: 13, hitstop: 9,  lunge: 0.035 },
  light2:  { ...M.light2,  startup: 19, active: 5,  recovery: 26, damage: 11, chip: 1, reach: 2.15, yMin: 0.2,  yMax: 2.4, hitstun: 27, blockstun: 16, push: 0.16, pushBlock: 0.12, guard: 13, hitstop: 9,  lunge: 0.035 },
  light3:  { ...M.light3,  startup: 25, active: 6,  recovery: 37, damage: 16, chip: 2, reach: 2.2, yMin: 0.4,  yMax: 2.3, blockstun: 19, push: 0.24, pushBlock: 0.17, guard: 19, hitstop: 11, knockdown: true, lunge: 0.05 },
  heavy:   { ...M.heavy,   startup: 38, active: 6,  recovery: 44, damage: 22, chip: 4, reach: 4.2, yMin: 0,    yMax: 0.55, blockstun: 22, push: 0.16, pushBlock: 0.16, guard: 34, hitstop: 14, lunge: 0.01 },
  kick:    { ...M.kick,    startup: 18, active: 5,  recovery: 28, damage: 9,  reach: 1.7, yMin: 0,    yMax: 1.8, push: 0.38, pushBlock: 0.28, guard: 20, hitstop: 9 },
  grab:    { ...M.grab,    startup: 24, active: 4,  recovery: 38, damage: 21, reach: 2.1, yMin: 0.4,  yMax: 1.7, lunge: 0.03 },
  special: { ...M.special, startup: 34, active: 58, recovery: 38, damage: 24, chip: 6, reach: 1.5, yMin: 0,    yMax: 2.2, push: 0.34, pushBlock: 0.26, guard: 40, hitstop: 16, lunge: 0.17 },
};
/** The red giant: a studded iron club, and a leap that ends where you stood. */
const REDGIANT_MOVES: Record<MoveId, Move> = {
  ...M,
  light1:  { ...M.light1,  startup: 19, active: 5,  recovery: 22, damage: 11, chip: 1, reach: 2.8, yMin: 1.12, yMax: 2.5, hitstun: 25, blockstun: 16, push: 0.14, pushBlock: 0.12, guard: 13, hitstop: 9,  lunge: 0.035 },
  light2:  { ...M.light2,  startup: 17, active: 5,  recovery: 24, damage: 11, chip: 1, reach: 2.8, yMin: 0.2,  yMax: 2.5, hitstun: 27, blockstun: 16, push: 0.14, pushBlock: 0.12, guard: 14, hitstop: 9,  lunge: 0.04 },
  light3:  { ...M.light3,  startup: 23, active: 6,  recovery: 34, damage: 16, chip: 2, reach: 3.0, yMin: 0.4,  yMax: 2.2, blockstun: 19, push: 0.24, pushBlock: 0.17, guard: 18, hitstop: 12, knockdown: true, lunge: 0.055 },
  heavy:   { ...M.heavy,   startup: 36, active: 6,  recovery: 40, damage: 25, chip: 5, reach: 2.9, yMin: 0,    yMax: 3.0, blockstun: 23, push: 0.18, pushBlock: 0.18, guard: 38, hitstop: 14, lunge: 0.025 },
  kick:    { ...M.kick,    startup: 17, active: 5,  recovery: 26, damage: 9,  reach: 2.0, yMin: 0.2,  yMax: 1.9, push: 0.38, pushBlock: 0.28, guard: 20, hitstop: 9 },
  grab:    { ...M.grab,    startup: 22, active: 4,  recovery: 35, damage: 22, reach: 1.8, yMin: 0.3,  yMax: 2.0, lunge: 0.04 },
  special: { ...M.special, startup: 32, active: 16, recovery: 40, damage: 33, chip: 9, reach: 2.5, yMin: 0.2,  yMax: 2.4, push: 0.28, pushBlock: 0.22, guard: 42, hitstop: 16, lunge: 0.14 },
  // Startup is the crouch before the leap. The shock runs along the floor to both sides when he lands.
  meteor:  { ...M.meteor,  startup: 26, active: 6,  recovery: 50, damage: 20, chip: 4, reach: 2.4, yMin: 0,    yMax: 0.75, blockstun: 22, push: 0.18, pushBlock: 0.18, stamina: 18, guard: 32, hitstop: 14, lunge: 0.24 },
};
/** The same blows from an angry man: less warning, less rest. */
const hasty = (moves: Record<MoveId, Move>) => Object.fromEntries(Object.entries(moves).map(([id, mv]) => [id, { ...mv, startup: Math.round(mv.startup * 0.8), recovery: Math.round(mv.recovery * 0.88) }])) as Record<MoveId, Move>;

export interface BuildRules {
  moves: Record<MoveId, Move>;
  /** Share of the damage that gets through. */
  taken: number;
  /** Damage that makes him stagger, and how fast it wears off per frame. */
  poise: number; poiseBack: number; toppleFrames: number; parryStagger: number;
  walk: number; hurtHalf: number; height: number; width: number;
  /** How far out and how high he holds someone he has picked up. */
  carryOut: number; carryUp: number;
  /** Can jump, duck, roll and throw his weapon. */
  nimble: boolean;
  /** What happens to someone who tries to lift him. */
  lift: 'yes' | 'no' | 'reversal';
  /** Nobody can jump over him below this height. */
  over: number;
  /** Small cuts do not stop him: always, only in the middle of a blow, or never. */
  steady: 'always' | 'attacking' | 'never';
  /** Meter the special move costs. */
  rush: number;
  /** How far in front of him his heavy blow shakes the floor. */
  quake?: number;
  /** Blows that are worse for his balance than their damage. */
  weak?: Partial<Record<MoveId, number>>;
  /** Can turn any roll into a strike from behind. */
  fade?: boolean;
  /** Frames he needs to turn round, and how much more he suffers from behind. */
  turn?: number; back?: number;
  /** Frames he keeps a sword he has caught. */
  snatch: number;
  /** His special is a run that ends at the first person or at the edge of the place, where it dazes him this long. */
  crash?: number;
  /** Jumps at the enemy with 'meteor'. */
  leap?: boolean;
  /** Health at which he loses his temper, the blows he uses then, and the share of damage that gets through. */
  anger?: number; angry?: Record<MoveId, Move>; angryTaken?: number;
}
const PERSON = { poise: 0, poiseBack: 0, toppleFrames: 0, nimble: true, lift: 'yes', over: 1.2, steady: 'never', rush: RULES.meter, snatch: 0 } as const;
const HULK = { nimble: false, lift: 'no', over: 3, steady: 'always', rush: RULES.meter, snatch: 0 } as const;
export const BUILDS: Record<Build, BuildRules> = {
  human: { ...PERSON, moves: MOVES, taken: 1, parryStagger: RULES.parryStagger, walk: 1, hurtHalf: RULES.hurtHalf, height: RULES.standHeight, width: RULES.bodyWidth, carryOut: 1, carryUp: 1.35 },
  wrestler: { moves: WRESTLER_MOVES, taken: 0.72, poise: 26, poiseBack: 0.1, toppleFrames: 56, parryStagger: 56, walk: 0.92, hurtHalf: 0.45, height: 2.15, width: 1.15, carryOut: 1.2, carryUp: 1.75,
    nimble: false, lift: 'reversal', over: 1.5, steady: 'attacking', rush: 60, snatch: 0, weak: { kick: 5 } },
  traveller: { ...PERSON, moves: TRAVELLER_MOVES, taken: 1.1, parryStagger: 58, walk: 1.12, hurtHalf: RULES.hurtHalf, height: 1.85, width: RULES.bodyWidth, carryOut: 1, carryUp: 1.35, fade: true },
  beast: { ...HULK, moves: BEAST_MOVES, taken: 0.5, poise: 32, poiseBack: 0.05, toppleFrames: 60, parryStagger: 62, walk: 0.72, hurtHalf: 0.72, height: 2.8, width: 1.75, carryOut: 1.75, carryUp: 2.2,
    rush: 45, quake: 1.7, turn: 30, back: 2.1, snatch: 210, crash: 75 },
  redgiant: { ...HULK, moves: REDGIANT_MOVES, taken: 0.85, poise: 25, poiseBack: 0.04, toppleFrames: 66, parryStagger: 62, walk: 0.95, hurtHalf: 0.6, height: 3, width: 1.55, carryOut: 1.6, carryUp: 2.6,
    quake: 2.0, leap: true, anger: 45, angry: hasty(REDGIANT_MOVES), angryTaken: 1.05 },
  giant: { ...HULK, moves: GIANT_MOVES, taken: 0.6, poise: 34, poiseBack: 0.05, toppleFrames: 62, parryStagger: 70, walk: 0.85, hurtHalf: 0.75, height: 3.5, width: 1.9, carryOut: 1.9, carryUp: 3.1, quake: 2.4 },
};
