# Sword Fighter: game plan

Updated 28 December 2026. A 2.5D sword duel in the browser: side camera, one line of movement, everything in 3D.
Built from plain boxes first. Outfits, characters and scenery come only after the fight feels right.

## Controls
The left hand stays on WASD. The right hand stays on the mouse.

| Key | Move |
|---|---|
| A / D | Left / right |
| W / S | Jump / crouch |
| Left click | Slash. Three in rhythm make a combo |
| Hold left click | Heavy slash |
| Right click | Block. Tap just before a hit to parry |
| Space | Dodge roll. Roll through a hit, then click for a shadow strike |
| Q | Kick |
| E | Body slam. Also breaks you out of one |
| R | Throw the sword, press again to call it back |
| F | Ember rush, with a full gold meter |
| W then left click | Dive strike |
| W then S | Meteor slam |

Also: Esc pauses, M mutes, H shows hit boxes. Arrow keys, Shift (block) and J K L U I O work without a mouse.

## What beats what
- Block stops cuts. Body slam goes through a block. A slash or a jump beats a body slam.
- A parry stuns the attacker for 48 frames. A mistimed parry is only a block.
- Crouching goes under the first slash and a thrown sword. A heavy slash still hits.
- Without the sword you can only kick, slam, roll and block.
- Every attack costs stamina. Blocking with none left breaks the guard.

## Finishers
The last hit of the match picks one. A click skips the rest of it.
- **Sheathe**: after a slash or heavy. The enemy falls when the sword clicks home.
- **Delayed cut**: after an ember rush or shadow strike. The cut appears a moment later.
- **Turn away**: after anything else.

## Rules
100 health, 60 second rounds, first to two rounds wins.

## Code
- `src/sim`: the rules, 60 steps a second, no Three.js. Every move number is in `moves.ts`.
- `src/render`: box fighters, poses, camera, effects. A character model only replaces this part.
- `src/guide.ts`: move names, keys, demos and training lessons.

```
npm run dev     # play
npm test        # rules and enemy tests
npm run build   # final build in dist
```

## Next
1. Play it and adjust speed, distance and damage in `moves.ts`.
2. Characters and animation (`rig.ts`, `poses.ts`).
3. Scenery and light (`stage.ts`). Keep a 1080p frame under 16 ms on an Intel HD 520.
4. Recorded sounds (`audio.ts`).
