import type { Build } from '../sim/types';

/** Breath that shows in the air: how many clouds, how often, how long they last, how big they get. */
export interface Air { puffs: number; every: number; life: number; size: [number, number]; strength: number; speed: number; color: number; /** Shows between breaths too. */ always?: number }
/** What the rig has to know about each kind of fighter besides his joints and his poses. */
export interface Look {
  /** What the right hand holds. 'sword' is the hero's curved one, the others are models of their own. */
  weapon: 'sword' | 'claws' | { model: string; /** Where the hand holds it. */ at: number };
  /** Where the dangerous part starts and ends below the hand, and how thick it is. */
  edge: [number, number]; thick: number;
  /** How far behind the first hand the second one holds. */
  back: number;
  /** Thick bodies keep their hanging arms this far out, in radians. */
  apart: number;
  /** How quickly he breathes and sways. Heavy ones are slower. */
  pace: number;
  air: Air;
  /** His rush is a run, so his legs run. */
  runs?: boolean;
  /** His coat is long: its sides go all the way with the legs under them. */
  coat?: boolean;
  /** How his weapon lights up in his strongest moves. */
  glow?: boolean;
  /** Whether his eyes burn. */
  eyes?: 'always' | 'angry';
}
const MAN: Air = { puffs: 6, every: 0.2, life: 1.1, size: [0.07, 0.42], strength: 0.17, speed: 0.42, color: 0xaebac2 };
export const LOOKS: Record<Build, Look> = {
  human: { weapon: 'sword', edge: [-0.16, -1.12], thick: 0.03, back: 0.09, apart: 0, pace: 1, air: MAN },
  wrestler: { weapon: { model: 'club', at: 0 }, edge: [-0.34, -0.79], thick: 0.14, back: 0.115, apart: 0.2, pace: 0.9, runs: true, air: { ...MAN, size: [0.1, 0.55], strength: 0.22 } },
  traveller: { weapon: { model: 'frost', at: 0 }, edge: [-0.16, -1.02], thick: 0.03, back: 0.095, apart: 0, pace: 1, coat: true, air: { ...MAN, strength: 0.13, color: 0xd2e2f2 } },
  // Smoke from the iron he has eaten rolls out from under the trunk.
  beast: { weapon: 'claws', edge: [-0.08, -0.3], thick: 0.05, back: 0.1, apart: 0.3, pace: 0.75, runs: true, air: { puffs: 10, every: 0.16, life: 1.4, size: [0.16, 0.95], strength: 0.42, speed: 0.55, color: 0xa39a92, always: 0.2 }, eyes: 'always' },
  redgiant: { weapon: { model: 'studs', at: 0 }, edge: [-0.38, -0.93], thick: 0.1, back: 0.135, apart: 0.16, pace: 0.85, glow: true, air: { puffs: 9, every: 0.16, life: 1.2, size: [0.12, 0.8], strength: 0.36, speed: 0.6, color: 0xd9d2cb }, eyes: 'angry' },
  // The warlord's breath rolls out of him all the time.
  giant: { weapon: { model: 'mace', at: -0.075 }, edge: [-0.62, -1.05], thick: 0.17, back: 0.142, apart: 0, pace: 0.78, glow: true, air: { puffs: 12, every: 0.13, life: 1.5, size: [0.25, 1.2], strength: 0.6, speed: 0.7, color: 0xc9ced3, always: 0.35 }, eyes: 'always' },
};
