import { GUIDES } from './guide';
import { Hud, showKeys } from './hud';
import { Controls } from './input';
import { MUSIC } from './mix';
import { touchKeys, touchText } from './pad';
import { Stage } from './render/stage';
import type { Shell } from './shell';
import { createAi, type Ai, type Difficulty } from './sim/ai';
import { NEUTRAL, createMatch, stepMatch } from './sim/match';
import { RULES } from './sim/moves';
import type { Build, Input, Match } from './sim/types';
import { stopOf } from './story';
import { TouchPad } from './touch';
import { viewSize } from './view';

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const STEP = 1 / 60;
/** What is running on the stage. Behind the title it is a fight between two AIs, or a move being shown. */
type Mode = 'attract' | 'demo' | 'match' | 'training';

export async function start(shell: Shell) {
  const canvas = $<HTMLCanvasElement>('#game');
  const stage = new Stage(canvas), controls = new Controls(canvas), pad = new TouchPad(controls), hud = new Hud(), { sound } = shell;
  const shown = $('#shown');

  let foe: Build = 'human', level: Difficulty = 'normal';
  let mode: Mode = 'attract', paused = false;
  let match: Match = createMatch();
  let brains: [Ai | null, Ai] = [null, createAi(1, 'normal', 1)];
  let debt = 0, last = performance.now(), slowLeft = 0, slowRate = 1;
  let clip = 0, clipFrame = 0;
  let lesson = 0, lessonFrame = 0, lessonWait = 0;
  const live = () => (mode === 'match' || mode === 'training') && !paused;
  const seed = () => Math.floor(Math.random() * 1e6);
  const press = (p: Partial<Input>): Input => ({ ...NEUTRAL, ...p });

  /** Fingers get the stick and the buttons. They go away as soon as somebody uses a key or a mouse, and come back with the next touch. */
  let touch = matchMedia('(pointer: coarse)').matches;
  const useTouch = (on: boolean) => { if (on === touch) return; touch = on; changed(); };
  addEventListener('pointerdown', (e) => useTouch(e.pointerType === 'touch' || (e.pointerType === 'pen')), true);
  addEventListener('keydown', () => useTouch(false), true);
  const named = (keys: string[]) => (touch ? touchKeys(keys) : keys);

  function begin(next: Mode) {
    mode = next; paused = false;
    match = createMatch(next === 'training' ? 'human' : foe);
    debt = 0; slowLeft = 0;
    stage.resetRound(); hud.clear(); controls.clear();
  }
  /** Straight into the fight phase with the fighters this far apart. */
  function placed(gap: number) {
    match = createMatch();
    match.phase = 'fight';
    match.fighters[0].x = match.fighters[0].prevX = -gap / 2;
    match.fighters[1].x = match.fighters[1].prevX = gap / 2;
    stage.resetRound();
  }

  /** Brings everything on the screen in line with what is going on. */
  function changed() {
    const playing = live(), { w, h } = viewSize(), s = shell.screen;
    hud.root.hidden = !playing;
    if (playing) sound.scene(stage.placeId, MUSIC[stage.placeId]);
    sound.hush(!playing && s !== 'title' && s !== 'map');
    hud.touch = touch; document.documentElement.classList.toggle('touching', touch);
    shown.hidden = !(mode === 'demo' && s === 'moves');
    controls.enabled = playing; controls.clear();
    pad.show(playing && touch);
    if (playing && mode === 'training') { hud.setLesson(GUIDES[lesson], lesson, GUIDES.length); pad.point(GUIDES[lesson].keys); } else pad.point([]);
    list.forEach((b, i) => showKeys(b.lastElementChild as HTMLElement, named(GUIDES[i].keys)));
    if (mode === 'demo') { showKeys($('#shown-keys'), named(GUIDES[clip].keys)); $('#shown-text').textContent = touch ? touchText(GUIDES[clip].text) : GUIDES[clip].text; }
    stage.flashes = shell.flashes;
    // Where a screen covers one side, the fight moves into the middle of the rest.
    const side = s === 'title' || s === 'moves' ? $(`[data-view=${s}]`).offsetWidth : 0;
    stage.setCovered(w > h && side < w * 0.7 ? side : 0);
    // The coloured buttons take the lower right corner, so the fight stands a little higher and further left.
    stage.setNudge(playing && touch ? 0.045 : 0, playing && touch ? 0.075 : 0);
  }

  function attract() {
    begin('attract');
    brains = [createAi(0, 'hard', seed()), createAi(1, 'hard', seed())];
    match.phase = 'fight';
    hud.setLesson(null);
  }
  function startMatch() {
    sound.start(); begin('match');
    brains = [null, createAi(1, level, seed())];
    $('#foe-name').textContent = stopOf(foe).name;
    hud.setLesson(null);
    shell.go(null);
  }
  function startTraining() {
    sound.start(); begin('training');
    $('#foe-name').textContent = 'Partner';
    openLesson(0);
    shell.go(null);
  }
  function openLesson(i: number) {
    if (i >= GUIDES.length) { attract(); shell.home('title'); shell.say('Training done. You know every move.'); return; }
    lesson = i; lessonFrame = 0; lessonWait = 0;
    placed(Math.max(2, GUIDES[i].gap));
    hud.setLesson(GUIDES[i], i, GUIDES.length);
    if (touch) pad.point(GUIDES[i].keys);
  }

  function showMove(i: number) {
    clip = i; clipFrame = 0; mode = 'demo';
    const g = GUIDES[i];
    placed(g.gap); g.setup?.(match);
    $('#shown-name').textContent = g.name; $('#shown-text').textContent = touch ? touchText(g.text) : g.text;
    showKeys($('#shown-keys'), named(g.keys));
    list.forEach((b, n) => b.setAttribute('aria-current', String(n === i)));
  }
  const list = GUIDES.map((g, i) => {
    const b = document.createElement('button'), keys = document.createElement('span');
    keys.className = 'keys'; showKeys(keys, named(g.keys));
    b.append(g.name, keys);
    b.onclick = () => showMove(i);
    $('#move-list').append(b);
    return b;
  });

  function pause() {
    if (!live()) return;
    paused = true;
    shell.paused(mode === 'training' ? `Training: ${GUIDES[lesson].name}` : `Round ${match.round}, ${match.wins[0]} to ${match.wins[1]}`, mode === 'training');
  }
  function resume() { if (!paused) return; sound.start(); paused = false; last = performance.now(); shell.go(null); }

  /** The fight that was paused while the move list is open. */
  let held: { match: Match; mode: Mode } | null = null;
  addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('resize', () => requestAnimationFrame(changed));
  $('#pause').onclick = pause;
  $('#lesson-next').onclick = () => { if (mode === 'training') openLesson(lesson + 1); };
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Escape') { if (live()) pause(); else if (shell.screen === 'pause') resume(); else shell.back(); }
    if (e.code === 'KeyN' && live() && mode === 'training') openLesson(lesson + 1);
    if (e.code === 'KeyH') stage.showBoxes = !stage.showBoxes;
  });

  function slow(seconds: number, rate: number) { slowLeft = seconds; slowRate = rate; }

  function inputs(): [Input, Input] {
    if (mode === 'demo') {
      const g = GUIDES[clip];
      return [press(g.demo(clipFrame)), press(g.demoFoe?.(clipFrame) ?? {})];
    }
    if (mode === 'training') return [controls.read(), press(lessonWait ? {} : GUIDES[lesson].partner?.(match, lessonFrame) ?? {})];
    return [brains[0] ? brains[0].think(match) : controls.read(), brains[1].think(match)];
  }

  function step() {
    const round = match.round;
    stepMatch(match, inputs());
    if (match.round !== round) stage.resetRound();
    for (const e of match.events) {
      stage.onEvent(e);
      if (e.type === 'perfect') slow(0.45, 0.35);
      if (e.type === 'ko' && !match.finish) slow(0.8, 0.35);
      if (e.type === 'lastcut') slow(0.5, 0.4);
      if (mode === 'match' || mode === 'training') { hud.onEvent(e, match); sound.play(e, match); }
    }

    if (mode === 'demo') {
      if (++clipFrame > GUIDES[clip].length) showMove(clip);
    } else if (mode === 'attract') {
      match.timer = RULES.roundSeconds * RULES.fps;
      if (match.phase === 'matchEnd') { match = createMatch(foe); stage.resetRound(); }
    } else if (mode === 'training') {
      trainingStep();
    } else if (match.phase === 'matchEnd') {
      paused = true;
      shell.result(match.wins[0] > match.wins[1], foe, level, `${match.wins[0]} to ${match.wins[1]}`);
    }
  }

  /** Nobody can lose in training: health, stamina and time refill, and the meter is full when a move needs it. */
  function trainingStep() {
    const g = GUIDES[lesson];
    lessonFrame++;
    match.timer = RULES.roundSeconds * RULES.fps;
    for (const f of match.fighters) { f.hp = Math.max(f.hp, 60); if (f.state === 'idle') f.hp = Math.min(RULES.hp, f.hp + 1); }
    match.fighters[0].stamina = Math.max(match.fighters[0].stamina, 40);
    match.fighters[1].stamina = RULES.stamina;
    if (g.setup && match.fighters[0].state !== 'attack') g.setup(match);
    if (!lessonWait && match.events.some(g.done)) { lessonWait = 95; hud.lessonDone(); }
    else if (lessonWait && --lessonWait === 0) openLesson(lesson + 1);
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // The map hides the stage completely, so nothing is drawn behind it.
    if (shell.screen === 'map') return;
    if (!paused || mode === 'demo') {
      if (slowLeft > 0) slowLeft -= dt;
      debt += dt * (slowLeft > 0 ? slowRate : 1);
      // After a stall, drop the lost time instead of rushing to catch up.
      if (debt > STEP * 5) debt = STEP * 5;
      while (debt >= STEP) { debt -= STEP; step(); if (paused && mode !== 'demo') break; }
    }
    stage.render(match, paused && mode !== 'demo' ? 1 : debt / STEP, dt, now / 1000);
    if (live()) stage.footfalls((x, size) => sound.step(x, stage.placeId, size));
    if (!hud.root.hidden) { hud.update(match, dt, mode === 'training'); if (touch) pad.update(match); }
  }

  await stage.load('court');
  sound.prepare();
  attract();
  last = performance.now();
  requestAnimationFrame(frame);
  shell.attach({
    async fight(next, how) {
      await Promise.all([stage.setPlace(stopOf(next).place), stage.readyFoe(next)]);
      foe = next; level = how; startMatch();
    },
    train() { startTraining(); },
    moves(on) {
      if (on) { held = paused ? { match, mode } : null; showMove(0); }
      else if (held) { ({ match, mode } = held); held = null; stage.resetRound(); }
      else attract();
      changed();
    },
    resume, restart: () => (mode === 'training' ? startTraining() : startMatch()), again: startMatch,
    leave() { const from = mode; attract(); shell.home(from === 'training' ? 'title' : 'map'); },
    changed,
  });
  changed();

  if (import.meta.env.DEV) Object.assign(window, { game: { get match() { return match; }, get mode() { return mode; }, stage, shell, pad, freeze() { paused = true; mode = 'match'; }, end(won: boolean) { paused = true; mode = 'match'; shell.result(won, foe, level, won ? '2 to 1' : '0 to 2'); } } });
}
