# PROJECT_STATE: Avaruusseikkailu

Updated: 2026-12-17 · Rules: `AGENTS.md` · Original spec: `APP-SPEC.md`

## What it is

Teemu's space game for the phone browser. Goal (2026-12-15): an open space sim in the Elite Dangerous genre (trade, cargo, exploration, own ship). First pillar chosen 2026-12-16: "Rahti, kauppa ja vaarat" (cargo, trade, pirates).

## Current code

- `main` = alpha 0.1: HTML Canvas prototype (`index.html`, `app.mjs`, `game-core.mjs`, `sw.js`), tests `tests/core.test.mjs`, `npm test` (node --test + `scripts/check-static.mjs`).
- PR #24 (draft, `claude/rahtikierros-3d`, `needs-phone-test`) = the new direction, in its own folder `cargo3d/`:
  - `game.mjs`: pure rules: 5 goods, stations Kestrel Port + Cinder Outpost (Kestrel system) and Vela Junction (Vela), contract boards per station and day, +50 % time bonus, trade saturation, jump fuel 3, pirates take 1/3 of owned cargo (Vela riskier), upgrades hold/shield/drive, save key `avaruus-rahti-v1`.
  - `app.mjs`: three.js r128 (vendored) cockpit flight, cruise, jump, interdiction minigame, docking in an axial bay under 40 m/s, station UI tabs.
  - Tests `tests/cargo3d.test.mjs`. Single-file test page: `node scripts/bundle-cargo3d.mjs out.html` (swaps vendor for cdnjs). `window.__rahti` is a debug hook for Playwright (use `--use-gl=swiftshader`).
  - Codex clean and CI green on 61e4796 (2026-12-16).

## Open work and decisions

- No merge of #24 before Teemu's phone test.
- Old PRs stay open on Teemu's word ("Ei suljeta vielä", 2026-12-15): #3–#19 (October Codex Godot/Blender chain), #22 (alpha 0.2 menu courier) and #23 (Codex SVG art on #22). Do not merge #22/#23.

## Failed approaches

- Alpha 0.2 menu-based courier (#22): Teemu called it "kamalaa kuraa"; flying felt pointless. Flight must matter.
- Slingshot flight loop: too hard to aim on a phone.
- The 3D cockpit demo artifact was "ihan kiva demo" and led to the cargo3d direction.

## Next

Teemu's phone test of the Rahtikierros prototype, then decide merge and the next pillar (exploration, ship ownership).
