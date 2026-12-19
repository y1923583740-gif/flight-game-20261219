[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/y1923583740-gif/flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/y1923583740-gif/flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# SKYLANE COURIER — island post by little yellow plane

Fly the Moth, a courier plane, around a green island of hills, harbours
and a lighthouse point. Three sorties on the courier board — the Milk Run
over the bay, Lighthouse Post to the north point, and Storm Mail low over
the towns in rising wind. Thread every gold sky-ring in order, watch fuel
and hull, then bring her home and land on the strip to get paid.

## How to fly

- **SHIFT / CTRL** throttle up / down · **S / ↓** climb · **W / ↑** dive
- **A D / ← →** bank and turn · **SPACE** boost (burns fuel fast)
- **C** camera · **M** sound · **P** pause · **1–3** pick a sortie
- Haul the nose up too slow and she stalls; landings are judged — gentle
  and wings-level on the strip pays in full, a rough field bends the hull,
  the bay is worse. Lit instruments show knots, attitude, altitude in
  feet, vertical speed, fuel, hull and a heading compass.

## Files

- `game/index.html` + `game/js/` — the whole game, no network requests:
  `terrain.js` (island heightfield, towns, runway), `aircraft.js` (flight
  model, stall, landing judgement), `missions.js` (sortie board and
  rings), `hud.js` (lit gauges, compass, banner), `audio.js` (synthesized
  engine/wind/chimes), `game.js` (perspective renderer and screens).
  `?shot=flight|rings|title|landed` stages deterministic scenes.
- `screenshots/` — real renders of the game in flight.
- `main.ts` — hand-in program (Node 22+): copies `game/` + `screenshots/`
  to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` via
  `vendor/makefun-game.ts`, the make.fun kit library, unchanged.
- `LICENSE` — MIT.
