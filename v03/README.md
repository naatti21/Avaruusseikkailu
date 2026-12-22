# Avaruusseikkailu 0.3: Neljän tähden rajaseutu

Self-contained phone-browser space game in this folder. Built on the cargo3d prototype (PR #24) but independent of it: no files outside `v03/` are needed at runtime, and earlier versions (`index.html` alpha 0.1, `cargo3d/`) are unchanged.

Open `v03/index.html` through any static server (for example `python3 -m http.server` at the repo root, then `/v03/`). UI text is Finnish like cargo3d.

## What there is to do

- **4 systems** linked by jumps: Kestrel (home, strict law), Vela (industry, shipyard), Nyx (lawless free port in an asteroid belt around a ringed gas giant), Aurora (icy research system, shipyard, pays +50 % for data).
- **6 mission types** on daily boards (4 per station): cargo, express (40 % pay if late), rescue (fetch an escape pod from a beacon), scan (hold the reticle on a signal), bounty (destroy a wanted pirate), smuggling (Nyx only; customs patrols scan in lawful systems).
- **Laser combat** (LASER button / Space, heat limit): pirates attack after a lost interdiction or at ambush signals, rob a third of your cargo and leave if your hull drops below 35 %. Kills pay a bounty.
- **Mining**: shoot glowing veined asteroids (Nyx belt, Cinder, Aurora) and scoop the ore or crystals; crystals can only be mined.
- **Exploration**: one unknown point of interest per system (old probe, pulsar remnant, cruiser wreck, ice comet) and random unknown signals in cruise (salvage, pods, derelicts to scan, ambushes). Data sells at any station.
- **Progress**: XP and 5 ranks (higher rank = better rewards and new ships), 4 ships (Kiuru, Muuli hauler, Haukka fighter, Kotka explorer), 4 upgrades, daily news events that move prices and pirate danger.
- Outside camera (Kamera / V) shows your own ship model.

## Files

- `game.mjs`: pure rules (no DOM), tested in `tests/v03.test.mjs`. Save key `avaruus-v03`, schema 1; `restore()` validates every field.
- `world.mjs`: scenery generated in code (nebula skies, planets, 4 station styles, instanced asteroid belts, points of interest, ship models). No image assets.
- `app.mjs`: flight, combat, scanning, HUD, station screens, adaptive pixel ratio. Scratch vectors only in the game loop.
- `vendor/three.min.js`: three.js r128 (MIT), same file as cargo3d.

## Testing

- `npm test` runs the rule tests.
- `?fps` shows an FPS readout; `?q=low` lowers quality (pixel ratio ≤1, fewer rocks and stars, no antialias).
- `window.__space` is a debug hook used by browser QA (teleport, spawn enemies, set targets). Run Chromium with `--use-gl=swiftshader` in the container.
- Single-file test page: `node scripts/bundle-v03.mjs out.html` (swaps the vendored three.js for cdnjs r128).
