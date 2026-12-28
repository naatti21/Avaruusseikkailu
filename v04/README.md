# Avaruusseikkailu 0.4 · Löytöretki

An exploration game with no combat. You start in orbit around planet Ilmatar, fly down through the
clouds and atmosphere to the surface without a loading screen, and look for eight landmarks left by
the lost Kuura expedition. Each find opens a log entry, and the last one closes the story.

- `terrain.mjs`: the planet's height function written twice, in JS (collision, placing objects) and in GLSL (drawing). Keep the two in step.
- `game.mjs`: pure rules: landmarks, scanning, feats, speed limits, save (`avaruus-v04`).
- `app.mjs`: three.js r128 (vendored). A camera-centred clipmap of 12 grid levels is bent onto the sphere in the vertex shader. Sky, atmosphere haze, cloud layers, sun, gas giant and stars are shaders. Landmarks, ship and rocks are meshes.
- Tests: `tests/v04.test.mjs` (`npm test`). Test page: `node scripts/bundle-v04.mjs out.html`.
- GPU and CPU terrain agree: `node scripts/check-v04-gpu.cjs` (4096 points, worst 3.6 cm on SwiftShader).
- Debug hook `window.__v04` (`start()`, `setPos(x,y,z,yaw,pitch)`, `fly(dt)`, `S`, `state`). `?fps` shows the frame rate, `?quality=low|high` forces the level.

Controls: left thumb steers, right slider is the throttle, TEHO boosts. Throttle to zero near the ground lands.
Desktop: arrows/WASD, R/F throttle, space boost, L log, M sound.
