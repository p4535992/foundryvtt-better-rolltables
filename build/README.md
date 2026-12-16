# Build and development tools

This directory contains the Node.js scripts for local Foundry development, Vite builds, compendiums, and release packaging.

Prefer the npm aliases so the command interface remains independent of file placement:

| File              | Command                                                             | Purpose                                                                                       |
| ----------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| clean.js          | `npm run clean`                                                     | Clean marked module output while preserving live compendiums                                  |
| packs.js          | `npm run pack` / `npm run unpack`                                   | Compile or extract declared compendiums                                                       |
| link.js           | `npm run link`                                                      | Link the built module to the configured Foundry Data directory                                |
| foundry.js        | `npm run foundry -- --version 12`                                   | Start the selected local Foundry installation                                                 |
| rename.js         | `npm run rename-module -- --help`                                   | Update three identity files and generated lockfile root metadata                              |
| upstream.js       | `npm run upstream:check`                                            | Explicitly compare the reviewed upstream source files                                         |
| check-source.js   | `npm run lint:json`                                                 | Validate JSON, literal identity constants, three-way version equality, and translation source |
| build.js          | `npm run build` / `npm run dev` / `npm run watch` / `npm run stage` | Build the module using Vite                                                                   |
| release.js        | `npm run release:prepare`                                           | Build and package a release in isolated staging                                               |
| check-dist.js     | `npm run check`                                                     | Check the production distribution using freshly compiled packs in temporary storage           |
| verify-package.js | `npm run verify:package`                                            | Verify a built module or release archive                                                      |

## Rename or version a module

```sh
npm run rename-module -- --id example-module --title "Example Module" --version 12.0.0 --repository your-account/example-module --dry-run
```

Remove `--dry-run` to apply the planned change. The authored targets are exactly `src/module.json`, `package.json`, and `src/scripts/constants.js`. The utility also refreshes generated root metadata in `package-lock.json`. Repository URLs change only when `--repository` is supplied.

Each of `MODULE_ID`, `MODULE_TITLE`, and `MODULE_VERSION` must have one exported string-literal declaration. Computed or missing declarations fail before writes. The tool updates structured metadata and those literal declarations; it does not rewrite language JSON, styles, assets, unrelated code, documentation, changelog history, or upstream provenance.

Build-time translation-root transformation and Sass injection carry the identity into generated resources. After a rename, rebuild and relink the module. Maintain the dated changelog entry separately before releasing a new version.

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
