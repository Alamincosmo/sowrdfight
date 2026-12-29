// Development only: opens the built game in a hidden browser at many device sizes, checks that nothing leaves the screen, and saves pictures.
// node tools/screens.mjs <address> <picture folder> [device,device]
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [, , url, out, only] = process.argv;
const DEVICES = { // width, height, pixel ratio, touch
  'iphone-se-up': [320, 568, 2, 1], 'iphone-se-side': [568, 320, 2, 1], 'iphone-16-pro-up': [402, 874, 3, 1], 'iphone-16-pro-side': [874, 402, 3, 1], 'iphone-pro-max-side': [956, 440, 3, 1], 'android-small-side': [640, 360, 2, 1], 'android-up': [412, 915, 2.6, 1],
  'fold-open': [768, 884, 2, 1], 'ipad-up': [820, 1180, 2, 1], 'ipad-side': [1180, 820, 2, 1], 'ipad-pro-side': [1366, 1024, 2, 1], 'laptop': [1366, 768, 1, 0], 'desktop': [1920, 1080, 1, 0], 'wide': [2560, 1080, 1, 0], 'narrow-window': [620, 900, 1, 0] };
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync), home = mkdtempSync(join(tmpdir(), 'screens-'));
const child = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--mute-audio', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const socket = await new Promise((ok) => child.stderr.on('data', (d) => { const m = /ws:\/\/\S+/.exec(d); if (m) ok(m[0]); }));
const ws = new WebSocket(socket); await new Promise((ok) => { ws.onopen = ok; });
let n = 0; const wait = new Map(); ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') console.log('ERROR', d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
const send = (method, params = {}, sessionId) => new Promise((ok) => { const id = ++n; wait.set(id, (d) => ok(d.result ?? d)); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Everything a person reads or presses has to be whole on the screen. The list of moves may scroll. */
const CHECK = `(() => { const bad = [], W = innerWidth, H = innerHeight; if (document.scrollingElement.scrollWidth > W + 1 || document.scrollingElement.scrollHeight > H + 1) bad.push('page scrolls');
  const seen = [...document.querySelectorAll('button, h1, h2, h3, p, label, .plate, .tap, .stick, .side, #clock, .stop b, #lesson, #shown, .key, .star')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('#move-list'));
  for (const e of seen) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) bad.push((e.id || e.className || e.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); if (e.matches('button') && Math.min(r.width, r.height) < 30) bad.push('small ' + (e.id || e.className) + ' ' + Math.round(Math.min(r.width, r.height))); }
  const press = seen.filter((e) => e.matches('button, .tap, .plate h2, .plate p, #levels span, .lead, h1, .credit, .side, #clock')); for (let i = 0; i < press.length; i++) for (let k = i + 1; k < press.length; k++) { const a = press[i], b = press[k]; if (a.contains(b) || b.contains(a) || (a.matches('.tap') && b.matches('.tap')) || (a.matches('.stop') && b.matches('.stop'))) continue; const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 2 && y > 2) bad.push('overlap ' + (a.id || a.className || a.tagName) + ' / ' + (b.id || b.className || b.tagName) + ' ' + Math.round(x) + 'x' + Math.round(y)); }
  for (const e of seen) if (e.matches('button') && !e.matches('.stop')) { const r = e.getBoundingClientRect(), t = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); if (t && !e.contains(t)) bad.push('covered ' + (e.id || e.className) + ' by ' + (t.id || t.className)); }
  return bad.join(' | '); })()`;
const STEPS = [['title', `1`], ['settings', `document.querySelector('#settings').click()`], ['map', `document.querySelector('[data-view=settings] .back').click(); document.querySelector('#play').click()`], ['moves', `document.querySelector('[data-view=map] .back').click(); document.querySelector('#moves').click()`], ['training', `document.querySelector('[data-view=moves] .back').click(); document.querySelector('#train').click()`], ['fight', `(async () => { document.querySelector('#pause').click(); document.querySelector('#leave').click(); document.querySelector('#play').click(); document.querySelector('#fight').click(); })()`], ['pause', `document.querySelector('#pause').click()`], ['result', `window.game?.end(true)`]];
let faults = 0;
// One page for the touch devices and one for the others. Every screen is opened once and then shown at every size, which also proves that turning a device in the middle of the game works.
const names = only ? only.split(',') : Object.keys(DEVICES);
await Promise.all([1, 0].map(async (touch) => {
  const sizes = names.filter((d) => DEVICES[d][3] === touch); if (!sizes.length) return;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true }), { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
  const size = (name) => { const [width, height, ratio] = DEVICES[name]; return send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: Math.min(ratio, 1.5), mobile: !!touch, screenOrientation: width > height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }, s); };
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) console.log('ERROR', expression.slice(0, 60), r.exceptionDetails.exception?.description?.slice(0, 200)); return r.result?.value; };
  await send('Runtime.enable', {}, s); await send('Page.enable', {}, s); await size(sizes[0]);
  await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 1 }, s);
  await send('Page.navigate', { url }, s);
  for (let i = 0; i < 150 && !(await run(`document.querySelector('#menu')?.classList.contains('live') ?? false`)); i++) await sleep(200);
  // The 3D picture is left out, so that the check does not take minutes.
  if (!process.env.SHARP) await run('window.game && (game.stage.render = () => {}), 1');
  for (const [step, does] of STEPS) {
    await run(does); await sleep(step === 'fight' || step === 'title' ? 1300 : 500);
    for (const name of sizes) {
      await size(name); await run('new Promise((r) => { let n = 0; const f = () => (++n > 3 ? setTimeout(r, 60) : requestAnimationFrame(f)); f(); })');
      const bad = await run(CHECK); if (bad) { faults++; console.log(`${name} ${step}: ${bad}`); }
      if (!process.env.SHARP && !bad) continue;
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }, s); writeFileSync(join(out, `${name}-${step}.jpg`), Buffer.from(data, 'base64'));
    }
  }
}));
console.log(faults ? `${faults} screens with faults` : 'every screen is whole');
await send('Browser.close').catch(() => {}); await sleep(300); try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* The browser may still be closing. */ }
process.exit(0);
