import { BUILDS, MOVES, RULES as R } from './moves';
import type { Blade, Build, EventType, Fighter, FinishStyle, GameEvent, Input, Match, MoveId, StateId } from './types';

export const NEUTRAL: Input = {
  left: false, right: false, up: false, down: false, block: false, attackHeld: false,
  light: false, heavy: false, kick: false, dodge: false, grab: false, special: false, throw: false,
};
const ACTIONS = ['special', 'grab', 'dodge', 'throw', 'kick', 'heavy', 'light'] as const;
const NEEDS_BLADE: MoveId[] = ['light1', 'light2', 'light3', 'heavy', 'special', 'dive', 'throw', 'blink', 'smash'];
const NEXT_LIGHT: Partial<Record<MoveId, MoveId>> = { light1: 'light2', light2: 'light3' };
const NEUTRAL_STATES: StateId[] = ['idle', 'walk', 'crouch', 'block'];

export function createFighter(x: number, facing: 1 | -1, build: Build = 'human'): Fighter {
  return {
    build, poise: BUILDS[build].poise, angry: false, behind: 0,
    x, y: 0, vx: 0, vy: 0, prevX: x, prevY: 0, facing, state: 'idle', frame: 0, stun: 0, move: null,
    attackId: 0, hasHit: false, connected: false, hp: R.hp, stamina: R.stamina, meter: 0,
    staminaDelay: 0, blockHeld: false, blockFrames: 999, parryLock: 0, heldFrames: 0, comboTaken: 0,
    buffer: null, bufferLeft: 0, armed: true, perfectLeft: 0, downHeld: false,
  };
}

/** The second fighter can be any of the enemies. */
export function createMatch(foe: Build = 'human'): Match {
  return {
    fighters: [createFighter(-R.startX, 1), createFighter(R.startX, -1, foe)],
    phase: 'intro', phaseFrame: 0, round: 1, wins: [0, 0],
    timer: R.roundSeconds * R.fps, hitstop: 0, roundWinner: null, events: [],
    blades: [null, null], finish: null, lastBlow: null,
  };
}

export const isNeutral = (f: Fighter) => NEUTRAL_STATES.includes(f.state);
export const movesOf = (f: { build: Build; angry?: boolean }) => { const b = BUILDS[f.build]; return (f.angry && b.angry) || b.moves; };
export const moveLength = (id: MoveId, build: Build = 'human') => { const v = BUILDS[build].moves[id]; return v.startup + v.active + v.recovery; };
const lengthOf = (f: Fighter, id: MoveId) => { const v = movesOf(f)[id]; return v.startup + v.active + v.recovery; };
const rulesOf = (f: Fighter) => BUILDS[f.build];
/** Whether the enemy stands on the side he is not looking at. */
export const isBehind = (f: Fighter, o: Fighter) => (o.x - f.x) * f.facing < -0.05;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function emit(m: Match, type: EventType, who: 0 | 1 | -1, extra: Partial<GameEvent> = {}) {
  const f = who === -1 ? null : m.fighters[who];
  m.events.push({ type, who, x: f?.x ?? 0, y: f?.y ?? 0, ...extra });
}

function setState(f: Fighter, state: StateId) {
  if (f.state === state) return;
  f.state = state;
  f.frame = 0;
  if (state !== 'attack' && state !== 'slam') f.move = null;
}

function stunFor(f: Fighter, state: 'hitstun' | 'blockstun' | 'stagger', frames: number) {
  setState(f, state);
  f.frame = 0;
  f.stun = frames;
}

function spend(f: Fighter, amount: number) {
  f.stamina = Math.max(0, f.stamina - amount);
  f.staminaDelay = R.staminaDelay;
}

const gainMeter = (f: Fighter, amount: number) => { f.meter = clamp(f.meter + amount, 0, R.meter); };

/** Starts a move if it can be paid for. */
function startMove(m: Match, who: 0 | 1, id: MoveId): boolean {
  const f = m.fighters[who];
  f.buffer = null;
  if (!f.armed && NEEDS_BLADE.includes(id)) { recall(m, who); return false; }
  const cost = movesOf(f)[id].stamina;
  if (f.stamina < cost || (id === 'special' && f.meter < rulesOf(f).rush)) {
    emit(m, 'tired', who);
    return false;
  }
  if (id === 'special') { f.meter -= rulesOf(f).rush; emit(m, 'special', who); }
  spend(f, cost);
  f.state = 'attack'; f.frame = 0; f.move = id;
  f.attackId++; f.hasHit = false; f.connected = false;
  return true;
}

/** Calls a thrown sword back to the hand. */
function recall(m: Match, who: 0 | 1) {
  const b = m.blades[who];
  if (!b || b.phase === 'back' || b.phase === 'held') return;
  b.age = b.move === 'smash' ? -R.smashDeep : 0;
  b.phase = 'back'; b.hasHit = false; b.move = 'throw';
  emit(m, 'recall', who, { x: b.x, y: b.y });
}

function faceEnemy(f: Fighter, o: Fighter) {
  if (Math.abs(o.x - f.x) > 0.05) f.facing = o.x > f.x ? 1 : -1;
}

/** Most people turn at once. A big one first has to notice, and then move all that weight. */
function turnRound(f: Fighter, o: Fighter) {
  const turn = rulesOf(f).turn ?? 0;
  f.behind = turn && isBehind(f, o) ? f.behind + 1 : 0;
  if (f.behind >= turn) { faceEnemy(f, o); f.behind = 0; }
}

function readInput(f: Fighter, input: Input) {
  for (const a of ACTIONS) if (input[a]) { f.buffer = a; f.bufferLeft = R.bufferFrames; break; }
  if (input.down && !f.downHeld && (f.state === 'air' || input.up)) { f.buffer = 'meteor'; f.bufferLeft = R.bufferFrames; }
  f.downHeld = input.down;
}

function trackHolds(f: Fighter, input: Input) {
  f.heldFrames = input.attackHeld ? f.heldFrames + 1 : 0;
  if (f.parryLock > 0) f.parryLock--;
  if (f.perfectLeft > 0) f.perfectLeft--;
  if (input.block) {
    f.blockFrames = f.blockHeld ? f.blockFrames + 1 : f.parryLock > 0 ? 999 : 0;
  } else if (f.blockHeld) {
    f.parryLock = R.parryLock;
  }
  f.blockHeld = input.block;
  if (f.buffer && --f.bufferLeft < 0) f.buffer = null;
}

/** After a perfect dodge, a click is a shadow strike. */
function tryBlink(m: Match, who: 0 | 1): boolean {
  const f = m.fighters[who];
  if (f.perfectLeft <= 0 || (f.buffer !== 'light' && f.buffer !== 'heavy')) return false;
  f.perfectLeft = 0;
  return startMove(m, who, 'blink');
}

function blinkStep(m: Match, who: 0 | 1) {
  const f = m.fighters[who], o = m.fighters[1 - who];
  if (f.frame !== R.blinkAt) return;
  emit(m, 'blink', who, { y: f.y + 0.9 });
  const gap = R.blinkGap + BUILDS[o.build].hurtHalf - R.hurtHalf, spot = o.x - o.facing * gap;
  // With a wall behind the enemy there is no room, so it appears in front instead.
  f.x = Math.abs(spot) > R.stageHalf ? o.x + o.facing * gap : spot;
  f.prevX = f.x; f.vx = 0;
  faceEnemy(f, o);
}

/** Flies at the enemy with one leg out. Off a body he springs back up, high enough for one more move. */
function airkickStep(m: Match, who: 0 | 1) {
  const f = m.fighters[who], mv = movesOf(f).airkick;
  if (f.frame === mv.startup) emit(m, 'swing', who, { move: 'airkick' });
  if (f.y === 0) { if (f.frame >= lengthOf(f, 'airkick')) setState(f, 'idle'); return; }
  if (f.hasHit) {
    if (!f.connected) { f.frame = mv.startup + mv.active; return; }
    if (f.buffer === 'throw' && f.connected && f.armed && f.y > 0.45) { startMove(m, who, 'smash'); return; }
    if (f.frame >= lengthOf(f, 'airkick')) setState(f, 'air');
    return;
  }
  f.frame = Math.min(f.frame, mv.startup + mv.active - 1);
  if (f.frame < mv.startup) f.vy = Math.max(f.vy, R.gravity);
  else { f.vy = -0.085 + R.gravity; f.vx = f.facing * mv.lunge; }
}

/** Hangs in the air with the sword behind his head, then hurls it down at the place where the enemy stands. */
function smashStep(m: Match, who: 0 | 1) {
  const f = m.fighters[who], o = m.fighters[1 - who], mv = movesOf(f).smash;
  if (f.frame < mv.startup) { if (f.y > 0) f.vy = R.gravity + 0.01; f.vx *= 0.8; faceEnemy(f, o); return; }
  if (f.frame === mv.startup) {
    const x = f.x + f.facing * 0.5, y = f.y + 1.35, to = clamp(Math.abs(o.x - f.x), R.smashNear, R.smashFar) - 0.5, far = Math.hypot(to, y);
    f.armed = false;
    m.blades[who] = { x, y, prevX: x, prevY: y, dir: f.facing, move: 'smash', vx: f.facing * R.smashSpeed * to / far, vy: -R.smashSpeed * y / far, phase: 'out', age: 0, travelled: 0, hasHit: false };
    // The throw pushes him up and back a little.
    if (f.y > 0) { f.vy = 0.06; f.vx = -f.facing * 0.035; }
    emit(m, 'throw', who, { x, y, move: 'smash' });
  }
  if (f.frame >= lengthOf(f, 'smash')) setState(f, f.y > 0 ? 'air' : 'idle');
}

function meteorStep(m: Match, who: 0 | 1) {
  const f = m.fighters[who], mv = MOVES.meteor;
  if (f.y > 0) {
    f.frame = Math.min(f.frame, mv.startup);
    if (f.frame < mv.startup) { f.vy = R.gravity + 0.012; f.vx = f.facing * mv.lunge; }
    else {
      if (f.vy > -0.3) emit(m, 'swing', who, { move: 'meteor' });
      f.vy = -0.34; f.vx = f.facing * 0.03;
    }
  } else if (f.frame >= moveLength('meteor')) setState(f, 'idle');
}

/** Crouches, throws himself at the place where the enemy stands, and shakes the floor where he lands. */
function leapStep(m: Match, who: 0 | 1) {
  const f = m.fighters[who], o = m.fighters[1 - who], mv = movesOf(f).meteor;
  if (f.y > 0) { f.frame = mv.startup; return; }
  if (f.frame < mv.startup) { f.vx = 0; faceEnemy(f, o); return; }
  if (f.frame === mv.startup) {
    const air = (2 * mv.lunge) / R.gravity;
    f.vy = mv.lunge;
    f.vx = clamp((Math.abs(o.x - f.x) - 0.9) / air, 0, 0.16) * f.facing;
    emit(m, 'swing', who, { move: 'meteor' });
    return;
  }
  if (f.frame >= lengthOf(f, 'meteor')) setState(f, 'idle');
}

function neutralStep(m: Match, who: 0 | 1, input: Input) {
  const f = m.fighters[who], o = m.fighters[1 - who];
  turnRound(f, o);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  if (tryBlink(m, who)) return;
  if (f.buffer === 'dodge') {
    f.buffer = null;
    if (f.stamina >= R.dodgeCost) {
      spend(f, R.dodgeCost);
      setState(f, 'dodge');
      f.vx = (dir || -f.facing) * R.dodgeSpeed;
      if (rulesOf(f).fade) f.perfectLeft = R.dodgeFrames;
      emit(m, 'dodge', who);
      return;
    }
    emit(m, 'tired', who);
  } else if (f.buffer && f.buffer !== 'meteor') {
    if (startMove(m, who, f.buffer === 'light' ? 'light1' : f.buffer)) return;
  }
  if (input.block) { setState(f, 'block'); f.vx = 0; return; }
  if (input.up && rulesOf(f).leap) { if (startMove(m, who, 'meteor')) return; }
  else if (input.up) {
    setState(f, 'air');
    f.vy = R.jumpSpeed;
    f.vx = dir * R.airSpeed;
    emit(m, 'jump', who);
    return;
  }
  if (input.down) { setState(f, 'crouch'); f.vx = 0; return; }
  if (dir) {
    setState(f, 'walk');
    f.vx = dir * (dir === f.facing ? R.walkForward : R.walkBack) * BUILDS[f.build].walk;
    return;
  }
  setState(f, 'idle');
  f.vx = 0;
}

function attackStep(m: Match, who: 0 | 1) {
  const f = m.fighters[who];
  const id = f.move!, table = movesOf(f), mv = table[id];

  if (id === 'dive') {
    // Holds its active window until it reaches the ground.
    if (f.y > 0) f.frame = Math.min(f.frame, mv.startup + mv.active - 1);
    if (f.frame === mv.startup) emit(m, 'swing', who, { move: id });
    if (f.y > 0 && f.frame >= mv.startup) { f.vy = -0.2; f.vx = f.facing * 0.1; }
    if (f.frame >= moveLength(id)) setState(f, 'idle');
    return;
  }

  if (id === 'meteor') { if (rulesOf(f).leap) leapStep(m, who); else meteorStep(m, who); return; }
  if (id === 'airkick') { airkickStep(m, who); return; }
  if (id === 'smash') { smashStep(m, who); return; }
  if (id === 'blink') blinkStep(m, who);
  if (id === 'throw' && f.frame === mv.startup) {
    f.armed = false;
    m.blades[who] = { x: f.x + f.facing * 0.7, y: 1.28, prevX: f.x + f.facing * 0.7, prevY: 1.28, dir: f.facing, move: 'throw', vx: f.facing * R.bladeSpeed, vy: 0, phase: 'out', age: 0, travelled: 0, hasHit: false };
    emit(m, 'throw', who, { y: 1.28 });
  }

  const isLight = id === 'light1' || id === 'light2' || id === 'light3';
  if (isLight && f.frame === R.holdFrame && f.heldFrames >= R.holdFrame) {
    const extra = table.heavy.stamina - mv.stamina;
    if (f.stamina >= extra) { spend(f, extra); f.move = 'heavy'; }
  }

  const move = table[f.move!];
  if (f.frame === move.startup && id !== 'throw') {
    emit(m, 'swing', who, { move: f.move! });
    const { quake } = rulesOf(f);
    if (quake && f.move === 'heavy') emit(m, 'quake', who, { x: f.x + f.facing * quake });
  }
  const { crash } = rulesOf(f);
  if (crash && f.move === 'special' && f.frame >= move.startup && f.frame < move.startup + move.active) {
    if (f.hasHit) f.frame = move.startup + move.active;
    else if (Math.abs(f.x) >= R.stageHalf - 0.05 && f.x * f.facing > 0) {
      stunFor(f, 'stagger', crash); f.vx = -f.facing * 0.09;
      emit(m, 'crash', who, { y: 1.2 });
      return;
    }
  }
  f.vx = f.frame < move.startup + move.active ? f.facing * move.lunge : f.vx * R.friction;

  const pastActive = f.frame >= move.startup + move.active;
  if (f.buffer && pastActive) {
    const next = NEXT_LIGHT[f.move!];
    if (f.buffer === 'light' && next && f.frame >= move.startup + move.active + R.chainDelay) {
      if (startMove(m, who, next)) return;
    } else if (f.connected && ((f.buffer === 'kick' && isLight && next) || (f.buffer === 'special' && f.meter >= R.meter))) {
      if (startMove(m, who, f.buffer)) return;
    }
  }
  if (f.frame >= lengthOf(f, f.move!)) setState(f, 'idle');
}

/** Both fighters are thrown apart and nobody is hurt. */
function breakGrab(m: Match) {
  for (const f of m.fighters) {
    f.buffer = null; f.hasHit = true; f.y = 0; f.vy = 0;
    stunFor(f, 'stagger', 20);
    f.vx = -f.facing * 0.18;
  }
  emit(m, 'tech', -1, { x: (m.fighters[0].x + m.fighters[1].x) / 2, y: 1.1 });
}

/** The thrower drives both bodies until the enemy hits the floor. */
function slamStep(m: Match, who: 0 | 1) {
  const f = m.fighters[who], other = (1 - who) as 0 | 1, o = m.fighters[other];
  f.vx = 0;
  if (f.frame <= R.techWindow && o.buffer === 'grab') { breakGrab(m); return; }
  if (f.frame < R.slamImpact) {
    const lift = clamp((f.frame - 4) / 14, 0, 1);
    const drop = clamp((f.frame - 22) / (R.slamImpact - 22), 0, 1);
    const b = BUILDS[f.build];
    o.x = f.x + f.facing * (0.8 - 0.35 * lift + 0.6 * drop) * b.carryOut;
    o.y = b.carryUp * Math.sin((lift * Math.PI) / 2) * (1 - drop * drop);
    o.vx = 0; o.vy = 0;
  } else if (f.frame === R.slamImpact) {
    const damage = movesOf(f).grab.damage;
    o.y = 0;
    o.hp = Math.max(0, o.hp - damage);
    setState(o, 'down');
    o.vx = f.facing * 0.06;
    gainMeter(f, damage * R.meterDealt);
    gainMeter(o, damage * R.meterTaken);
    m.hitstop = 9;
    m.lastBlow = { move: 'grab', standing: false };
    emit(m, 'slam', who, { x: o.x, y: 0.1, move: 'grab', damage });
  }
  if (f.frame >= R.slamFrames) setState(f, 'idle');
}

function fighterStep(m: Match, who: 0 | 1, input: Input) {
  const f = m.fighters[who];
  f.frame++;
  trackHolds(f, input);
  const { poise, poiseBack } = rulesOf(f);
  if (poise) f.poise = Math.min(poise, f.poise + poiseBack);

  if (f.staminaDelay > 0) f.staminaDelay--;
  else f.stamina = Math.min(R.stamina, f.stamina + (f.state === 'block' ? R.staminaRegenBlocking : R.staminaRegen));

  switch (f.state) {
    case 'idle': case 'walk': case 'crouch': case 'block':
      f.comboTaken = 0;
      neutralStep(m, who, input);
      break;
    case 'air':
      if ((f.buffer === 'light' || f.buffer === 'heavy') && f.y > 0.5) {
        faceEnemy(f, m.fighters[1 - who]);
        startMove(m, who, 'dive');
      } else if (f.buffer === 'meteor' && f.y > 0.45) {
        faceEnemy(f, m.fighters[1 - who]);
        startMove(m, who, 'meteor');
      } else if (f.buffer === 'kick' && f.y > 0.35) {
        faceEnemy(f, m.fighters[1 - who]);
        startMove(m, who, 'airkick');
      } else if (f.buffer === 'throw' && (!f.armed || f.y > 0.45)) {
        startMove(m, who, 'smash');
      }
      break;
    case 'attack': attackStep(m, who); break;
    case 'slam': slamStep(m, who); break;
    case 'dodge':
      if (tryBlink(m, who)) break;
      if (f.frame > R.dodgeFrames - 6) f.vx *= 0.8;
      if (f.frame >= R.dodgeFrames) setState(f, 'idle');
      break;
    case 'hitstun': case 'blockstun': case 'stagger':
      f.vx *= R.friction;
      if (f.frame >= f.stun && f.y === 0) setState(f, 'idle');
      break;
    case 'down':
      f.vx *= f.y > 0 ? 0.98 : R.friction;
      if (f.hp <= 0) break;
      if (f.frame >= R.downFrames && f.y === 0) setState(f, 'getup');
      break;
    case 'getup':
      f.vx = 0;
      if (f.frame >= R.getupFrames) setState(f, 'idle');
      break;
    case 'ko': f.vx *= f.y > 0 ? 0.98 : R.friction; break;
    case 'grabbed': case 'win': case 'doomed': case 'finish': f.vx = 0; break;
  }
}

function physics(m: Match, who: 0 | 1) {
  const f = m.fighters[who];
  if (f.state === 'grabbed') return;
  f.x += f.vx;
  if (f.y > 0 || f.vy > 0) {
    f.vy -= R.gravity;
    f.y += f.vy;
    if (f.y <= 0) {
      f.y = 0; f.vy = 0;
      emit(m, 'land', who);
      if (f.state === 'air') { setState(f, 'idle'); f.vx = 0; }
      if (f.state === 'attack' && f.move === 'dive') { f.frame = MOVES.dive.startup + MOVES.dive.active; f.vx = 0; }
      if (f.state === 'attack' && f.move === 'airkick') { f.frame = movesOf(f).airkick.startup + movesOf(f).airkick.active; f.vx = 0; }
      if (f.state === 'attack' && f.move === 'smash') f.vx = 0;
      // One frame further for a leap, because the frame it starts on is the one it takes off.
      if (f.state === 'attack' && f.move === 'meteor') { f.frame = movesOf(f).meteor.startup + (rulesOf(f).leap ? 1 : 0); f.vx = 0; m.hitstop = Math.max(m.hitstop, 4); emit(m, 'quake', who); }
    }
  }
}

function separate(m: Match) {
  const [a, b] = m.fighters;
  const solid = (f: Fighter) => !['dodge', 'grabbed', 'down', 'ko', 'getup', 'doomed', 'finish'].includes(f.state);
  if (solid(a) && solid(b) && Math.abs(a.y - b.y) < Math.max(rulesOf(a).over, rulesOf(b).over)) {
    const overlap = (BUILDS[a.build].width + BUILDS[b.build].width) / 2 - Math.abs(b.x - a.x);
    if (overlap > 0) {
      const dir = b.x === a.x ? a.facing : Math.sign(b.x - a.x);
      const grounded = a.y === 0 && b.y === 0;
      const move = grounded ? overlap / 2 : Math.min(overlap / 2, 0.06);
      a.x -= dir * move; b.x += dir * move;
      // At a wall the free fighter gives up the whole distance.
      for (const [f, o] of [[a, b], [b, a]] as const) {
        const over = Math.abs(f.x) - R.stageHalf;
        if (over > 0) { const s = Math.sign(f.x); f.x -= s * over; o.x -= s * over; }
      }
    }
  }
  for (const f of m.fighters) f.x = clamp(f.x, -R.stageHalf, R.stageHalf);
}

export function isSafe(f: Fighter): boolean {
  if (['down', 'getup', 'grabbed', 'slam', 'ko', 'win', 'doomed', 'finish'].includes(f.state)) return true;
  if (f.state === 'dodge') return f.frame >= R.dodgeSafeFrom && f.frame <= R.dodgeSafeTo;
  return f.state === 'attack' && rulesOf(f).nimble && (f.move === 'special' || f.move === 'blink') && f.frame < movesOf(f)[f.move].startup;
}

export interface Box { x0: number; x1: number; y0: number; y1: number }

export function hurtBox(f: Fighter): Box {
  const b = BUILDS[f.build], h = f.state === 'crouch' ? R.crouchHeight : b.height;
  return { x0: f.x - b.hurtHalf, x1: f.x + b.hurtHalf, y0: f.y, y1: f.y + h };
}

/** The area this fighter's attack covers right now, or null when nothing is dangerous. */
export function hitBox(f: Fighter): Box | null {
  if (f.state !== 'attack' || !f.move || f.move === 'throw' || f.move === 'smash' || f.hasHit) return null;
  const mv = movesOf(f)[f.move];
  if (f.frame < mv.startup || f.frame >= mv.startup + mv.active) return null;
  if (f.move === 'meteor') {
    // A leap is only dangerous on the way down.
    if (rulesOf(f).leap && (f.vy > 0 || f.frame === mv.startup && f.y === 0)) return null;
    return f.y > 0
      ? { x0: f.x - 0.55, x1: f.x + 0.55, y0: f.y - 0.3, y1: f.y + 1 }
      : { x0: f.x - mv.reach, x1: f.x + mv.reach, y0: mv.yMin, y1: mv.yMax };
  }
  const tip = f.x + f.facing * mv.reach;
  return { x0: Math.min(f.x, tip), x1: Math.max(f.x, tip), y0: f.y + mv.yMin, y1: f.y + mv.yMax };
}

const overlaps = (a: Box, b: Box) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;

/** blade is set when a thrown sword did the hitting and the attacker's body is elsewhere. */
function applyHit(m: Match, who: 0 | 1, id: MoveId, counter: boolean, blade: Blade | null = null) {
  const a = m.fighters[who], other = (1 - who) as 0 | 1, d = m.fighters[other];
  const mv = movesOf(a)[id];
  // The way the blow travels. A shockwave pushes outward from the middle.
  const dir = blade ? blade.dir : id === 'meteor' ? (d.x >= a.x ? 1 : -1) : a.facing;
  if (blade) blade.hasHit = true; else a.hasHit = true;
  const at = { x: d.x - dir * (id === 'airkick' ? 0.08 : 0.25), y: blade ? blade.y : clamp(a.y + (mv.yMin + mv.yMax) / 2, d.y + 0.4, d.y + (id === 'airkick' ? 1.62 : 1.5)), move: id };

  if (id === 'grab') {
    const { lift } = rulesOf(d);
    if (lift === 'reversal' && d.y === 0 && !['stagger', 'hitstun', 'slam'].includes(d.state)) {
      // He gets his arms round the other one first.
      d.hasHit = true; d.connected = true; d.buffer = null;
      setState(d, 'slam'); d.frame = 0; d.move = 'grab'; d.facing = a.x > d.x ? 1 : -1;
      setState(a, 'grabbed'); a.buffer = null;
      emit(m, 'reversal', other, at);
      return;
    }
    if (lift === 'no') {
      stunFor(a, 'stagger', 18); a.vx = -a.facing * 0.14;
      emit(m, 'tooheavy', who, at);
      return;
    }
    if (d.y > 0 || d.state === 'hitstun') return;
    a.connected = true;
    setState(a, 'slam'); a.move = 'grab';
    setState(d, 'grabbed'); d.buffer = null;
    faceEnemy(d, a);
    emit(m, 'grab', who, at);
    return;
  }

  const guarding = (d.state === 'block' || (d.state === 'blockstun' && d.blockHeld)) && d.facing === -dir;
  if (!blade) a.connected = id !== 'airkick' || !guarding;
  // A guard gives him nothing to spring from.
  if (id === 'airkick') { a.vy = guarding ? 0.05 : 0.125; a.vx = -a.facing * (guarding ? 0.045 : 0.03); a.frame = mv.startup + mv.active; }
  if (guarding) {
    if (d.state === 'block' && d.blockFrames <= R.parryWindow) {
      if (!blade) { stunFor(a, 'stagger', rulesOf(a).parryStagger); a.vx = -a.facing * 0.06; }
      setState(d, 'idle');
      gainMeter(d, R.parryMeter);
      m.hitstop = 14;
      emit(m, 'parry', other, at);
      return;
    }
    d.hp = Math.max(1, d.hp - mv.chip);
    spend(d, mv.guard);
    d.vx = dir * mv.pushBlock;
    m.hitstop = Math.ceil(mv.hitstop * 0.6);
    if (d.stamina <= 0) {
      stunFor(d, 'stagger', R.guardBreakStagger);
      emit(m, 'guardbreak', other, at);
    } else {
      stunFor(d, 'blockstun', mv.blockstun);
      emit(m, 'block', other, at);
    }
    return;
  }

  d.comboTaken++;
  const scale = Math.max(R.comboFloor, R.comboScale ** (d.comboTaken - 1)) * (counter ? R.counterBonus : 1);
  const returning = blade?.phase === 'back';
  const b = rulesOf(d), fromBehind = b.back && dir === d.facing ? b.back : 1;
  const damage = Math.round(mv.damage * scale * (returning ? 0.6 : 1) * ((d.angry && b.angryTaken) || b.taken) * fromBehind);
  d.hp = Math.max(0, d.hp - damage);
  gainMeter(a, id === 'special' ? 0 : damage * R.meterDealt);
  gainMeter(d, damage * R.meterTaken);
  d.vx = dir * mv.push;
  m.lastBlow = { move: id, standing: d.y === 0 && !blade };
  m.hitstop = mv.hitstop;
  if (b.steady === 'always' || (b.steady === 'attacking' && (d.state === 'attack' || d.state === 'stagger'))) {
    // He takes the cut and keeps coming, until enough of them land in a short time.
    d.vx *= 0.25;
    if (d.state !== 'stagger' && (d.poise -= mv.damage * scale * fromBehind * (b.weak?.[id] ?? 1)) <= 0) {
      d.poise = b.poise;
      stunFor(d, 'stagger', b.toppleFrames);
      if (d.y > 0) d.vy = Math.min(d.vy, 0);
      emit(m, 'topple', who, at);
    }
  } else if (mv.knockdown || d.y > 0) {
    setState(d, 'down');
    d.vy = 0.11;
  } else {
    stunFor(d, 'hitstun', returning ? 14 : mv.hitstun);
  }
  emit(m, 'hit', who, { ...at, damage, combo: d.comboTaken, counter });
  if (b.anger && !d.angry && d.hp > 0 && d.hp <= b.anger) { d.angry = true; d.poise = b.poise; emit(m, 'rage', other, { y: b.height * 0.85 }); }
}

function perfectDodge(m: Match, who: 0 | 1) {
  const f = m.fighters[who];
  f.perfectLeft = R.perfectWindow;
  gainMeter(f, R.perfectMeter);
  m.hitstop = Math.max(m.hitstop, 5);
  emit(m, 'perfect', who, { y: f.y + 0.9 });
}

/** The smashed sword on its way down. It cuts whoever it meets, and shakes the floor where it strikes. */
function smashDown(m: Match, who: 0 | 1, b: Blade, stick: () => void) {
  const other = (1 - who) as 0 | 1, d = m.fighters[other], floor = b.y <= 0.15, wide = floor ? R.smashShock : 0.2;
  if (floor) b.y = 0.15;
  b.x = clamp(b.x, -R.stageHalf, R.stageHalf);
  const box = { x0: Math.min(b.x, b.prevX) - wide, x1: Math.max(b.x, b.prevX) + wide, y0: Math.max(0, b.y - 0.15), y1: floor ? 0.5 : b.prevY + 0.1 };
  if (!b.hasHit && overlaps(box, hurtBox(d))) {
    if (d.state === 'dodge' && d.frame <= R.perfectTo && isSafe(d)) { b.hasHit = true; perfectDodge(m, other); }
    else if (!isSafe(d)) applyHit(m, who, 'smash', false, b);
  }
  if (!floor) return;
  emit(m, 'quake', who, { x: b.x, y: 0, move: 'smash' });
  stick();
}

function bladeStep(m: Match, who: 0 | 1) {
  const b = m.blades[who];
  if (!b) return;
  const a = m.fighters[who], other = (1 - who) as 0 | 1, d = m.fighters[other];
  b.prevX = b.x; b.prevY = b.y;
  b.age++;
  const stick = () => { b.phase = 'stuck'; b.age = 0; emit(m, 'stick', who, { x: b.x, y: 0.1 }); };

  if (b.phase === 'held') {
    // It stays with the one who caught it until he is bored of it or falters.
    b.x = d.x + d.facing * 0.9; b.y = BUILDS[d.build].height * 0.55;
    if (b.age >= rulesOf(d).snatch || ['stagger', 'down', 'ko'].includes(d.state)) { b.x = clamp(b.x, -R.stageHalf, R.stageHalf); stick(); }
    return;
  }
  if (b.phase === 'stuck') {
    b.y += (0.42 - b.y) * 0.3;
    if (b.age > R.bladeWait) recall(m, who);
    return;
  }
  const smash = b.phase === 'out' && b.move === 'smash';
  if (b.phase === 'out') {
    b.x += b.vx; b.y += b.vy; b.travelled += Math.abs(b.vx);
  } else if (b.age < 0) {
    return;
  } else {
    const hand = a.y + 1.15, speed = Math.min(0.42, 0.08 + b.age * 0.02);
    b.dir = a.x >= b.x ? 1 : -1;
    b.x += b.dir * Math.min(speed, Math.abs(a.x - b.x));
    b.y += (hand - b.y) * 0.3;
    if (Math.abs(a.x - b.x) < 0.45) {
      m.blades[who] = null; a.armed = true;
      emit(m, 'catch', who, { y: hand });
      return;
    }
  }
  if (smash) { smashDown(m, who, b, stick); return; }
  const box = { x0: Math.min(b.x, b.prevX) - 0.3, x1: Math.max(b.x, b.prevX) + 0.3, y0: b.y - 0.13, y1: b.y + 0.12 };
  // On the way back it needs a moment to pick up speed before it can cut.
  const sharp = b.phase === 'out' || b.age >= R.bladeWake;
  if (sharp && !b.hasHit && overlaps(box, hurtBox(d))) {
    if (d.state === 'dodge' && d.frame <= R.perfectTo && isSafe(d)) { b.hasHit = true; perfectDodge(m, other); }
    else if (b.phase === 'out' && rulesOf(d).snatch && b.dir === -d.facing && isNeutral(d)) {
      b.phase = 'held'; b.age = 0; b.hasHit = true;
      emit(m, 'snatch', other, { x: b.x, y: b.y });
      return;
    }
    else if (!isSafe(d)) {
      applyHit(m, who, b.move, false, b);
      if (b.phase === 'out') { b.x += b.dir * 0.5; stick(); }
    }
  }
  if (b.phase === 'out' && (b.travelled >= R.bladeRange || Math.abs(b.x) >= R.stageHalf)) {
    b.x = clamp(b.x, -R.stageHalf, R.stageHalf);
    stick();
  }
}

function resolveHits(m: Match) {
  const landed = ([0, 1] as const).map((who) => {
    const a = m.fighters[who], d = m.fighters[1 - who], box = hitBox(a);
    if (!box || !overlaps(box, hurtBox(d))) return null;
    if (d.state === 'dodge' && d.frame <= R.perfectTo && isSafe(d)) { a.hasHit = true; perfectDodge(m, (1 - who) as 0 | 1); }
    if (isSafe(d)) return null;
    const counter = d.state === 'attack' && d.move !== null && d.frame < movesOf(d)[d.move].startup;
    return { id: a.move!, counter };
  });
  if (landed[0]?.id === 'grab' && landed[1]?.id === 'grab') {
    breakGrab(m);
    return;
  }
  // A strike beats a grab that connects on the same frame.
  const grabLoses = landed[0] && landed[1];
  for (const who of [0, 1] as const) {
    const hit = landed[who];
    if (hit && !(grabLoses && hit.id === 'grab')) applyHit(m, who, hit.id, hit.counter);
  }
}

function endRound(m: Match, winner: 0 | 1 | -1) {
  m.roundWinner = winner;
  if (winner !== -1) m.wins[winner]++;
  m.phase = 'roundEnd'; m.phaseFrame = 0;
  emit(m, 'roundEnd', winner);
}

/** Everything after the last hit of the match is a short scene instead of a normal round end. */
function startFinish(m: Match, winner: 0 | 1) {
  const w = m.fighters[winner], loserId = (1 - winner) as 0 | 1, l = m.fighters[loserId];
  const blow = m.lastBlow;
  const past = l.x + w.facing * (2.1 + (rulesOf(l).hurtHalf - R.hurtHalf) * 2);
  let style: FinishStyle = 'backturn';
  if (blow?.standing && w.y === 0 && w.build === 'human' && !['kick', 'grab'].includes(blow.move)) {
    style = (blow.move === 'special' || blow.move === 'blink') && Math.abs(past) < R.stageHalf ? 'delayed' : 'sheathe';
  }
  m.finish = { style, winner, fromX: w.x, toX: style === 'delayed' ? past : w.x };
  m.blades = [null, null];
  for (const f of m.fighters) f.armed = true;
  setState(w, 'finish');
  w.vx = 0;
  if (style === 'backturn') {
    if (l.y === 0 && l.state !== 'down') l.vy = 0.09;
    setState(l, 'ko');
    emit(m, 'ko', loserId);
  } else {
    // The enemy does not know it has lost yet.
    l.y = 0; l.vy = 0; l.vx = 0;
    setState(l, 'doomed');
    l.facing = w.x > l.x ? 1 : -1;
  }
  m.hitstop = 24;
  emit(m, 'lastcut', winner);
  endRound(m, winner);
}

const FINISH_END: Record<FinishStyle, number> = { sheathe: 235, delayed: 240, backturn: 190 };

function finishStep(m: Match, skip: boolean) {
  const { style, winner, fromX, toX } = m.finish!;
  const w = m.fighters[winner], loserId = (1 - winner) as 0 | 1, l = m.fighters[loserId];
  const t = m.phaseFrame;
  const fall = () => { setState(l, 'ko'); l.vx = rulesOf(l).nimble ? 0 : -l.facing * 0.12; emit(m, 'ko', loserId); };
  if (style === 'sheathe') {
    if (t === 42) emit(m, 'flick', winner);
    if (t === 138) { emit(m, 'click', winner); fall(); }
  } else if (style === 'delayed') {
    if (t === 4) emit(m, 'dash', winner);
    if (t >= 4 && t <= 12) w.x = fromX + (toX - fromX) * ((t - 4) / 8);
    if (t === 92) emit(m, 'click', winner);
    if (t === 112) { emit(m, 'latecut', winner, { x: l.x, y: 1 }); fall(); }
  }
  if (t >= FINISH_END[style] || (skip && t > 30)) {
    m.phase = 'matchEnd'; m.phaseFrame = 0;
    if (l.state === 'doomed') setState(l, 'ko');
    emit(m, 'matchEnd', winner);
  }
}

function checkRoundOver(m: Match) {
  const [a, b] = m.fighters;
  if ((a.hp <= 0) !== (b.hp <= 0)) {
    const winner = a.hp > 0 ? 0 : 1;
    if (m.wins[winner] + 1 >= R.winsNeeded) { startFinish(m, winner); return; }
  }
  if (a.hp <= 0 || b.hp <= 0) {
    for (const who of [0, 1] as const) {
      const f = m.fighters[who];
      if (f.hp > 0) continue;
      if (f.y === 0 && f.state !== 'down') f.vy = 0.09;
      setState(f, 'ko');
      emit(m, 'ko', who);
    }
    m.hitstop = 24;
    endRound(m, a.hp > 0 ? 0 : b.hp > 0 ? 1 : -1);
  } else if (--m.timer <= 0) {
    m.timer = 0;
    endRound(m, a.hp > b.hp ? 0 : b.hp > a.hp ? 1 : -1);
  }
}

function nextRound(m: Match) {
  const meters = m.fighters.map((f) => f.meter);
  const [a, b] = m.fighters;
  m.fighters = [createFighter(-R.startX, 1, a.build), createFighter(R.startX, -1, b.build)];
  m.fighters.forEach((f, i) => { f.meter = meters[i]; });
  m.round++;
  m.phase = 'intro'; m.phaseFrame = 0;
  m.blades = [null, null]; m.lastBlow = null;
  m.timer = R.roundSeconds * R.fps;
}

/** A big fighter cannot jump, crouch, roll or throw. For the one who leaps, up means that. */
const heavyInput = (i: Input, leap: boolean): Input => ({ ...i, up: leap && i.up, down: false, dodge: false, throw: false });
/** Advances the match by one frame. Everything that happened is left in m.events. */
export function stepMatch(m: Match, given: [Input, Input]): void {
  const inputs = given.map((i, n) => (rulesOf(m.fighters[n]).nimble ? i : heavyInput(i, !!rulesOf(m.fighters[n]).leap))) as [Input, Input];
  m.events = [];
  for (const f of m.fighters) { f.prevX = f.x; f.prevY = f.y; }
  if (m.phase === 'fight') m.fighters.forEach((f, i) => readInput(f, inputs[i]));
  if (m.hitstop > 0) { m.hitstop--; return; }

  if (m.phase === 'intro') {
    if (m.phaseFrame === 0) emit(m, 'round', -1);
    if (++m.phaseFrame >= R.introFrames) { m.phase = 'fight'; m.phaseFrame = 0; emit(m, 'fight', -1); }
    return;
  }

  const live = m.phase === 'fight';
  for (const who of [0, 1] as const) fighterStep(m, who, live ? inputs[who] : NEUTRAL);
  for (const who of [0, 1] as const) physics(m, who);
  separate(m);
  if (live) {
    resolveHits(m);
    bladeStep(m, 0); bladeStep(m, 1);
    checkRoundOver(m);
    return;
  }

  m.phaseFrame++;
  if (m.phase === 'roundEnd' && m.finish) {
    finishStep(m, inputs.some((i) => i.light));
  } else if (m.phase === 'roundEnd') {
    const w = m.roundWinner;
    if (w !== null && w !== -1 && m.phaseFrame > 45 && isNeutral(m.fighters[w])) setState(m.fighters[w], 'win');
    if (m.phaseFrame >= R.roundEndFrames - 30) {
      if (Math.max(...m.wins) >= R.winsNeeded) { m.phase = 'matchEnd'; m.phaseFrame = 0; emit(m, 'matchEnd', w ?? -1); }
      else nextRound(m);
    }
  }
}
