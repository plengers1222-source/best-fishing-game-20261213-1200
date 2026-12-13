# best-fishing-game-20261213-1200

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/plengers1222-source/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/plengers1222-source/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/reward?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

## Overview

**TIDELEDGER** is an atmospheric, polished canvas fishing game set against dynamic coastal vistas and shifting tides. Experience a full dawn-to-dusk fishing day featuring:

- **Casting & Depths**: Hold and release to set cast power and depth, targeting different species inhabiting surface waters or deep trenches.
- **Nibbles & Bites**: Wait for fish to nibble and strike; time your hook-set to reel them in.
- **Tension Reeling**: Manage line tension against fish surges and pulls by holding and releasing your reel button to avoid line snaps.
- **12 Unique Species**: Discover common, uncommon, rare, epic, and legendary fish (such as Emberfin Dace, Lantern Pike, Ghost Sturgeon, and the elusive Aurora Leviathan), each with distinct weights, values, and strength ratings.
- **Catch Log**: Keep track of every fish caught, total weight, coins earned, and personal records in your interactive ledger.
- **Upgrade Shop**: Spend hard-earned coins on 4 powerful upgrades (Rod for power/bending, Line for tension capacity, Lure for rare bite attraction, and Cooler/Boat for extra casts).
- **Day Clock & Summary**: Watch the sky transition from dawn, morning, afternoon, evening to dusk, concluding with a comprehensive end-of-day summary and score tally.
- **WebAudio Soundscape**: Enjoy immersive ambient wave sounds, reel clicks, splash effects, and UI feedback synthesized entirely via WebAudio API.
- **Controls**: Seamless support for both mouse (click/drag, hold) and keyboard (Arrow keys/WASD, Space, Number keys for shop).

## How to Play

1. Start the local development server:
   ```bash
   node serve.ts
   ```
2. Open your browser and navigate to:
   ```
   http://localhost:8080
   ```

### Controls

- **Mouse**: 
  - Click & drag in the water to cast line and set depth.
  - Hold click during reeling to pull; release to manage line tension.
  - Click buttons in shop / UI to navigate.
- **Keyboard**:
  - `Space` or `Enter`: Cast line / hook fish.
  - `Arrow Keys` or `WASD`: Adjust cast power / depth or navigate menus.
  - `1`, `2`, `3`, `4`: Purchase upgrades in the shop.
  - `L`: Toggle Catch Log.
  - `Esc`: Pause / Resume or close overlays.

## How It Is Built

- **Vanilla ES Modules**: Written cleanly in pure JavaScript modules under `game/src/` (`main.js`, `species.js`, `audio.js`) rendered onto a responsive HTML5 Canvas (`game/index.html`).
- **Zero External Dependencies**: Operates entirely client-side with zero external libraries or network requests.
- **Build & Dossier Generation**: The root `main.ts` script handles bundling/copying `game/` and `screenshots/` assets and compiling the game dossier using `vendor/makefun-game.ts`.

## Screenshots

- `screenshots/1-play.png`
- `screenshots/2-caught.png`
- `screenshots/3-shop.png`
- `screenshots/4-title.png`
