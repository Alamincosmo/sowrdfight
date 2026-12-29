import { NEUTRAL, isBehind, isNeutral, moveLength, movesOf } from './match';
import { BUILDS, RULES } from './moves';
import type { Action, Build, Fighter, Input, Match, MoveId, StateId } from './types';

export type Difficulty = 'easy' | 'normal' | 'hard';
export interface Ai { think(m: Match): Input }

interface Skill {
  /** Frames between something happening and the enemy noticing it. */
  reaction: number;
  /** Chance to defend against an attack it noticed. */
  defend: number;
  /** Share of blocks that are timed as a parry. */
  parry: number;
  /** Chance to attack each time it makes a decision in range. */
  attack: number;
  /** Chance to continue a combo that is landing. */
  combo: number;
  /** Chance to raise the guard on a guess, before seeing an attack. */
  guard: number;
  /** Chance to strike back while the opponent is still recovering. */
  punish: number;
  /** Chance to escape a slam. Grows when the player keeps slamming. */
  tech: number;
  /** Frames between decisions: shortest and longest. */
  pause: [number, number];
}

const SKILLS: Record<Difficulty, Skill> = {
  easy:   { reaction: 20, defend: 0.35, parry: 0.05, attack: 0.45, combo: 0.45, guard: 0.16, punish: 0.35, tech: 0.1,  pause: [22, 52] },
  normal: { reaction: 14, defend: 0.6,  parry: 0.16, attack: 0.55, combo: 0.75, guard: 0.31, punish: 0.8,  tech: 0.4,  pause: [14, 36] },
  hard:   { reaction: 9,  defend: 0.8,  parry: 0.3,  attack: 0.7,  combo: 0.92, guard: 0.42, punish: 0.93, tech: 0.65, pause: [7, 22] },
};

type Choice = Exclude<Action, 'meteor'> | 'jump';
/** How each kind of fighter likes to fight. The numbers multiply what the difficulty gives. */
interface Style {
  /** How much further than a person he reaches, and how much sooner he is reached. */
  span: number; bulk: number;
  defend: number; guard: number; attack: number;
  /** What he picks more or less often than a person does, and how close he has to be to grab. */
  likes: Partial<Record<Choice, number>>; hug: number;
  /** A way to cross the distance, how often he uses it, and between which distances in metres. */
  far?: { use: 'special' | 'up'; chance: number; from: number; to: number };
}
const PLAIN: Style = { span: 1, bulk: 0, defend: 1, guard: 1, attack: 1, likes: {}, hug: 1.35 };
const STYLES: Record<Build, Style> = {
  human: PLAIN,
  wrestler: { ...PLAIN, span: 1.12, bulk: 0.1, defend: 0.75, guard: 0.6, attack: 1.3, hug: 1.6, likes: { grab: 4, light: 0.8, heavy: 0.8 }, far: { use: 'special', chance: 0.6, from: 2.6, to: 5 } },
  // Rolling is his way in. He weighs too little to stand and trade blows.
  traveller: { ...PLAIN, span: 1.06, guard: 1, attack: 1.35, likes: { dodge: 3.5, heavy: 0.6, grab: 0.3 } },
  beast: { ...PLAIN, span: 1.08, bulk: 0.4, defend: 0.35, guard: 0.15, attack: 1.2, hug: 1.8, likes: { heavy: 2, grab: 1.6 }, far: { use: 'special', chance: 0.65, from: 2.6, to: 8 } },
  redgiant: { ...PLAIN, span: 1.35, bulk: 0.3, defend: 0.4, guard: 0.2, attack: 1.3, likes: { jump: 3.5 }, far: { use: 'up', chance: 0.4, from: 2.8, to: 6 } },
  // His weight is his defence, so he guards much less than a person does.
  giant: { ...PLAIN, span: 1.5, bulk: 0.45, defend: 0.4, guard: 0.2, attack: 1.25 },
};

interface Seen { x: number; y: number; state: StateId; move: MoveId | null; frame: number; attackId: number; stamina: number }

function random(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays through the same Input a person uses, and sees the opponent late by its reaction time. */
export function createAi(who: 0 | 1, difficulty: Difficulty, seed: number): Ai {
  let skill = SKILLS[difficulty], style = PLAIN;
  const rnd = random(seed + 1);
  const memory: Seen[] = [];
  let wait = 20;
  let walk = 0;
  let judgedAttack = -1, comboJudged = -1, punishJudged = -1;
  let blockFrom = 0, blockLeft = 0;
  let diveAt = -1;
  /** What the jump is for. */
  let airPlan: 'light' | 'kick' | 'throw' = 'light';
  const leapWith = (kick: number, smash: number) => { const r = rnd(); airPlan = r < kick ? 'kick' : r < kick + smash ? 'throw' : 'light'; };
  /** Rises each time it is grabbed. While high it keeps slammers away instead of guarding. */
  let grabFear = 0, wasGrabbed = false, escapes = false;
  let judgedJump = false;
  let judgedBlade = '', duckLeft = 0;
  /** Rises with every sword thrown at it, so it learns to duck and to close the distance. */
  let throwRead = 0;
  /** The same for flying kicks and smashes out of the air. */
  let airRead = 0, judgedSpring = -1;
  let stepBack = 0;
  let blockedInARow = 0;
  let lastFoeAttack = -1, wasStunned = false;
  /** Whether it waits with its guard up. Rolled again whenever it is free to act. */
  let guardWait = false, wasBusy = false;
  /** Rises each time the opponent attacks and fades over a few seconds, so mashing gets read. */
  let pressure = 0;

  const pick = (given: [Choice, number][]) => {
    const options = given.map(([a, w]) => [a, w * (style.likes[a] ?? 1)] as const);
    let roll = rnd() * options.reduce((s, [, w]) => s + w, 0);
    for (const [a, w] of options) if ((roll -= w) < 0) return a;
    return options[0][0];
  };

  function defend(out: Input, me: Fighter, foe: Seen, o: Fighter) {
    if (foe.state !== 'attack' || !foe.move || foe.attackId === judgedAttack) return;
    const mv = movesOf(o)[foe.move];
    const close = Math.abs(foe.x - me.x) < mv.reach + 0.9 + mv.lunge * mv.startup;
    if (!close) return;
    judgedAttack = foe.attackId;
    const flying = foe.move === 'airkick' || foe.move === 'smash';
    if (rnd() > skill.defend + (flying && difficulty !== 'easy' ? airRead * 0.12 : 0)) return;
    const { leap } = BUILDS[o.build], flight = leap && foe.move === 'meteor' ? (2 * mv.lunge) / RULES.gravity : foe.move === 'smash' ? 9 : 0;
    const framesToHit = mv.startup + flight - foe.frame - skill.reaction;
    // A guard with nothing left behind it only gets broken again. Give ground instead.
    if ((foe.move === 'airkick' || foe.move === 'smash') && difficulty !== 'easy' && me.stamina <= mv.guard) { stepBack = 16; blockLeft = 0; return; }
    if (foe.move === 'grab') { if (rnd() < 0.5) out.up = true; else out.dodge = true; return; }
    if (rnd() < 0.2 && me.stamina > 40) { out.dodge = true; if (rnd() < 0.4) out[me.facing === 1 ? 'right' : 'left'] = true; return; }
    const parry = framesToHit > 1 && rnd() < skill.parry;
    blockFrom = parry ? Math.max(0, framesToHit - 3) : 0;
    blockLeft = blockFrom + Math.max(14, framesToHit + mv.active + 12);
  }

  const brain: Ai = {
    think(m) {
      const out: Input = { ...NEUTRAL };
      const me = m.fighters[who], o = m.fighters[1 - who];
      memory.push({ x: o.x, y: o.y, state: o.state, move: o.move, frame: o.frame, attackId: o.attackId, stamina: o.stamina });
      if (memory.length > skill.reaction + 1) memory.shift();
      if (m.phase !== 'fight' || m.hitstop > 0) return out;
      const foe = memory[0];
      pressure *= 0.994;
      grabFear *= 0.9985;
      throwRead *= 0.999;
      airRead *= 0.999;
      if ((foe.move === 'airkick' || foe.move === 'smash') && foe.attackId !== judgedSpring) { judgedSpring = foe.attackId; airRead = Math.min(3, airRead + 0.7); }
      if (me.state === 'grabbed') {
        if (!wasGrabbed) { grabFear = Math.min(3, grabFear + 1); escapes = rnd() < Math.min(0.9, skill.tech * (0.6 + grabFear * 0.4)); }
        wasGrabbed = true;
        out.grab = escapes && me.frame === 7;
        return out;
      }
      wasGrabbed = false;
      if (foe.attackId !== lastFoeAttack) { lastFoeAttack = foe.attackId; pressure = Math.min(5, pressure + 1); }
      const { rush } = BUILDS[me.build];
      const guardChance = me.stamina < 15 ? 0.1 : Math.min(0.92, skill.guard * (0.6 + pressure * 0.55));
      // Distances below are for two people. A big one reaches further, and is reached sooner.
      const apart = Math.abs(foe.x - me.x), dist = apart / style.span - STYLES[o.build].bulk;
      /** How much it holds back and waits for an opening. The easy enemy never learns to. */
      const calm = difficulty === 'easy' ? 0 : pressure;
      const toward = foe.x > me.x ? 'right' : 'left', away = toward === 'right' ? 'left' : 'right';

      // Continue a string that is already going.
      if (me.state === 'attack' && me.move) {
        wasBusy = true;
        const mv = movesOf(me)[me.move];
        if (me.connected && comboJudged !== me.attackId && me.frame >= mv.startup + 2) {
          comboJudged = me.attackId;
          if (rnd() < skill.combo) {
            if (me.move === 'airkick') { if (rnd() < 0.7) out.throw = true; }
            else if (me.meter >= rush && rnd() < 0.5) out.special = true;
            else if (me.move === 'light1' || me.move === 'light2') { if (rnd() < 0.2) out.kick = true; else out.light = true; }
          }
        }
        return out;
      }
      if (me.state === 'air') {
        wasBusy = true;
        if (diveAt >= 0 && me.frame >= diveAt - 4 && dist < 1.5 && rnd() < 0.12) { out.down = true; diveAt = -1; }
        else if (diveAt >= 0 && me.frame >= diveAt && dist < (airPlan === 'throw' ? 4 : 2.6)) { if (airPlan === 'kick') out.kick = true; else if (me.armed) out[airPlan] = true; else out.down = true; diveAt = -1; }
        return out;
      }
      if (me.state === 'dodge' && me.perfectLeft > 0 && me.armed && rnd() < skill.punish * 0.2) { out.light = true; return out; }
      if (!isNeutral(me)) wasBusy = true;
      if (!isNeutral(me)) {
        // Decide once per stun whether to come out of it guarding.
        // Never drop the guard in the middle of a string that is being blocked.
        if (me.state === 'blockstun') { blockFrom = 0; blockLeft = Math.max(blockLeft, 10); out.block = true; return out; }
        const stunned = me.state === 'hitstun' || me.state === 'getup';
        if (stunned && !wasStunned) { blockFrom = 0; blockLeft = rnd() < guardChance ? 16 + Math.round(rnd() * 16) : 0; }
        wasStunned = stunned;
        if (stunned && blockLeft > 0) out.block = true;
        return out;
      }
      wasStunned = false;
      if (wasBusy) { wasBusy = false; guardWait = rnd() < guardChance; }

      if (foe.state === 'attack' && foe.move && foe.attackId !== punishJudged) {
        // It sees the past, so it estimates how far the attack has got by now.
        const mv = movesOf(o)[foe.move], now = foe.frame + skill.reaction;
        const left = moveLength(foe.move, o.build) - now;
        const chains = foe.move === 'light1' || foe.move === 'light2';
        if (!chains && now >= mv.startup + mv.active && left >= 5 && dist < 2.2) {
          punishJudged = foe.attackId;
          if (rnd() < skill.punish) {
            blockLeft = 0;
            if (me.meter >= rush) out.special = true;
            else if (dist < 1.3 && rnd() < 0.25) out.grab = true;
            else out.light = true;
            return out;
          }
        }
      }

      // A staggered opponent is a free hit: go now, not at the next decision.
      if (foe.state === 'stagger' && o.state === 'stagger' && me.stamina >= 22) {
        blockLeft = 0;
        if (dist > 1.9) out[toward] = true;
        else if (me.meter >= rush) out.special = true;
        else if (o.stun - foe.frame - skill.reaction > movesOf(me).heavy.startup + 3 && rnd() < 0.7) out.heavy = true;
        else out.light = true;
        return out;
      }

      if (me.perfectLeft > 0 && me.armed) {
        if (rnd() < skill.punish * 0.3) { out.light = true; return out; }
      }
      // A flying sword: duck under it, or guard if it comes from the front.
      const threat = m.blades[1 - who];
      if (duckLeft > 0) { duckLeft--; out.down = true; return out; }
      const falling = threat?.move === 'smash' && threat.phase === 'out';
      if (threat && !falling && threat.phase !== 'stuck' && threat.phase !== 'held' && !threat.hasHit) {
        const key = `${foe.attackId}${threat.phase}`, coming = Math.sign(me.x - threat.x) === threat.dir, away = Math.abs(me.x - threat.x);
        if (coming && away < 4 && threat.age >= Math.min(skill.reaction, 11) && judgedBlade !== key) {
          judgedBlade = key;
          throwRead = Math.min(3, throwRead + 0.5);
          if (rnd() < skill.defend + 0.15 + (difficulty === 'easy' ? 0 : throwRead * 0.12)) {
            if (threat.dir === -me.facing && rnd() < 0.4) { blockFrom = 0; blockLeft = 20; }
            else { blockLeft = 0; duckLeft = 22; out.down = true; return out; }
          }
        }
      }
      if (difficulty !== 'easy' && me.stamina > 20) {
        // Without a sword the opponent can barely answer: run in and strike.
        if (!o.armed && !falling && (blockLeft <= 0 || dist < 2)) {
          if (dist > 1.75) { out[toward] = true; wait = Math.min(wait, 4); return out; }
          if (rnd() < skill.punish * 0.35) { blockLeft = 0; out[rnd() < 0.2 ? 'heavy' : 'light'] = true; return out; }
        } else if (o.armed && throwRead > 0.8 && dist > 1.9 && blockLeft <= 0) {
          // Expecting another throw, so it waits behind its guard for the sword to leave the hand.
          if (rnd() < 0.12) blockFrom = 0, blockLeft = 34;
        }
      }
      const blade = m.blades[who];
      if (blade?.phase === 'stuck' && blade.age > skill.reaction + 14 && rnd() < 0.08) { out.throw = true; return out; }

      // Someone is jumping in: guard or roll under before the dive starts.
      if (foe.state !== 'air') judgedJump = false;
      else if (!judgedJump && dist < 3.6) {
        judgedJump = true;
        if (airRead > 0.5 && me.stamina < 24 && difficulty !== 'easy') stepBack = 24;
        else if (rnd() < skill.defend + 0.1) {
          if (rnd() < 0.25 && me.stamina > 40) { out.dodge = true; out[toward] = true; return out; }
          blockFrom = 0; blockLeft = 40;
        }
      }

      // Keep a slammer out: cut them as they walk in, or step out of reach.
      if (difficulty !== 'easy' && grabFear > 0.7 && blockLeft <= 0 && foe.state === 'walk' && dist > 1.2 && dist < 2.2 && me.stamina > 20) {
        if (rnd() < 0.1 * grabFear) { out[rnd() < 0.25 ? 'kick' : 'light'] = true; return out; }
      }

      defend(out, me, foe, o);
      if (out.dodge || out.up) return out;
      if (stepBack > 0) { stepBack--; out[away] = true; return out; }
      if (blockLeft > 0) {
        blockLeft--;
        if (blockFrom > 0) blockFrom--;
        else out.block = true;
        return out;
      }

      if (--wait > 0) {
        if (guardWait && dist < 2.5 && !(grabFear > 0.7 && dist < 1.5)) out.block = true;
        else if (grabFear > 0.7 && dist < 1.5 && difficulty !== 'easy') out[away] = true;
        else if (walk > 0 && dist > 1.25) out[toward] = true;
        else if (walk < 0) out[away] = true;
        return out;
      }
      wait = Math.round(skill.pause[0] + rnd() * (skill.pause[1] - skill.pause[0]));
      walk = 0;
      guardWait = rnd() < guardChance;
      blockedInARow = foe.state === 'block' || foe.state === 'blockstun' ? blockedInARow + 1 : 0;

      if (foe.state === 'down' || foe.state === 'getup' || foe.state === 'ko') { walk = dist < 1.8 ? -1 : 0; return out; }
      if (me.stamina < 22) { walk = -1; guardWait = false; return out; }
      const { far } = style;
      if (far && apart > far.from && apart < far.to && (far.use === 'up' || me.meter >= rush) && rnd() < far.chance) { out[far.use] = true; return out; }
      if (dist > 2.3) {
        if (me.meter >= rush && dist < 3.4 && rnd() < skill.attack * 0.6) out.special = true;
        else if (me.armed && dist > 3 && rnd() < 0.16) out.throw = true;
        else if (dist < 3.4 && rnd() < 0.12) { out.up = true; diveAt = 13; leapWith(0.35, 0.35); if (airPlan !== 'throw') out[toward] = true; }
        else walk = 1;
        return out;
      }
      if (rnd() < guardChance * 0.6) { blockFrom = 0; blockLeft = 18 + Math.round(rnd() * 22); return out; }
      if (rnd() < (foe.stamina < 12 ? Math.max(0.9, skill.attack) : skill.attack * (1 - calm * 0.14))) {
        const guarding = blockedInARow > 0;
        const a = pick([
          ['light', guarding ? 2 : 6],
          ['heavy', calm > 2.5 ? 0.3 : 2],
          ['kick', dist < 1.5 ? (guarding ? 3 : 1.5) : 0],
          ['grab', dist < style.hug ? (guarding ? 6 : 1.6) : 0],
          ['jump', 0.8],
          ['special', me.meter >= rush ? 3 : 0],
          ['dodge', style.likes.dodge && me.stamina > 40 ? 1 : 0],
        ]);
        if (a === 'jump') { out.up = true; diveAt = 12; leapWith(0.4, 0.2); out[airPlan === 'throw' ? away : toward] = true; }
        else { out[a] = true; if (a === 'dodge') out[toward] = true; }
        return out;
      }
      const r = rnd();
      if (r < 0.4) walk = 1;
      else if (r < 0.7) walk = -1;
      else if (r < 0.85) blockLeft = 18;
      return out;
    },
  };
  let sized = false;
  return {
    think(m) {
      const me = m.fighters[who], o = m.fighters[1 - who];
      if (!sized) {
        sized = true; style = STYLES[me.build];
        if (style !== PLAIN) skill = { ...skill, defend: skill.defend * style.defend, guard: skill.guard * style.guard, attack: Math.min(0.95, skill.attack * style.attack) };
      }
      const out = brain.think(m), mine = BUILDS[me.build], his = BUILDS[o.build];
      if (!mine.nimble) {
        if (out.up && !mine.leap) { out.up = false; out.heavy = true; }
        if (out.dodge) { out.dodge = false; out.block = true; }
        out.throw = out.down = false;
        // Nothing he swings can reach someone at his back.
        if (mine.turn && isBehind(me, o)) out.light = out.heavy = out.kick = out.grab = out.special = false;
      }
      if (out.grab && me.state !== 'grabbed' && (his.lift === 'no' || (his.lift === 'reversal' && o.state !== 'stagger'))) {
        out.grab = false; out[his.lift === 'no' ? 'light' : 'kick'] = true;
      }
      // Swords thrown at him only come back when he likes.
      if (out.throw && me.armed && his.snatch) out.throw = false;
      return out;
    },
  };
}
