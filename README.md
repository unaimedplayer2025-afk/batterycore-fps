# BATTERYCORE FPS

A browser first-person shooter with a Quake 3 feel and a Sin City comic look. You are the Battery Knight. Wipe out the spider-bot swarm before it can form the dragon.

The courtyard has three waves, then a gate opens into a crystal cave (three more waves, including armored bots). After the cave, a "To be continued — The Harbor" panel; the harbor and dragon are still later.

Falling off the map in either arena teleports you back to the nearest safe platform with a bit of damage (you cannot die from a fall). Courtyard and cave walls, floors, and skies use illustrations by sub7 (approved by John); the title screen is a painting by John (centered, never cropped, with a blurred fill at the sides); the HUD frame appears on the pause and 'TO BE CONTINUED' screens only. Background music (provided by John) loops quietly under the sound effects, starting on the first click. M mutes both. See CREDITS.md.

Pickups are parody crypto coins: **BORK** (health), **ETHE-REAL** (rockets), **SOUL** (lightning cells), **XRIP** (armor), and a rare gold **BUTCOIN** (full refill and a short overcharge). They are original riffs, not the real logos.

**Play:** [https://unaimedplayer2025-afk.github.io/batterycore-fps/](https://unaimedplayer2025-afk.github.io/batterycore-fps/)

## Controls

| Input | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look |
| Left mouse | Fire (tap the sword to slash, hold to charge a lunge) |
| Space | Jump |
| 1 | Rocket launcher (starting weapon) |
| 2 | Lightning sword |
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
