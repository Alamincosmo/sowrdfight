import type { Build } from './sim/types';

/** The journey to the mountain: who waits where, and what the player should know about him. */
export interface Stop { foe: Build; place: string; name: string; hint: string }
export const JOURNEY: Stop[] = [
  { foe: 'human', place: 'court', name: 'Rival', hint: 'Fights the way you do. Watch his sword and answer it.' },
  { foe: 'wrestler', place: 'bridge', name: 'Wrestler', hint: 'He grabs and throws. Never try to lift him. A kick at his legs trips him.' },
  { foe: 'traveller', place: 'snow', name: 'Traveller', hint: 'He rolls through you and cuts from behind. Block when he vanishes, then strike.' },
  { foe: 'beast', place: 'mine', name: 'Iron eater', hint: 'His front is iron and he catches thrown swords. Roll past him and cut his back.' },
  { foe: 'redgiant', place: 'peak', name: 'Red giant', hint: 'He leaps at you. Roll away and strike while his club is stuck. Hurt, he gets faster.' },
  { foe: 'giant', place: 'peak', name: 'Warlord', hint: 'Small cuts do not stop him. Parry him, or hit hard until he staggers.' },
];
export const stopOf = (foe: Build) => JOURNEY.find((s) => s.foe === foe)!;
