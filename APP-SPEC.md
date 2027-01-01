# Avaruusseikkailu – APP-SPEC

Version: 0.1, 2026-10-24. Common app playbook: v1.9.2.

## Game promise
A mobile-first space career adventure inspired by trading/exploration, not by MMO complexity:
missions, legal and illicit cargo later, exploration, discoveries, and ship development.
Combat is optional and not the primary loop.

## Design decisions
- Short local free flight while exploring or approaching a station; automatic longer hops.
- Three main sections: cockpit/station, star map, log. Avoid menu nesting.
- Credible discoveries plus infrequent authored mysteries (future).
- Deterministically generated default planet name. Offline discoverer may submit one custom name in local save.
- Shared naming priority, factions, markets and governance are future online/server features.
- The first global claim cannot be guaranteed by localStorage. Server will own global first-discovery timestamps and moderation.
- Offline, mobile-first, no account, no third-party runtime dependencies.

## Prototype v0.1 (not the final architecture)
- One predefined four-system hyperlane network, two stations, two research bodies.
- Single delivery mission: Kestrel Port -> Vela Junction, +240 credits only once.
- Drag-to-look free flight, press-and-hold approach, assisted docking, instant map jumps.
- Scan when aligned and near, +70 credits once per planet; rename once per local save.
- 1 scanner upgrade, refuel, flight log. Deterministic names and local storage.
- Rendered 2D canvas with perspective effects: flight-feel validation, NOT a 3D physics engine.
- No multiplayer, NPC combat, smuggling, politics, procedural billions of systems or backend yet.

## Alpha 0.2: courier career loop (2026-12-15)
- Fifth system Cinder Outpost (third station), linked to Kestrel Port and Orion Reach.
- After the tutorial delivery each station has a deterministic board of 3 courier contracts. The board depends only on the station and the number of completed contracts, so reloading cannot reroll it. One contract in the hold at a time; pay on docking at the destination; abandoning is free and pays nothing.
- Reward = 40 + 50/hop + cargo bonus + small variation + 10 per rank level; always well above the fuel cost (12 cr/hop).
- Rank by deliveries: Harjoittelija 0, Kuriiri 2, Luotettu kuriiri 5, Tähtikuriiri 9.
- Big fuel tank (9 units, 180 cr) and "refuel to full".
- Save schema 2 in the same localStorage key; schema 1 saves migrate (contract null, 0 contracts, small tank). Tampered contracts are dropped on load.

## Acceptance
1. Mobile viewport (~360–430 px) is navigable without hidden menus.
2. Courier delivers and pays exactly once, reload does not duplicate reward.
3. Fuel is deducted for legal hyperspace hops; a zero-credit stranded player can recover at a station.
4. A researched planet gets one local custom name; default identity remains deterministic.
5. Depleted fuel in flight allows a paid/discounted emergency tow back to Kestrel Port.
6. Project test command: npm test; PR runs quality workflow.
7. Independent mobile playtest and browser/offline QA remain pending; no release/merge without explicit user GO.

## Local data
Browser localStorage key avaruusseikkailu-save-v1; schema=1. Do not use this store for online identity or claim adjudication. Unknown or invalid saves reset in memory to a fresh start; there is no backup/import in v0.1. Avoid using real personal data for planet names during testing.

## Release
Keep main untouched until the developer's PR is reviewed and user explicitly approves. Configure GitHub Pages only when ready to release; a public repo is not by itself a live game.