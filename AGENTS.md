# Agent Instructions

## Project Background

Starbound is a space-based game built with Three.js, React, TypeScript, and Vite. The end goal is to create a fully playable, open-source game that can be played in a browser. This game takes inspiration from Star Wars Galaxies and No Man's Sky.
The player will be able to fly around the galaxy, explore planets, collect resources, and complete quests. There will be a small narrative as well as a progression system that should feel rewarding.

## Architecture

Read [ARCHITECTURE.md](ARCHITECTURE.md) for module responsibilities, state ownership,
React integration, runtime lifecycle, and test organization before changing the project structure.

## Third-party assets

- Prefer CC0 assets when possible to keep the game easy to modify and redistribute.
- Record every third-party asset in [ASSET_CREDITS.md](ASSET_CREDITS.md), even when attribution is optional. Include models, animations, textures, fonts, music, and sound effects.
- When adding or replacing an asset, verify its license and document the creator, source link, license, where the game uses it, and any modifications. Include any notices the license requires.

## Verification

Run the following commands to verify your work:

- `npm run typecheck`
- `npm run lint`
- `npm run format:check`
- `npm run test`
- `npm run build`
