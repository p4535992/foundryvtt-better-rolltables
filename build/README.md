# Build and development tools

This directory contains the Node.js scripts for local Foundry development, Vite builds, compendiums, and release packaging.

Prefer the npm aliases so the command interface remains independent of file placement:

| File              | Command                                                             | Purpose                                                                                       |
| ----------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| clean.js          | `npm run clean`                                                     | Clean marked module output while preserving live compendiums                                  |
| packs.js          | `npm run pack` / `npm run unpack`                                   | Compile or extract declared compendiums                                                       |
| link.js           | `npm run link`                                                      | Link the built module to the configured Foundry Data directory                                |
| foundry.js        | `npm run foundry -- --version 12`                                   | Start the selected local Foundry installation                                                 |
| upstream.js       | `npm run upstream:check`                                            | Explicitly compare the reviewed upstream source files                                         |
| check-source.js   | `npm run lint:json`                                                 | Validate JSON, literal identity constants, three-way version equality, and translation source |
| build.js          | `npm run build` / `npm run dev` / `npm run watch` / `npm run stage` | Build the module using Vite                                                                   |
| release.js        | `npm run release:prepare`                                           | Build and package a release in isolated staging                                               |
| check-dist.js     | `npm run check`                                                     | Check the production distribution using freshly compiled packs in temporary storage           |
| verify-package.js | `npm run verify:package`                                            | Verify a built module or release archive                                                      |

## Module identity and translations

Keep `src/module.json`, `package.json`, and `src/scripts/constants.js` in sync. After changing package metadata, refresh the lockfile. Record release changes in the changelog.

Use `better-rolltables` as the root key in every `src/lang/*.json` file. Build, watch, and hot reload validate the keys and copy each file unchanged.

## Work with one compendium

Select a pack by its exact name in src/module.json:

```sh
npm run pack -- --pack example-items
npm run unpack -- --pack example-items
```

Without `--pack`, the command processes every declared pack. Unknown names fail before loading the compendium library. Existing output requires `--force`; close Foundry and preserve any edits before replacing it.

Pack sources live in packs-src/&lt;pack-name&gt;/ and compiled databases live in dist/&lt;module-id&gt;/packs/. The tools do not apply game-system-specific migrations, reset document ownership, or normalize authored item names.

## Shared implementation

The commands use `config.js` for project paths and module metadata. The build reuses `clean.js` to preserve development compendiums. Release preparation runs `packs.js` against its own staging directory.

The [project documentation](../README.md) covers setup, configuration, and use in Foundry. Build scripts are excluded from the installed module and its release ZIP.

## JavaScript API declarations and reference

The runtime is written in JavaScript ES modules. Document public parameters and return values in JSDoc. Use `@typedef` for shared contracts and `@import` for type-only dependencies. Mark public integration methods with `@public` and internal helpers with `@internal` where the distinction matters. Foundry documents its supported API and visibility conventions in the [Foundry 14 API reference](https://foundryvtt.com/api/v14/index.html).

| Command               | Output                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run types`       | TypeScript declarations for the JavaScript sources, including gameplay, under `.generated/types/`. |
| `npm run types:check` | Regenerates declarations and compiles a strict consumer of the published API signatures.           |
| `npm run docs`        | HTML developer reference in `.generated/reference/index.html`.                                     |

For a macro or integration developed alongside this repository, import the generated API type using a relative path from your source file. The example below runs in Foundry after module initialization. The `@import` is read by the editor and TypeScript and generates no runtime import.

```js
/** @import { BetterRollTablesApi } from "./.generated/types/src/scripts/api.js" */

/** @type {BetterRollTablesApi} */
const tables = game.modules.get("better-rolltables").api;
await tables.whenReady;
const draw = await tables.betterTableRollV2("RollTable.example", { displayChat: false });
console.log(draw?.results);
```

TypeScript consumers can use `import type { BetterRollTablesApi }` from the same path. The document types under `src/scripts/rolltables/types.js` describe the fields exchanged with BRT. The declarations can be generated without a licensed Foundry installation.
