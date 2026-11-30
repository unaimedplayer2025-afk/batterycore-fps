# Credits

**BATTERYCORE FPS**

- Original concept and mood art — John Scotto
- Title screen illustration — John Scotto (`assets/art/title.webp`, with a JPEG fallback)
- Environment illustrations and concept art — sub7 (with John Scotto)
- Game implementation — built in the browser with the tools below

## Libraries

- [Three.js](https://threejs.org/) r170 — MIT License, Copyright © 2010–2024 three.js authors
  Vendored under `vendor/three/`.

## Assets

The title screen painting is by John Scotto (`assets/art/title.webp`, JPEG fallback).

Environment art (castle stone, wet cobblestone, crystal cave walls, storm and cave-ceiling panoramas, HUD menu frame, spider-bot concept sheet, and the harbor spider-dragon reference) — illustrations by sub7, approved by John Scotto. Compressed copies live in `assets/art/` (runtime) and `assets/ref/` (reference only). The in-game dragon is an original low-poly toon mesh based on that sheet, not a copy of the painting.

Banners, ink blot decals, paper grain, the spiked baseball bat, lightning gun, rockets, parody coins, and the in-game spider-bot meshes are generated at runtime. The bot meshes follow sub7's concept sheet (gunmetal body, two red eyes, blue core, segmented legs).

Viewmodels:
- Rocket launcher — [Rocket Launcher](https://poly.pizza/m/GCqUvqleqN) by [Quaternius](https://quaternius.com/), CC0 1.0, restyled with BatteryCore toon materials and a blue cell.
The lightning gun viewmodel is original (prongs, glowing coil, cyan cell).


Background music is a track provided by John Scotto (`audio/bg.ogg`, with an `audio/bg.mp3` fallback). It is the only music in this build. Sound effects are synthesized in the browser (Web Audio API). This game does not use the Wadget soundtrack or the old battle tracks. M mutes music and sound effects.

## Style reference

The look is inspired by Frank Miller's *Sin City* (high-contrast ink, selective color) and by John's own knight / spider-bot / courtyard artwork. Those paintings and the film are not redistributed in this repository.
