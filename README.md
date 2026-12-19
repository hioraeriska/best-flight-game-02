# Azura Skies — a complete flight game

[![Make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/hioraeriska/best-flight-game-02/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/hioraeriska/best-flight-game-02/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Pilot the Azura dart over Azura Atoll: a complete original flight game that
runs offline in a desktop browser from static files. Thread gold rings over
the harbour city and the snow ridge, tour the lighthouse and summit, then
bring her home gear-down onto runway 36 — watching fuel, damage and stall
the whole way.

## Play

Serve the game locally:

```sh
node serve.ts
# open http://localhost:8080
```

Pick a mission with `1`, `2`, `3` or a click:

1. **Gold Ring Run** — 8 rings over harbour, city and ridge.
2. **Azura Island Tour** — 10 sky gates: city, lighthouse, summit, coast.
3. **Runway 36 Landing** — 3 approach rings, then a full-stop landing.

## Controls

| Input | Action |
|---|---|
| `W` / `S` or ↑ / ↓ | Pitch up / down |
| `A` / `D` or ← / → | Bank and turn |
| `SHIFT` / `CTRL` (or `R` / `F`) | Throttle up / down |
| Mouse drag | Steer like a stick |
| Mouse wheel | Throttle |
| `SPACE` | Air brake |
| `C` | Chase / cockpit camera |
| `G` | Landing gear |
| `P` / `ESC` | Pause |
| `M` | Mute |

## The flight model

Throttle, drag, gravity along the flight path, bank-to-turn coupling, stall
below 46 m/s, fuel burn tied to throttle, terrain and runway contact with
damage, PAPI lights, gear discipline and a glass-cockpit HUD: speed and
altitude tapes, compass with a gold next-ring bug, attitude ball, minimap
with the route line, throttle/fuel/damage bars and warning lamps. Engine,
wind, ring chimes and warnings are synthesised with WebAudio — no assets,
no network, no library: the 3D island is projected polygon by polygon in
`game/src/render.js`.

## Layout

- `game/` — the playable static game (`index.html` + ES modules in `src/`)
- `screenshots/` — four real renders of the game's own code
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes the dossier
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
