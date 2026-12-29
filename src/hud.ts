import { MOVE_NAMES, type Guide } from './guide';
import { touchKeys, touchText } from './pad';
import { BUILDS, RULES } from './sim/moves';
import type { GameEvent, Match } from './sim/types';

const $ = <T extends HTMLElement>(s: string, root: ParentNode = document) => root.querySelector(s) as T;
const WORDS = ['then', 'hold', 'tap', 'with', 'or', 'when grabbed', '×3'];

/** Fills an element with key caps, leaving joining words as plain text. */
export function showKeys(el: HTMLElement, keys: string[]) {
  el.replaceChildren(...keys.map((k) => {
    const n = document.createElement(WORDS.includes(k) ? 'span' : 'b');
    n.textContent = k;
    return n;
  }));
}

/** Draws the bars. Writes to the page only when a value has changed. */
export class Hud {
  readonly root = $('#hud');
  /** Whether the keys on the screen are named for a touch screen. */
  touch = false;
  private sides = [0, 1].map((i) => {
    const el = $(`[data-side="${i}"]`);
    return {
      el, hp: $('.hp .fill', el), ghost: $('.hp .ghost', el), stamina: $('.stamina .fill', el), meter: $('.meter .fill', el), rush: $('.rush', el),
      pips: [...el.querySelectorAll<HTMLElement>('.pips i')], call: $(`[data-call="${i}"]`), ghostValue: 1, wait: 0, full: false,
    };
  });
  private clock = $('#clock');
  private banner = $('#banner');
  private did = $('#did');
  private prompt = $('#prompt');
  private lesson = $('#lesson');
  private bannerLeft = 0; private didLeft = 0;
  private last = new Map<HTMLElement, string>();

  private scale(el: HTMLElement, v: number) {
    const s = `scaleX(${Math.max(0, v).toFixed(3)})`;
    if (this.last.get(el) !== s) { this.last.set(el, s); el.style.transform = s; }
  }
  private text(el: HTMLElement, s: string) { if (this.last.get(el) !== s) { this.last.set(el, s); el.textContent = s; } }

  update(m: Match, dt: number, training: boolean) {
    m.fighters.forEach((f, i) => {
      const s = this.sides[i], hp = f.hp / RULES.hp;
      if (hp > s.ghostValue) s.ghostValue = hp;
      if (f.state === 'hitstun' || f.state === 'grabbed') s.wait = 0.35;
      else if (s.wait > 0) s.wait -= dt;
      else s.ghostValue = Math.max(hp, s.ghostValue - dt * 0.6);
      this.scale(s.hp, hp); this.scale(s.ghost, s.ghostValue);
      this.scale(s.stamina, f.stamina / RULES.stamina); this.scale(s.meter, f.meter / RULES.meter);
      const full = f.meter >= BUILDS[f.build].rush;
      if (full !== s.full) { s.full = full; s.el.classList.toggle('full', full); }
      if (i === 0) this.text(s.rush, full ? (this.touch ? 'Ember rush ready' : 'Ember rush: press F') : 'Ember rush');
      s.pips.forEach((p, n) => p.classList.toggle('on', n < m.wins[i]));
    });
    const left = Math.ceil(m.timer / RULES.fps);
    this.text(this.clock, training ? '∞' : String(left));
    this.clock.classList.toggle('low', !training && left <= 10);
    if (this.bannerLeft > 0 && (this.bannerLeft -= dt) <= 0) this.banner.classList.remove('show');
    if (this.didLeft > 0 && (this.didLeft -= dt) <= 0) this.did.classList.remove('show');

    const me = m.fighters[0];
    const tip = m.phase !== 'fight' ? '' : me.perfectLeft > 0 && me.armed ? (this.touch ? 'Tap Slash to strike' : 'Click to strike') : me.state === 'grabbed' && me.frame <= RULES.techWindow ? (this.touch ? 'Tap Slam' : 'Press E') : m.blades[0]?.phase === 'stuck' ? (this.touch ? 'Tap Call for your sword' : 'Press R to call your sword') : '';
    if (this.prompt.hidden === !!tip) this.prompt.hidden = !tip;
    if (tip) this.text(this.prompt, tip);
  }

  clear() { this.banner.classList.remove('show'); this.did.classList.remove('show'); this.sides.forEach((s) => { s.call.classList.remove('show'); s.ghostValue = 1; }); }
  say(text: string, seconds: number) { this.banner.textContent = text; this.banner.classList.add('show'); this.bannerLeft = seconds; }

  setLesson(g: Guide | null, index = 0, total = 0) {
    this.lesson.hidden = !g;
    this.lesson.classList.remove('done');
    if (!g) return;
    $('#lesson-name').textContent = g.name; $('#lesson-text').textContent = this.touch ? touchText(g.text) : g.text;
    $('#lesson-count').textContent = `${index + 1} of ${total}`;
    showKeys($('#lesson-keys'), this.touch ? touchKeys(g.keys) : g.keys);
  }
  lessonDone() { this.lesson.classList.add('done'); $('#lesson-count').textContent = 'Got it'; }

  private call(who: number, text: string) {
    const el = this.sides[who].call;
    el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  private name(text: string) { this.did.textContent = text; this.did.classList.add('show'); this.didLeft = 0.8; }

  onEvent(e: GameEvent, m: Match) {
    if (e.who === 0 && ((e.type === 'swing' && e.move) || e.type === 'throw' || e.type === 'grab')) this.name(MOVE_NAMES[e.type === 'throw' ? e.move ?? 'throw' : e.type === 'grab' ? 'grab' : e.move!]);
    switch (e.type) {
      case 'round': this.say(m.wins[0] + m.wins[1] === 2 ? 'Final round' : `Round ${m.round}`, 1.1); break;
      case 'fight': this.say('Fight', 0.6); break;
      case 'hit': if ((e.combo ?? 0) > 1) this.call(e.who, `${e.combo} hits`); else if (e.counter) this.call(e.who, 'Counter'); break;
      case 'parry': this.call(e.who, 'Parry'); break;
      case 'perfect': this.call(e.who, 'Perfect dodge'); break;
      case 'guardbreak': this.call(e.who, 'Guard broken'); break;
      case 'topple': this.call(e.who, 'Staggered'); break;
      case 'tooheavy': this.say('Too heavy to lift', 0.7); break;
      case 'reversal': this.say(e.who === 1 ? 'He turned your lift around' : 'Lift turned around', 0.9); break;
      case 'snatch': this.say('He caught your sword', 0.9); break;
      case 'crash': this.call(e.who === 0 ? 1 : 0, 'He ran into the wall'); break;
      case 'rage': this.say('Now he is angry', 1); break;
      case 'tech': this.say('Broke free', 0.6); break;
      case 'tired': {
        const el = this.sides[e.who].el;
        el.classList.remove('tired'); void el.offsetWidth; el.classList.add('tired'); break;
      }
      case 'roundEnd':
        if (m.finish) break;
        this.say(e.who === -1 ? 'Draw' : m.timer === 0 ? (e.who === 0 ? 'Time: you lead' : 'Time: enemy leads') : e.who === 0 ? 'Round won' : 'Round lost', 2.1);
        break;
    }
  }
}
