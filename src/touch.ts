import type { Controls } from './input';
import { BUTTONS, buttonsFor, padLayout, padUnit, stickKeys, type ButtonId } from './pad';
import { BUILDS } from './sim/moves';
import type { Match } from './sim/types';
import { inside, safeEdges, viewSize } from './view';

const PICTURES = import.meta.glob<string>('./icons/*.webp', { eager: true, query: '?url', import: 'default' });
const STICK: Record<string, string> = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' };

/** The stick under the left thumb and the coloured buttons under the right one. */
export class TouchPad {
  readonly root = document.querySelector('#touch') as HTMLElement;
  private stick = document.createElement('div'); private knob = document.createElement('i');
  private els = {} as Record<ButtonId, HTMLElement>;
  private spots = {} as ReturnType<typeof padLayout>;
  private fingers = new Map<number, ButtonId | 'stick' | null>();
  private rest = { x: 0, y: 0 }; private from = { x: 0, y: 0 }; private reach = 60;
  private full = -1; private armed = true;

  constructor(private controls: Controls) {
    this.stick.className = 'stick'; this.stick.innerHTML = '<b></b><b></b><b></b><b></b>'; this.stick.append(this.knob);
    this.root.append(this.stick);
    for (const b of BUTTONS) {
      const el = document.createElement('div'); el.className = 'tap'; el.dataset.id = b.id;
      el.innerHTML = `<img src="${PICTURES[`./icons/${b.id}.webp`]}" alt="" draggable="false" /><span>${b.name}</span>`;
      this.els[b.id] = el; this.root.append(el);
    }
    this.root.addEventListener('pointerdown', (e) => this.down(e));
    this.root.addEventListener('pointermove', (e) => this.move(e));
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.root.addEventListener(end, (e) => this.up(e));
    addEventListener('resize', () => this.place());
    this.place();
  }

  show(on: boolean) { this.root.hidden = !on; if (on) this.place(); else this.release(); }
  /** Points at the buttons a lesson asks for. */
  point(keys: string[]) { const ids = buttonsFor(keys); for (const b of BUTTONS) this.els[b.id].classList.toggle('asked', ids.includes(b.id)); }

  place() {
    const { w, h } = viewSize(), safe = safeEdges(), u = padUnit(w, h);
    this.spots = padLayout(w, h, safe.right, safe.bottom);
    for (const b of BUTTONS) { const s = this.spots[b.id]; Object.assign(this.els[b.id].style, { left: `${s.x - s.d / 2}px`, top: `${s.y - s.d / 2}px`, width: `${s.d}px`, height: `${s.d}px`, fontSize: `${s.d * 0.19}px` }); }
    this.reach = u * 1.15; this.rest = { x: safe.left + u * 1.75, y: h - safe.bottom - u * 1.6 };
    Object.assign(this.stick.style, { width: `${this.reach * 2}px`, height: `${this.reach * 2}px` });
    this.sit(this.rest);
  }
  private sit(p: { x: number; y: number }) { this.from = p; this.stick.style.left = `${p.x - this.reach}px`; this.stick.style.top = `${p.y - this.reach}px`; this.knob.style.transform = ''; }

  /** A thumb is not precise, so a touch counts for the nearest button, some way outside its edge too. */
  private nearest(p: { x: number; y: number }, slack: number): ButtonId | null {
    let best: ButtonId | null = null, least = Infinity;
    for (const b of BUTTONS) { const s = this.spots[b.id], d = Math.hypot(p.x - s.x, p.y - s.y) / (s.d / 2); if (d < slack && d < least) { least = d; best = b.id; } }
    return best;
  }
  private code = (id: ButtonId) => BUTTONS.find((b) => b.id === id)!.code;
  private hold(id: ButtonId | null, on: boolean) {
    if (!id) return;
    if (on) { this.controls.press(this.code(id)); navigator.vibrate?.(9); } else this.controls.lift(this.code(id));
    this.els[id].classList.toggle('on', on);
  }
  private down(e: PointerEvent) {
    e.preventDefault();
    const p = inside(e.clientX, e.clientY), { w } = viewSize();
    try { this.root.setPointerCapture(e.pointerId); } catch { /* The finger is already gone. */ }
    if (p.x < w * 0.45) {
      if ([...this.fingers.values()].includes('stick')) return;
      this.fingers.set(e.pointerId, 'stick'); this.stick.classList.add('on');
      // The stick comes to the thumb, but never so far that it leaves the screen.
      const { h } = viewSize(), r = this.reach; this.sit({ x: Math.max(r, Math.min(w * 0.4, p.x)), y: Math.max(h * 0.35, Math.min(h - r * 0.8, p.y)) }); this.steer(p);
    } else { const id = this.nearest(p, 1.35); this.fingers.set(e.pointerId, id); this.hold(id, true); }
  }
  private move(e: PointerEvent) {
    const held = this.fingers.get(e.pointerId); if (held === undefined) return;
    const p = inside(e.clientX, e.clientY);
    if (held === 'stick') { this.steer(p); return; }
    // Sliding from one button to the next presses the next one.
    const id = this.nearest(p, 1); if (!id || id === held) return;
    this.hold(held, false); this.fingers.set(e.pointerId, id); this.hold(id, true);
  }
  private up(e: PointerEvent) {
    const held = this.fingers.get(e.pointerId); if (held === undefined) return;
    this.fingers.delete(e.pointerId);
    if (held === 'stick') { this.stick.classList.remove('on'); this.sit(this.rest); this.keys(0, 0); } else this.hold(held, false);
  }
  private steer(p: { x: number; y: number }) {
    const dx = p.x - this.from.x, dy = p.y - this.from.y, d = Math.hypot(dx, dy), k = d > this.reach * 0.62 ? (this.reach * 0.62) / d : 1;
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    this.keys(Math.max(-1, Math.min(1, dx / (this.reach * 0.62))), Math.max(-1, Math.min(1, dy / (this.reach * 0.62))));
  }
  private was: Record<string, boolean> = {};
  private keys(x: number, y: number) {
    for (const [k, on] of Object.entries(stickKeys(x, y))) {
      if (!!this.was[k] === on) continue;
      this.was[k] = on; if (on) this.controls.press(STICK[k]); else this.controls.lift(STICK[k]);
    }
  }
  release() { for (const id of this.fingers.values()) if (id && id !== 'stick') this.hold(id, false); this.fingers.clear(); this.stick.classList.remove('on'); this.keys(0, 0); this.sit(this.rest); }

  /** The rush button fills with the meter, and the throw button changes while the sword is away. */
  update(m: Match) {
    const me = m.fighters[0], full = Math.round((100 * me.meter) / BUILDS[me.build].rush);
    if (full !== this.full) { this.full = full; const el = this.els.rush; el.style.setProperty('--full', `${Math.min(100, full)}%`); el.classList.toggle('ready', full >= 100); }
    if (me.armed !== this.armed) { this.armed = me.armed; this.els.throw.classList.toggle('away', !me.armed); (this.els.throw.lastElementChild as HTMLElement).textContent = me.armed ? 'Throw' : 'Call'; }
  }
}
