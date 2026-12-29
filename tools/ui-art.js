// Development only: draws the touch button pictures and the map portraits from the real fighters.
import * as THREE from 'three';
import { makeRig, poseAt } from './shots.js';
import { createMatch, stepMatch, NEUTRAL } from '../src/sim/match.ts';
import { RULES } from '../src/sim/moves.ts';
import { JOURNEY } from '../src/story.ts';
const send = async (c, name, type, q) => { const blob = await new Promise((ok) => c.toBlob(ok, type, q)); await fetch(`http://localhost:5199/${name}`, { method: 'POST', mode: 'no-cors', body: blob }); };
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Pose, frame, where to look, how far, and the swoosh: centre, radius, from and to in degrees. */
const ICONS = {
  slash: { what: 'light3', frame: 13, at: [0.3, 0.82], d: 2.2, arcs: [[0.44, 0.5, 0.44, -70, 25, 0.075]] },
  block: { what: 'block', frame: 14, at: [0.16, 1.0], d: 2.3, arcs: [[0.40, 0.5, 0.43, -48, 48, 0.05], [0.40, 0.5, 0.35, -40, 40, 0.02]] },
  kick: { what: 'kick', frame: 9, at: [0.2, 0.98], d: 2.35, arcs: [[0.36, 0.62, 0.52, -28, 34, 0.06]] },
  roll: { what: 'dodge', frame: 9, at: [0, 0.5], d: 1.6, bare: true, arcs: [[0.5, 0.5, 0.42, 150, 285, 0.06], [0.5, 0.5, 0.42, -30, 105, 0.06]] },
  slam: { what: 'slam', frame: 17, at: [0, 1.2], d: 3.0, foe: [-0.05, 1.62], arcs: [] },
  throw: { what: 'throw', frame: 12, at: [0.42, 0.95], d: 2.5, lines: true, arcs: [] },
  rush: { what: 'special', frame: 26, at: [0.3, 0.85], d: 2.5, lines: true, arcs: [[0.42, 0.5, 0.45, -60, 40, 0.07]] },
};
export async function icons(size = 144) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(); scene.background = new THREE.Color(0);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 60), big = size * 3; renderer.setPixelRatio(1); renderer.setSize(big, big, false);
  const me = await makeRig('human'), him = await makeRig('human'); scene.add(me.root, him.root);
  const all = canvas(size * 7, size), ag = all.getContext('2d'); ag.fillStyle = '#345'; ag.fillRect(0, 0, size * 7, size); let n = 0;
  for (const [id, k] of Object.entries(ICONS)) {
    me.silhouette(null); poseAt(me, 'human', k.what, k.frame); me.silhouette(0xffffff);
    him.root.visible = !!k.foe; if (k.foe) { him.silhouette(null); poseAt(him, 'human', 'grabbed', 12); him.silhouette(0xffffff); him.root.position.x += k.foe[0]; him.root.position.y += k.foe[1]; }
    for (const r of [me, him]) r.breath?.show(false);
    me.bladeBase.parent.visible = !k.bare;
    const D = k.d / 2 / Math.tan(Math.PI / 12); cam.position.set(k.at[0], k.at[1], D); cam.lookAt(k.at[0], k.at[1], 0); renderer.render(scene, cam);
    const c = canvas(big), g = c.getContext('2d'); g.drawImage(renderer.domElement, 0, 0);
    const px = g.getImageData(0, 0, big, big), v = px.data; for (let i = 0; i < v.length; i += 4) { v[i + 3] = v[i] > 90 ? 255 : 0; v[i] = v[i + 1] = v[i + 2] = 255; } g.putImageData(px, 0, 0);
    // The swoosh goes behind him, thin at the start and full at the end.
    g.globalCompositeOperation = 'destination-over';
    for (const [x, y, r, a, b, w] of k.arcs) for (let s = 0; s < 40; s++) { const t = s / 40, p = ((a + (b - a) * t) * Math.PI) / 180, q = ((a + (b - a) * (t + 0.0262)) * Math.PI) / 180; g.strokeStyle = `rgba(255,255,255,${0.15 + 0.6 * t})`; g.lineWidth = w * big * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.1))); g.beginPath(); g.arc(x * big, y * big, r * big, p, q); g.stroke(); }
    if (k.lines) for (const [y, x, l] of [[0.3, 0.02, 0.2], [0.44, 0.0, 0.15], [0.7, 0.0, 0.17]]) { const f = g.createLinearGradient(x * big, 0, (x + l) * big, 0); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(255,255,255,.75)'); g.fillStyle = f; g.fillRect(x * big, y * big, l * big, big * 0.026); }
    const o = canvas(size), og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(c, 0, 0, size, size);
    await send(o, `icon-${id}.png`, 'image/png'); ag.drawImage(o, n++ * size, 0);
  }
  await send(all, 'icons-all.png', 'image/png'); renderer.dispose(); me.leave(); him.leave();
}

/** Every enemy in his own place, cut square around his head and shoulders. */
export async function portraits(size = 300) {
  const { stage } = game, el = stage.renderer.domElement, press = { ...NEUTRAL }, all = canvas(size * 6, size), ag = all.getContext('2d'); let n = 0;
  for (const s of JOURNEY) {
    await stage.setPlace(s.place); await stage.readyFoe(s.foe);
    const m = createMatch(s.foe); for (let i = 0; i <= RULES.introFrames; i++) stepMatch(m, [press, press]);
    m.fighters[0].x = m.fighters[0].prevX = -1.1; m.fighters[1].x = m.fighters[1].prevX = 1.1; stage.resetRound(); let t = 3;
    for (let i = 0; i < 90; i++) { stage.render(m, 0, 1 / 60, t); t += 1 / 60; }
    stage.rigs[0].root.visible = false; stage.rigs[0].breath?.show(false); stage.renderer.render(stage.scene, stage.camera);
    const rig = stage.rigs[1], k = rig.root.scale.x, head = rig.j.head.getWorldPosition(new THREE.Vector3()), low = head.clone(); head.y += 0.36 * k; low.y -= 0.5 * k; head.project(stage.camera); low.project(stage.camera);
    const x = ((head.x + low.x) / 4 + 0.5) * el.width, y0 = (0.5 - head.y / 2) * el.height, h = (0.5 - low.y / 2) * el.height - y0;
    const c = canvas(size), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(el, x - h / 2, y0, h, h, 0, 0, size, size);
    await send(c, `foe-${s.foe}.png`, 'image/png'); ag.drawImage(c, n++ * size, 0);
    stage.rigs[0].root.visible = true;
  }
  await send(all, 'foes-all.png', 'image/png');
}
