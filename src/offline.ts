import type { Shell } from './shell';

type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let ask: Prompt | null = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as Prompt; if (!import.meta.env.DEV) button()?.removeAttribute('hidden'); });
const button = () => document.querySelector<HTMLButtonElement>('#install');
const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Keeps the whole game on the device, so it opens and plays without a connection. Starts only when the game is already running. */
export function offline(shell: Shell) {
  const b = button()!, state = document.querySelector<HTMLElement>('#offline')!, iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // The development version cannot be kept on the device, so it does not offer it.
  if (!import.meta.env.DEV && (ask || iPhone) && !installed()) b.hidden = false;
  addEventListener('appinstalled', () => { b.hidden = true; shell.say('Installed. Open it from your home screen or start menu.'); });
  b.onclick = async () => {
    if (ask) { await ask.prompt(); if ((await ask.userChoice).outcome === 'accepted') b.hidden = true; ask = null; } else if (iPhone) shell.say('Tap Share, then Add to Home Screen.', 9);
  };
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  const say = (text: string) => { state.textContent = text; };
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.saved) say(e.data.saved < e.data.of ? `Saving for offline play, ${Math.round((100 * e.data.saved) / e.data.of)}%.` : 'Ready to play offline.'); });
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => say('Ready to play offline.'), () => say(''));
}
