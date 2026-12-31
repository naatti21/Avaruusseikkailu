# Avaruusseikkailu 0.4 · Tukikohdat

Explore and build, no combat. You start in orbit around planet Ilmatar, fly down through the clouds to
the surface without a loading screen, scan for deposits and grow them into bases. The lost Kuura
expedition's landmarks hold the plans of the signal mast, which opens the next planet, Louhi.

Story: Kuura's six crew members are alive. They are searched for one planet at a time (Ilmatar, Louhi, Tuonela) through short
chains of missions. Each brings blueprints for Sampo, a new ship built from five parts at a hangar. Its jump drive reaches Tuonela.
The chapter and the next step are always on screen. Every successful mission also gives ship parts (osat).

Loop: SKANNAA reveals deposits (metal, water, crystal, energy) → Laskeudu (autopilot) → build a mine → fly low over
it to pick up the cargo → radar, laboratory (ship upgrades), cargo field (drones fetch from mines within 22 km) →
find the tower → signal mast + heat shield → Louhi. Production goes on for up to 4 h while the game is closed.
Digging by hand while landed on an unbuilt deposit means the player can never run out of options. Meteors give a short-lived bonus.

- `terrain.mjs`: height function written twice, in JS (collision, placing objects) and in GLSL (drawing). Keep the two in step. `PLANETS` holds each planet's biome centres and noise offset; `setPlanet()` switches both twins (GLSL via the `UNI` uniforms).
- `bases.mjs`: pure rules: deposits, prices, production, drones, upgrades, objectives, packing the save. Building levels open by `stage()` (first mast, a mine on Louhi, a mine on Tuonela). After the first mast: one speciality per base (`FOCUS`) and three ship branches with one active mastery (`PERKS`). All balance numbers are here.
- `story.mjs`: pure rules of the story: `CREW` (six members and their flights), `PARTS` of Sampo and their prices, `CHAPTERS`, `goal()` (what the screen shows next).
- `game.mjs`: pure rules: landmarks, scanning, feats, speed limits, save (`avaruus-v04`, old saves load with default bases).
- `sky.mjs`: shared shader code (sky, haze, light, tone mapping) and the colours of each planet (`LOOK`).
- `life.mjs`: trees, crystals, stones, grass, drifting bells and glider flocks, instanced on wrapped grids around the camera.
- `belt.mjs`: pure rules of the asteroid belt 100 km above every planet: rocks, ore, two wrecks, turrets that aim and fire by themselves, raids of about 15 seconds and four space missions. Fixed pools, `step()` allocates nothing.
- `beltview.mjs`: draws the belt (instanced rocks, guards, shots, loot, freighter, measuring points).
- `models.mjs`: the two ships (`ship`, `sampo(env, U, have)` as far as it is built), sky whale and mission objects.
- `missions.mjs`: twelve kinds of short missions, drawn by lot with a course shape, places, goals and an extra condition (`MODS`). A kind does not return before four others. Stars, ranks, crew and paints. Pure rules; the view is in `app.mjs`.
- `props.mjs`: bases and deposits. A modelling kit (bevelled boxes, lattices, tanks, houses, cut rocks, crystals), one shader for all materials, baked contact shading, shadows pressed onto the ground with the stencil, and a cache of finished models. `stats()` lists the triangle counts.
- `fauna.mjs`: animals. Bells and birds move in the shader; the grazing herd and the sky rays are steered in `update()`. All of them notice the ship (`uShip`).
- `look.mjs`: the detail texture painted by code (grass, rock, gravel, clouds) and the passes after drawing: bloom, sun shafts, colour grade, speed blur. `?fx=0` turns the passes off, and `adapt()` drops them when the phone is slow.
- `flight.mjs`: attitude (quaternion, no pitch limit, so loops work), automatic landing and closed-throttle descent. Pure maths, tested without a browser.
- `audio.mjs`: every sound is rendered from small physical models into buffers at load (no samples, no bare oscillators), then mixed by throttle, air density, speed and height.
- `app.mjs`: three.js r128 (vendored), clipmap of 12 grid levels bent onto the sphere, flight, autopilot, UI.
- Tests: `tests/v04.test.mjs` (`npm test`). Test page: `node scripts/bundle-v04.mjs out.html`.
- GPU and CPU terrain agree: `node scripts/check-v04-gpu.cjs` (4096 points, worst 3.6 cm on SwiftShader).
- Debug hook `window.__v04` (`scan()`, `autoland()`, `travel(1)`, `start()`, `setPos(x,y,z,yaw,pitch)`, `fly(dt)`, `S`, `state`). `?fps` shows the frame rate, `?quality=low|high` forces the level.

Controls: left thumb steers, right slider is the throttle, TEHO boosts. SKANNAA scans, the button in the middle lands, builds or takes off. Throttle to zero near the ground also lands. Pitch is inverted by default (switch in Kartta).
Desktop: arrows/WASD, R/F throttle, space boost, Q scan, E land/build, L map, M sound.
