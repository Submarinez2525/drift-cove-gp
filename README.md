# Drift Cove GP — Kart Racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Submarinez2525/drift-cove-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Submarinez2525/drift-cove-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)


An original pseudo-3D kart racer in a single static HTML file
(`game/index.html`, no libraries, no network requests, works offline).
Eight racers, three laps, drift-boosts, slipstream bursts and item chaos
across three themed circuits.

## Play

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Or open `game/index.html` directly in a browser.

### Controls

| Input | Action |
|---|---|
| ↑ / W | Accelerate (tap just before GO for a launch boost) |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| SHIFT + steer | Drift — release for a mini-turbo (hold longer for SUPER) |
| SPACE | Use item |
| P / Esc | Pause |
| R | Restart race |
| M | Mute |
| Enter | Start / confirm |
| Touch buttons | Steer, gas, brake, drift, item (shown on touch / narrow screens) |

## What's in the race

- **3 karts** with real stat trade-offs — Falcon GT (balanced), Rhino X
  (top-speed brute), Sparrow (light and nimble) — shown with SPD/ACC/HND bars.
- **3 tracks** — Sunset Coast GP (palms, sea, lighthouse hairpin),
  Neon Harbor GP (midnight docks, neon signs), Volcano Jungle GP
  (ferns under a smoking cone). Each has its own palette, scenery set,
  curve/hill layout and minimap outline.
- **7 AI rivals** (VEX, MIRA, KODA, PIP, ZED, LUNA, BRUNO) with individual
  pace, lane wandering, banana dodging, item use and gentle rubber-banding.
  They bump, spin out, shield up and fire shells back at you.
- **Items** from `?` box rows, weighted by race position: Turbo Boost,
  Bubble Shield (blocks one hit), Banana Peel (dropped behind you) and a
  Homing Shell that locks onto the racer ahead.
- **Drift + mini-turbo tiers** with coloured sparks and a charge gauge,
  **slipstream** drafting bursts, **coins** (every 15 = turbo),
  off-road slowdown with dust and rumble shake, wrong-way warning.
- **Full race flow**: kart/track select over the live grid, start lights
  with perfect-start / wheelspin judgement, 3-lap counter, live position
  and standings tower with gaps, race clock + best lap, minimap with all
  eight racers, pause menu, and a podium + full results table at the flag.
- **Sound**: WebAudio effects only (engine note, countdown, pickup, boost,
  slip, bump, lap, finish) — no music track.
- **Responsive HUD** verified at 1280×720 desktop and 390×844 phone
  (portrait road widening, compact top bar, touch controls).

## Screenshots

Deterministic staging states (same seed → same scene):

- `?shot=start&seed=1` — menu, grid, kart/track select
- `?shot=play&seed=1` — lap 2 hairpin drift, rivals alongside, item row ahead
- `?shot=item&seed=1` — final lap at Neon Harbor: shield up, shell away
- `?shot=finish&seed=1` — victory podium and results

`screenshots/1-start.jpg` … `4-finish.jpg` are captured from those states
(see `shots.json`).

## QA

`tests/qa.mjs` drives headless Chrome over CDP (41 checks): menu/select,
real mouse click on START, countdown, a full autopilot playthrough
(start → 3 laps → finish, ~66 s, competitive P4 for the bot), pause/resume
freeze, restart reset, wrong-way reverse, drift charge/release, all four
items, off-road speed cap, 390×844 + 1280×720 resize/draw/screenshot,
all four shot states, zero console errors and zero external requests.

```sh
node serve.ts --port 8917 &
node tests/qa.mjs http://localhost:8917
```

## Hand-in

`main.ts` (Node, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the vendored
make.fun library in `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Honest limitations

- AI rivals follow lane targets rather than a true racing line, so they
  are beatable once you master drift boosts; rubber-banding keeps the
  pack close but a perfect run wins comfortably.
- Races are short arcade heats (~65 s) by design; there is no
  championship/cup mode, ghost, or online multiplayer.
- In portrait phones, a rival directly alongside can sit partly
  off-screen; landscape is the best way to play.
