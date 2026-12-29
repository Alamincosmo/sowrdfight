// Development only: photographs the running game with the fighters and the camera in chosen places, to look for seams. Not used by the game.
// In the browser console of the dev server, after pressing Fight: (await import('/tools/place-test.js')).tour({ spots: [[-1, 1]] })
/** Each spot is [x of player, x of enemy, camera override]. The override may hold yaw, height, look and zoom, as Stage.shot gives them. */
export async function tour({ spots, name = 'tour', w = 960, cols = 2, settle = 90 }) {
  const { game } = window, stage = game.stage, m = game.match; game.freeze(); m.phase = 'fight'; m.finish = null;
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  const el = stage.renderer.domElement, h = Math.round((w * el.height) / el.width), out = document.createElement('canvas');
  out.width = w * cols; out.height = h * Math.ceil(spots.length / cols); const g = out.getContext('2d'), shot = stage.shot;
  spots.forEach(([a, b, view], i) => {
    m.fighters.forEach((f, k) => { f.x = f.prevX = k ? b : a; f.y = f.prevY = 0; f.facing = (k ? a > b : b > a) ? 1 : -1; });
    stage.shot = view ? (x) => ({ ...shot.call(stage, x), ...view }) : shot;
    for (let k = 0; k < settle; k++) stage.render(m, 1, k < settle - 6 ? 0.1 : 1 / 60, 5 + i + k / 60);
    g.drawImage(el, (i % cols) * w, Math.floor(i / cols) * h, w, h);
  });
  stage.shot = shot;
  const blob = await new Promise((ok) => out.toBlob(ok, 'image/png'));
  await fetch(`http://localhost:5199/${name}.png`, { method: 'POST', mode: 'no-cors', body: blob });
  return `${out.width}x${out.height}`;
}
/** Goes to another place and waits until it is there. */
export async function go(id) { const { stage } = window.game; await stage.setPlace(id); return stage.place.look.id; }
const SHOTS = (giant) => {
  const end = { height: 0.5, look: giant ? 1.9 : 1.12, speed: 1e3 };
  return { plain: {}, sheatheL: { ...end, yaw: -0.5, zoom: 0.66, pull: 0.62, focus: 0 }, sheatheR: { ...end, yaw: 0.5, zoom: 0.66, pull: 0.62, focus: 1 }, delayedL: { ...end, yaw: -0.75, zoom: 0.68, pull: 0.6, focus: 0 }, delayedR: { ...end, yaw: 0.75, zoom: 0.68, pull: 0.6, focus: 1 },
    slam: { yaw: 0.42, height: 0.9, look: 1.45, zoom: 0.8, focus: 0, pull: 0.3, speed: 1e3 }, special: { yaw: -0.32, height: 1.1, zoom: 0.78, focus: 0, pull: 0.45, speed: 1e3 }, meteor: { height: 0.8, look: 1.6, zoom: 0.92, speed: 1e3 } };
};
/** Counts pixels where nothing of the place is drawn, over every camera a fight can use. Also counts how far cameras look past the painting. */
export async function holes({ build = 'human', place = 'court' } = {}) {
  const { game } = window, stage = game.stage; await go(place); await stage.readyFoe(build); const m = game.match; game.freeze(); m.phase = 'fight'; m.finish = null; m.fighters[1].build = build;
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  const o = stage.place.optics, shot = stage.shot, draw = stage.renderer.render, cam = stage.camera, scene = stage.scene, V = cam.position.constructor;
  const c = document.createElement('canvas'); c.width = 240; c.height = 135; const g = c.getContext('2d', { willReadFrequently: true });
  let views = 0, worst = 0, sideways = 0, below = 0; const bad = [];
  for (const [name, over] of Object.entries(SHOTS(m.fighters[1].build !== 'human' && stage.place && ['giant', 'redgiant', 'beast'].includes(build)))) for (const gap of [0.9, 3, 6, 10, 14.9]) for (const mid of [-1, -0.5, 0, 0.5, 1]) for (const y of name === 'plain' || name === 'meteor' ? [0, 1.8] : [0]) {
    const x = mid * (7.5 - gap / 2); m.fighters.forEach((f, k) => { f.x = f.prevX = x + (k ? gap : -gap) / 2; f.y = f.prevY = k ? 0 : y; });
    stage.shot = () => ({ ...shot.call(stage, m), ...over }); stage.shake = stage.punch = 0;
    // The camera is moved to its place without drawing, then one picture is taken with only the place and a pink sky.
    stage.renderer.render = () => {}; for (let k = 0; k < 14; k++) stage.render(m, 1, 0.5, 5); stage.renderer.render = draw;
    const hidden = scene.children.filter((q) => q.visible && q !== stage.place.group); hidden.forEach((q) => { q.visible = false; });
    const back = scene.background; scene.background = new back.constructor(1, 0, 1); stage.renderer.render(scene, cam); g.drawImage(stage.renderer.domElement, 0, 0, 240, 135);
    scene.background = back; hidden.forEach((q) => { q.visible = true; });
    const d = g.getImageData(0, 0, 240, 135).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 90 && d[i + 2] > 90 && d[i + 1] < 0.55 * d[i]) n++;
    let left = 1e9, right = -1e9, low = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const p = new V(sx, sy, 0.5).unproject(cam).sub(cam.position).normalize(), k = Math.min(p.y < 0 ? -cam.position.y / p.y : 1e9, (-15 - cam.position.z) / p.z), q = o.toPainting(cam.position.x + p.x * k, cam.position.y + p.y * k, cam.position.z + p.z * k);
      left = Math.min(left, q.x); right = Math.max(right, q.x); if (sy < 0) low = Math.max(low, q.y);
    }
    views++; worst = Math.max(worst, n); sideways = Math.max(sideways, -left, right - o.e.w); below = Math.max(below, low - o.e.h);
    if (n || low - o.e.h > 30) bad.push([name, gap, +x.toFixed(1), y, n, Math.round(low - o.e.h)]);
  }
  stage.shot = shot; return { place, build, views, emptyPixelsWorst: worst, pastSidesPx: Math.round(sideways), pastBottomPx: Math.round(below), bad: bad.slice(0, 12), nBad: bad.length };
}
