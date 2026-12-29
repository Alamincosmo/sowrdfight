import type { Input } from './sim/types';

type Level = 'left' | 'right' | 'up' | 'down' | 'block' | 'attackHeld';
type Edge = 'light' | 'heavy' | 'kick' | 'dodge' | 'grab' | 'special' | 'throw';

/** The left hand never leaves WASD: everything else is one key away, or on the mouse. */
const LEVELS: Record<string, Level> = {
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Mouse2: 'block', Mouse0: 'attackHeld',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ShiftLeft: 'block', ShiftRight: 'block', KeyJ: 'attackHeld',
};
const EDGES: Record<string, Edge> = {
  Mouse0: 'light', KeyQ: 'kick', KeyE: 'grab', KeyR: 'throw', KeyF: 'special', Space: 'dodge',
  // For playing without a mouse.
  KeyJ: 'light', KeyK: 'heavy', KeyL: 'kick', KeyU: 'throw', KeyI: 'grab', KeyO: 'special',
};

/** Collects keyboard and mouse. A press is kept until the game has read it, however short it was. */
export class Controls {
  private down = new Set<string>();
  private fresh = new Set<string>();
  enabled = false;

  constructor(target: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey || !(e.code in LEVELS || e.code in EDGES)) return;
      e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    target.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' && this.enabled && e.button !== 1) this.press(`Mouse${e.button}`); });
    // With one mouse button already down, the browser reports the other one as a move.
    target.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; if (this.enabled && e.button > 0 && e.buttons & 2) this.press('Mouse2'); else if (e.button === 0) { if (e.buttons & 1 && this.enabled) this.press('Mouse0'); else this.down.delete('Mouse0'); } else if (e.button === 2) this.down.delete('Mouse2'); });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') return; this.down.delete('Mouse0'); this.down.delete('Mouse2'); });
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    addEventListener('blur', () => this.clear());
  }

  press(code: string) { if (!this.enabled) return; this.down.add(code); this.fresh.add(code); }
  lift(code: string) { this.down.delete(code); }
  clear() { this.down.clear(); this.fresh.clear(); }

  read(): Input {
    const out: Input = {
      left: false, right: false, up: false, down: false, block: false, attackHeld: false,
      light: false, heavy: false, kick: false, dodge: false, grab: false, special: false, throw: false,
    };
    for (const c of [...this.down, ...this.fresh]) if (LEVELS[c]) out[LEVELS[c]] = true;
    for (const c of this.fresh) if (EDGES[c]) out[EDGES[c]] = true;
    this.fresh.clear();
    return out;
  }
}
