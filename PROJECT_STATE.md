# PROJECT_STATE: Avaruusseikkailu

Updated: 2026-12-30 · Rules: `AGENTS.md` · Original spec: `APP-SPEC.md`

## What it is

Teemu's space game for the phone browser. Goal (2026-12-15): an open space sim in the Elite Dangerous genre (trade, cargo, exploration, own ship). First pillar chosen 2026-12-16: "Rahti, kauppa ja vaarat" (cargo, trade, pirates).

## Current code

- `main` = alpha 0.1: HTML Canvas prototype (`index.html`, `app.mjs`, `game-core.mjs`, `sw.js`), tests `tests/core.test.mjs`, `npm test` (node --test + `scripts/check-static.mjs`).
- PR #24 (draft, `claude/rahtikierros-3d`, `needs-phone-test`) = the new direction, in its own folder `cargo3d/`:
  - `game.mjs`: pure rules: 5 goods, stations Kestrel Port + Cinder Outpost (Kestrel system) and Vela Junction (Vela), contract boards per station and day, +50 % time bonus, trade saturation, jump fuel 3, pirates take 1/3 of owned cargo (Vela riskier), upgrades hold/shield/drive, save key `avaruus-rahti-v1`.
  - `app.mjs`: three.js r128 (vendored) cockpit flight, cruise, jump, interdiction minigame, docking in an axial bay under 40 m/s, station UI tabs.
  - Tests `tests/cargo3d.test.mjs`. Single-file test page: `node scripts/bundle-cargo3d.mjs out.html` (swaps vendor for cdnjs). `window.__rahti` is a debug hook for Playwright (use `--use-gl=swiftshader`).
  - Codex clean and CI green on 61e4796 (2026-12-16).

- `v03/` (Claude PR, branch `claude/avaruus-v03`, 2026-12-22) = Avaruusseikkailu 0.3, Teemu's "laaja parannuskierros, pelillistä monimuotoisuutta" round, built on cargo3d but self-contained: 4 systems (Kestrel, Vela, Nyx, Aurora), 6 mission types, laser combat, mining, points of interest, cruise signals, customs scans and smuggling, 4 ships, ranks, daily news. Files `game.mjs` (rules, save key `avaruus-v03`), `world.mjs` (generated scenery), `app.mjs`; tests `tests/v03.test.mjs`; test page via `node scripts/bundle-v03.mjs`; debug hook `window.__space`. See `v03/README.md`. Codi reviews and merges/publishes; Claude does not.

- `v04/` = 0.4. PR #32 (`claude/avaruus-v04`) is the exploration base; the stacked PR (`claude/project-thread-4c0l7c` → `claude/avaruus-v04`, 2026-12-28) adds "Tukikohdat", the direction Teemu picked: scan, build bases, upgrade the ship, open a second planet (Louhi). It also adds the new ship, plants, animals, day and night, and simulated sound. Files and rules: `v04/README.md`. Phone FPS, sound by ear and the length of the progression are not checked by a person yet (the container has only a software GPU). After Teemu's first phone test (2026-12-28) flight is quaternion based (`flight.mjs`, loops), landing works anywhere, and the ship, rocket sound and draw distance were redone. 2026-12-29: `missions.mjs` adds short missions with stars, ranks, crew and paints, because Teemu found criss-cross flying boring; take-off now rises straight up and turns to a clear heading. Same day, after Teemu found the whale mission too long and without challenge: the whale now takes 3–4 transmitters flown onto its side, bolts after each one and sends shock waves to dodge. He also asked for much stronger graphics: `look.mjs` (detail texture, bloom, sun shafts, speed blur), leafy trees, layered rocks, tree and rock shadows. The cost of these on a real phone is not measured. 2026-12-31: story "Kuuran miehistön pelastus" (picked by Teemu) in `v04/story.mjs`, new ship Sampo built from parts, third planet Tuonela. Teemu wants next: things to do in space itself (flying, exploring, resources) and weapons fired by turrets, no long dogfights. Order: asteroid belt, turrets, space missions. Above the planets there is an asteroid belt (`belt.mjs`, `beltview.mjs`): turrets are a ship upgrade after the first mast and shoot by themselves; a lost raid costs only part of that trip's loot, never the ship.

- 2026-12-30 round in the same PR: bases, deposits and animals remodelled (`props.mjs`, `fauna.mjs`); missions drawn by lot from twelve kinds; after the first signal mast bases get levels 4–5 and a speciality, the ship three branches. New save fields `eco.perks`, `eco.master`, `sites[].focus`, `mis.last`; old saves load. Prices and difficulty of these are not checked by a person.

## Open work and decisions

- No merge of #24 before Teemu's phone test.
- Old PRs stay open on Teemu's word ("Ei suljeta vielä", 2026-12-15): #3–#19 (October Codex Godot/Blender chain), #22 (alpha 0.2 menu courier) and #23 (Codex SVG art on #22). Do not merge #22/#23.

- Teemu 2026-12-22 after 0.3: "Ei tehdä elite kopiota"; long pirate fights were frustrating, the style did not satisfy. 2026-12-28: wants adventure and showy places, not fights; graphics should approach GOPs Rally (which runs 90 fps on his phone); target 60 fps. Blender on his PC is available for asset work later.

## Failed approaches

- Alpha 0.2 menu-based courier (#22): Teemu called it "kamalaa kuraa"; flying felt pointless. Flight must matter.
- Slingshot flight loop: too hard to aim on a phone.
- The 3D cockpit demo artifact was "ihan kiva demo" and led to the cargo3d direction.

- 0.4 without bases: "elämätön planeetta", weak graphics, hard controls, engine glow when climbing. Sound must not be simple oscillator beeps ("Commodore-tason"). First Tukikohdat test: landing worked badly, sound lacked ripping rocket power, short draw distance, dull ship, no loops.
- Resizing the renderer after drawing clears the canvas and shows as a black frame: change the pixel ratio before `render()`.

## Next

Teemu's phone test of 0.4 Tukikohdat: frame rate, sound, controls, pace of building. Merge order: the stacked PR into `claude/avaruus-v04`, then #32 into `main` (merging publishes through Pages). No merge without his go.
