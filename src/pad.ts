/** The touch controls as plain numbers: which buttons there are, where a thumb finds them, and what the stick means. */
export type ButtonId = 'slash' | 'block' | 'kick' | 'roll' | 'slam' | 'throw' | 'rush';
/** code is the key it stands for. angle and ring place it around the slash, which lies where the thumb rests. */
export const BUTTONS: { id: ButtonId; name: string; code: string; angle: number; ring: number }[] = [
  { id: 'slash', name: 'Slash', code: 'KeyJ', angle: 0, ring: 0 },
  { id: 'block', name: 'Block', code: 'ShiftLeft', angle: 184, ring: 1 },
  { id: 'kick', name: 'Kick', code: 'KeyQ', angle: 136, ring: 1 },
  { id: 'roll', name: 'Roll', code: 'Space', angle: 88, ring: 1 },
  { id: 'slam', name: 'Slam', code: 'KeyE', angle: 160, ring: 2 },
  { id: 'throw', name: 'Throw', code: 'KeyR', angle: 131, ring: 2 },
  { id: 'rush', name: 'Rush', code: 'KeyF', angle: 102, ring: 2 },
];
export interface Spot { x: number; y: number; d: number }

/** Sizes follow the shorter side of the screen but stop growing on a tablet, where the thumb is no longer than on a phone. */
export const padUnit = (w: number, h: number) => Math.max(46, Math.min(74, Math.min(h * 0.155, w * 0.082)));
/** Centres and widths in pixels from the top left corner. The safe edges are the parts a notch or a home bar covers. */
export function padLayout(w: number, h: number, safeRight = 0, safeBottom = 0): Record<ButtonId, Spot> {
  const u = padUnit(w, h), cx = w - safeRight - u * 1.12, cy = h - safeBottom - u * 1.02;
  return Object.fromEntries(BUTTONS.map((b) => {
    const r = [0, 1.36, 2.42][b.ring] * u, a = (b.angle * Math.PI) / 180;
    return [b.id, { x: cx + Math.cos(a) * r, y: cy - Math.sin(a) * r, d: b.ring ? u : u * 1.5 }];
  })) as Record<ButtonId, Spot>;
}

/** x and y run from -1 to 1, y downward. A jump asks for a clear push upward, so that walking never sets one off. */
export function stickKeys(x: number, y: number) {
  const far = Math.hypot(x, y) > 0.3, level = Math.abs(x) > Math.abs(y) * 0.45;
  return { left: far && x < 0 && level, right: far && x > 0 && level, up: far && y < -0.45 && -y > Math.abs(x) * 0.6, down: far && y > 0.45 && y > Math.abs(x) * 0.6 };
}

const TOUCH: Record<string, string> = { 'Left click': 'Slash', 'Right click': 'Block', Q: 'Kick', E: 'Slam', R: 'Throw', F: 'Rush', Space: 'Roll', W: 'Up', S: 'Down', A: 'Left', D: 'Right' };
/** The same keys by the names they have on a touch screen. */
export const touchKeys = (keys: string[]) => keys.map((k) => TOUCH[k] ?? k);
/** And the sentences around them. */
export const touchText = (text: string) => text.replace(/press R again/gi, 'tap Call').replace(/press R\b/gi, (m) => (m[0] === 'P' ? 'Tap Throw' : 'tap Throw')).replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap').replace(/\bPress\b/g, 'Tap');
/** Which buttons a list of keys asks for, so that a lesson can point at them. */
export const buttonsFor = (keys: string[]) => BUTTONS.filter((b) => touchKeys(keys).includes(b.name)).map((b) => b.id);
