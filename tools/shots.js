// Development only: draws any fighter in any frame of any move, close up, without playing the game.
// In the browser console of the dev server: (await import('/tools/shots.js')).sheet({ build: 'human', moves: ['light1'], view: 'hand' })
import * as THREE from 'three';
import { Rig } from '../src/render/rig.ts';
import { loadModel } from '../src/render/model.ts';
import { createFighter } from '../src/sim/match.ts';
import { BUILDS, RULES } from '../src/sim/moves.ts';
import { LOOKS } from '../src/render/look.ts';

export const ATTACKS = ['light1', 'light2', 'light3', 'heavy', 'kick', 'dive', 'grab', 'special', 'meteor', 'throw', 'blink', 'airkick', 'smash'];
export const STATES = ['idle', 'walk', 'crouch', 'block', 'air', 'dodge', 'slam', 'grabbed', 'hitstun', 'stagger', 'down', 'getup', 'doomed', 'win', 'sheathe', 'delayed', 'backturn'];
const SPAN = { idle: 60, walk: 60, crouch: 20, block: 20, air: 48, dodge: 24, slam: 46, grabbed: 20, hitstun: 24, stagger: 40, down: 40, getup: 20, doomed: 30, win: 60, sheathe: 150, delayed: 110, backturn: 60 };
const models = {};
let kit;
function studio() {
  if (kit) return kit;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene();
  scene.background = new THREE.Color(0x77828c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-3, 6, 6); scene.add(sun);
  return (kit = { renderer, scene });
}
export async function makeRig(build, skin = 0) {
  models[build] ??= await loadModel(build);
  const rig = new Rig(0x1f9e8f, 1, build); rig.wear(models[build], skin); return rig;
}
/** Runs a move or state from its first frame up to the wanted one, exactly as the game would. */
export function poseAt(rig, build, what, frame, each) {
  const f = createFighter(0, 1, build), attack = ATTACKS.includes(what), finish = ['sheathe', 'delayed', 'backturn'].includes(what) ? what : null;
  rig.reset();
  f.state = attack ? 'attack' : finish ? 'finish' : what; f.move = attack ? what : null; f.stun = 24;
  const mv = attack ? BUILDS[build].moves[what] : null, leap = what === 'meteor' && BUILDS[build].leap, air = leap ? Math.ceil((2 * mv.lunge) / RULES.gravity) : 0;
  for (let k = -20; k <= frame; k++) {
    const g = k < 0 ? { ...f, state: 'idle', move: null, frame: 60 } : f;
    if (k >= 0) { f.frame = k; if (what === 'walk') { f.prevX = f.x; f.x += RULES.walkForward; } if (what === 'dodge') f.vx = 0.1; }
    const y = k < 0 ? 0 : what === 'meteor' ? Math.max(0, k < 16 ? 1.8 + k * 0.012 : 2 - 0.35 * (k - 15)) : what === 'dive' ? (k < mv.startup + 3 ? 1 : 0) : what === 'airkick' ? (k < mv.startup + mv.active ? 1 - k * 0.03 : 0) : what === 'smash' ? (k < mv.startup + 12 ? 1.1 : 0) : what === 'air' ? Math.max(0, RULES.jumpSpeed * k - RULES.gravity * k * k / 2) : 0;
    if (what === 'air' && k >= 0) { f.vy = RULES.jumpSpeed - RULES.gravity * k; if (k > 1 && y === 0) { f.state = 'idle'; f.vy = 0; } }
    if (what === 'meteor' && k >= 0) { f.frame = k < 16 ? k : y > 0 ? 16 : k - 5; f.vy = k >= 16 && y > 0 ? -0.34 : 0; }
    let up = y;
    if (leap && k >= 0) { const t = k - mv.startup; up = t > 0 ? Math.max(0, mv.lunge * t - RULES.gravity * t * t / 2) : 0; f.vy = up > 0 ? mv.lunge - RULES.gravity * t : 0; f.frame = t <= 0 ? k : up > 0 ? mv.startup : k - air; }
    if (what === 'special' && k >= 0 && k >= mv.startup && k < mv.startup + mv.active) { f.prevX = 0; f.x = mv.lunge; } else if (what === 'special') f.prevX = f.x = 0;
    g.y = up; if ((what === 'throw' || what === 'smash') && k >= mv.startup) g.armed = false;
    rig.update(g, 0, up, k < 0 ? 0 : f.frame, 1 / 60, 3 + k / 60, 0, finish);
    if (each && k >= 0) each(k);
  }
  rig.root.updateMatrixWorld(true);
}
const spanOf = (build, what) => { if (!ATTACKS.includes(what)) return SPAN[what]; const m = BUILDS[build].moves[what]; return m.startup + m.active + m.recovery + (what === 'meteor' && BUILDS[build].leap ? Math.ceil((2 * m.lunge) / RULES.gravity) : 0); };
/** start, wind-up, contact and end of a move, or evenly spread for a state. */
export function keyFrames(build, what) {
  if (!ATTACKS.includes(what)) { const n = SPAN[what]; return [2, n / 3, (n * 2) / 3, n - 1].map(Math.round); }
  const m = BUILDS[build].moves[what]; return [2, Math.round(m.startup * 0.6), m.startup, m.startup + m.active + Math.round(m.recovery * 0.75)];
}
export async function sheet({ build = 'human', moves = ATTACKS, view = 'body', size = 230, skin = 0, name = 'sheet', frames = null, angles = null, only = null }) {
  const { renderer, scene } = studio(), rig = await makeRig(build, skin), S = BUILDS[build].height / 1.8;
  scene.add(rig.root);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 60), turn = angles ?? (view === 'hand' ? [0.35, 2.7] : [0]);
  const rows = moves, per = (frames ?? keyFrames(build, rows[0])).length * turn.length;
  const c = document.createElement('canvas'); c.width = per * size; c.height = rows.length * size; const g = c.getContext('2d'); g.font = '13px sans-serif';
  renderer.setPixelRatio(1); renderer.setSize(size, size, false);
  rows.forEach((what, r) => (frames ?? keyFrames(build, what)).forEach((fr, q) => {
    poseAt(rig, build, what, Math.min(fr, spanOf(build, what)));
    const at = new THREE.Vector3(0, 0.95 * S, 0), D = view === 'body' ? 4.6 * S : view === 'arm' ? 2.2 * S : 1.05 * S;
    if (view !== 'body') (build !== 'human' && view === 'hand' ? rig.held : rig.bladeBase).getWorldPosition(at);
    if (view === 'arm') at.lerp(new THREE.Vector3(0, 1.3 * S, 0), 0.5);
    else if (view === 'body') at.y += rig.root.position.y;
    turn.forEach((a, t) => {
      cam.position.set(at.x + Math.sin(a) * D, at.y + (view === 'body' ? 0.15 : 0.22) * D, at.z + Math.cos(a) * D); cam.lookAt(at);
      renderer.render(scene, cam);
      const x = (q * turn.length + t) * size, y = r * size; g.drawImage(renderer.domElement, x, y);
      if (!t) { g.fillStyle = '#fff'; g.fillText(`${what} ${fr}`, x + 5, y + 15); }
    });
  }));
  scene.remove(rig.root); rig.leave();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  await fetch(`http://localhost:5199/${name}.png`, { method: 'POST', mode: 'no-cors', body: blob });
  return `${name} ${c.width}x${c.height}`;
}

/** Goes through every frame and lists where the weapon's middle line cuts through the body. Hands do not count, they are meant to touch it. */
export async function clips({ build = 'human', moves = [...ATTACKS, ...STATES] }) {
  const rig = await makeRig(build), body = rig.root.children.find((o) => o.isSkinnedMesh), g = body.geometry, names = body.skeleton.bones.map((_, i) => i);
  const { JOINTS } = await import('../src/render/model.ts'), si = g.attributes.skinIndex, idx = g.index.array, n = g.attributes.position.count;
  const hand = new Set(['hand', 'handL', 'fingR', 'tipsR', 'thumbR', 'fingL', 'tipsL', 'thumbL'].map((q) => JOINTS.indexOf(q))), main = Array.from({ length: n }, (_, i) => si.getX(i));
  const P = new Float32Array(n * 3), v = new THREE.Vector3(), ray = new THREE.Ray(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), hit = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  const straight = build !== 'human', { edge, thick } = LOOKS[build], long = { giant: [0.18, -0.6], wrestler: [0.2, -0.78], redgiant: [0.25, -0.92], traveller: [0.2, -1.0] }[build] ?? [0.155, -1.1], report = {};
  for (const what of moves) {
    const span = spanOf(build, what);
    for (let fr = 1; fr <= span; fr += span > 60 ? 3 : 1) {
      poseAt(rig, build, what, fr);
      const w = rig.held.visible ? rig.held : rig.stowed.visible ? rig.stowed : null; if (!w || !rig.root.visible) continue;
      body.skeleton.update();
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i); body.applyBoneTransform(i, v); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
      w.localToWorld(a.set(0, long[0], 0)); w.localToWorld(b.set(straight ? 0 : 0.03, long[1], 0)); d.copy(b).sub(a); const L = d.length(); ray.set(a, d.divideScalar(L));
      const parts = new Set(), low = straight ? Math.min(...[(edge[0] + edge[1]) / 2, edge[1]].map((y) => w.localToWorld(hit.set(0, y, 0)).y - thick * 0.75 * rig.root.scale.x)) : w.localToWorld(hit.set(0.075, -1.12, 0)).y;
      if (low < -0.02) parts.add('floor' + Math.round(low * 100));
      for (let t = 0; t < idx.length; t += 3) {
        const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]]; if (hand.has(main[i]) || hand.has(main[j]) || hand.has(main[k])) continue;
        A.fromArray(P, i * 3); B.fromArray(P, j * 3); C.fromArray(P, k * 3);
        if (ray.intersectTriangle(A, B, C, false, hit) && hit.distanceTo(a) < L) parts.add(JOINTS[main[i]] + (hit.distanceTo(a) < (long[0] + 0.055) * rig.root.scale.x ? ':handle' : ''));
      }
      if (parts.size) ((report[what] ??= {})[[...parts].sort().join('+')] ??= []).push(fr);
    }
  }
  rig.leave();
  const short = (q) => { const out = []; let s = q[0], p = q[0]; for (const x of [...q.slice(1), 1e9]) { if (x > p + 3) { out.push(s === p ? `${s}` : `${s}-${p}`); s = x; } p = x; } return out.join(','); };
  return Object.fromEntries(Object.entries(report).map(([k, r]) => [k, Object.fromEntries(Object.entries(r).map(([q, l]) => [q, short(l)]))]));
}

/** How far the body and the weapon reach from where the fighter stands, over whole moves: behind, in front, and into the picture. In metres. */
export async function reachOf({ build = 'human', moves = [...ATTACKS, ...STATES], step = 3 }) {
  const rig = await makeRig(build), body = rig.root.children.find((o) => o.isSkinnedMesh), g = body.geometry, n = g.attributes.position.count, v = new THREE.Vector3(), out = {};
  for (const what of moves) {
    const r = { back: 0, front: 0, deep: 0, near: 0, bodyBack: 0, bodyFront: 0, low: 9 };
    for (let fr = 0; fr <= spanOf(build, what); fr += step) {
      poseAt(rig, build, what, fr); if (!rig.root.visible) continue;
      const add = (p, flesh) => { r.back = Math.min(r.back, p.x); r.front = Math.max(r.front, p.x); r.deep = Math.min(r.deep, p.z); r.near = Math.max(r.near, p.z); r.low = Math.min(r.low, p.y - rig.root.position.y); if (flesh) { r.bodyBack = Math.min(r.bodyBack, p.x); r.bodyFront = Math.max(r.bodyFront, p.x); } };
      body.skeleton.update();
      for (let i = 0; i < n; i += 5) { v.fromBufferAttribute(g.attributes.position, i); body.applyBoneTransform(i, v); add(v, true); }
      rig.root.traverseVisible((o) => { if (!o.isMesh || o.isSkinnedMesh || o.renderOrder < 0) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 4) add(o.localToWorld(v.fromBufferAttribute(p, i)), false); });
    }
    out[what] = Object.values(r).map((q) => +q.toFixed(2)).join(' ');
  }
  rig.leave(); return out;
}

/** Shoulders from close up, from the front, the side and behind, with the sword arm in the places that strain it most. Rows are arm positions. */
export async function shoulders({ build = 'human', name = 'shoulders', size = 300, cases = null, angles = [1.5, 0.7, 0, 3.4] }) {
  const { renderer, scene } = studio(), rig = await makeRig(build), S = BUILDS[build].height / 1.8;
  const rows = cases ?? [['idle', 30], ['heavy', 15], ['win', 50], ['light1', 5], ['light1', 12], ['light3', 8], ['light2', 5], ['throw', 7], ['block', 12]];
  scene.add(rig.root); const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 60), c = document.createElement('canvas'); c.width = size * angles.length; c.height = size * rows.length; const g = c.getContext('2d'); g.font = '13px sans-serif';
  renderer.setPixelRatio(1); renderer.setSize(size, size, false);
  rows.forEach(([what, fr], r) => {
    poseAt(rig, build, what, fr); const at = rig.j.chest.getWorldPosition(new THREE.Vector3()); at.y += 0.12 * S; const D = 1.9 * S;
    angles.forEach((a, q) => { cam.position.set(at.x + Math.sin(a) * D, at.y + 0.2 * D, at.z + Math.cos(a) * D); cam.lookAt(at); renderer.render(scene, cam); g.drawImage(renderer.domElement, q * size, r * size); });
    g.fillStyle = '#fff'; g.fillText(`${what} ${fr}`, 5, r * size + 15);
  });
  scene.remove(rig.root); rig.leave();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); await fetch(`http://localhost:5199/${name}.png`, { method: 'POST', mode: 'no-cors', body: blob });
  return `${c.width}x${c.height}`;
}

/** Lets a fighter live through time without a jump: `script` lists [state or move, seconds]. Calls see(rig, seconds, state) every frame. */
export async function live(rig, build, script, see) {
  const f = createFighter(0, 1, build); rig.reset(); let time = 3, at = 0; const dt = 1 / 60;
  for (const [what, seconds] of script) {
    const attack = ATTACKS.includes(what), back = what === 'back'; f.state = attack ? 'attack' : back ? 'walk' : what; f.move = attack ? what : null; f.stun = 24; f.frame = 0;
    for (let k = 0; k < seconds * 60; k++) {
      f.prevX = f.x; f.x += f.state !== 'walk' ? 0 : (back ? -RULES.walkBack : RULES.walkForward) * BUILDS[build].walk; f.vx = f.x - f.prevX; f.frame = k;
      rig.update(f, f.x, 0, f.frame, dt, time, 0, null); rig.root.updateMatrixWorld(true); time += dt; at += dt; see?.(rig, at, what, f);
    }
  }
}
/** Pictures of a fighter living through a script, every `every` seconds from `from` on. */
export async function strip({ build = 'human', script = [['idle', 6]], from = 0, every = 0.5, count = 12, across = 6, angle = 0, size = 260, name = 'strip', close = false }) {
  const { renderer, scene } = studio(), rig = await makeRig(build), S = BUILDS[build].height / 1.8, cam = new THREE.PerspectiveCamera(30, 1, 0.01, 60), D = (close ? 2 : 4.4) * S;
  const c = document.createElement('canvas'); c.width = size * across; c.height = size * Math.ceil(count / across); const g = c.getContext('2d'); g.font = '12px sans-serif'; g.fillStyle = '#fff';
  const grid = new THREE.GridHelper(40, 160, 0x334455, 0x55626e); scene.add(rig.root, grid); renderer.setPixelRatio(1); renderer.setSize(size, size, false); let n = 0;
  await live(rig, build, script, (r, t, what, f) => {
    if (n >= count || t < from + n * every - 1e-6) return;
    const y = (close ? 1.35 : 0.95) * S; cam.position.set(f.x + Math.sin(angle) * D, y + 0.08 * D, Math.cos(angle) * D); cam.lookAt(f.x, y, 0); renderer.render(scene, cam);
    const x = (n % across) * size, top = Math.floor(n / across) * size; g.drawImage(renderer.domElement, x, top); g.fillText(`${what} ${t.toFixed(2)}s`, x + 5, top + 14); n++;
  });
  scene.remove(rig.root, grid); rig.leave();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); await fetch(`http://localhost:5199/${name}.png`, { method: 'POST', mode: 'no-cors', body: blob }); return `${c.width}x${c.height}`;
}
/** Measures life: how far the feet slide while they should stand, how high the soles are, and how much head, chest and sword tip move. */
export async function alive({ build = 'human', script = [['idle', 8]], skip = 1.5 }) {
  const rig = await makeRig(build), feet = [[], []], track = { head: [], chest: [], tip: [], hips: [] }, sole = []; const v = new THREE.Vector3();
  await live(rig, build, script, (r, t) => {
    if (t < skip) return; [r.j.footR, r.j.footL].forEach((b, i) => feet[i].push(b.getWorldPosition(v).toArray()));
    sole.push(Math.min(...feet.map((q) => q.at(-1)[1])) / rig.root.scale.x);
    for (const [k, o] of [['head', r.j.head], ['chest', r.j.chest], ['tip', r.bladeTip], ['hips', r.j.hips]]) track[k].push(o.getWorldPosition(v).toArray());
  });
  rig.leave(); const low = Math.min(...feet.flat().map((q) => q[1])), out = {};
  out.slide = feet.map((q) => { let worst = 0, total = 0, n = 0; for (let i = 1; i < q.length; i++) if (q[i][1] < low + 0.004 && q[i - 1][1] < low + 0.004) { const d = Math.hypot(q[i][0] - q[i - 1][0], q[i][2] - q[i - 1][2]); worst = Math.max(worst, d); total += d; n++; } return `${(worst * 1000).toFixed(1)}mm/frame worst, ${(total * 1000).toFixed(0)}mm in ${n} frames`; });
  out.ankle = [Math.min(...sole).toFixed(3), Math.max(...sole).toFixed(3)];
  for (const [k, q] of Object.entries(track)) { out[k] = [0, 1, 2].map((a) => ((Math.max(...q.map((p) => p[a])) - Math.min(...q.map((p) => p[a]))) * 100).toFixed(1)).join(' / ') + ' cm'; }
  return out;
}

/** Frames where a hand or the tip of the weapon jumps one way and straight back, which the eye sees as trembling. Sizes in centimetres. */
export async function trembles({ build, moves = [...ATTACKS, ...STATES], limit = 0.07 }) {
  const rig = await makeRig(build), bad = {}, at = { right: () => rig.j.hand, left: () => rig.j.handL, tip: () => rig.bladeTip };
  for (const what of moves) {
    const seen = {}; for (const n in at) seen[n] = [];
    poseAt(rig, build, what, spanOf(build, what), () => { rig.root.updateMatrixWorld(true); for (const n in at) seen[n].push(at[n]().getWorldPosition(new THREE.Vector3())); });
    for (const n in seen) for (let k = 2; k < seen[n].length; k++) {
      const [a, b, c] = seen[n].slice(k - 2, k + 1), one = b.clone().sub(a), two = c.clone().sub(b), size = Math.min(one.length(), two.length());
      if (size > limit * rig.at.scale && one.dot(two) < 0) (bad[what] ??= []).push(`${n} ${k} ${Math.round(size * 100)}`);
    }
    if (bad[what]) bad[what] = bad[what].slice(0, 6).join(', ') + (bad[what].length > 6 ? ` and ${bad[what].length - 6} more` : '');
  }
  return bad;
}
