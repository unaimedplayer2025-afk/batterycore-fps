# BATTERYCORE FPS

A browser first-person shooter with a Quake 3 feel and a Sin City comic look. You are the Battery Knight. Wipe out the spider-bot swarm before it can form the dragon.

The run is a complete campaign: courtyard (3 waves) into a crystal cave (3 waves, including armored bots), then a "THE HARBOR" transition into a rainy dockyard (3 mixed waves) and the spider-dragon boss. Destroy its four glowing body cores, then the exposed head core, to reach the ending.

Falling off the map teleports you back to the nearest safe platform with a bit of damage (you cannot die from a fall). Dying in the harbor or during the boss restarts at that arena. Courtyard, cave, and harbor walls, floors, and skies use illustrations by sub7 (approved by John) plus simple wood on the docks; the title screen is a painting by John (centered, never cropped, with a blurred fill at the sides); the HUD frame appears on the pause, harbor transition, and victory screens. Background music (provided by John) loops quietly under the sound effects, starting on the first click. M mutes both. See CREDITS.md.

Debug flags: `?lvl=harbor` and `?lvl=boss` skip ahead after you click the title.

Pickups are parody crypto coins: **BORK** (health), **ETHE-REAL** (rockets), **SOUL** (lightning cells), **XRIP** (armor), and a rare gold **BUTCOIN** (full refill and a short overcharge). They are original riffs, not the real logos.

**Play:** [https://unaimedplayer2025-afk.github.io/batterycore-fps/](https://unaimedplayer2025-afk.github.io/batterycore-fps/)

## Controls

| Input | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look |
| Left mouse | Fire (tap the bat to swing, hold to charge a home-run) |
| Space | Jump |
| 1 | Rocket launcher (starting weapon) |
| 2 | Spiked baseball bat |
| 3 | Lightning gun (hold fire) |
| Jump + fire down | Rocket jump |
| Esc | Pause |
| M | Mute music and sound effects |
| Click | Start / resume / restart |

## Local

```bash
python3 -m http.server 8844 --bind 127.0.0.1
# open http://127.0.0.1:8844/
```

See `DESIGN.md` and `TODO.md` for the full plan and later phases.
