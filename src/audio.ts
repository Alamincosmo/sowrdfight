import { cues, takeAt, type Cue } from './mix';
import type { GameEvent, Match } from './sim/types';
import data from './sounds.json';

const CUTS = data.cuts as unknown as Record<string, [number, number][]>, LOOPS = data.loops as unknown as Record<string, [number, number]>;
const LOUD = 1, AIR = 0.75, TUNE = 0.6;

/** Recorded sounds, cut by tools/build_sounds.py. Until they have arrived, and for a few small noises, sounds are made in code. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  /** The last step before the speakers. */
  end!: DynamicsCompressorNode;
  private noise!: AudioBuffer;
  muted = false; music = true;
  private shots: AudioBuffer | null = null; private zero = 0;
  private file: Promise<ArrayBuffer | null> | null = null;
  private last: Record<string, number> = {}; private lately: Record<string, number> = {};
  private throats: ({ end: number; g: GainNode } | null)[] = [null, null];
  private air!: GainNode; private tune!: GainNode;
  private on: Record<'air' | 'tune', { name: string; g: GainNode; s: AudioBufferSourceNode } | null> = { air: null, tune: null };
  private want = { air: 'court', tune: 'title', level: 0.5 }; private low = false;

  private get = (name: string) => fetch(`./sounds/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null), () => null);
  /** Fetches the short sounds once the game itself is there, so that the first blow is already heard. */
  prepare() { this.file ??= this.get('fight'); if (this.ctx) void this.decode(); }
  private async decode() {
    const bytes = await (this.file ??= this.get('fight')); if (!bytes || this.shots || !this.ctx) return;
    this.file = Promise.resolve(null);
    const b = await this.ctx.decodeAudioData(bytes).catch(() => null); if (!b) return;
    // Browsers leave different amounts of silence in front of an mp3. The tick at the start shows how much.
    const d = b.getChannelData(0), n = Math.floor(b.sampleRate * 0.18); let top = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[top])) top = i;
    let i = 0; while (i < n && Math.abs(d[i]) < Math.abs(d[top]) * 0.5) i++;
    this.zero = i / b.sampleRate; this.shots = b;
  }

  /** Browsers only allow sound after a click, so call this from one. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = this.ctx = new AudioContext();
    const limit = this.end = c.createDynamicsCompressor();
    limit.threshold.value = -14; limit.ratio.value = 6; limit.attack.value = 0.002; limit.release.value = 0.16;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : LOUD;
    this.out.connect(limit).connect(c.destination);
    this.air = c.createGain(); this.tune = c.createGain(); this.air.connect(this.out); this.tune.connect(this.out); this.level(0);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume(); });
    void this.decode(); this.follow();
    this.noise = c.createBuffer(1, c.sampleRate * 0.6, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** A pressed button: a short knock of wood on iron. */
  click() { if (!this.ctx || this.muted) return; this.tone(190, 85, 0.07, 0.5, 0, 'triangle'); this.hiss(2400, 900, 0.03, 0.35, 0, 1.5); }

  setMuted(on: boolean) { this.muted = on; if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : LOUD, this.ctx.currentTime, 0.03); }

  setMusic(on: boolean) { this.music = on; this.follow(); }

  /** The air of a place and its music. level is how loud the air is. */
  scene(air: string, tune: string, level = 1) { this.want = { air, tune, level }; this.follow(); }
  /** Both step back while the fight is paused. */
  hush(on: boolean) { if (on === this.low) return; this.low = on; this.level(0.25); }
  private level(over: number) { if (!this.ctx) return; const t = this.ctx.currentTime, k = this.low ? 0.4 : 1; this.air.gain.setTargetAtTime(AIR * this.want.level * k, t, over); this.tune.gain.setTargetAtTime(TUNE * k, t, over); }
  private follow() { if (!this.ctx) return; this.level(0.4); void this.loop('air', this.want.air); void this.loop('tune', this.music ? this.want.tune : ''); }
  private async loop(kind: 'air' | 'tune', name: string) {
    const c = this.ctx!, now = this.on[kind]; if ((now?.name ?? '') === name) return;
    // One that is still being fetched has not begun, and finds out by itself that it is no longer wanted.
    if (now) this.on[kind] = null;
    if (now?.s.buffer) { now.g.gain.setTargetAtTime(0, c.currentTime, 0.35); now.s.stop(c.currentTime + 2); }
    if (!name) return;
    // Only what is being played is kept in memory: a minute of music takes 20 MB there.
    const s = c.createBufferSource(), g = c.createGain(), mine = this.on[kind] = { name, g, s };
    const bytes = await this.get(`loop-${name}`); if (this.on[kind] !== mine) return;
    const b = bytes && await c.decodeAudioData(bytes).catch(() => null);
    if (this.on[kind] !== mine) return; if (!b) { this.on[kind] = null; return; }
    const [from, len] = LOOPS[name]; s.buffer = b; s.loop = true; s.loopStart = from; s.loopEnd = from + len;
    g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + 1.4); s.connect(g).connect(kind === 'air' ? this.air : this.tune); s.start(0, from);
  }
  /** The music makes room for a great blow. */
  private duck() { const t = this.ctx!.currentTime, k = this.low ? 0.4 : 1; this.tune.gain.cancelScheduledValues(t); this.tune.gain.setTargetAtTime(TUNE * k * 0.25, t, 0.03); this.tune.gain.setTargetAtTime(TUNE * k, t + 0.9, 0.7); }

  private shot(q: Cue, x: number) {
    const c = this.ctx!, all = CUTS[q.s], t = c.currentTime + q.at;
    if (q.chance !== undefined && Math.random() > q.chance) return;
    if (t - (this.lately[q.s] ?? -9) < 0.03 && q.voice === undefined) return;
    if (q.voice !== undefined) {
      // One throat makes one sound at a time. Only a roar or a last cry cuts another one off.
      const now = this.throats[q.voice]; if (now && now.end > t) { if (!q.first) return; now.g.gain.setTargetAtTime(0, t, 0.02); }
    }
    this.lately[q.s] = t;
    const i = this.last[q.s] = takeAt(all.length, this.last[q.s] ?? -1, Math.random()), [from, len] = all[i], r = q.r * (0.96 + Math.random() * 0.08);
    const s = c.createBufferSource(), g = c.createGain(), pan = c.createStereoPanner();
    s.buffer = this.shots; s.playbackRate.value = r; g.gain.value = q.v * (0.88 + Math.random() * 0.24); pan.pan.value = Math.max(-0.6, Math.min(0.6, x / 8));
    s.connect(g).connect(pan).connect(this.out); s.start(t, this.zero + from, len);
    if (q.voice !== undefined) this.throats[q.voice] = { end: t + len / r, g };
  }
  /** A foot coming down. size is 1 for a man. */
  step(x: number, ground: string, size: number) { if (this.ctx && this.shots && !this.muted) { this.shot({ s: ground === 'snow' ? 'crunch' : 'step', v: size > 1.3 ? 0.5 : 0.16, r: size > 1.3 ? 0.6 : 1, at: 0 }, x); if (size > 1.3) this.shot({ s: 'body', v: 0.35, r: 0.55, at: 0 }, x); } }
  /** A level won. */
  reward() { if (this.ctx && this.shots && !this.muted) { this.duck(); this.shot({ s: 'chime', v: 0.75, r: 1, at: 0.2 }, 0); } }

  private env(gain: number, len: number, x: number) {
    const c = this.ctx!, g = c.createGain(), pan = c.createStereoPanner();
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + len);
    pan.pan.value = Math.max(-0.6, Math.min(0.6, x / 8));
    g.connect(pan).connect(this.out);
    return g;
  }
  private hiss(from: number, to: number, len: number, gain: number, x: number, q = 1) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter();
    s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(to, c.currentTime + len);
    s.connect(f).connect(this.env(gain, len, x)); s.start(0, Math.random() * 0.2, len);
  }
  private tone(from: number, to: number, len: number, gain: number, x: number, type: OscillatorType = 'sine') {
    const c = this.ctx!, o = c.createOscillator();
    o.type = type; o.frequency.setValueAtTime(from, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(to, c.currentTime + len);
    o.connect(this.env(gain, len, x)); o.start(); o.stop(c.currentTime + len);
  }
  private clang(base: number, len: number, gain: number, x: number) {
    for (const r of [1, 1.47, 2.09, 2.76]) this.tone(base * r, base * r * 0.99, len / r ** 0.5, gain / (r * 2), x, 'triangle');
    this.hiss(5200, 3000, 0.05, gain, x);
  }

  play(e: GameEvent, m: Match) {
    if (!this.ctx || this.muted) return;
    const x = e.x;
    if (this.shots && e.type !== 'click' && e.type !== 'tired') {
      for (const q of cues(e, m)) this.shot(q, q.voice !== undefined ? m.fighters[q.voice].x : x);
      if (e.type === 'ko' || e.type === 'lastcut' || e.type === 'latecut') this.duck();
      // A parry has to be told from a block at once, so it keeps its clear ring.
      if (e.type === 'parry') this.clang(1480, 0.7, 0.3, x);
      return;
    }
    switch (e.type) {
      case 'swing': {
        if (e.move === 'airkick') { this.hiss(420, 1500, 0.22, 0.6, x, 1.3); break; }
        const heavy = e.move === 'heavy' || e.move === 'special' || e.move === 'meteor' || e.move === 'blink';
        this.hiss(heavy ? 500 : 900, heavy ? 1700 : 2900, heavy ? 0.24 : 0.14, heavy ? 0.7 : 0.4, x, 1.6); break;
      }
      case 'hit': {
        const big = (e.damage ?? 0) >= 12;
        this.tone(big ? 170 : 230, 45, big ? 0.3 : 0.15, big ? 1 : 0.7, x); this.hiss(2600, 500, big ? 0.16 : 0.09, 0.9, x, 0.7); break;
      }
      case 'block': this.clang(820, 0.16, 0.45, x); break;
      case 'parry': this.clang(1480, 0.7, 0.7, x); break;
      case 'guardbreak': this.tone(300, 60, 0.4, 0.8, x, 'sawtooth'); this.clang(420, 0.4, 0.6, x); break;
      case 'grab': this.hiss(400, 250, 0.1, 0.7, x); break;
      case 'slam': this.tone(130, 28, 0.55, 1.3, x); this.hiss(700, 120, 0.35, 1, x, 0.5); break;
      case 'jump': this.hiss(500, 1000, 0.1, 0.2, x); break;
      case 'land': this.tone(110, 50, 0.09, 0.4, x); break;
      case 'dodge': this.hiss(700, 300, 0.22, 0.35, x); break;
      case 'special': this.tone(180, 900, 0.3, 0.4, x, 'sawtooth'); break;
      case 'tired': if (e.who === 0) this.tone(150, 110, 0.1, 0.25, x, 'square'); break;
      case 'ko': this.tone(200, 25, 1, 1.3, x); break;
      case 'quake': if (e.move === 'smash') this.clang(610, 0.6, 0.5, x);
        this.tone(120, 26, 0.6, 1.3, x); this.hiss(500, 90, 0.4, 0.9, x, 0.5); break;
      case 'reversal': this.hiss(500, 220, 0.16, 0.9, x); this.tone(190, 70, 0.2, 0.6, x); break;
      case 'snatch': this.clang(640, 0.35, 0.6, x); break;
      case 'crash': this.tone(105, 24, 0.7, 1.3, x); this.hiss(900, 110, 0.4, 1, x, 0.5); break;
      case 'rage': this.tone(95, 48, 0.9, 0.9, x, 'sawtooth'); this.tone(71, 40, 0.9, 0.7, x, 'sawtooth'); this.hiss(420, 160, 0.7, 0.6, x, 0.7); break;
      case 'throw': if (e.move === 'smash') { this.hiss(3200, 420, 0.24, 0.9, x, 1.6); this.tone(420, 120, 0.2, 0.35, x, 'sawtooth'); break; }
        this.hiss(700, 2400, 0.3, 0.6, x, 2.2); break;
      case 'recall': this.hiss(1800, 700, 0.4, 0.45, x, 2.2); break;
      case 'catch': this.clang(1150, 0.12, 0.35, x); break;
      case 'stick': this.tone(260, 90, 0.12, 0.5, x, 'triangle'); break;
      case 'perfect': this.hiss(3000, 300, 0.5, 0.5, x, 0.8); this.tone(880, 220, 0.5, 0.2, x); break;
      case 'blink': this.hiss(300, 3800, 0.16, 0.7, x, 1.2); break;
      case 'lastcut': this.tone(220, 24, 1.1, 1.3, x); this.clang(980, 0.9, 0.5, x); break;
      case 'flick': this.hiss(1200, 4200, 0.13, 0.7, x, 1.4); break;
      case 'dash': this.hiss(500, 3200, 0.2, 0.8, x, 1.2); break;
      // The scabbard: a short dry snap with a small ring.
      case 'click': this.hiss(3800, 1900, 0.03, 1.1, x, 3); this.tone(2300, 1900, 0.12, 0.35, x, 'triangle'); break;
      case 'latecut': this.clang(1700, 0.8, 0.6, x); this.hiss(900, 5200, 0.22, 0.9, x); break;
      case 'fight': this.clang(520, 0.9, 0.6, 0); break;
    }
  }
}
