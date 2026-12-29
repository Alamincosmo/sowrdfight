import * as THREE from 'three';
import { viewSize } from '../view';
import { hitBox, hurtBox, movesOf, type Box } from '../sim/match';
import { BUILDS } from '../sim/moves';
import type { Build, Fighter, GameEvent, Match, MoveId } from '../sim/types';
import { Particles, Shockwave, SlashLine, Trail } from './fx';
import { loadModel } from './model';
import { FOV, room } from './painted';
import { Place } from './place';
import { Rig, makeSword } from './rig';

export const COLORS = { player: 0x1f9e8f, enemy: 0xc4521f };
const WHITE = new THREE.Color(0xffffff), BLACK = new THREE.Color(0x0b0f12);
const BIG: (MoveId | undefined)[] = ['heavy', 'special', 'dive', 'meteor', 'blink', 'smash'];
/** Blows with the empty hand draw no line in the air. */
const LEFT: Partial<Record<Build, MoveId[]>> = { wrestler: ['light2', 'special'], beast: ['special'] };
const TRAILS = [0x14a899, 0xe8662a], HOT = 0xffa21a;

/** How big this enemy is on the screen: 0 for a man, 1 for the warlord. The camera makes room for him. */
export const bigness = (build: Build) => THREE.MathUtils.clamp((BUILDS[build].height - BUILDS.human.height) / (BUILDS.giant.height - BUILDS.human.height), 0, 1);

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 160);
  private rigs = [new Rig(COLORS.player, 1), new Rig(COLORS.enemy, -1)];
  private foes: Partial<Record<Build, Rig>> = { human: this.rigs[1] };
  private heavySteps = 0;
  private trails = [new Trail(0xffffff), new Trail(0xffffff)];
  private particles = new Particles();
  private camX = 0; private spread = 0; private shake = 0; private punch = 0;
  private boxes: { hurt: THREE.LineSegments; hit: THREE.Mesh }[] = [];
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private slow = 0;
  private place: Place;
  private ring = new Shockwave();
  private line = new SlashLine();
  private swords: THREE.Group[] = [];
  private view = { yaw: 0, height: 1.9, look: 1.28, zoom: 1 };
  private impactLeft = 0; private impactRest = 0; private impactShade = 0;
  /** Pixels at the left that a menu covers, so the fight is centred in what is left. */
  private covered = 0;
  showBoxes = false;
  /** The black and white frames on heavy hits. */
  flashes = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(0x1c2830);
    this.scene.add(this.ring.mesh, this.line.mesh);

    const sun = new THREE.DirectionalLight(0xfff4e4, 2.4);
    sun.position.set(-4, 9, 7); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 6, bottom: -4, near: 1, far: 24 });
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    this.place = new Place(this.scene, sun);

    this.rigs.forEach((r) => this.scene.add(r.root));
    this.trails.forEach((t) => this.scene.add(t.mesh));
    for (let i = 0; i < 2; i++) {
      const s = makeSword(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: TRAILS[i], emissiveIntensity: 0.35 }), new THREE.MeshLambertMaterial({ color: i ? COLORS.enemy : COLORS.player }), new THREE.MeshLambertMaterial({ color: 0x4a4643 }));
      s.visible = false; this.swords.push(s); this.scene.add(s);
    }
    this.scene.add(this.particles.mesh);

    for (let i = 0; i < 2; i++) {
      const hurt = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 0.8)), new THREE.LineBasicMaterial({ color: 0x1346c7 }));
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.6), new THREE.MeshBasicMaterial({ color: 0xe01e3c, transparent: true, opacity: 0.4, depthWrite: false }));
      hurt.visible = hit.visible = false;
      this.scene.add(hurt, hit); this.boxes.push({ hurt, hit });
    }
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /** Loads the fighters and the first place. Nothing is worth showing before this is done. */
  async load(place: string) {
    const [model] = await Promise.all([loadModel('human'), this.setPlace(place)]);
    this.rigs.forEach((r, i) => r.wear(model, i));
  }
  /** Makes sure a kind of enemy can be shown. The match itself decides which one is on the stage. */
  private coming: Partial<Record<Build, Promise<void>>> = {};
  readyFoe(build: Build): Promise<void> {
    if (this.foes[build]) return Promise.resolve();
    return (this.coming[build] ??= loadModel(build).then((model) => {
      const rig = new Rig(COLORS.enemy, -1, build);
      rig.wear(model, 0); rig.root.visible = false; rig.setWet(this.wet);
      this.foes[build] = rig; this.scene.add(rig.root);
    }).finally(() => { delete this.coming[build]; }));
  }
  private pickFoe(build: Build) {
    const rig = this.foes[build];
    if (!rig || rig === this.rigs[1]) return;
    this.rigs[1].root.visible = false; this.rigs[1].leave();
    this.rigs[1] = rig; rig.reset();
  }
  /** Where the fight is. */
  placeId = 'court';
  private trod = [0, 0];
  /** Tells of every foot that came down since the last call: where, and how big its owner is. */
  footfalls(tell: (x: number, size: number) => void) { this.rigs.forEach((r, i) => { if (r.steps !== this.trod[i]) { this.trod[i] = r.steps; tell(r.root.position.x, BUILDS[r.build].height / BUILDS.human.height); } }); }
  async setPlace(id: string) {
    this.placeId = id;
    await this.place.show(id);
    this.wet = this.place.look.plan.wet > 0; Object.values(this.foes).concat(this.rigs[0]).forEach((r) => r.setWet(this.wet));
    if (this.impactShade === 0) (this.scene.background as THREE.Color).copy(this.place.haze);
  }
  private wet = false;
  private feet = [0, 1, 2, 3].map(() => new THREE.Vector3()); private tall = [1, 1];

  resize() {
    const { w, h } = viewSize(); if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (this.covered || this.nudge.x || this.nudge.y) this.camera.setViewOffset(w, h, -this.covered / 2 + this.nudge.x * w, this.nudge.y * h, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  private nudge = { x: 0, y: 0 };
  /** Moves the picture left and up by a share of the screen. */
  setNudge(x: number, y: number) { if (x !== this.nudge.x || y !== this.nudge.y) { this.nudge = { x, y }; this.resize(); } }
  setCovered(pixels: number) { if (pixels !== this.covered) { this.covered = pixels; this.resize(); } }

  /** A few black and white frames. Never more than about twice a second. */
  private impact() {
    if (this.flashes && this.impactRest <= 0) { this.impactLeft = 0.1; this.impactRest = 0.6; }
  }

  resetRound() { this.rigs.forEach((r) => r.reset()); }

  onEvent(e: GameEvent) {
    const p = this.particles;
    const foe = e.who === 0 ? 1 : 0;
    const dir = e.x >= 0 ? 0.3 : -0.3;
    switch (e.type) {
      case 'hit': {
        const big = BIG.includes(e.move);
        if (big) this.impact();
        this.rigs[foe].hit(0xffffff, e.y, big ? 1.3 : 0.7);
        p.burst(e.x, e.y, big ? 30 : 14, 0xfff1c9, { speed: big ? 8 : 5.5, size: big ? 0.1 : 0.07 });
        this.kick(big ? 0.2 : 0.07, big ? 0.7 : 0.25);
        break;
      }
      case 'block': this.rigs[e.who].jolt(e.y, 0.35); p.burst(e.x, e.y, 9, 0xffc861, { speed: 4.5, size: 0.045, life: 0.22 }); this.kick(0.04, 0); break;
      case 'parry': p.burst(e.x, e.y, 46, 0xff9d1e, { speed: 10, size: 0.06, life: 0.6, fall: 12 }); p.burst(e.x, e.y, 14, 0xfffbe8, { speed: 6, size: 0.09, life: 0.25 }); this.ring.start(e.x, e.y, true, 0xffc861); this.kick(0.12, 1); break;
      case 'guardbreak': p.burst(e.x, e.y, 30, 0xff7b54, { speed: 7, size: 0.1 }); this.kick(0.18, 0.5); break;
      case 'slam': this.rigs[foe].hit(0xffffff); p.burst(e.x, 0.1, 40, 0xdfe4e8, { speed: 7, size: 0.14, life: 0.55, flat: true }); this.kick(0.32, 0.8); break;
      case 'special': p.burst(e.x, e.y + 1, 24, 0xffc14d, { speed: 4, size: 0.07, life: 0.5, fall: -3 }); break;
      case 'land': p.burst(e.x, 0.05, 7, 0xd3d9de, { speed: 2.4, size: 0.09, life: 0.3, flat: true, dir }); break;
      case 'dodge': p.burst(e.x, 0.05, 6, 0xd3d9de, { speed: 2, size: 0.09, life: 0.3, flat: true }); break;
      case 'topple': this.rigs[foe].hit(0xffffff); p.burst(e.x, e.y + 1, 34, 0xffb648, { speed: 8, size: 0.1 }); this.ring.start(e.x, e.y + 0.6, true, 0xffc861); this.kick(0.25, 0.7); break;
      case 'tooheavy': p.burst(e.x, e.y, 10, 0xffffff, { speed: 4, size: 0.05 }); this.kick(0.06, 0); break;
      case 'tech': p.burst(e.x, e.y, 16, 0xffffff, { speed: 5 }); this.kick(0.1, 0); break;
      case 'ko': this.kick(0.25, 0.6); break;
      case 'quake': if (e.move === 'smash') p.burst(e.x, 0.1, 26, 0xffb648, { speed: 7, size: 0.055, life: 0.5, fall: 10 }); p.burst(e.x, 0.05, 46, 0xdfe4e8, { speed: 8, size: 0.15, life: 0.6, flat: true }); this.ring.start(e.x, 0.04, false, 0xffffff); this.kick(0.3, 0.5); break;
      case 'perfect': p.burst(e.x, e.y, 22, 0x1c2830, { speed: 4, size: 0.12, life: 0.5, fall: -1 }); this.ring.start(e.x, e.y, true, 0x1c2830); this.kick(0, 0.9); break;
      case 'blink': p.burst(e.x, e.y, 40, 0x1c2830, { speed: 4.5, size: 0.16, life: 0.55, fall: -2 }); break;
      case 'reversal': p.burst(e.x, e.y, 12, 0xffffff, { speed: 4, size: 0.05 }); this.kick(0.12, 0.3); break;
      case 'snatch': p.burst(e.x, e.y, 26, 0xffc861, { speed: 6, size: 0.055, life: 0.45 }); this.ring.start(e.x, e.y, true, 0xffc861); this.kick(0.1, 0.5); break;
      case 'crash': this.rigs[e.who].hit(0xffffff, e.y, 1.2); p.burst(e.x, e.y, 34, 0xcfd6db, { speed: 7, size: 0.12, life: 0.5 }); p.burst(e.x, 0.05, 30, 0xdfe4e8, { speed: 6, size: 0.14, life: 0.6, flat: true }); this.kick(0.35, 0.6); break;
      case 'rage': this.rigs[e.who].hit(0xff3a14, e.y, 0.6); this.ring.start(e.x, e.y, true, 0xff5a2a); p.burst(e.x, e.y, 34, 0xff6a2c, { speed: 6, size: 0.08, life: 0.6, fall: -2 }); this.kick(0.22, 0.6); break;
      case 'throw': case 'recall': if (e.move === 'smash') { p.burst(e.x, e.y, 18, 0xffb648, { speed: 5, size: 0.06, life: 0.3 }); this.kick(0.08, 0.4); } else p.burst(e.x, e.y, 6, 0xffffff, { speed: 3, size: 0.05 }); break;
      case 'stick': p.burst(e.x, 0.05, 10, 0xd3d9de, { speed: 3, size: 0.07, flat: true }); break;
      case 'catch': p.burst(e.x, e.y, 12, 0xffe1a0, { speed: 3.5, size: 0.05 }); this.kick(0.05, 0.2); break;
      case 'lastcut': this.impactRest = 0; this.impact(); this.kick(0.4, 1); break;
      case 'flick': p.burst(e.x, 0.8, 18, 0xffb648, { speed: 6, size: 0.05, life: 0.45, dir: -Math.sign(e.x || 1) }); break;
      case 'dash': p.burst(e.x, 0.9, 26, 0x1c2830, { speed: 5, size: 0.1, life: 0.4, fall: 0 }); break;
      case 'click': p.burst(e.x, 1, 10, 0xffffff, { speed: 2.5, size: 0.05, life: 0.3, fall: 0 }); break;
      case 'latecut': this.impactRest = 0; this.impact(); this.line.start(e.x, 1.05, 0.5); p.burst(e.x, 1, 40, 0xffb648, { speed: 9, size: 0.08 }); this.kick(0.3, 0.8); break;
    }
  }

  private kick(shake: number, punch: number) {
    if (this.calm.matches) return;
    this.shake = Math.max(this.shake, shake); this.punch = Math.max(this.punch, punch);
  }

  /** alpha is how far we are between the last two sim steps. */
  render(m: Match, alpha: number, dt: number, time: number) {
    const frozen = m.hitstop > 0;
    this.pickFoe(m.fighters[1].build);
    const at = m.fighters.map((f) => ({ x: f.prevX + (f.x - f.prevX) * alpha, y: f.prevY + (f.y - f.prevY) * alpha }));
    m.fighters.forEach((f, i) => {
      // Everyone keeps their eyes on the other one's head.
      const rig = this.rigs[i], o = m.fighters[1 - i], head = (g: Fighter, y: number) => y + BUILDS[g.build].height * (g.state === 'down' || g.state === 'ko' ? 0.15 : g.state === 'crouch' ? 0.62 : 0.88);
      rig.frozen = frozen; rig.look = Math.atan2(head(o, at[1 - i].y) - head(f, at[i].y), Math.max(0.9, Math.abs(at[0].x - at[1].x)));
      const hurt = f.state === 'hitstun' || f.state === 'down' || f.state === 'blockstun' || f.state === 'ko';
      const style = m.finish?.winner === i ? m.finish.style : null;
      this.rigs[i].update(f, at[i].x, at[i].y, f.frame + (frozen ? 0 : alpha), dt, time, frozen && hurt ? 0.035 : 0, style);
      this.rigs[i].root.updateMatrixWorld(true);
      const flicking = style === 'sheathe' && f.frame > 37 && f.frame < 48;
      const cutting = flicking || (f.state === 'attack' && f.armed && f.move !== 'kick' && f.move !== 'airkick' && f.move !== 'grab' && !LEFT[f.build]?.includes(f.move!) && isSwinging(f));
      this.trails[i].setColor(f.state === 'attack' && BIG.includes(f.move ?? undefined) ? HOT : TRAILS[i]);
      const streak = this.streak(m, i, at[i].y, alpha);
      if (!streak !== !this.streaking[i]) { this.trails[i].cut(); this.streaking[i] = !!streak; }
      if (streak) { this.trails[i].setColor(streak); this.trails[i].update(this.ends[0], this.ends[1], true, dt); }
      else this.trails[i].update(this.rigs[i].bladeBase, this.rigs[i].bladeTip, cutting, dt);
      this.drawBoxes(f, i);
    });
    this.drawSwords(m, alpha, time);
    const heavy = bigness(m.fighters[1].build);
    if (heavy > 0.3 && this.rigs[1].steps !== this.heavySteps) { this.heavySteps = this.rigs[1].steps; this.kick(0.045 * heavy, 0); }
    this.particles.update(frozen ? dt * 0.25 : dt);
    this.ring.update(dt); this.line.update(dt);
    this.moveCamera(m, at, dt, time);
    if (this.place.set) {
      this.rigs.forEach((r, i) => { r.feet(this.feet[i * 2], this.feet[i * 2 + 1]); this.tall[i] = r.root.scale.x; });
      this.place.set.update(time, this.camera, this.renderer.domElement.height, this.feet, this.tall);
    }
    this.drawImpact(dt);
    this.renderer.render(this.scene, this.camera);
    this.watchSpeed(dt);
  }

  private streaking = [false, false];
  private ends = [new THREE.Object3D(), new THREE.Object3D()] as const;
  /** The line a flying kick or a smashed sword draws behind it: its colour, or 0 when there is none. */
  private streak(m: Match, i: number, up: number, alpha: number) {
    const f = m.fighters[i], b = m.blades[i], [p, q] = this.ends;
    if (b?.phase === 'out' && b.move === 'smash') {
      const n = Math.hypot(b.vx, b.vy), x = b.prevX + (b.x - b.prevX) * alpha, y = b.prevY + (b.y - b.prevY) * alpha;
      p.position.set(x - (b.vy / n) * 0.16, y + (b.vx / n) * 0.16, 0); q.position.set(x + (b.vy / n) * 0.16, y - (b.vx / n) * 0.16, 0);
      return HOT;
    }
    if (f.state !== 'attack' || f.move !== 'airkick' || up <= 0 || f.hasHit || f.frame < movesOf(f).airkick.startup) return 0;
    this.rigs[i].feet(p.position, q.position);
    q.position.copy(p.position); p.position.y += 0.11; q.position.y -= 0.09;
    return TRAILS[i];
  }

  private drawSwords(m: Match, alpha: number, time: number) {
    m.blades.forEach((b, i) => {
      const s = this.swords[i];
      s.visible = !!b;
      if (!b) return;
      if (b.phase === 'held') {
        // In the paw of the one who caught it.
        const paw = this.rigs[1 - i], d = m.fighters[1 - i]; paw.palm(s.position); s.rotation.z = -d.facing * (0.5 + Math.sin(time * 14) * 0.05);
        return;
      }
      s.position.set(b.prevX + (b.x - b.prevX) * alpha, b.prevY + (b.y - b.prevY) * alpha, 0);
      const loosening = b.phase === 'back' && b.age < 0;
      if (b.move === 'smash' || loosening) {
        // Point first on the way down. Then it stands deep and slanted in the floor, and shivers.
        const tilt = Math.max(-0.85, Math.min(0.85, Math.atan2(b.vx, -b.vy)));
        if (b.phase === 'out') { s.rotation.z = tilt; s.position.y += 0.45; return; }
        const shiver = loosening ? Math.sin(time * 90) * 0.05 : Math.sin(time * 60) * 0.12 * Math.exp(-b.age * 0.12);
        s.rotation.z = tilt * 0.75 + shiver; s.position.y = 0.78;
        return;
      }
      // Spins in the air, leans in the floor.
      s.rotation.z = b.phase === 'stuck' ? b.dir * 0.45 : -b.dir * time * 26;
      if (b.phase === 'stuck') s.position.y = 0.95;
    });
  }

  private drawImpact(dt: number) {
    this.impactRest -= dt; this.impactLeft -= dt;
    const shade = this.impactLeft > 0.05 ? 1 : this.impactLeft > 0 ? 2 : 0;
    if (shade === this.impactShade) return;
    this.impactShade = shade;
    this.place.group.visible = this.place.fall.visible = shade === 0;
    (this.scene.background as THREE.Color).copy(shade === 0 ? this.place.haze : shade === 1 ? WHITE : BLACK);
    this.rigs.forEach((r) => r.silhouette(shade === 0 ? null : shade === 1 ? 0x0b0f12 : 0xffffff));
  }

  /** What the camera should do right now. Only moments when nobody has to aim get a new angle. */
  private shot(m: Match) {
    const big = bigness(m.fighters[1].build);
    const s = { yaw: 0, height: 1.9 - big * 0.2, look: 1.28 + big * 0.67, zoom: 1, focus: -1, pull: 0, speed: 7 };
    if (this.calm.matches) return s;
    if (m.finish) {
      const { style, winner } = m.finish, w = m.fighters[winner], t = m.phaseFrame;
      Object.assign(s, { height: 0.5, look: 1.12 + big * 0.78, focus: winner, speed: 3 });
      if (style === 'sheathe') Object.assign(s, { yaw: -w.facing * (0.5 - t * 0.0012), zoom: 0.66, pull: 0.62 });
      else if (style === 'delayed') Object.assign(s, t < 16 ? { zoom: 0.85, pull: 0.2 } : { yaw: w.facing * (0.75 - t * 0.001), zoom: 0.68, pull: 0.6 });
      else Object.assign(s, { yaw: -w.facing * (0.55 - t * 0.0015), zoom: 0.62, pull: 0.7 });
      s.zoom = Math.max(s.zoom, 0.62 + big * 0.16);
      return s;
    }
    if (big > 0.3) return s;
    m.fighters.forEach((f, i) => {
      if (f.state === 'slam') Object.assign(s, { yaw: f.facing * 0.42, height: 0.9, look: 1.45, zoom: 0.8, focus: i, pull: 0.3 });
      if (f.state !== 'attack') return;
      if (f.move === 'special' && f.frame < 14) Object.assign(s, { yaw: -f.facing * 0.32, height: 1.1, zoom: 0.78, focus: i, pull: 0.45, speed: 11 });
      if (f.move === 'blink') Object.assign(s, { yaw: f.facing * 0.3, height: 1.2, zoom: 0.8, speed: 11 });
      if (f.move === 'smash' && f.y > 0 && f.armed) Object.assign(s, { yaw: -f.facing * 0.3, height: 0.8, look: 1.65, zoom: 0.84, focus: i, pull: 0.25, speed: 10 });
      if (f.move === 'airkick' && f.y > 0) Object.assign(s, { height: 0.9, look: 1.45, zoom: 0.9, speed: 9 });
      if (f.move === 'meteor' && f.y > 0) Object.assign(s, { height: 0.8, look: 1.6, zoom: 0.92, speed: 9 });
    });
    return s;
  }

  private moveCamera(m: Match, at: { x: number; y: number }[], dt: number, time: number) {
    const shot = this.shot(m), v = this.view, e = 1 - Math.exp(-dt * shot.speed);
    v.yaw += (shot.yaw - v.yaw) * e; v.height += (shot.height - v.height) * e;
    v.look += (shot.look - v.look) * e; v.zoom += (shot.zoom - v.zoom) * e;
    let mid = (at[0].x + at[1].x) / 2;
    if (shot.focus >= 0) mid += (at[shot.focus].x - mid) * shot.pull;
    const big = bigness(m.fighters[1].build), gap = Math.abs(at[0].x - at[1].x), k = 1 - Math.exp(-dt * 6);
    // How far the camera stands at the least, so that a fighter fills the same part of the screen everywhere.
    const near = (7.6 + big * 2.8) * 0.7878, o = this.place.optics;
    const aspect = this.camera.aspect * (this.covered ? 1 - this.covered / viewSize().w : 1);
    this.shake *= Math.exp(-dt * 9); this.punch *= Math.exp(-dt * 7);
    const lift = Math.max(at[0].y, at[1].y) * 0.18, closer = v.zoom * (1 - this.punch * 0.09);
    this.spread += (o.spreadFor(room(gap, big), aspect, near) - this.spread) * k;
    const { dist, tan, height, look } = o.lens(this.spread, near, Math.max(0.95, v.height - 0.15), v.look + 0.15), d = dist * closer;
    // The camera has to stay where the painting is whole, and never turns so far that it looks past the walls.
    mid = o.inside(mid, d * tan * aspect); const yaw = THREE.MathUtils.clamp(v.yaw * 0.45, -0.3, 0.3), fov = (Math.atan(tan) * 360) / Math.PI;
    if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camX += (mid - this.camX) * k;
    this.camera.position.set(this.camX + Math.sin(yaw) * d + Math.sin(time * 71) * this.shake, height + lift + Math.sin(time * 83) * this.shake, Math.cos(yaw) * d);
    this.camera.lookAt(this.camX, look + lift, 0);
    this.place.weather(this.camX, dt, time);
  }

  private drawBoxes(f: Fighter, i: number) {
    const { hurt, hit } = this.boxes[i];
    const place = (o: THREE.Object3D, b: Box) => { o.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0); o.scale.set(b.x1 - b.x0, b.y1 - b.y0, 1); };
    const h = this.showBoxes ? hitBox(f) : null;
    hurt.visible = this.showBoxes; hit.visible = !!h;
    if (this.showBoxes) place(hurt, hurtBox(f));
    if (h) place(hit, h);
  }

  /** Lowers the resolution a step at a time when the machine cannot keep up. */
  private watchSpeed(dt: number) {
    if (document.hidden || dt > 0.09 || this.capped) return;
    this.slow = dt > 1 / 45 ? this.slow + 1 : Math.max(0, this.slow - 1);
    this.pace += (dt - this.pace) * 0.05;
    if (this.slow <= 60) return;
    this.slow = 0;
    const ratio = this.renderer.getPixelRatio();
    if (this.paceBefore && this.pace > this.paceBefore * 0.93) {
      // Fewer pixels did not make it faster, so something else sets the pace. Give the sharp picture back.
      this.capped = true; this.renderer.setPixelRatio(this.sharp); this.resize();
    } else if (ratio > 0.65) {
      this.paceBefore = this.pace; this.sharp = Math.max(this.sharp, ratio);
      this.renderer.setPixelRatio(Math.max(0.65, ratio * 0.8)); this.resize();
    }
  }
  private pace = 1 / 60; private paceBefore = 0; private sharp = 0; private capped = false;
}

function isSwinging(f: Fighter) {
  if (f.build !== 'human') { const mv = movesOf(f)[f.move!]; if (f.move === 'meteor') return f.y > 0 && f.vy < 0; return f.frame > mv.startup * 0.6 && f.frame < mv.startup + mv.active + 3; }
  if (f.move === 'meteor') return f.frame > 3 && f.frame < 20;
  if (f.move === 'smash') return false;
  return f.move === 'heavy' ? f.frame > 14 && f.frame < 34 : f.move === 'special' ? f.frame > 8 && f.frame < 32 : f.frame > 5 && f.frame < 21;
}
