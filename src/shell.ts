import { Sound } from './audio';
import { current, isOpen, readSave, totalStars, win, type Save } from './progress';
import type { Difficulty } from './sim/ai';
import type { Build } from './sim/types';
import { JOURNEY, stopOf } from './story';
import { goWide } from './view';

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
export type Screen = 'title' | 'map' | 'moves' | 'settings' | 'pause' | 'result';
/** What the game does when a button is pressed. */
export interface Game { fight(foe: Build, level: Difficulty): Promise<void>; train(): void; moves(on: boolean): void; resume(): void; restart(): void; leave(): void; again(): void; changed(): void }

/** Where each enemy waits on the map, in percent of the painting. */
const SPOTS = [[9, 62], [25, 34], [42, 60], [58, 30], [74, 58], [91, 26]] as const;
const KEY = 'sword-fighter';
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (s: string) => { try { localStorage.setItem(KEY, s); } catch { /* Private windows may refuse. The game still runs. */ } } };

/** Every screen around the fight. It needs nothing from the 3D side, so it is there at once. */
export class Shell {
  readonly sound = new Sound();
  save: Save = readSave(store.get());
  screen: Screen | null = 'title';
  picked = current(this.save);
  private trail: Screen[] = [];
  private views = [...document.querySelectorAll<HTMLElement>('[data-view]')];
  private menu = $('#menu'); private note = $('#note'); private noteLeft = 0;
  private nodes: HTMLButtonElement[] = [];
  private arrive!: (g: Game) => void;
  private ready = new Promise<Game>((ok) => { this.arrive = ok; });
  private game: Game | null = null;

  constructor() {
    this.sound.muted = !this.save.sound;
    // Every button sinks when pressed and answers with a sound.
    this.menu.addEventListener('pointerdown', (e) => { if ((e.target as Element).closest('button:not(:disabled), label')) { this.sound.start(); this.sound.click(); } });
    // On a touch screen only the finished tap allows sound, not the first contact.
    this.menu.addEventListener('click', () => this.sound.start());
    const on = (id: string, does: () => void) => { $(id).onclick = does; };
    on('#play', () => { void goWide(); this.picked = current(this.save); this.go('map'); });
    on('#train', () => { void goWide(); void this.run($('#train'), (g) => g.train()); });
    for (const id of ['#moves', '#pause-moves']) on(id, () => { void this.run($(id), (g) => { this.go('moves'); g.moves(true); }); });
    for (const id of ['#settings', '#pause-settings']) on(id, () => this.go('settings'));
    on('#fight', () => { void goWide(); void this.run($('#fight'), (g) => g.fight(JOURNEY[this.picked].foe, this.save.level)); });
    on('#resume', () => this.game?.resume()); on('#restart', () => this.game?.restart()); on('#leave', () => this.game?.leave());
    on('#again', () => this.game?.again());
    on('#next', () => { this.pick(Math.min(JOURNEY.length - 1, this.picked + 1)); $('#fight').click(); });
    on('#to-map', () => { this.picked = current(this.save); this.home('map'); });
    on('#erase', () => {
      const b = $('#erase');
      if (b.dataset.sure) { this.save.stars = {}; this.keep(); delete b.dataset.sure; b.textContent = 'All stars are gone'; return; }
      b.dataset.sure = '1'; b.textContent = 'Press again to lose all stars';
    });
    document.querySelectorAll<HTMLElement>('.back').forEach((b) => { b.onclick = () => this.back(); });

    const sound = $<HTMLInputElement>('#sound'), flashes = $<HTMLInputElement>('#flashes');
    sound.checked = this.save.sound; const music = $<HTMLInputElement>('#music'); music.checked = this.save.music; this.sound.music = this.save.music;
    music.onchange = () => { this.save.music = music.checked; this.sound.setMusic(music.checked); this.keep(); };
    flashes.checked = this.save.flashes ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
    sound.onchange = () => { this.save.sound = sound.checked; this.sound.setMuted(!sound.checked); this.keep(); };
    flashes.onchange = () => { this.save.flashes = flashes.checked; this.keep(); this.game?.changed(); };
    document.querySelectorAll<HTMLInputElement>('[name=level]').forEach((r) => { r.checked = r.value === this.save.level; r.onchange = () => { this.save.level = r.value as Difficulty; this.keep(); }; });

    this.buildRoad();
    this.embers();
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyM' && this.screen !== null) { sound.checked = !sound.checked; sound.onchange!(new Event('change')); }
      if (this.screen === 'map' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !(e.target as Element).matches('input')) { this.pick(this.picked + (e.code === 'ArrowRight' ? 1 : -1)); }
    });
  }

  attach(g: Game) { this.game = g; this.menu.classList.add('live'); this.arrive(g); }
  fail() { this.say('The game did not load. Check the connection and refresh the page.', 0); }
  get flashes() { return $<HTMLInputElement>('#flashes').checked; }
  private keep() { store.set(JSON.stringify(this.save)); }

  /** Waits for the game if somebody was quicker than the download. */
  private async run(button: HTMLElement, does: (g: Game) => unknown) {
    const b = button as HTMLButtonElement, text = b.textContent;
    if (b.disabled) return;
    this.sound.start();
    const slow = setTimeout(() => { b.textContent = 'Loading'; }, 120);
    b.disabled = true;
    try { await does(await this.ready); } catch { this.say('That enemy did not load. Check the connection and try again.'); }
    clearTimeout(slow); b.disabled = false; b.textContent = text;
  }
  say(text: string, seconds = 5) { this.note.textContent = text; this.note.hidden = false; clearTimeout(this.noteLeft); if (seconds) this.noteLeft = window.setTimeout(() => { this.note.hidden = true; }, seconds * 1000); }

  /** Opens a screen and remembers the one before, or closes them all for the fight. */
  go(to: Screen | null) {
    if (this.screen && to && to !== this.screen) this.trail.push(this.screen);
    if (!to) this.trail = [];
    this.show(to);
  }
  home(to: Screen) { this.trail = to === 'title' ? [] : ['title']; this.show(to); }
  back() {
    const from = this.screen; if (from === 'title' || !from) return;
    this.show(this.trail.pop() ?? 'title');
    if (from === 'moves') this.game?.moves(false);
  }
  private show(to: Screen | null) {
    this.screen = to; this.menu.hidden = !to; this.note.hidden = true;
    if (to) this.menu.dataset.screen = to;
    for (const v of this.views) v.hidden = v.dataset.view !== to;
    if (to === 'map') this.pick(this.picked);
    if (to === 'settings') { $('#erase').textContent = 'Start the road again'; delete $('#erase').dataset.sure; }
    this.game?.changed();
    if (to === 'title' || to === 'map') this.sound.scene('court', 'title', 0.5);
    if (to) $<HTMLElement>({ title: '#play', map: '#fight', moves: '#move-list button', settings: '[data-view=settings] .back', pause: '#resume', result: '#result-title' }[to])?.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
  }

  private buildRoad() {
    const road = $('#road');
    JOURNEY.forEach((s, i) => {
      const b = document.createElement('button'); b.className = 'stop'; b.type = 'button';
      b.style.left = `${SPOTS[i][0]}%`; b.style.top = `${SPOTS[i][1]}%`;
      b.innerHTML = `<span class="face"><img src="./ui/foe-${s.foe}.webp" alt="" width="240" height="240" loading="lazy" /><i class="lock"></i></span><span class="mark">${'<i class="star"></i>'.repeat(3)}</span><b>${s.name}</b>`;
      b.onclick = () => this.pick(i); b.ondblclick = () => $('#fight').click();
      road.append(b); this.nodes.push(b);
    });
  }
  /** A winding line through the first n stops. */
  private line(n: number) {
    return SPOTS.slice(0, n).map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = SPOTS[i - 1], m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}`; }).join('');
  }
  pick(i: number) {
    if (i < 0 || i >= JOURNEY.length) return;
    if (!isOpen(this.save, i)) { this.say(`Beat ${stopOf(JOURNEY[i - 1].foe).name} first.`, 2.5); const n = this.nodes[i]; n.classList.remove('shut'); void n.offsetWidth; n.classList.add('shut'); return; }
    this.picked = i;
    const s = JOURNEY[i], far = current(this.save);
    $('#stop-name').textContent = s.name; $('#stop-hint').textContent = s.hint; $('#stars').textContent = String(totalStars(this.save));
    this.nodes.forEach((n, k) => {
      const open = isOpen(this.save, k), stars = this.save.stars[JOURNEY[k].foe] ?? 0;
      n.classList.toggle('locked', !open); n.classList.toggle('here', k === far && !stars); n.setAttribute('aria-current', String(k === i));
      n.setAttribute('aria-label', open ? `${JOURNEY[k].name}, ${stars} of 3 stars` : `${JOURNEY[k].name}, locked`);
      n.querySelectorAll('.mark .star').forEach((e, q) => e.classList.toggle('on', q < stars));
    });
    document.querySelector('.road-under')!.setAttribute('d', this.line(6)); document.querySelector('.road-all')!.setAttribute('d', this.line(6)); document.querySelector('.road-done')!.setAttribute('d', this.line(far + 1));
  }

  /** The end of a fight. A win is kept at once. */
  result(won: boolean, foe: Build, level: Difficulty, score: string) {
    let opened = null, before = this.save.stars[foe] ?? 0;
    if (won) { const r = win(this.save, foe, level); this.save = r.save; opened = r.opened; this.keep(); }
    this.picked = JOURNEY.findIndex((s) => s.foe === foe);
    const next = JOURNEY[this.picked + 1], stars = won ? ({ easy: 1, normal: 2, hard: 3 } as const)[level] : 0;
    $('#result-title').textContent = won ? (next ? 'Victory' : 'The peak is yours') : 'Defeated'; $('#result-title').tabIndex = -1;
    $('#result-text').textContent = won ? `${score}. ${opened ? `${opened.name} is waiting for you.` : next ? (stars > before ? 'More stars than last time.' : 'You have beaten him before.') : 'All six have fallen. Harder levels give more stars.'}` : `${score}. ${stopOf(foe).hint}`;
    document.querySelectorAll('.won .star').forEach((s, i) => s.classList.toggle('on', i < stars)); $('.won').hidden = !won; if (won) this.sound.reward();
    $('#next').hidden = !(won && next); $('#again').className = won && next ? 'btn' : 'btn jade big';
    this.trail = ['title', 'map']; this.show('result');
  }
  paused(text: string, training: boolean) { $('#pause-text').textContent = text; $('#restart').textContent = training ? 'Start over' : 'Restart'; this.trail = ['title']; this.show('pause'); }

  /** Sparks from the lanterns, drifting up in front of the painting. */
  private embers() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    $('#embers').innerHTML = Array.from({ length: 16 }, (_, i) => { const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1; return `<i style="left:${(r(1) * 100).toFixed(1)}%;--s:${(2 + r(2) * 4).toFixed(1)}px;--x:${(r(3) * 120 - 40).toFixed(0)}px;animation-duration:${(5 + r(4) * 6).toFixed(1)}s;animation-delay:-${(r(5) * 11).toFixed(1)}s"></i>`; }).join('');
  }
}
