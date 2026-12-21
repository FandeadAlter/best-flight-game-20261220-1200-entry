# ROTORLINE: NIGHT SHIFT — 8 rooftop calls over Vesper: sling loads, hover checks, 4 helicopters, 12 refits, 12 achievements, shift log

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/FandeadAlter/best-flight-game-20261220-1200-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/FandeadAlter/best-flight-game-20261220-1200-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A rescue-helicopter flight game set over **Vesper**, a fictional river city at
golden hour. One evening shift, **8 rooftop calls**: land on the Old Quay pad,
hold a hover at the foundry crane, winch a medical crate off the ferry, drop
flares along the Elevated 8 expressway, lift a rigger off the stadium roof,
thread a radio up to the tallest roof in Crown Row, sling a transformer across
town, and bring two workers home on the last call.

Between calls you earn shift stars that unlock **4 helicopters** (V-8 Morrow,
V-8F Finch, V-12 Quarry, V-8R Nightjar) and **12 refits** across 4 slots
(engine, rotor, skids, avionics — 3 options each). **12 achievements** and a
**shift log** with best grade/score per call round out the campaign. Rotor RPM,
fuel, hull, wind and sling-load swing turn every sortie into decisions:
over-collective and the rotor droops, rush a landing and the hull pays.

Chase and cockpit cameras, lit round instruments (altitude, airspeed, heading,
rotor %, VSI), a compass strip, objective pad with approach chevrons, and
procedural Web Audio rotor/engine sound. Everything is original code and art —
canvas shapes only, no assets, no network.

## Controls

| Key | Action |
| --- | --- |
| W / S | cyclic forward / back |
| A / D | cyclic left / right |
| Q / E | yaw left / right |
| R / F | collective up / down |
| Shift | power boost (extra fuel) |
| Space | winch / release the sling load |
| C | chase / cockpit camera |
| Tab | briefing · Esc pause · M mute |
| Mouse | menus, hangar, shift log |

## Run it

Static files, no build step, plays offline:

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

or open `game/index.html` from any static server. Add `?shot=1` … `?shot=4`
for the four fixed screenshot scenes, or `?autopilot=1&call=3` to watch the
autopilot fly a call.

Headless proof that every call is completable through the real flight model:

```sh
node tests/autopilot-test.mjs
```

Hand-in program (Node 22, standard library only) — copies `game/` and
`screenshots/` to `/output` and writes the dossier:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell; `game/src/data.js` — Vesper, 8 calls,
  4 helicopters, 12 refits, 12 achievements
- `game/src/sim.js` — deterministic city, flight model, objectives, scoring,
  autopilot (no DOM, unit-testable)
- `game/src/render.js` — projected 3D city, helicopter, cockpit, HUD
- `game/src/main.js` — screens, input, save, audio, screenshot scenes
- `main.ts` + `vendor/makefun-game.ts` — make.fun hand-in and dossier
- `screenshots/` — 4 real renders of the game (`?shot=1..4`)

MIT licensed. Built for the make.fun
[best flight game bounty](https://make.fun/bounty/best-flight-game-20261220-1200).
