export type MoveId = 'light1' | 'light2' | 'light3' | 'heavy' | 'kick' | 'dive' | 'grab' | 'special'
  | 'meteor' | 'throw' | 'blink' | 'airkick' | 'smash';
/** Who is fighting. 'human' is the hero and the rival, 'giant' is the warlord. What each of them can do is in BUILDS. */
export type Build = 'human' | 'wrestler' | 'traveller' | 'beast' | 'redgiant' | 'giant';
export type Action = 'light' | 'heavy' | 'kick' | 'dodge' | 'grab' | 'special' | 'throw' | 'meteor';
export type StateId =
  | 'idle' | 'walk' | 'crouch' | 'block' | 'air' | 'dodge' | 'attack' | 'slam' | 'grabbed'
  | 'hitstun' | 'blockstun' | 'stagger' | 'down' | 'getup' | 'ko' | 'win'
  | 'doomed' | 'finish';

/** Directions, block and attackHeld are levels. The actions are true only on the step they are pressed. */
export interface Input {
  left: boolean; right: boolean; up: boolean; down: boolean;
  block: boolean; attackHeld: boolean;
  light: boolean; heavy: boolean; kick: boolean; dodge: boolean; grab: boolean; special: boolean; throw: boolean;
}

export interface Fighter {
  build: Build;
  /** How much more a big fighter can take before he staggers. Unused for humans. */
  poise: number;
  /** Hurt so badly that he fights wildly. Only the red giant does. */
  angry: boolean;
  /** Frames the enemy has been at his back. Big ones need time to turn round. */
  behind: number;
  x: number; y: number; vx: number; vy: number;
  prevX: number; prevY: number;
  facing: 1 | -1;
  state: StateId; frame: number; stun: number;
  move: MoveId | null;
  /** Goes up once per attack, so an observer can tell two attacks apart. */
  attackId: number;
  hasHit: boolean; connected: boolean;
  hp: number; stamina: number; meter: number; staminaDelay: number;
  blockHeld: boolean; blockFrames: number; parryLock: number; heldFrames: number;
  comboTaken: number;
  buffer: Action | null; bufferLeft: number;
  /** False while the sword is away after a throw. */
  armed: boolean;
  /** Frames left in which a click becomes a shadow strike. */
  perfectLeft: number;
  downHeld: boolean;
}

export type EventType =
  | 'swing' | 'hit' | 'block' | 'parry' | 'guardbreak' | 'slam' | 'grab' | 'tech' | 'jump' | 'land'
  | 'dodge' | 'special' | 'tired' | 'ko' | 'round' | 'fight' | 'roundEnd' | 'matchEnd'
  | 'quake' | 'throw' | 'recall' | 'catch' | 'stick' | 'perfect' | 'blink'
  | 'topple' | 'tooheavy' | 'reversal' | 'snatch' | 'crash' | 'rage'
  | 'lastcut' | 'flick' | 'dash' | 'click' | 'latecut';

export interface GameEvent {
  type: EventType; who: 0 | 1 | -1; x: number; y: number;
  move?: MoveId; damage?: number; combo?: number; counter?: boolean;
}

/** A thrown sword: flying out, stuck in the floor, caught by the enemy, or flying back. */
export interface Blade {
  x: number; y: number; prevX: number; prevY: number; dir: 1 | -1;
  /** 'smash' was hurled down out of the air and flies along vx and vy until it meets the floor. */
  move: 'throw' | 'smash'; vx: number; vy: number;
  phase: 'out' | 'stuck' | 'held' | 'back'; age: number; travelled: number; hasHit: boolean;
}

export type FinishStyle = 'sheathe' | 'delayed' | 'backturn';
export interface Finish { style: FinishStyle; winner: 0 | 1; fromX: number; toX: number }

export type Phase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd';

export interface Match {
  fighters: [Fighter, Fighter];
  phase: Phase; phaseFrame: number;
  round: number; wins: [number, number];
  /** Frames left in the round. */
  timer: number;
  hitstop: number;
  /** Winner of the last round: 0, 1, or -1 for a draw. null before any round ends. */
  roundWinner: 0 | 1 | -1 | null;
  events: GameEvent[];
  blades: [Blade | null, Blade | null];
  finish: Finish | null;
  /** The blow that landed last, which decides the finisher. */
  lastBlow: { move: MoveId; standing: boolean } | null;
}
