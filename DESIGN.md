# BATTERYCORE FPS — Design

A browser first-person shooter with a Quake 3 feel and a Sin City comic-book look.
You are the lead Battery Knight. SpaceNet's spider bots are swarming to merge into the dragon. Stop them before they do.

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
2. Spiked baseball bat (key 2) — fast melee swing (~0.35s) with a short-range cone hit, knockback, hit-stop, and a white ink flash; hold fire for a charged home-run that launches bots.
3. Lightning gun (key 3) — Quake 3-style hold-to-fire hitscan beam (~19 m), jagged electric blue-white bolt, impact sparks, drains SOUL cells.

## Enemies

Low-poly spider bots: low-slung metal bodies, red glowing eyes, and 8 jointed legs with a procedural alternating-tetrapod gait. Armored bots move heavier and slower. On death they burst into black ink and a few red sparks.

After the harbor's third wave, remaining bots stream to the quay and merge into the spider-dragon (black segmented body, glowing blue cores, red eyes, spider legs, serpent neck). Four body cores must be destroyed, then the head core is exposed for the kill. The dragon telegraphs a fire sweep (jump or take cover), a leg slam with a shockwave (jump it), and summons small spiders. Health coins drop when a core breaks.

## Arenas

Compact Quake-style loops, not big realistic spaces.

1. **Rainy gothic courtyard.** Ramps, a raised walkway, two jump pads, pillars, hanging cross banners, parody-coin pickups. Three waves, then a gate into the cave.
2. **Crystal cave.** Bridges, platforms, armored bots. Three waves, then a transition panel into the harbor.
3. **Stormy harbor.** Wooden piers over black water, a cobble quay, crates, cranes, lanterns, moored ships, and a storm sky. Three mixed waves, then the dragon.

Falling below the lowest walkable surface, or out of bounds, respawns the player on the nearest safe platform with 20 damage (HP floored at 1). Bots that fall die and count toward the wave. Dying in the harbor or during the boss restarts at that arena, not the courtyard.

Debug: `?lvl=harbor` and `?lvl=boss` jump to those encounters after the title click.

## Audio

Background music is a single track provided by John, looped quietly under the SFX (about a quarter of the SFX level). Punchy synthesized weapon and impact sounds sit on top. M mutes music and SFX. The pause menu ducks the music but leaves it playing. Never the Wadget soundtrack, and never the old battle tracks.

## What this will not be

- It will not look like John's paintings. It will look like a 3D game wearing a Sin City filter.
- Bots and the dragon will not be as ornate as the painted references.
- Synthesized sound effects are simple.
