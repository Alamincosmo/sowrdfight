// Development only: node tools/offline-check.mjs <folder of a build> <picture folder>. Serves the build itself, measures the first load,
// presses the touch buttons with real touches, then shuts the server and plays again.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
const [, , dir, out] = process.argv, TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const server = createServer((q, r) => { const f = join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!existsSync(f)) { r.writeHead(404); r.end(); return; } const zip = /\.(html|js|css|glb|webmanifest)$/.test(f), b = readFileSync(f); r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', ...(zip && { 'content-encoding': 'gzip' }) }); r.end(zip ? gzipSync(b, { level: 4 }) : b); });
await new Promise((ok) => server.listen(5191, '127.0.0.1', ok));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync), home = mkdtempSync(join(tmpdir(), 'screens-'));
const child = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--mute-audio', '--use-angle=d3d11', '--ignore-gpu-blocklist', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const socket = await new Promise((ok) => child.stderr.on('data', (d) => { const m = /ws:\/\/\S+/.exec(d); if (m) ok(m[0]); })), ws = new WebSocket(socket); await new Promise((ok) => { ws.onopen = ok; });
let n = 0; const wait = new Map(); ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') console.log('ERROR', d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
const send = (method, params = {}, sessionId) => new Promise((ok) => { const id = ++n; wait.set(id, (d) => ok(d.result ?? d)); ws.send(JSON.stringify({ id, method, params, sessionId })); }), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) console.log('ERROR', r.exceptionDetails.exception?.description?.slice(0, 200)); return r.result?.value; };
const until = async (e, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await run(e)) return Date.now() - t; await sleep(100); } return -1; };
const shot = async (name) => { const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }, s); writeFileSync(join(out, `${name}.jpg`), Buffer.from(data, 'base64')); };
// A finger on the middle of an element, wherever the page has been turned to.
const tap = async (sel, ms = 90) => { const p = await run(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; })()`); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p[0], y: p[1] }] }, s); await sleep(ms); const seen = await run(`document.querySelector('${sel}').classList.contains('on')`); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, s); await sleep(150); return seen; };
await send('Runtime.enable', {}, s); await send('Page.enable', {}, s); await send('Network.enable', {}, s);
await send('Emulation.setDeviceMetricsOverride', { width: 402, height: 874, deviceScaleFactor: 1.5, mobile: true }, s); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, s);
// A middling phone connection: 10 megabits, 60 ms away.
await send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 1.25e6, uploadThroughput: 5e5 }, s);
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.lcp = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.lcp = Math.round(e.startTime); (window.lcps ??= []).push([Math.round(e.startTime), e.element?.id || e.element?.tagName, e.url.split('/').pop()].join(' ')); } }).observe({ type: 'largest-contentful-paint', buffered: true });` }, s);
const LIVE = `document.querySelector('#menu')?.classList.contains('live') ?? false`;
// The browser itself needs a moment after its start, which is not the game's time.
await send('Page.navigate', { url: 'http://127.0.0.1:5191/ui/icon-192.png' }, s); await sleep(2500);
await send('Page.navigate', { url: 'http://127.0.0.1:5191/' }, s); await until(LIVE);
console.log('first load: biggest picture shown after', await run('lcp'), 'ms, game ready after', await run('Math.round(performance.now())'), 'ms |', await run('lcps.join(", ") + " | first paint " + Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime) + " | " + performance.getEntriesByType("resource").slice(0, 6).map((r) => r.name.split("/").pop() + " " + Math.round(r.responseEnd)).join(", ")'), '|', await run(`(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); })()`));
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, s);
console.log('all files kept after a further', await until(`document.querySelector('#offline').textContent.includes('Ready')`, 20000), 'ms |', await run(`(async () => { const r = await navigator.serviceWorker.getRegistration(), c = await caches.open('sword-fighter-files'); return [document.querySelector('#offline').textContent, r?.installing?.state, r?.waiting?.state, r?.active?.state, (await c.keys()).length].join(' ; '); })()`));
server.close(); server.closeAllConnections(); await sleep(200);
await send('Page.reload', { ignoreCache: false }, s); await sleep(300); console.log('server off, game ready:', (await until(LIVE)) >= 0, 'after', await run('Math.round(performance.now())'), 'ms, biggest picture', await run('lcp'), 'ms');
await tap('#play'); await sleep(400); await tap('#fight'); console.log('fight started offline:', (await until(`!document.querySelector('#hud').hidden`)) >= 0);
await sleep(2600);
const lit = []; for (const id of ['slash', 'block', 'kick', 'roll', 'slam', 'throw', 'rush']) if (await tap(`.tap[data-id=${id}]`)) lit.push(id);
console.log('buttons that answered a finger:', lit.join(' ')); await shot('phone-fight');
await tap('#pause'); await sleep(300); console.log('pause by finger:', await run(`document.querySelector('#menu').dataset.screen + ' ' + !document.querySelector('#menu').hidden`));
await send('Browser.close').catch(() => {}); await sleep(300); try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Still closing. */ }
process.exit(0);
