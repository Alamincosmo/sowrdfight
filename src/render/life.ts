import type { StateId } from '../sim/types';

/**
 * What a living body does on top of its poses: breath, sway, small steps, glances, and parts that follow late and swing past.
 * Everything here is a small amount that the rig adds to the pose. The poses, their timing and the sim know nothing about it.
 */
export interface Living {
  /** How far the chest is swollen, 0 to about 0.09, and how far the shoulders ride up with it, in radians. */
  ribs: number; shrug: number;
  /** Hips, in metres, over feet that stay where they are. y only goes down, so the legs can always reach. */
  hipX: number; hipY: number; hipZ: number; yaw: number; tip: number;
  twist: number; lean: number; side: number;
  headYaw: number; headPitch: number; headTilt: number;
  shR: number; shRy: number; elR: number; blade: number; shL: number; shLy: number; elL: number;
  /** Opens the left hand a little to take a fresh grip. */
  regrip: number;
  /** Swing of the robe from the body's starts and stops. */
  hem: number;
  /** Small steps on the spot, right foot first. */
  feet: { x: number; z: number; lift: number }[];
  /** 1 while air streams out. */
  out: number;
}
export interface Now {
  state: StateId; frame: number;
  /** Speed forward and up, in metres a second for a man of normal size. */
  speed: number; rise: number;
  /** While a blow is on its way the sword arm has to be exactly where the move puts it. */
  tight: boolean;
  /** How fast the pose turns and bends the body, and how far up or down the other fighter's head is. */
  turning?: number; bending?: number; look?: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Follows a target like a weight on a spring. damp below 1 swings past it, as loose things do. */
export class Spring {
  x = 0; v = 0;
  to(target: number, hz: number, damp: number, dt: number) {
    const w = 2 * Math.PI * hz, n = Math.max(1, Math.ceil(dt * Math.max(60, w * 3))), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((target - this.x) * w * w - 2 * damp * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  reset() { this.x = this.v = 0; }
}

const LYING: StateId[] = ['down', 'ko', 'grabbed', 'dodge'];
/** How much of the restless movement shows in each state. A dazed man sways more, a striking man hardly at all. */
const EASE: Partial<Record<StateId, number>> = { idle: 1, crouch: 0.8, block: 0.6, walk: 0.45, attack: 0.15, slam: 0.15, air: 0.2, hitstun: 0.4, blockstun: 0.4, stagger: 1.5, doomed: 1.4, win: 0.9, finish: 0.7, getup: 0.4 };

export class Life {
  private t: number; private breath: number; private tired = 0; private ease = 0;
  private own: number; private pace = 1; private depth = 1;
  private hold = 1; private lastSpeed = 0; private pull = 0;
  private s = Object.fromEntries(['lean', 'twist', 'side', 'pitch', 'look', 'glance', 'blade', 'elR', 'shR', 'shL', 'shLy', 'elL', 'hip', 'dip', 'hem'].map((k) => [k, new Spring()])) as Record<string, Spring>;
  private glance = 0; private glanceIn = 1; private gripIn = 3; private grip = 0;
  private step = { foot: 0, at: 1, wait: 2, from: [0, 0], to: [0, 0] };
  private feet = [{ x: 0, z: 0, lift: 0 }, { x: 0, z: 0, lift: 0 }];

  constructor(private seed: number) { this.own = 0.86 + ((seed * 0.618) % 1) * 0.3; this.t = seed * 37.7; this.breath = (seed * 0.41) % 1; this.glanceIn = 1 + this.chance(); }
  private chance() { this.seed = (this.seed * 16807 + 11) % 2147483647; return (this.seed % 10007) / 10007; }
  /** Slow wandering that never repeats: three waves whose lengths do not fit together. */
  private wander(speed: number, k: number) { const t = this.t * speed + k * 5.3; return 0.5 * Math.sin(t) + 0.32 * Math.sin(t * 1.73 + k) + 0.18 * Math.sin(t * 2.91 + k * 2.2); }

  reset() { this.tired = 0; this.ease = 0; Object.values(this.s).forEach((s) => s.reset()); this.feet.forEach((f) => { f.x = f.z = f.lift = 0; }); this.step.at = 1; }
  /** Work: every blow, jump and hit makes the breath a little heavier for a while. */
  strain(amount: number) { this.tired = Math.min(1, this.tired + amount); }
  /** A hit at this height (1.8 is the head of a man), as strong as power. High ones throw the head back, low ones fold the body over the blow. */
  flinch(height: number, power: number) {
    const high = clamp((height - 0.9) / 0.6, -1, 1), s = this.s, way = this.chance() < 0.5 ? -1 : 1;
    s.lean.v += (high > 0 ? 2 + high * 2.6 : -3.4) * power; s.pitch.v += (high > 0 ? 6 : -4) * power; s.twist.v += way * 3.2 * power; s.side.v += way * 1.4 * power;
    s.shL.v += 5 * power; s.elL.v += 5 * power; s.hip.v -= 0.5 * power; s.dip.v += 0.5 * power; this.strain(0.1 * power);
  }

  update(n: Now, dt: number): Living {
    dt = Math.min(dt, 0.1); this.t += dt;
    const s = this.s, lying = LYING.includes(n.state), want = lying ? 0 : EASE[n.state] ?? 0.5;
    this.ease += (want - this.ease) * (1 - Math.exp(-dt * (want < this.ease ? 9 : 3)));
    const e = this.ease, free = lying ? 0 : 1;

    // Breath. In quickly, out slowly, then a rest that disappears when he is tired.
    this.tired *= Math.exp(-dt / 9);
    const tired = this.tired; this.breath += dt * mix(0.27, 0.72, tired) * this.own * this.pace * (n.state === 'ko' ? 0.6 : 1);
    // No breath is quite like the one before.
    if (this.breath >= 1) { this.breath -= 1; this.pace = 0.88 + this.chance() * 0.26; this.depth = 0.85 + this.chance() * 0.2; }
    const b = this.breath, end = mix(0.82, 0.98, tired), air = b < 0.36 ? smooth(b / 0.36) : b < 0.42 ? 1 : 1 - smooth((b - 0.42) / (end - 0.42));
    // Air is pressed out on the blow and held while blocking.
    this.hold += ((n.tight ? 0.15 : 1) - this.hold) * (1 - Math.exp(-dt * (n.tight ? 25 : 5)));
    const deep = mix(0.62, 1, tired) * this.depth * (n.state === 'ko' ? 0.5 : 1), full = air * deep * this.hold, chest = full * free;

    // Things that hang on a moving body stay behind when it starts and run on when it stops.
    const push = clamp((n.speed - this.lastSpeed) / Math.max(dt, 1 / 240), -60, 60); this.lastSpeed = n.speed;
    this.pull += (push - this.pull) * (1 - Math.exp(-dt * 20));
    const drag = clamp(this.pull * 0.011, -0.3, 0.3) * free, fall = clamp(n.rise * 0.02, -0.12, 0.12) * free, turn = clamp(n.turning ?? 0, -9, 9) * free, bend = clamp(n.bending ?? 0, -9, 9) * free, loose = n.tight ? 0 : 1;

    if ((this.glanceIn -= dt) < 0) { this.glanceIn = 1.3 + this.chance() * 3; this.glance = (this.chance() - 0.5) * 0.17; }
    if ((this.gripIn -= dt) < 0) { this.gripIn = 3.5 + this.chance() * 5; this.grip = 0.5; }
    this.grip = Math.max(0, this.grip - dt);
    this.shuffle(n, dt);

    const lean = s.lean.to(drag + bend * -0.012, 2.6, 0.38, dt), twist = s.twist.to(0, 2.8, 0.36, dt), side = s.side.to(0, 2.2, 0.4, dt);
    const nod = s.pitch.to(-drag * 0.5 - bend * 0.03 - fall, 3, 0.4, dt), look = s.look.to(clamp((n.look ?? 0) * 0.75, -0.55, 0.55) * free, 2.4, 0.75, dt), glance = s.glance.to((this.glance * e) - turn * 0.02, 2.1, 0.75, dt);
    const lag = s.blade.to((-turn * 0.018 + bend * 0.022 + drag * 0.5) * loose, 2.4, 0.34, dt);
    const w = (speed: number, k: number) => this.wander(speed, k) * e;
    return {
      ribs: full * 0.085, shrug: chest * mix(0.085, 0.15, tired),
      hipX: w(0.62, 1) * 0.024 + s.hip.to(0, 2.6, 0.45, dt) * 0.4, hipZ: w(0.47, 2) * 0.021,
      hipY: Math.max(-0.058, Math.min(0, -0.004 - (1 - air) * 0.025 * e * mix(1, 1.5, tired) - Math.abs(w(0.62, 1)) * 0.006 - Math.abs(s.dip.to(0, 2.2, 0.6, dt)) * 0.5)) * free,
      yaw: w(0.53, 3) * 0.05, tip: w(0.47, 2) * 0.045,
      twist: twist + w(0.71, 4) * 0.045 - turn * 0.006, lean: lean + chest * mix(0.05, 0.08, tired) - (1 - air) * 0.018 * e, side: side - w(0.47, 2) * 0.05,
      headYaw: glance + w(0.9, 5) * 0.03, headPitch: look + nod - chest * 0.03 + w(0.83, 6) * 0.025, headTilt: w(0.59, 7) * 0.035 + side * -0.5,
      shR: s.shR.to((fall * 1.2 + bend * 0.012) * loose, 2.8, 0.4, dt) - chest * 0.03 + w(0.77, 8) * 0.03, shRy: w(0.66, 9) * 0.045, elR: s.elR.to((drag * -0.4 + fall) * loose, 2.6, 0.36, dt) + w(0.93, 10) * 0.05 + chest * 0.06,
      blade: lag + w(1.05, 11) * 0.065 + chest * 0.07,
      shL: s.shL.to(-drag * 0.9 + fall * 2.4 + bend * 0.03, 2.2, 0.3, dt) + w(0.74, 12) * 0.045 - chest * 0.03, shLy: s.shLy.to(turn * -0.03, 2.2, 0.32, dt) + w(0.61, 13) * 0.04, elL: s.elL.to(-drag * 0.7 + fall * 2, 2, 0.28, dt) + w(0.88, 14) * 0.06,
      regrip: Math.sin((this.grip / 0.5) * Math.PI) * 0.2 * (n.state === 'idle' ? 1 : 0),
      hem: s.hem.to(-drag * 0.9 + Math.sin(this.t * 1.3) * 0.02 * free, 1.6, 0.28, dt),
      feet: this.feet, out: b > 0.42 && b < end ? Math.sin(((b - 0.42) / (end - 0.42)) * Math.PI) * mix(0.6, 1, tired) : 0,
    };
  }

  /** Nobody stands on one spot for long. Every few seconds one foot is set down a little further along. */
  private shuffle(n: Now, dt: number) {
    const p = this.step, waiting = n.state === 'idle' && n.frame > 25;
    if (p.at >= 1 && waiting && (p.wait -= dt) < 0) {
      p.foot = 1 - p.foot; p.at = 0; p.wait = 1.6 + this.chance() * 3.4;
      const f = this.feet[p.foot]; p.from = [f.x, f.z]; p.to = [(this.chance() - 0.5) * 0.11, (this.chance() - 0.35) * 0.07];
    }
    if (p.at < 1) {
      p.at = Math.min(1, p.at + dt / 0.3); const f = this.feet[p.foot], t = smooth(p.at);
      f.x = mix(p.from[0], p.to[0], t); f.z = mix(p.from[1], p.to[1], t); f.lift = Math.sin(p.at * Math.PI) * 0.035;
    }
    if (n.state !== 'idle') { const k = Math.exp(-dt * 8); for (const f of this.feet) { f.x *= k; f.z *= k; f.lift *= k; } p.at = 1; }
  }
}

/** One way of walking: metres covered by a left and a right step together, and the part of that time each foot is on the floor. */
export interface Gait { cycle: number; duty: number; quick: number }
/** Slow steps keep a foot on the floor all the time. Fast ones are longer and spring from foot to foot. */
export function gaitFor(speed: number): Gait {
  const quick = clamp((Math.abs(speed) - 1) / 3, 0, 1), duty = mix(0.6, 0.37, quick);
  return { cycle: mix(0.6, 0.77, quick) / duty, duty, quick };
}
export interface Foot { x: number; y: number; /** Toes up when positive. */ tilt: number; down: boolean }
const ANKLE = 0.1, TOE = 0.17;
/** Where the hips and both ankles are at one moment of a step, for a man, measured from the floor under him. phase runs from 0 to 1. */
export function gait(phase: number, g: Gait): { hip: number; feet: [Foot, Foot] } {
  const reach = (g.cycle * g.duty) / 2, q = g.quick, off = mix(0.5, 0.85, q), roll = 0.62;
  const toe = (t: number) => ({ x: TOE - TOE * Math.cos(t) + ANKLE * Math.sin(t), y: TOE * Math.sin(t) + ANKLE * Math.cos(t) });
  const foot = (at: number): Foot => {
    const u = ((at % 1) + 1) % 1;
    if (u < g.duty) {
      const s = u / g.duty, x = reach - g.cycle * u;
      if (s < roll) return { x, y: ANKLE, tilt: 0, down: true };
      // The heel comes off and the foot rolls over its toes.
      const t = off * smooth((s - roll) / (1 - roll)), o = toe(t); return { x: x + o.x, y: o.y, tilt: -t, down: false };
    }
    const s = (u - g.duty) / (1 - g.duty), a = toe(off), x0 = -reach + a.x, m = -g.cycle * (1 - g.duty) * 0.22, s2 = s * s, s3 = s2 * s;
    return { x: (2 * s3 - 3 * s2 + 1) * x0 + (s3 - 2 * s2 + s) * m + (3 * s2 - 2 * s3) * reach + (s3 - s2) * m, y: mix(a.y, ANKLE, smooth(s * 1.15)) + mix(0.05, 0.17, q) * Math.sin(Math.PI * s) * (1 - s * 0.35),
      tilt: mix(-off, 0, smooth(s * 1.1)) - Math.sin(Math.PI * s) * mix(0.1, 0.5, q) * (1 - s), down: false };
  };
  // Walking lifts the body over the standing leg. Running drops it into the leg and throws it up between steps.
  const wave = Math.cos((phase - g.duty / 2) * 4 * Math.PI);
  return { hip: mix(0.845, 0.79, q) + wave * mix(0.012, -0.022, q), feet: [foot(phase), foot(phase + 0.5)] };
}
