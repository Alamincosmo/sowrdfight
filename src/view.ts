/** The game always runs in a wide picture. On a phone held upright the style sheet turns the whole page on its side. */
export const app = document.querySelector('#app') as HTMLElement;
const upright = matchMedia('(orientation: portrait) and (pointer: coarse)');
export const isTurned = () => upright.matches;
export const viewSize = () => ({ w: app.clientWidth, h: app.clientHeight });

/** A movement or a place on the screen, seen from inside the turned page. */
export function inside(x: number, y: number) {
  return isTurned() ? { x: y, y: innerWidth - x } : { x, y };
}
/** Pixels a notch or a home bar covers at each edge of the wide picture. */
export function safeEdges() {
  const s = getComputedStyle(app), px = (n: string) => parseFloat(s.getPropertyValue(n)) || 0;
  return { left: px('padding-left'), right: px('padding-right'), top: px('padding-top'), bottom: px('padding-bottom') };
}

/** Fills the screen and keeps it wide, where the browser allows it. iPhones do not, and there the turned page does the job. */
export async function goWide() {
  if (!matchMedia('(pointer: coarse)').matches || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape');
  } catch { /* Not allowed here. */ }
}
