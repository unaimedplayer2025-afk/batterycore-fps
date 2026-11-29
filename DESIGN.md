# BATTERYCORE FPS — Design

A browser first-person shooter with a Quake 3 feel and a Sin City comic-book look.
You are the lead Battery Knight. SpaceNet's spider bots are swarming to merge into the dragon. Stop them before they do.

This document is the approved plan, scoped by phase. Phase 1 is the only built slice right now: one playable courtyard so the look and feel can be judged before more arenas, weapons, or the boss are added.

## Look

A graphic-novel style throughout, not painted realism and not smooth PBR.

- Thick black ink outlines on everything (post-process Sobel on depth and normals, plus inverted-hull outlines on bots, pickups, and viewmodels).
- Flat 2–3 band toon shading. Deep blacks, bright whites, almost no mid-grey gradients.
- Only three accent colors: **red** (bot eyes, fire, damage), **blue** (battery glow, bolts, lightning, HUD), **white** (ink-splat hits). Everything else is black and white.
- Slanted rain, lightning flashes that briefly turn the scene into white silhouettes with black outlines, and a light paper grain.
- John's art and video are the mood reference, not in-game textures. Real-time 3D will not match the paintings' detail.

## Feel

Quake 3 speed. Fast running and strafing, jump pads, air control, and bunny-hop / strafe-jump acceleration. Weapon bob and a landing camera dip. No slow cover shooting. The rocket launcher supports splash knockback and rocket jumps.

## Weapons

1. Rocket launcher (key 1, starting weapon) — slow visible rockets, splash damage, knockback, and rocket jumps.
2. Lightning sword (key 2) — fast melee slash with a white ink arc; hold fire for a charged lunge.
3. Lightning gun (key 3) — Quake 3-style hold-to-fire hitscan beam (~19 m), jagged electric blue-white bolt, impact sparks, drains SOUL cells.
4. Overcharge (later) — meter blast that fries nearby bots.

Phase 1 ships the launcher, the sword, and the lightning gun. The launcher viewmodel is a restyled CC0 mesh; the sword and lightning gun are original.


## Enemies

Low-poly spider bots: low-slung metal bodies, red glowing eyes, and 8 jointed legs (2 segments each) with a procedural alternating-tetrapod gait. They skitter in quick bursts, freeze, strafe, turn in place, then crouch and pounce. Armored bots move heavier and slower. On death they burst into black ink and a few red sparks.

**SWARM meter:** bots that stay alive too long slowly fill it; kills drain it. When it runs high, a warning reads THE SWARM GROWS. The dragon transformation is not in Phase 1.

## Arenas

Compact Quake-style loops, not big realistic spaces.

1. **Phase 1 — Rainy gothic courtyard.** Ramps, a raised walkway, two jump pads, pillars, hanging cross banners, spinning parody-coin pickups on bobbing pads: BORK (health), ETHE-REAL (rockets), SOUL (cells), XRIP (armor), and a rare gold BUTCOIN (full refill and a short overcharge). Designs riff on DOGE, ETH, SOL, XRP, and BTC without using the real logos.
2. Later — crystal cave with bridges.
3. Later — stormy harbor with docks and ships.

## Dragon boss (later)

After the harbor, the swarm merges in a comic-style transition. Fire sweeps to rocket-jump over, glowing weak points, and bot waves. This is expected to be the roughest part.

## Audio

Background music is a single track provided by John, looped quietly under the SFX (about a quarter of the SFX level). Punchy synthesized weapon and impact sounds sit on top. M mutes music and SFX. The pause menu ducks the music but leaves it playing. Never the Wadget soundtrack, and never the old battle tracks.

## What this will not be

- It will not look like John's paintings. It will look like a 3D game wearing a Sin City filter.
- Bots will not be as ornate as the painted orbs.
- There is no story mode and, in Phase 1, no dragon.
- Synthesized sound effects are simple.

## Build order

1. Playable courtyard (3 waves) that opens a gate into the crystal cave (3 waves, then a "To be continued — The Harbor" panel). **You are here.**
2. Harbor arena (and remaining weapons).
3. Dragon boss and the swarm-to-dragon transition.


Falling below the lowest walkable surface, or out of bounds, respawns the player on the nearest safe platform with 20 damage (HP floored at 1). Bots that fall die and count toward the wave.
