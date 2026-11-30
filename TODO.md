# BATTERYCORE FPS — TODO

## Phase 1 — Courtyard vertical slice

- [x] Design doc and this phase list
- [x] Sin City look: toon shading, ink outlines (depth + normals Sobel), color isolation, rain, lightning silhouettes, paper grain
- [x] Courtyard arena: walls, pillars, ramps, raised walkway, 2 jump pads, cross banners, parody-coin pickups (BORK, ETHE-REAL, SOUL, XRIP, rare BUTCOIN)
- [x] Fall / void respawn in both arenas (20 dmg, HP floored at 1); bots that fall count as kills
- [x] Quake-style movement: pointer lock, mouse look, WASD, jump, air control, strafe-jump, weapon bob, landing dip
- [x] Spiked baseball bat (quick swing + charged home-run) and lightning gun (hold-fire beam, ink impacts)
- [x] Spider bot waves with procedural legs, ink-death bursts, SWARM meter and warning (no dragon)
- [x] Comic HUD, title / pause / death / restart
- [x] Synthesized SFX plus John's looping background track (low volume). M mutes both. No Wadget, no old battle tracks.
- [x] Auto quality scaling, ~60fps target
- [x] Playwright pass on the live URL, screenshots in shots/
- [x] Publish to GitHub Pages at /batterycore-fps/

## Phase 2 — Cave arena and more combat

- [x] Crystal cave arena with bridges and vertical routes
- [x] Courtyard 3-wave clear, exit gate, and progression HUD
- [x] Arc rocket / Q3 rocket launcher (splash + rocket jump) — moved into Phase 1
- [ ] Overcharge blast
- [x] Armored / larger bots
- [ ] Ammo and armor route polish

## Phase 3 — Harbor

- [x] Stormy harbor arena with docks and ships
- [ ] Raiders with shields
- [x] Difficulty curve across the three arenas

## Phase 4 — Dragon

- [x] Swarm-merge transition after harbor wave 3 (bots stream in and form the dragon)
- [x] Dragon boss: fire sweeps, leg slam, summons, weak points
- [x] Victory panel (THE SWARM IS BROKEN), credits, play again

## Done — Harbor, dragon, ending

- [x] Harbor arena, 3 waves, coins, fall respawn
- [x] Dragon boss with telegraphed attacks and core weak points
- [x] Checkpoints for harbor and boss; `?lvl=harbor` / `?lvl=boss`
- [x] Courtyard cobblestone tile scale reduced
