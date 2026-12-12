# Third-party asset credits

## Wayfarer crew

[crew.glb](src/character/crew.glb) ships with the game. The source assets are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

- [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) supplies the rig, base suit mesh, idle, walk, and sprint. The build uses the [optimized in-place GLB](https://raw.githubusercontent.com/Seyamalam/blood-league-kickoff/main/public/assets/vendor/quaternius/universal-animation-library.glb) from [Blood League Kickoff](https://github.com/Seyamalam/blood-league-kickoff/blob/main/docs/ASSET_CREDITS.md).
- [MakeHuman hm08](https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/3dobjs/base.obj) supplies the head. The [MakeHuman license](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) covers the mesh separately from the application code. The mesh credits Data Collection AB, Joel Palmius, and Jonas Hauquier.

The [build script](scripts/build-crew.mjs) fits the face, adds eyes, brows and station gear, adjusts the base mesh, and corrects foot contact. It replaces the walking leg motion with a lower heel-to-toe stride while retaining the original upper-body animation. Hair geometry, strand textures, and palette choices are applied at runtime.

See the [crew rebuild instructions](src/character/ASSETS.md) for input file checksums and build commands.

## Interface fonts

The [game stylesheet](src/style.css) loads both families from Google Fonts at runtime. The game does not bundle or modify the font files.

- [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch) — Copyright 2018 The Chakra Petch Project Authors. [SIL Open Font License 1.1](https://github.com/google/fonts/blob/main/ofl/chakrapetch/OFL.txt).
- [IBM Plex Sans](https://fonts.google.com/specimen/IBM+Plex+Sans) — Copyright © 2017 IBM Corp. with Reserved Font Name "Plex". [SIL Open Font License 1.1](https://github.com/google/fonts/blob/main/ofl/ibmplexsans/OFL.txt).
