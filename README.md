# Turbo Tide Kart — Harbor Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/hikambanjir-netizen/turbo-tide-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/hikambanjir-netizen/turbo-tide-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A complete kart racer in the browser: eight harbour racers, three laps around a
sunset port circuit of cranes, container yards, warehouses and a lighthouse
hairpin — with a sneaky pier shortcut for anyone brave enough to try it.
Pure canvas 2D pseudo-3D, procedural WebAudio music and effects, zero
dependencies, zero network requests. Everything — names, art, items, music —
is original to this game.

![Turbo Tide Kart cover](screenshots/1-cover.jpg)

## How to play

Pick your racer on the title screen, hit **START RACE**, and fight from last
on the grid to first over 3 laps against 7 AI rivals who take the racing
line, grab items and use them back.

- **W / ↑** — drive &nbsp;·&nbsp; **S / ↓** — brake
- **A D / ← →** — steer
- **Shift + steer** — drift; hold for blue then orange sparks, release for a mini-turbo
- **Space / click** — use the held item
- **P / Esc** — pause &nbsp;·&nbsp; **R** — restart &nbsp;·&nbsp; **M** — mute

Item boxes line the track. What you draw depends on your position — leaders
get gentle tools, the back of the pack gets comeback gear:

| Item | Effect |
| --- | --- |
| Turbo Berry | Instant boost |
| Bubble Shield | Blocks one hit |
| Gull Feather | Light hop plus speed |
| Harbor Horn | Shockwave that spins rivals ahead |
| Magnet Anchor | Comeback pull, stronger the further back you are |
| Oil Slick | Dropped behind you for whoever follows |

Off the asphalt you slow down and the harbour wall bounces you back — except
on the plank pier inside the lighthouse hairpin, where the shortcut is fast,
narrow and very easy to get wrong.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve the `game/` folder with any static file server and open
`game/index.html`. It plays fully offline.

## Layout

- `game/` — the static game (`index.html` + ES modules in `game/src/`, one job per file: track, physics, AI, items, rendering, HUD, audio, input)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output and writes `dossier.json`
- `vendor/makefun-game.ts` — the vendored make.fun dossier library
- `screenshots/` — real renders of the game (deterministic via `?shot=cover|grid|drift|finish&seed=7`, see `shots.json`)

<sub>Entered on [make.fun](https://make.fun/?ref=dfkzjsa3&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
