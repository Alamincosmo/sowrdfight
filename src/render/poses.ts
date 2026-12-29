import { MOVES, RULES } from '../sim/moves';
import { moveLength, movesOf } from '../sim/match';
import type { Build, Fighter, FinishStyle, MoveId } from '../sim/types';

/**
 * Joint angles in radians. Limbs hang straight down at 0 and swing forward when positive.
 * R is the sword side. "roll" turns the whole body around the hips.
 */
export interface Pose {
  hipY: number; roll: number; lean: number; twist: number; head: number;
  shR: number; shRy: number; elR: number; blade: number;
  /** Lifts the sword arm out to the side. */
  wide: number;
  shL: number; shLy: number; elL: number;
  legR: number; kneeR: number; legL: number; kneeL: number;
  /** How much the left hand holds the handle: 1 is a two-handed grip, 0 leaves the arm free. */
  two: number;
}

const GUARD: Pose = {
  hipY: 0.87, roll: 0, lean: -0.15, twist: -0.28, head: 0.13,
  shR: 0.42, shRy: 0.3, elR: 1.05, blade: 0.95, wide: 0,
  shL: 0.35, shLy: 0.1, elL: 1.35,
  legR: -0.31, kneeR: -0.48, legL: 0.54, kneeL: -0.62,
  two: 1,
};
const p = (o: Partial<Pose>): Pose => ({ ...GUARD, ...o });
/** The same, with the left hand off the handle and the sword arm straight ahead. */
const one = (o: Partial<Pose>): Pose => ({ ...GUARD, two: 0, shRy: 0, ...o });

const CROUCH = p({ hipY: 0.52, lean: -0.42, legR: 0.55, kneeR: -1.75, legL: 1.25, kneeL: -1.6, shR: 0.62, elR: 1.15, blade: 0.9 });
const BLOCK = p({ hipY: 0.84, lean: 0.08, twist: 0.1, shR: 1.15, shRy: 0.35, elR: 0.75, blade: 1.35, shL: 1.05, shLy: -0.1, elL: 1.25, legR: -0.5, kneeR: -0.35, legL: 0.45, kneeL: -0.6 });
const HURT = one({ hipY: 0.82, lean: 0.42, twist: 0.35, head: 0.4, shR: -0.4, elR: 0.7, blade: 0.4, shL: -0.3, elL: 0.8, legR: -0.2, kneeR: -0.5, legL: 0.35, kneeL: -0.7 });
const DAZED = one({ hipY: 0.76, lean: -0.38, head: -0.45, shR: 0.1, elR: 0.3, blade: 0.45, shL: 0.15, elL: 0.35, legR: -0.25, kneeR: -0.65, legL: 0.4, kneeL: -0.8 });
const LYING = one({ hipY: 0.17, roll: Math.PI / 2, lean: 0, twist: 0, head: 0, shR: 0.5, shRy: -0.9, elR: 0.2, blade: 0.45, shL: 0.4, shLy: 0.9, elL: 0.3, legR: 0.12, kneeR: -0.15, legL: 0.3, kneeL: -0.5 });
const CARRIED = one({ hipY: 0.5, roll: Math.PI / 2, lean: 0.35, twist: 0, head: 0.4, shR: 0.7, elR: 0.3, blade: 0.5, shL: 0.7, elL: 0.3, legR: 0.35, kneeR: -0.6, legL: 0.6, kneeL: -0.8 });
const RISE = one({ hipY: 0.5, lean: -0.6, legR: -0.5, kneeR: -1.5, legL: 1.35, kneeL: -1.5, shR: 0.4, elR: 0.6 });
const JUMP = p({ hipY: 0.98, lean: -0.12, legR: 0.25, kneeR: -1.2, legL: 0.95, kneeL: -1.35, shR: 0.7, elR: 1.0, shL: 0.9, elL: 0.8 });
const LEAP = p({ hipY: 1.0, lean: -0.05, twist: -0.1, head: 0.15, legR: -0.4, kneeR: -0.45, legL: 1.25, kneeL: -1.45, shR: 0.95, elR: 1.0, blade: 1.0 });
const DROP = p({ hipY: 0.98, lean: -0.2, head: -0.1, legR: 0.05, kneeR: -0.55, legL: 0.75, kneeL: -0.7, shR: 0.88, elR: 1.0, blade: 0.8 });
/** Knees give way for a moment after a landing. */
export const LAND = p({ hipY: 0.6, lean: -0.42, head: 0.25, legR: 0.2, kneeR: -1.45, legL: 1.1, kneeL: -1.35, shR: 0.35, elR: 1.1, blade: 0.85 });
/** Rolling: the sword points out to the side, where the floor and the legs cannot meet it. */
const TUCK = one({ hipY: 0.48, lean: -1.0, head: -0.6, legR: 1.7, kneeR: -2.2, legL: 1.9, kneeL: -2.2, shR: 0.55, shRy: -1.32, elR: 0.6, blade: 0.42, shL: 1.1, elL: 1.6 });
const DOOMED = one({ hipY: 0.88, lean: 0.06, twist: 0.1, head: -0.25, shR: 0.15, elR: 0.35, blade: 0.45, shL: 0.1, elL: 0.3, legR: -0.25, kneeR: -0.15, legL: 0.3, kneeL: -0.3 });
const FALLING = p({ hipY: 0.86, lean: 0.12, head: -0.15, shR: 2.75, shRy: 0.3, elR: 0.85, blade: 0.75, legR: 0.7, kneeR: -1.7, legL: 1.25, kneeL: -1.75 });
const CRASH = p({ hipY: 0.5, lean: -0.72, head: 0.35, shR: 1.36, shRy: 0.3, elR: 0.18, blade: 0.42, legR: -0.65, kneeR: -1.3, legL: 1.28, kneeL: -1.55 });
const FLICK_UP = one({ hipY: 0.92, twist: -0.3, lean: 0.05, shR: 2.3, shRy: -0.5, elR: 0.5, blade: 0.3, shL: 0.1, elL: 0.5 });
const FLICK_DOWN = one({ hipY: 0.88, twist: 0.1, lean: -0.08, shR: 0.75, shRy: -0.75, elR: 0.05, blade: 0.0, shL: 0.1, elL: 0.6 });
const SHEATHED = one({ hipY: 0.92, twist: 0.12, lean: -0.05, head: -0.18, shR: 0.25, elR: 0.7, blade: 1.2, shL: -0.15, elL: 0.75, legR: -0.2, kneeR: -0.08, legL: 0.24, kneeL: -0.12 });
const LOWERED = one({ hipY: 0.94, twist: 0, lean: 0.03, head: -0.12, shR: 0.02, shRy: -0.35, elR: 0.12, blade: 0.45, shL: -0.05, elL: 0.2, legR: -0.16, kneeR: -0.04, legL: 0.2, kneeL: -0.08 });
const WIN = one({ hipY: 0.95, lean: 0.06, twist: 0, head: 0.1, shR: 2.4, elR: 0.25, blade: 0.42, shL: 0.1, elL: 0.9, legR: -0.12, kneeR: -0.02, legL: 0.16, kneeL: -0.05 });

interface Keys { wind: Pose; strike: Pose }
const KEYS: Record<MoveId, Keys> = {
  // Flat cut across at chest height, swept round the front.
  light1: {
    wind: one({ twist: -0.85, lean: 0.05, shR: 1.4, shRy: -1.75, elR: 0.35, blade: 0.1, shL: 0.7 }),
    strike: one({ hipY: 0.84, twist: 0.45, lean: -0.22, shR: 1.5, shRy: -0.1, elR: 0.05, blade: 0.05, shL: -0.4, elL: 0.9, legR: -0.7, kneeR: -0.15, legL: 0.7, kneeL: -0.7 }),
  },
  // Rising backhand.
  light2: {
    wind: one({ hipY: 0.78, twist: 0.75, lean: -0.3, shR: 0.85, shRy: 0.8, elR: 0.6, blade: 0.45, shL: -0.2, elL: 0.8, legR: -0.6, kneeR: -0.5, legL: 0.75, kneeL: -0.95 }),
    strike: one({ hipY: 0.93, twist: -0.45, lean: 0.12, shR: 1.95, shRy: -0.15, elR: 0.1, blade: 0.15, shL: -0.2, elL: 0.6, legR: -0.6, kneeR: -0.05, legL: 0.6, kneeL: -0.5 }),
  },
  // Long lunge.
  light3: {
    wind: one({ hipY: 0.8, twist: -0.8, lean: 0.12, shR: -0.75, shRy: 0.45, elR: 1.95, blade: 0.4, wide: 0.55, shL: 1.3, elL: 0.3, legR: -0.25, kneeR: -0.8, legL: 0.35, kneeL: -0.7 }),
    strike: one({ hipY: 0.68, twist: 0.35, lean: -0.35, shR: 1.75, elR: 0.05, blade: 0.08, shL: -1.0, elL: 0.3, legR: -1.0, kneeR: -0.05, legL: 1.15, kneeL: -1.15 }),
  },
  // Two hands over the head and down to the floor.
  heavy: {
    wind: p({ hipY: 0.94, twist: -0.2, lean: 0.38, head: 0.2, shR: 2.9, elR: 0.9, blade: 0.7, shL: 2.8, elL: 1.0, legR: -0.4, kneeR: -0.2, legL: 0.6, kneeL: -0.8 }),
    strike: p({ hipY: 0.64, twist: 0.1, lean: -0.72, head: 0.3, shR: 1.3, elR: 0.1, blade: 0.45, shL: 1.3, elL: 0.3, legR: -0.95, kneeR: -0.25, legL: 1.1, kneeL: -1.25 }),
  },
  kick: {
    wind: p({ lean: 0.1, legR: 1.2, kneeR: -1.7, legL: 0.02, kneeL: -0.15, shL: 0.7 }),
    strike: p({ hipY: 0.93, twist: 0.3, lean: 0.55, legR: 1.75, kneeR: -0.02, legL: -0.12, kneeL: -0.05, shR: 0.35, elR: 1.35, blade: 1.1 }),
  },
  dive: {
    wind: p({ hipY: 0.98, lean: 0.2, shR: 2.7, elR: 0.8, blade: 0.4, shL: 2.4, elL: 0.8, legR: 0.4, kneeR: -1.5, legL: 1.1, kneeL: -1.5 }),
    strike: p({ hipY: 0.72, lean: -0.6, shR: 1.25, elR: 0.12, blade: 0.42, shL: 0.9, elL: 0.3, legR: -0.7, kneeR: -0.8, legL: 1.1, kneeL: -1.2 }),
  },
  grab: {
    wind: one({ hipY: 0.72, lean: -0.1, shR: 0.3, shRy: -0.9, elR: 0.9, blade: 1.2, shL: 0.3, shLy: 0.9, elL: 0.9, legR: -0.4, kneeR: -0.8, legL: 0.6, kneeL: -1.0 }),
    strike: one({ hipY: 0.74, twist: 0, lean: -0.5, shR: 1.6, shRy: 0.1, elR: 0.35, blade: 1.5, shL: 1.6, shLy: -0.1, elL: 0.35, legR: -0.75, kneeR: -0.4, legL: 0.85, kneeL: -1.0 }),
  },
  // Only the recovery uses these; meteorPose draws the flip and the fall.
  meteor: { wind: FALLING, strike: CRASH },
  throw: {
    wind: one({ hipY: 0.86, twist: -0.9, lean: 0.25, shR: 2.7, shRy: -0.5, elR: 1.1, blade: 0.5, shL: 1.4, elL: 0.2, legR: -0.5, kneeR: -0.4, legL: 0.6, kneeL: -0.5 }),
    strike: one({ hipY: 0.8, twist: 0.7, lean: -0.4, shR: 1.55, shRy: 0.1, elR: 0.02, blade: 0, shL: -0.6, elL: 0.6, legR: -0.85, kneeR: -0.1, legL: 0.85, kneeL: -0.9 }),
  },
  blink: {
    wind: one({ hipY: 0.6, twist: -0.9, lean: -0.3, shR: 0.4, shRy: -1.7, elR: 0.6, blade: 0.4, shL: 0.6, legR: -0.6, kneeR: -0.8, legL: 0.9, kneeL: -1.3 }),
    strike: one({ hipY: 0.74, twist: 0.5, lean: -0.3, shR: 1.55, shRy: 0, elR: 0.05, blade: 0.05, shL: -0.7, elL: 0.6, legR: -0.95, kneeR: -0.1, legL: 0.95, kneeL: -1.0 }),
  },
  // One leg out like a spear, the other tucked under, the sword trailing behind.
  airkick: {
    wind: one({ hipY: 0.98, twist: -0.35, lean: -0.1, head: 0.1, shR: 0.2, shRy: -1.4, elR: 0.7, blade: 0.4, shL: 1.0, elL: 1.2, legR: 1.55, kneeR: -2.1, legL: 0.9, kneeL: -1.7 }),
    strike: one({ hipY: 0.98, twist: 0.45, lean: 0.62, head: -0.42, shR: -0.8, shRy: -1.1, elR: 0.12, blade: 0.1, shL: 0.95, shLy: 0.1, elL: 0.75, legR: 1.12, kneeR: -0.02, legL: 0.75, kneeL: -2.15 }),
  },
  // Bent back like a bow with the sword behind the head, then folded over the throw.
  smash: {
    wind: one({ hipY: 1.0, twist: -0.75, lean: 0.42, head: -0.3, shR: 2.95, shRy: -0.25, elR: 1.15, blade: 0.6, shL: 1.9, shLy: 0.1, elL: 0.15, legR: -0.55, kneeR: -1.6, legL: 0.55, kneeL: -1.9 }),
    strike: one({ hipY: 0.96, twist: 0.75, lean: -0.8, head: 0.35, shR: 0.95, shRy: 0.15, elR: 0.04, blade: 0, shL: -0.9, elL: 0.5, legR: 0.5, kneeR: -1.1, legL: 1.3, kneeL: -1.5 }),
  },
  special: {
    wind: one({ hipY: 0.62, twist: -1.1, lean: -0.15, shR: -0.7, shRy: 0.45, elR: 1.9, blade: 0.35, wide: 0.6, shL: 1.5, elL: 0.1, legR: -0.7, kneeR: -0.7, legL: 0.95, kneeL: -1.35 }),
    strike: one({ hipY: 0.66, twist: 0.45, lean: -0.55, shR: 1.95, elR: 0.02, blade: 0.05, shL: -1.3, elL: 0.1, legR: -1.15, kneeR: -0.05, legL: 1.2, kneeL: -1.2 }),
  },
};
/** The giant swings down at someone half his height, so his blows end lower. */
const GIANT_KEYS: Partial<Record<MoveId, Keys>> = {
  light1: { wind: KEYS.light1.wind, strike: { ...KEYS.light1.strike, shR: 1.42, lean: -0.36 } },
  light2: { wind: { ...KEYS.light2.wind, shR: 1.2, shRy: 0.75, elR: 0.35 }, strike: KEYS.light2.strike },
  heavy: { wind: KEYS.heavy.wind, strike: { ...KEYS.heavy.strike, shR: 1.6 } },
  light3: { wind: { ...KEYS.light3.wind, shR: -0.75, shRy: -0.9, elR: 1.5, wide: 0 }, strike: { ...KEYS.light3.strike, shR: 1.6, lean: -0.38 } },
  special: { wind: { ...KEYS.special.wind, shRy: -0.7, elR: 1.75, blade: 0.75, wide: 0 }, strike: { ...KEYS.special.strike, shR: 1.9, lean: -0.5 } },
  kick: { wind: { ...KEYS.kick.wind, legR: 1.0 }, strike: { ...KEYS.kick.strike, legR: 1.2, lean: 0.35 } },
  grab: { wind: KEYS.grab.wind, strike: { ...KEYS.grab.strike, lean: -0.75, shR: 1.6, shL: 1.45 } },
};
/** With a long mace he lies with it above his head and stands beaten with it behind him, clear of the winner. */
const GIANT_LYING = { ...LYING, shR: 2.5, shRy: -0.3 }, GIANT_DOOMED = { ...DOOMED, shR: -0.95, elR: 0.05, blade: 0.4 }, GIANT_DAZED = { ...DAZED, shR: -0.5, elR: 0.05, blade: 0.4 };
const HOIST = one({ hipY: 0.88, twist: 0, lean: 0.12, head: 0.3, shR: 2.95, shRy: -0.15, elR: 0.15, blade: 1.45, shL: 2.95, shLy: 0.15, elL: 0.15, legR: -0.35, kneeR: -0.2, legL: 0.4, kneeL: -0.35 });
const SMASH = one({ hipY: 0.6, twist: 0, lean: -0.95, shR: 1.2, shRy: -0.15, elR: 0.1, blade: 1.45, shL: 1.0, elL: 0.1, legR: -0.7, kneeR: -0.6, legL: 0.95, kneeL: -1.3 });


/** How one kind of fighter stands, and every pose in which he is not like the hero. */
interface Manner { guard: Pose; keys: Partial<Record<MoveId, Keys>>; block?: Pose; dazed?: Pose; lying?: Pose; doomed?: Pose; win?: Pose; hoist?: Pose; smash?: Pose; crouched?: Pose; leaping?: Pose; landing?: Pose }

// The wrestler: low and wide, the club over his shoulder, the other hand open and reaching.
const WRESTLER = one({ hipY: 0.8, lean: -0.3, twist: -0.2, head: 0.24, shR: 0.42, shRy: -0.35, elR: 1.35, blade: 0.8, shL: 0.95, shLy: 0.3, elL: 0.7, legR: -0.42, kneeR: -0.55, legL: 0.64, kneeL: -0.85 });
const w = (o: Partial<Pose>): Pose => ({ ...WRESTLER, ...o });
const wrestler: Manner = {
  guard: WRESTLER, block: w({ twist: 0.05, lean: 0.02, shR: 1.35, shRy: 0.35, elR: 1.0, blade: 1.2, shL: 1.35, shLy: -0.15, elL: 1.2, two: 1 }),
  keys: {
    light1: { wind: w({ twist: -0.9, lean: -0.05, shR: 1.35, shRy: -1.65, elR: 0.75, blade: 0.7, shL: 1.1, elL: 0.5 }), strike: w({ hipY: 0.78, twist: 0.5, lean: -0.36, shR: 1.42, shRy: -0.05, elR: 0.12, blade: 0.2, shL: -0.3, shLy: 0.2, elL: 1.0, legR: -0.75, kneeR: -0.2, legL: 0.75, kneeL: -0.8 }) },
    // A slap with the open left hand, as wide as a door.
    light2: { wind: w({ twist: 0.75, lean: -0.1, shL: 1.25, shLy: 1.45, elL: 0.9 }), strike: w({ hipY: 0.78, twist: -0.7, lean: -0.42, shL: 1.55, shLy: 0, elL: 0.05, legL: 0.95, kneeL: -0.75, legR: -0.75, kneeR: -0.2 }) },
    light3: { wind: w({ hipY: 0.7, twist: -0.95, lean: -0.3, shR: 0.55, shRy: -1.1, elR: 0.6, blade: 0.8, shL: 1.0 }), strike: w({ hipY: 0.88, twist: 0.6, lean: 0.05, shR: 1.85, shRy: 0.05, elR: 0.15, blade: 0.3, shL: -0.6, elL: 0.5, legR: -0.85, kneeR: -0.1, legL: 0.85, kneeL: -0.75 }) },
    heavy: { wind: w({ hipY: 0.92, twist: -0.15, lean: 0.35, head: 0.15, shR: 2.75, shRy: 0.15, elR: 1.0, blade: 0.95, shL: 2.6, elL: 1.0, two: 1, legR: -0.4, kneeR: -0.2, legL: 0.6, kneeL: -0.8 }), strike: w({ hipY: 0.62, twist: 0.05, lean: -0.75, head: 0.35, shR: 1.38, shRy: 0.2, elR: 0.12, blade: 0.45, shL: 1.3, elL: 0.3, two: 1, legR: -0.9, kneeR: -0.3, legL: 1.05, kneeL: -1.25 }) },
    kick: { wind: w({ lean: 0.05, legR: 1.25, kneeR: -1.8, legL: 0.05, kneeL: -0.25 }), strike: w({ hipY: 0.84, twist: 0.25, lean: 0.35, legR: 1.35, kneeR: -0.05, legL: -0.1, kneeL: -0.15 }) },
    grab: { wind: w({ hipY: 0.66, lean: -0.35, twist: 0, shR: 0.9, shRy: -1.15, elR: 0.6, blade: 1.5, shL: 0.95, shLy: 1.15, elL: 0.55, legR: -0.55, kneeR: -0.8, legL: 0.75, kneeL: -1.15 }), strike: w({ hipY: 0.66, twist: 0, lean: -0.72, head: 0.5, shR: 1.6, shRy: 0.05, elR: 0.3, blade: 1.5, shL: 1.65, shLy: -0.05, elL: 0.25, legR: -0.95, kneeR: -0.3, legL: 1.0, kneeL: -1.1 }) },
    // The charge: his left shoulder in front, the club trailing. The rig runs his legs.
    special: { wind: w({ hipY: 0.62, twist: -0.6, lean: -0.55, head: 0.45, shR: -0.6, shRy: -0.3, elR: 0.7, blade: 0.6, shL: 0.7, elL: 1.9, legR: -0.7, kneeR: -0.7, legL: 0.9, kneeL: -1.4 }), strike: w({ hipY: 0.7, twist: -0.95, lean: -0.85, head: 0.6, shR: -0.75, shRy: -0.4, elR: 0.6, blade: 0.6, shL: 0.95, shLy: -0.25, elL: 2.0 }) },
  },
  dazed: { ...DAZED, shR: -0.35, elR: 0.1, blade: 0.45 }, lying: { ...LYING, shR: 2.4, shRy: -0.35 }, doomed: { ...DOOMED, shR: -0.7, elR: 0.1, blade: 0.4 },
  // He laughs with both arms wide.
  win: one({ hipY: 0.86, lean: 0.22, twist: 0.25, head: 0.3, shR: 1.35, shRy: -1.5, elR: 0.45, blade: 0.75, shL: 1.5, shLy: 1.3, elL: 0.6, legR: -0.4, kneeR: -0.3, legL: 0.45, kneeL: -0.45 }),
};
// The traveller: upright, side on, the long sword low in front and the other hand behind his back.
const TRAVELLER = one({ hipY: 0.9, lean: -0.04, twist: -0.6, head: 0.04, shR: 0.12, shRy: -0.15, elR: 0.42, blade: 0.5, shL: -0.45, shLy: -0.1, elL: 1.25, legR: -0.3, kneeR: -0.28, legL: 0.42, kneeL: -0.4 });
const traveller: Manner = {
  guard: TRAVELLER, keys: {
    // A thrust from the hip instead of a cut across.
    light1: { wind: one({ hipY: 0.84, twist: -0.9, lean: 0, shR: 0.1, shRy: -0.1, elR: 1.3, blade: 0.4, shL: 0.6, elL: 0.8 }), strike: one({ hipY: 0.8, twist: 0.5, lean: -0.28, shR: 1.5, shRy: 0, elR: 0.03, blade: 0.06, shL: -0.7, elL: 0.8, legR: -0.85, kneeR: -0.1, legL: 0.9, kneeL: -0.85 }) },
    light2: { wind: { ...KEYS.light2.wind, shR: 1.05, shLy: 0.2 }, strike: KEYS.light2.strike },
  }, win: one({ hipY: 0.93, lean: 0.02, twist: -0.5, head: -0.12, shR: 0.1, shRy: -0.5, elR: 0.15, blade: 0.45, shL: -0.4, elL: 1.2, legR: -0.16, kneeR: -0.05, legL: 0.2, kneeL: -0.1 }),
};
// The iron eater: bent forward, claws hanging open in front of him.
const BEAST = one({ hipY: 0.8, lean: -0.34, twist: -0.12, head: 0.3, shR: 0.6, shRy: -0.35, elR: 0.75, blade: 1.0, shL: 0.75, shLy: 0.35, elL: 0.85, legR: -0.4, kneeR: -0.5, legL: 0.55, kneeL: -0.75 });
const b = (o: Partial<Pose>): Pose => ({ ...BEAST, ...o });
const beast: Manner = {
  guard: BEAST, block: b({ hipY: 0.76, lean: -0.15, head: 0, twist: 0, shR: 1.45, shRy: 0.35, elR: 1.35, shL: 1.45, shLy: -0.35, elL: 1.35 }),
  keys: {
    light1: { wind: b({ twist: -0.8, lean: -0.05, shR: 1.8, shRy: -1.3, elR: 1.1 }), strike: b({ hipY: 0.74, twist: 0.6, lean: -0.55, shR: 1.4, shRy: 0.15, elR: 0.2, shL: -0.2, elL: 0.9, legR: -0.75, kneeR: -0.2, legL: 0.8, kneeL: -0.85 }) },
    light2: { wind: b({ twist: 0.8, lean: -0.05, shL: 1.8, shLy: 1.3, elL: 1.1 }), strike: b({ hipY: 0.74, twist: -0.65, lean: -0.55, shL: 1.35, shLy: -0.1, elL: 0.2, shR: -0.1, elR: 0.9, legR: -0.75, kneeR: -0.2, legL: 0.95, kneeL: -0.85 }) },
    // Both claws up from below, with the trunk.
    light3: { wind: b({ hipY: 0.66, twist: 0, lean: -0.75, head: 0.35, shR: -0.35, shRy: -0.4, elR: 0.7, shL: -0.35, shLy: 0.4, elL: 0.7, legR: -0.5, kneeR: -0.85, legL: 0.85, kneeL: -1.4 }), strike: b({ hipY: 0.88, twist: 0, lean: 0.02, head: 0.4, shR: 1.95, shRy: -0.1, elR: 0.35, shL: 1.95, shLy: 0.1, elL: 0.35, legR: -0.8, kneeR: -0.1, legL: 0.75, kneeL: -0.65 }) },
    heavy: { wind: b({ hipY: 0.92, twist: 0, lean: 0.32, head: 0.1, shR: 2.75, shRy: -0.15, elR: 0.8, shL: 2.75, shLy: 0.15, elL: 0.8, legR: -0.4, kneeR: -0.2, legL: 0.55, kneeL: -0.7 }), strike: b({ hipY: 0.52, twist: 0, lean: -0.95, head: 0.6, shR: 1.12, shRy: -0.05, elR: 0.12, shL: 1.12, shLy: 0.05, elL: 0.12, legR: -0.75, kneeR: -0.75, legL: 1.15, kneeL: -1.55 }) },
    // A stamp.
    kick: { wind: b({ hipY: 0.86, lean: 0.1, legR: 1.5, kneeR: -1.7, legL: -0.02, kneeL: -0.15 }), strike: b({ hipY: 0.74, twist: 0.2, lean: -0.3, legR: 0.95, kneeR: -0.5, legL: -0.5, kneeL: -0.6 }) },
    grab: { wind: b({ hipY: 0.74, lean: -0.2, twist: 0, shR: 0.9, shRy: -1.0, elR: 0.8, shL: 0.9, shLy: 1.0, elL: 0.8 }), strike: b({ hipY: 0.7, twist: 0, lean: -0.7, head: 0.55, shR: 1.5, shRy: 0, elR: 0.3, shL: 1.5, shLy: 0, elL: 0.3, legR: -0.85, kneeR: -0.35, legL: 0.95, kneeL: -1.05 }) },
    special: { wind: b({ hipY: 0.64, lean: -0.7, head: 0.35, shR: -0.3, shRy: -0.5, elR: 1.0, shL: -0.3, shLy: 0.5, elL: 1.0, legR: -0.75, kneeR: -0.6, legL: 0.95, kneeL: -1.45 }), strike: b({ hipY: 0.66, twist: 0, lean: -1.05, head: 0.5, shR: 0.35, shRy: -0.75, elR: 1.1, shL: 0.35, shLy: 0.75, elL: 1.1 }) },
  },
  dazed: { ...DAZED, shR: 0.35, shRy: -0.4, elR: 0.4, blade: 1.0, shL: 0.35, shLy: 0.4, elL: 0.4 }, lying: { ...LYING, blade: 1.0 },
  hoist: { ...HOIST, blade: 1.0, shRy: -0.25, shLy: 0.25 }, smash: { ...SMASH, blade: 1.0 },
  win: b({ hipY: 0.88, lean: 0.25, twist: 0, head: 0.35, shR: 1.1, shRy: -1.25, elR: 0.9, shL: 1.1, shLy: 1.25, elL: 0.9, legR: -0.35, kneeR: -0.25, legL: 0.4, kneeL: -0.4 }),
};
// The red giant: chest out, the club low at his side, the other fist ready.
const REDGIANT = one({ hipY: 0.88, lean: -0.06, twist: -0.5, head: 0.05, shR: 0.28, shRy: -0.6, elR: 0.6, blade: 0.62, shL: 0.55, shLy: 0.15, elL: 1.35, legR: -0.38, kneeR: -0.35, legL: 0.5, kneeL: -0.5 });
const r = (o: Partial<Pose>): Pose => ({ ...REDGIANT, ...o });
const redgiant: Manner = {
  guard: REDGIANT, keys: {
    light1: { wind: r({ twist: -0.95, lean: 0.08, shR: 1.6, shRy: -1.7, elR: 0.6, blade: 0.5, shL: 0.9 }), strike: r({ hipY: 0.8, twist: 0.55, lean: -0.34, shR: 1.42, shRy: -0.05, elR: 0.06, blade: 0.1, shL: -0.5, elL: 0.9, legR: -0.75, kneeR: -0.15, legL: 0.75, kneeL: -0.75 }) },
    light2: { wind: r({ hipY: 0.76, twist: 0.75, lean: -0.3, shR: 1.25, shRy: 0.75, elR: 0.45, blade: 0.45, shL: -0.2, elL: 0.9, legR: -0.6, kneeR: -0.5, legL: 0.75, kneeL: -0.95 }), strike: r({ hipY: 0.88, twist: -0.6, lean: 0.05, shR: 1.75, shRy: -0.25, elR: 0.1, blade: 0.15, shL: 0.5, elL: 1.2, legR: -0.6, kneeR: -0.1, legL: 0.65, kneeL: -0.55 }) },
    light3: { wind: r({ hipY: 0.74, twist: -1.0, lean: -0.1, shR: 0.5, shRy: -1.35, elR: 0.7, blade: 0.6, shL: 1.3, elL: 0.4, legR: -0.4, kneeR: -0.8, legL: 0.6, kneeL: -0.95 }), strike: r({ hipY: 0.72, twist: 0.6, lean: -0.36, shR: 1.6, shRy: 0, elR: 0.05, blade: 0.1, shL: -0.9, elL: 0.4, legR: -1.0, kneeR: -0.05, legL: 1.1, kneeL: -1.1 }) },
    heavy: { wind: KEYS.heavy.wind, strike: { ...KEYS.heavy.strike, shR: 1.55, lean: -0.7 } },
    special: { wind: r({ hipY: 0.62, twist: -1.15, lean: -0.2, shR: 0.3, shRy: -1.4, elR: 0.9, blade: 0.6, shL: 1.5, elL: 0.2, legR: -0.7, kneeR: -0.7, legL: 0.95, kneeL: -1.35 }), strike: r({ hipY: 0.68, twist: 0.7, lean: -0.45, shR: 1.75, shRy: 0, elR: 0.03, blade: 0.08, shL: -1.2, elL: 0.2, legR: -1.1, kneeR: -0.05, legL: 1.15, kneeL: -1.15 }) },
    kick: { wind: { ...KEYS.kick.wind, legR: 1.1, two: 0, shRy: -0.6 }, strike: r({ hipY: 0.88, twist: 0.3, lean: 0.4, legR: 1.25, kneeR: -0.03, legL: -0.12, kneeL: -0.08 }) },
    grab: { wind: r({ hipY: 0.74, lean: -0.15, twist: 0, shR: 0.8, shRy: -1.0, elR: 0.8, blade: 1.3, shL: 0.9, shLy: 0.9, elL: 0.7, legR: -0.4, kneeR: -0.8, legL: 0.6, kneeL: -1.0 }), strike: r({ hipY: 0.72, twist: 0, lean: -0.7, head: 0.4, shR: 1.55, shRy: 0, elR: 0.35, blade: 1.5, shL: 1.5, shLy: -0.05, elL: 0.3, legR: -0.8, kneeR: -0.4, legL: 0.9, kneeL: -1.05 }) },
  },
  crouched: r({ hipY: 0.56, twist: -0.4, lean: -0.6, head: 0.45, shR: -0.45, shRy: -0.5, elR: 0.5, blade: 0.6, shL: -0.5, elL: 0.5, legR: 0.3, kneeR: -1.45, legL: 1.15, kneeL: -1.6 }),
  leaping: p({ hipY: 1.0, twist: -0.1, lean: 0.3, head: -0.05, shR: 2.7, shRy: 0.25, elR: 0.95, blade: 0.85, shL: 2.5, elL: 0.9, legR: -0.35, kneeR: -0.9, legL: 0.95, kneeL: -1.55 }),
  landing: p({ hipY: 0.52, twist: 0, lean: -0.8, head: 0.45, shR: 1.46, shRy: 0.25, elR: 0.1, blade: 0.33, shL: 1.35, elL: 0.3, legR: -0.6, kneeR: -1.2, legL: 1.25, kneeL: -1.55 }),
  dazed: { ...DAZED, shR: -0.45, elR: 0.05, blade: 0.4 }, lying: { ...LYING, shR: 2.5, shRy: -0.3 }, doomed: { ...DOOMED, shR: -0.85, elR: 0.05, blade: 0.4 },
  // He roars at the sky.
  win: r({ hipY: 0.92, lean: 0.35, twist: 0, head: 0.4, shR: 0.75, shRy: -1.3, elR: 0.5, blade: 0.8, shL: 0.9, shLy: 1.2, elL: 1.1, legR: -0.4, kneeR: -0.15, legL: 0.4, kneeL: -0.3 }),
};
const MANNERS: Record<Build, Manner> = {
  human: { guard: GUARD, keys: {} }, wrestler, traveller, beast, redgiant,
  // The warlord has longer arms and a thick mace: he holds it further out, clear of the belt.
  giant: { guard: { ...GUARD, shR: 0.72, elR: 0.95, blade: 0.8 }, keys: GIANT_KEYS, dazed: GIANT_DAZED, lying: GIANT_LYING, doomed: GIANT_DOOMED },
};
export const guardOf = (build: Build) => MANNERS[build].guard;

const KEYS_OF_POSE = Object.keys(GUARD) as (keyof Pose)[];
export function mix(a: Pose, b: Pose, t: number, out: Pose = { ...a }): Pose {
  for (const k of KEYS_OF_POSE) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** A blow starts in the legs, passes through the body and arrives in the hand last. All of them are done at the moment of contact. */
const LEGS: (keyof Pose)[] = ['hipY', 'legR', 'kneeR', 'legL', 'kneeL'], BODY: (keyof Pose)[] = ['twist', 'lean', 'head', 'roll'];
const PACE = Object.fromEntries(KEYS_OF_POSE.map((k) => [k, LEGS.includes(k) ? 0.9 : BODY.includes(k) ? 1.35 : k === 'blade' ? 3.1 : k === 'elR' ? 2.5 : k === 'two' ? 1 : 2])) as Record<keyof Pose, number>;
function unwind(a: Pose, b: Pose, t: number): Pose {
  const out = { ...a };
  for (const k of KEYS_OF_POSE) out[k] = a[k] + (b[k] - a[k]) * t ** PACE[k];
  return out;
}
/** The body carries on a little past the blow before it comes back. */
function through(k: Keys, t: number): Pose {
  const over = 0.15 * easeOut(clamp01(t * 1.6)) * (1 - 0.35 * t), out = { ...k.strike };
  for (const c of ['twist', 'shRy', 'shLy'] as const) out[c] += (k.strike[c] - k.wind[c]) * over;
  return out;
}

/** Both air moves end the same way: knees bent on the floor, then up into the guard. */
function landed(f: Fighter, id: MoveId, frame: number): Pose {
  const m = movesOf(f)[id], from = m.startup + m.active;
  return mix({ ...LAND, shR: 0.75, blade: 0.95 }, MANNERS[f.build].guard, smooth(clamp01((frame - from) / m.recovery)));
}

function attackPose(id: MoveId, frame: number, f: Fighter): Pose {
  const m = movesOf(f)[id], { guard, keys } = MANNERS[f.build], k = keys[id] ?? KEYS[id];
  if (f.y === 0 && (id === 'airkick' || (id === 'smash' && frame > m.startup))) return landed(f, id, frame);
  // Off the enemy's body he turns over backwards and comes out of it upright.
  if (id === 'airkick' && f.connected && frame >= m.startup + m.active) {
    const t = clamp01((frame - m.startup - m.active - 3) / 14);
    return { ...mix(k.strike, t < 0.5 ? TUCK : DROP, smooth(t < 0.5 ? clamp01(t * 4) : clamp01((t - 0.5) * 2.4))), roll: Math.PI * 2 * smooth(t) };
  }
  // The blade arrives on the first active frame, so what you see is what hits.
  const windEnd = id === 'dive' ? 2 : m.startup * 0.6, hit = m.startup - 1, hold = m.startup + m.active + m.recovery * 0.3;
  if (frame < windEnd) return mix(guard, k.wind, easeOut(clamp01(frame / windEnd)));
  if (frame < hit) return unwind(k.wind, k.strike, clamp01((frame - windEnd) / (hit - windEnd)));
  if (frame < hold) return through(k, clamp01((frame - hit) / (hold - hit)));
  return mix(through(k, 1), guard, smooth(clamp01((frame - hold) / (m.startup + m.active + m.recovery - hold))));
}

/** The red giant's leap: down on his heels, up with the club over his head, and down with all of it. */
function leapPose(f: Fighter, frame: number): Pose {
  const { guard, crouched, leaping, landing } = MANNERS[f.build], m = movesOf(f).meteor;
  if (f.y === 0 && frame <= m.startup) return mix(guard, crouched!, easeOut(clamp01(frame / (m.startup * 0.7))));
  if (f.y > 0) {
    if (f.vy > 0) return mix(crouched!, leaping!, smooth(clamp01(1.25 - f.vy / m.lunge)));
    const t = clamp01(-f.vy / m.lunge), legs = mix(leaping!, landing!, t * 0.45), out = unwind(leaping!, landing!, t);
    for (const k of LEGS) out[k] = legs[k];
    return out;
  }
  // The club is stuck, and it takes him a while to pull it out.
  const stuck = m.startup + m.active + m.recovery * 0.55;
  return frame < stuck ? landing! : mix(landing!, guard, smooth(clamp01((frame - stuck) / (m.recovery * 0.45))));
}

function meteorPose(f: Fighter, frame: number): Pose {
  const m = MOVES.meteor;
  if (f.y > 0 && frame < m.startup) {
    const t = clamp01(frame / m.startup);
    return { ...mix(TUCK, FALLING, smooth(clamp01((t - 0.7) / 0.3))), roll: -Math.PI * 2 * smooth(t) };
  }
  if (f.y > 0) {
    // The cut comes down with the body, so the blade is there when the feet land.
    const t = clamp01(1 - f.y / 1.5), legs = mix(FALLING, CRASH, t * 0.4), out = unwind(FALLING, CRASH, t);
    for (const k of LEGS) out[k] = legs[k];
    return out;
  }
  const hold = m.startup + m.active + 9;
  return frame < hold ? CRASH : mix(CRASH, GUARD, smooth(clamp01((frame - hold) / (moveLength('meteor') - hold))));
}

/** Two-bone reach in the side plane: puts the sword hand at (x, y) measured from the shoulder. */
function reach(x: number, y: number): { sh: number; el: number } {
  const L = 0.29, d = Math.min(L * 1.99, Math.hypot(x, y));
  const bend = Math.acos(clamp01(d / (2 * L)));
  return { sh: Math.atan2(x, -y) - bend, el: bend * 2 };
}

/** Where the blade is while it slides home: 1 is mostly out, 0 is fully in, null is still in the hand. */
export function sheathSlide(style: FinishStyle, t: number): number | null {
  const [from, almost, click] = style === 'sheathe' ? [76, 128, 138] : style === 'delayed' ? [34, 82, 92] : [Infinity, Infinity, Infinity];
  if (t < from) return null;
  if (t < almost) return 1 - 0.84 * smooth((t - from) / (almost - from));
  return t < click - 3 ? 0.16 : 0;
}

function finishPose(style: FinishStyle, t: number, time: number, guard: Pose): Pose {
  if (style === 'backturn') return mix(guard, { ...LOWERED, lean: LOWERED.lean + Math.sin(time * 2) * 0.01 }, smooth(clamp01((t - 12) / 34)));
  const slide = sheathSlide(style, t);
  if (slide !== null) {
    const arm = reach(0.23 + slide * 0.27, -0.49 + slide * 0.15);
    return { ...SHEATHED, shR: arm.sh - SHEATHED.lean, elR: arm.el, shRy: 0.7 - slide * 0.45, twist: 0.3 };
  }
  if (style === 'delayed') return t < 14 ? KEYS.special.strike : mix(KEYS.special.strike, SHEATHED, smooth(clamp01((t - 14) / 18)));
  if (t < 24) return mix(KEYS.light2.strike, FLICK_UP, smooth(clamp01((t - 6) / 18)));
  if (t < 38) return FLICK_UP;
  if (t < 60) return mix(FLICK_UP, FLICK_DOWN, easeOut(clamp01((t - 38) / 5)));
  return mix(FLICK_DOWN, SHEATHED, smooth(clamp01((t - 60) / 15)));
}

export interface PoseResult { pose: Pose; /** How fast the body follows the pose, per second. */ rate: number }

/** The pose for a fighter right now. phase counts pairs of steps, time is seconds. The legs of a walk come from gait() in life.ts, and so do breath and sway. */
export function poseFor(f: Fighter, frame: number, phase: number, time: number, finish: FinishStyle | null): PoseResult {
  const own = MANNERS[f.build], G = own.guard, { shR, elR, blade } = G;
  switch (f.state) {
    case 'walk': {
      // The chest turns against the legs, and the arms take up the shock of each step. He leans the way he goes.
      const s = Math.cos(phase * 2 * Math.PI), c = Math.cos(phase * 4 * Math.PI - 1.2), on = f.vx * f.facing >= 0;
      return { rate: 15, pose: { ...G, lean: G.lean + (on ? -0.05 : 0.12), twist: G.twist + 0.03 - s * 0.17, head: G.head + (on ? 0.04 : -0.1), shR: shR + c * 0.035, elR: elR + (on ? 0.12 : 0) - c * 0.05, blade: blade + (on ? 0.08 : 0) + c * 0.045 } };
    }
    case 'crouch': return { pose: CROUCH, rate: 22 };
    case 'block': return { pose: own.block ?? BLOCK, rate: 34 };
    case 'blockstun': return { pose: mix(own.block ?? BLOCK, HURT, 0.3 * (1 - clamp01(frame / 10))), rate: 30 };
    case 'air': {
      // Push off, tuck at the top, then reach for the ground.
      const v = Math.max(-1, Math.min(1, f.vy / RULES.jumpSpeed));
      return { pose: v > 0 ? mix(JUMP, LEAP, smooth(v)) : mix(JUMP, DROP, smooth(-v)), rate: 20 };
    }
    case 'dodge': return { pose: { ...TUCK, roll: -Math.sign(f.vx || f.facing) * f.facing * Math.PI * 2 * smooth(clamp01(frame / (RULES.dodgeFrames - 3))) }, rate: 40 };
    case 'attack': if (f.move === 'meteor' && own.leaping) return { pose: leapPose(f, frame), rate: f.y > 0 || frame > movesOf(f).meteor.startup ? 70 : 40 };
      if (f.move === 'meteor') return { pose: meteorPose(f, frame), rate: f.vy < -0.3 || frame > MOVES.meteor.startup ? 90 : 60 };
      return { pose: attackPose(f.move ?? 'light1', frame, f), rate: f.move === 'dive' ? 90 : 60 };
    case 'slam': {
      const up = smooth(clamp01((frame - 2) / 14)), down = easeIn(clamp01((frame - 21) / 9)), back = smooth(clamp01((frame - 36) / 10));
      return { pose: mix(mix(mix((own.keys.grab ?? KEYS.grab).strike, own.hoist ?? HOIST, up), own.smash ?? SMASH, down), G, back), rate: 45 };
    }
    case 'grabbed': return { pose: CARRIED, rate: 14 };
    case 'hitstun': return { pose: mix(HURT, G, smooth(clamp01((frame - 8) / Math.max(1, f.stun - 8)))), rate: 40 };
    case 'stagger': return { pose: p({ ...(own.dazed ?? DAZED), lean: DAZED.lean + Math.sin(time * 7) * 0.08 }), rate: 14 };
    case 'down': case 'ko': return { pose: own.lying ?? LYING, rate: 13 };
    case 'getup': return { pose: mix(LYING, RISE, smooth(clamp01(frame / 12))), rate: 20 };
    case 'doomed': return { pose: p({ ...(own.doomed ?? DOOMED), lean: DOOMED.lean + Math.sin(time * 38) * 0.008 }), rate: 10 };
    case 'finish': return { pose: finishPose(finish ?? 'backturn', frame, time, G), rate: finish === 'sheathe' && frame > 37 && frame < 46 ? 60 : 20 };
    case 'win': return { pose: own.win ?? WIN, rate: 8 };
    default: return { pose: G, rate: 13 };
  }
}

/** Light parts at the end of the body follow later than the hips and the chest. While tight, the sword arm keeps up exactly. */
const DRAG: Partial<Record<keyof Pose, number>> = { head: 0.62, shL: 0.7, shLy: 0.7, elL: 0.58, shR: 0.88, shRy: 0.88, elR: 0.78, blade: 0.68 };
const SWORD: (keyof Pose)[] = ['shR', 'shRy', 'elR', 'blade'];
/** Pulls the current pose toward the target like a damped spring, so nothing starts or stops dead. Rolls are unwound first so nobody spins back. */
export function follow(current: Pose, speed: Pose, target: Pose, rate: number, dt: number, tight: boolean) {
  if (target.roll === 0 || Math.abs(target.roll - current.roll) > Math.PI * 1.2) {
    const full = Math.PI * 2;
    current.roll -= Math.round((current.roll - target.roll) / full) * full;
  }
  for (const k of KEYS_OF_POSE) {
    const w = rate * 2 * (tight && SWORD.includes(k) ? 1 : DRAG[k] ?? 1), e = Math.exp(-w * dt);
    const off = current[k] - target[k], go = (speed[k] + w * off) * dt;
    current[k] = target[k] + (off + go) * e;
    speed[k] = (speed[k] - w * go) * e;
  }
}
export const still = (): Pose => Object.fromEntries(KEYS_OF_POSE.map((k) => [k, 0])) as unknown as Pose;
