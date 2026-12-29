import './style.css';
import { Shell } from './shell';
import { offline } from './offline';

const shell = new Shell();
/** The title is on the screen before any of the 3D code is asked for. */
const begin = () => import('./main').then((m) => m.start(shell)).then(() => offline(shell), () => shell.fail());
const poster = document.querySelector<HTMLImageElement>('#poster img')!;
if (poster.complete) requestAnimationFrame(() => setTimeout(begin)); else { poster.addEventListener('load', begin, { once: true }); poster.addEventListener('error', begin, { once: true }); }
