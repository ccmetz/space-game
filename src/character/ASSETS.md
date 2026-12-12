# Wayfarer crew

See [asset credits](../../ASSET_CREDITS.md#wayfarer-crew) for the source licenses, creators, and changes made to build `crew.glb`.

## Rebuild

Download the [animation library GLB](https://raw.githubusercontent.com/Seyamalam/blood-league-kickoff/main/public/assets/vendor/quaternius/universal-animation-library.glb) and [MakeHuman base mesh](https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/3dobjs/base.obj). With project dependencies installed, run from the repository root

```sh
node scripts/build-crew.mjs /path/to/universal-animation-library.glb /path/to/base.obj
npm run test -- src/character/model.test.ts
```

Check the SHA-256 digests before rebuilding if the upstream files change.

| Input             | SHA-256                                                            |
| ----------------- | ------------------------------------------------------------------ |
| Animation library | `4c748767741a3e495d89667b9a218b690ba9810b9517a12e960780e3ca72c4e9` |
| Base mesh         | `8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c` |
