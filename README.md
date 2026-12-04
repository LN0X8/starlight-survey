[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/LN0X8/starlight-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/LN0X8/starlight-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# Starlight Salvage

An original space exploration and salvage game built for the make.fun bounty. Pilot the salvage ship SSV Firefly across the procedurally generated Veil Expanse star system, recover 5 lost Starlight Cores from planetary orbits, and return safely to the Home Beacon.

## Story
The Veil Expanse has destabilized following a stellar anomaly. Five vital Starlight Cores have scattered across the system's planetary bodies. As captain of the SSV Firefly, you must navigate asteroid fields, scan planetary anomalies, salvage rare data shards and fuel caches, and collect all 5 Cores before your hull shatters or your fuel reserves run completely dry.

## Features
- Procedurally generated star system using seeded PRNG (`?seed=N`).
- Rich Canvas star map featuring parallax starfield layers, vibrant nebula clouds, ~12 unique planets with distinct sizes, colors, and rings, refuel stations, and hazard asteroids.
- Interactive ship movement with Newtonian inertia and thrust damping.
- Scan pulse and planet salvage system with real-time on-screen ship logging.
- Fully offline gameplay from static files (no external CDN, fonts, or images).
- Built-in WebAudio procedural bleeps with mute toggle (`M`).
- Comprehensive demo modes (`?demo=start`, `?demo=play`, `?demo=win`) for instant inspection and screenshot generation.

## Controls
- **Thrust**: `W` or `Up Arrow`
- **Rotate**: `A` / `D` or `Left` / `Right Arrow`
- **Scan Pulse**: Mouse Click or `Space`
- **Interact / Salvage / Land**: `E` (when close to a planet or station)
- **Pause**: `P` or `Esc`
- **Mute Sound**: `M`
- **Restart**: `R`

## Project Structure
```
game/
├── index.html    # Main entry point
├── style.css     # UI styling and HUD layout
└── game.js       # Game engine, physics, rendering, and logic
screenshots/      # Demo screenshot renders
```
