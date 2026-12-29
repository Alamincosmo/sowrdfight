// Plays a scripted exchange on the real stage and saves chosen frames side by side. Development only.
import { NEUTRAL, createMatch, stepMatch } from '/src/sim/match.ts';
import { RULES } from '/src/sim/moves.ts';
/** plan(frame, match) gives the inputs; shots lists the frames to keep. */
export async function film({ foe = 'human', gap = 2.6, plan, foePlan = () => ({}), shots, name, w = 640, across = 3 }) {
  const { stage } = game, m = createMatch(foe), press = (p) => ({ ...NEUTRAL, ...p }), el = stage.renderer.domElement;
  for (let i = 0; i <= RULES.introFrames; i++) stepMatch(m, [press({}), press({})]);
  m.fighters[0].x = -gap / 2; m.fighters[1].x = gap / 2; for (const f of m.fighters) f.prevX = f.x;
  const h = Math.round((w * el.height) / el.width), c = document.createElement('canvas'); c.width = w * across; c.height = h * Math.ceil(shots.length / across);
  const g = c.getContext('2d'); let n = 0, t = 3; const seen = [];
  for (let i = 0; i < 40; i++) { stage.render(m, 0, 1 / 60, t); t += 1 / 60; }
  for (let f = 0; f <= shots.at(-1); f++) {
    stepMatch(m, [press(plan(f, m)), press(foePlan(f, m))]); for (const e of m.events) { stage.onEvent(e); seen.push(`${f}:${e.type}${e.move ? `/${e.move}` : ''}`); }
    stage.render(m, 0, 1 / 60, t); t += 1 / 60;
    if (shots.includes(f)) { g.drawImage(el, (n % across) * w, Math.floor(n / across) * h, w, h); n++; }
  }
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); await fetch(`http://localhost:5199/${name}.png`, { method: 'POST', mode: 'no-cors', body: blob });
  return seen.join(' ');
}
