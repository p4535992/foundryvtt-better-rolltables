# Developing Better Roll Tables

## Local setup

Use Node.js from `.nvmrc` and the npm version in the `packageManager` field of `package.json`. Run `npm ci` to install dependencies and enable Prettier on staged files before each local commit. Build the module with `npm run build` and compile its four compendiums with `npm run pack`. The installable directory is `dist/better-rolltables/`. During development, `npm run watch` preserves existing compendium databases. To launch a local world, copy `foundryconfig.example.json` to `foundryconfig.json`, fill in your Foundry 14 paths and run `npm run link`.

`npm run check` runs the same checks as GitHub Actions. Release packaging compiles clean compendiums from `packs-src/` and writes `module.zip` and `module.json` in isolation. Add a dated entry for the requested version to `CHANGELOG.md` before using the release workflow. The [build guide](../build/README.md) lists the available development commands.

## API and integrations

Generate TypeScript declarations from the JavaScript sources with `npm run types`. Run `npm run types:check` to validate them and `npm run docs` for the HTML reference. The [build guide](../build/README.md#javascript-api-declarations-and-reference) includes an integration example.

Better Roll Tables requires Item Piles. See the [module manifest](../src/module.json) for Foundry compatibility. BRT uses Foundry's native user queries for GM actions. Item Piles 3.3.4 declares its own dependencies on socketlib and libWrapper. Existing macros use `game.modules.get("better-rolltables").api`, `game.modules.get("better-rolltables").public.API` or `game.betterTables`. The native socket is available at `.api.socket` and `.socket` on the module record. Its `.compat` adapter accepts positional calls.

## Source and API conventions

The runtime uses JavaScript ES modules under `src/`, with `module.js` as its entry point. Keep `module.json`, `lang/`, `styles/`, `templates/`, `assets/` and `scripts/` under `src/`. Keep the Node development, build and release scripts in `build/`. Use typed JSDoc with type-only JSDoc imports for public contracts. Run the declaration consumer and TypeDoc checks before a release. Write documentation, comments, workflow labels and source translations in English.

The three authored sources of module identity are `src/module.json`, `package.json` and `src/scripts/constants.js`. Export `MODULE_ID`, `MODULE_TITLE` and `MODULE_VERSION` as literals consistent with the metadata. Derive paths and keys from those constants. Use `better-rolltables` as the root key in every `src/lang/*.json` file. Build, watch and hot reload validate the root and copy each file unchanged. Vite injects the Sass variable `$module-id`.

Keep application classes and template filenames generic. Use `ModuleSettingsApplication` with the registered client debug setting and register Handlebars helpers through the module-scoped registry during `init`. Keep lifecycle handlers short and expose asynchronous readiness through `ModuleApi`. Keep libWrapper optional for the module’s own wrappers and leave demonstration patches disabled. Keep gameplay code in `src/scripts/rolltables/` and compendium sources in `packs-src/`. Preserve compendium names, document IDs, setting keys, flag names and public macro aliases. The initial source version follows the Better Roll Tables manifest. Maintain the module’s own documentation independently of the template wiki.

The native Foundry 14 query service backs the public API and its positional socket adapter. Guard the runtime socket alias so that an existing unknown accessor is preserved. The core manifest field stays boolean in the source and after serialization. Verify both the alias and serialization in a running Foundry world.

## Release and maintenance

Keep source metadata and `MODULE_VERSION` synchronized. Record changes in English under `Unreleased` in `CHANGELOG.md` and prepare a dated, human-written entry for the version selected in **Create Release**. Use an unprefixed semantic version for source metadata and tags, such as `14.0.0` for stable or `14.0.1-rc.1` for prerelease. The workflow stamps the requested version into generated artifacts only. Generate the English installation section from `.github/RELEASE_TEMPLATE.md`.

Build the installable module in `dist/<module-id>/`. Prepare a release in a clean staging directory to protect live compendium data. Attach `module.json` and `module.zip`, with `<module-id>/` as the archive root and byte-identical copies of the manifest inside and outside the ZIP. Point `download` to the exact tag. Stable releases use the stable manifest feed. Prerelease manifests point to their own tags.

Publication validates the selected commit, creates its tag or verifies the existing tag already points there, then verifies both uploaded assets before publishing the draft. Published releases are immutable. Retain all upstream licenses and credits in the source and distribution. The package declares `main: "module.js"` and `license: "SEE LICENSE IN LICENSE"`. The license files contain the applicable terms.

When adopting upstream changes, preserve local architectural decisions and record the reviewed template file hashes in `upstream.json`. Lock dependencies, pin workflow actions to reviewed revisions and keep EditorConfig indentation consistent with Prettier. Test build or release changes with behavioral tests and package validation. Record the results of a real Foundry smoke test separately from source checks.

## README guidelines

Write the [README](../README.md) for GMs and players. Keep installation, configuration, examples, compatibility, support and credits there. When updating the project or importing template changes, keep the source layout, internal implementation, build commands, checks and release instructions in this guide. Record release history in [CHANGELOG.md](../CHANGELOG.md).
