# Better Roll Tables

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-better-rolltables/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)

[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fbetter-rolltables&colorB=006400&style=for-the-badge)](https://forge-vtt.com/bazaar#package=better-rolltables)

![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-better-rolltables%2Fmaster%2Fsrc%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge)

![Source Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-better-rolltables%2Fmaster%2Fsrc%2Fmodule.json&label=Source%20Version&prefix=v&query=$.version&colorB=red&style=for-the-badge)

[![Foundry Hub Endorsements](https://img.shields.io/endpoint?logoColor=white&url=https%3A%2F%2Fwww.foundryvtt-hub.com%2Fwp-json%2Fhubapi%2Fv1%2Fpackage%2Fbetter-rolltables%2Fshield%2Fendorsements&style=for-the-badge)](https://www.foundryvtt-hub.com/package/better-rolltables/)

![GitHub all releases](https://img.shields.io/github/downloads/p4535992/foundryvtt-better-rolltables/total?style=for-the-badge)

### If you want to buy me a coffee [![alt-text](https://img.shields.io/badge/-Patreon-%23ff424d?style=for-the-badge)](https://www.patreon.com/p4535992)

## Summary

Better Roll Tables extends Foundry VTT's native roll tables with specialized sheets and an enhanced Roll+ workflow for generating encounters, treasure, harvesting rewards and dynamic stories. It gives GMs more control over random results, probabilities, item quantities and chat visibility while supporting automated gameplay and macro integrations. Item Piles is required.

For the complete and most up-to-date guide, including installation, configuration, usage and API documentation, see the [official project README on GitHub](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/README.md).

## Features

- **Better tables:** Generate encounters and other random results using dice formulas, percentage ranges, nested tables and rollable quantities.
- **Loot tables:** Generate treasure, linked items and random currencies, with Item Piles integration for distributing rewards to actors and item piles.
- **Harvest tables:** Resolve skill checks against difficulty classes to determine whether characters obtain harvesting materials.
- **Story tables:** Generate dynamic narratives from journal pages using dice, variables and separate GM-only passages.
- **Enhanced Roll+ workflow:** Browse results without consuming them, roll from specialized sheets or the optional directory context menu, and optionally route native table draws through Roll+.
- **Player access and draw management:** Support Observer-level player draws, replacement and non-replacement workflows, and GM or owner-assisted result consumption.
- **Crafting rewards:** Select item rewards based on crafting check totals through optional Beaver's Crafting and Mastercrafted integrations.
- **Chat and dice integration:** Control result visibility and display table, nested-table and quantity dice through Dice So Nice.
- **Gameplay integrations:** Support Harvester, Hexplorer, Monk's Active Tile Triggers and Quick Insert integration workflows.
- **Ready-to-use compendiums:** Includes four compendiums, with example story generators and harvesting content.
- **Macro and socket API:** Automate draws and gameplay workflows using the public JavaScript API and native Foundry user queries.

## How to use it and Documentation

For the complete and most up-to-date guide, see the [official README on GitHub](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/README.md).

## API

All information about the API can be found here: [API](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/wiki/api/api.md).

## Issues

Report bugs and feature requests in the [Better Roll Tables issue tracker](https://github.com/p4535992/foundryvtt-better-rolltables/issues). In Foundry, open **Configure Settings → Better Roll Tables** and select **Report an issue on GitHub**.

![An encounter table in Foundry VTT 14, with The orchard in focus and Roll+ in the footer](wiki/img/foundry-14/better-draw.png)

## Install and configure

1. In Foundry Setup, open **Add-on Modules → Install Module**. Search for **Better Roll Tables** or paste the [release manifest](https://github.com/p4535992/foundryvtt-better-rolltables/releases/latest/download/module.json) into **Manifest URL**.
2. Launch the world, open **Manage Modules**, enable **Better Roll Tables** and reload.
3. Ensure **Item Piles** and its required dependencies are installed and enabled. In **Configure Settings → Better Roll Tables**, review the available Roll+ options and optional integrations. Reload the world after changing settings that require it. Open **Rollable Tables**, create or open a table, and use **Configure Sheet** to select a Better, Loot, Harvest or Story sheet. See the [illustrated user guide](wiki/Home.md#choose-a-sheet) for detailed instructions.

The installer uses the latest published release. A checkout of this branch can be built and linked to a local Foundry installation with the development tools below.

## Using the module

Start with the [illustrated guide](wiki/Home.md#choose-a-sheet) to choose a sheet for your first table. Each walkthrough shows the controls in Foundry and gives you an example to try.

| I want to…                                         | Walkthrough                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| Find an encounter, draw a result or set its chance | [Better tables and percentage ranges](wiki/Home.md#better-tables) |
| Draw linked items or coins                         | [Loot tables](wiki/Home.md#loot-tables)                           |
| Use a skill check to harvest materials             | [Harvest tables](wiki/Home.md#harvest-tables)                     |
| Generate a scene or NPC from a journal             | [Story tables](wiki/Home.md#story-tables)                         |
| Pick a recipe reward using a crafting check        | [Optional crafting integrations](wiki/Home.md#crafting-rewards)   |

For macros and module integrations, see the [gameplay API](wiki/api/api.md).

## Development

Generate TypeScript declarations from the JavaScript sources with `npm run types`. Run `npm run types:check` to validate them and `npm run docs` for the HTML reference. The [build guide](build/README.md#javascript-api-declarations-and-reference) includes an integration example.

Use Node.js 24 and run `npm ci` to install dependencies and enable Prettier on staged files before each local commit. Build the module with `npm run build` and compile its four compendiums with `npm run pack`. The installable directory is `dist/better-rolltables/`. During development, `npm run watch` preserves existing compendium databases. To launch a local world, copy `foundryconfig.example.json` to `foundryconfig.json`, fill in your Foundry 14 paths and run `npm run link`.

`npm run check` runs the same checks as GitHub Actions. Release packaging compiles clean compendiums from `packs-src/` and writes `module.zip` and `module.json` in isolation. Add a dated entry for the requested version to `CHANGELOG.md` before using the release workflow. The [build guide](build/README.md) lists the available development commands.

Better Roll Tables requires Item Piles. See the [module manifest](src/module.json) for Foundry compatibility. BRT uses Foundry's native user queries for GM actions. Item Piles 3.3.4 declares its own dependencies on socketlib and libWrapper. Existing macros use `game.modules.get("better-rolltables").api`, `game.modules.get("better-rolltables").public.API` or `game.betterTables`. The native socket is available at `.api.socket` and `.socket` on the module record. Its `.compat` adapter accepts positional calls.

Players with Observer permission can use **Roll+** on a BRT sheet. Enable **Roll from rolltable contextmenu** in the module settings to also show it in the table directory. Tables with replacement work with the player alone. For a world table without replacement, a connected GM or table owner records the draw. If neither is connected, Roll+ tells the player it is drawing without consuming the result.

When Hexplorer or Monk’s Active Tile Triggers is active, **Use Roll+ for table draws** defaults to on. This world setting applies to standard table draws by all modules and macros. A GM can change it and reload the world. Hexplorer's exploration events then use Roll+ chat visibility, including GM-only hidden results. Monk's Active Tile Triggers receives the processed results and its **Chat Message** option controls whether it posts its own card.

### Source and API conventions

The runtime uses JavaScript ES modules under `src/`, with `module.js` as its entry point. Keep `module.json`, `lang/`, `styles/`, `templates/`, `assets/` and `scripts/` under `src/`. Keep the Node development, build and release scripts in `build/`. Use typed JSDoc with type-only JSDoc imports for public contracts. Run the declaration consumer and TypeDoc checks before a release. Write documentation, comments, workflow labels and source translations in English.

The three authored sources of module identity are `src/module.json`, `package.json` and `src/scripts/constants.js`. Export `MODULE_ID`, `MODULE_TITLE` and `MODULE_VERSION` as literals consistent with the metadata. Derive paths and keys from those constants. During build, watch and hot reload, transform only the translation root `__MODULE_ID__` and inject the Sass variable `$module-id`. A rename preserves translation values, styles and unrelated source files.

Keep application classes and template filenames generic. Use `ModuleSettingsApplication` with the registered client debug setting and register Handlebars helpers through the module-scoped registry during `init`. Keep lifecycle handlers short and expose asynchronous readiness through `ModuleApi`. Keep libWrapper optional for the module’s own wrappers and leave demonstration patches disabled. Keep gameplay code in `src/rolltables/` and compendium sources in `packs-src/`. Preserve compendium names, document IDs, setting keys, flag names and public macro aliases. The initial source version follows the Better Roll Tables manifest. Maintain the module’s own documentation independently of the template wiki.

The native Foundry 14 query service backs the public API and its positional socket adapter. Guard the runtime socket alias so that an existing unknown accessor is preserved. The core manifest field stays boolean in the source and after serialization. Verify both the alias and serialization in a running Foundry world.

### Release and maintenance

Keep source metadata and `MODULE_VERSION` synchronized. Record changes in English under `Unreleased` in `CHANGELOG.md` and prepare a dated, human-written entry for the version selected in **Create Release**. Use an unprefixed semantic version for source metadata and tags, such as `14.0.0` for stable or `14.0.1-rc.1` for prerelease. The workflow stamps the requested version into generated artifacts only. Generate the English installation section from `.github/RELEASE_TEMPLATE.md`.

Build the installable module in `dist/<module-id>/`. Prepare a release in a clean staging directory to protect live compendium data. Attach `module.json` and `module.zip`, with `<module-id>/` as the archive root and byte-identical copies of the manifest inside and outside the ZIP. Point `download` to the exact tag. Stable releases use the stable manifest feed. Prerelease manifests point to their own tags.

Publication validates the selected commit, creates its tag or verifies the existing tag already points there, then verifies both uploaded assets before publishing the draft. Published releases are immutable. Retain all upstream licenses and credits in the source and distribution. The package declares `main: "module.js"` and `license: "SEE LICENSE IN LICENSE"`. The license files contain the applicable terms.

When adopting upstream changes, preserve local architectural decisions and record the reviewed template file hashes in `upstream.json`. Lock dependencies, pin workflow actions to reviewed revisions and keep EditorConfig indentation consistent with Prettier. Test build or release changes with behavioral tests and package validation. Record the results of a real Foundry smoke test separately from source checks.

### Dice So Nice

To see the dice from a Roll+ draw, enable **Enable 3D dice on Roll Tables** in Dice So Nice and enable **Display Roll Formula to Chat** on the table. Roll+ sends the original table dice, visible nested table dice and item quantity dice in the same chat message. For macros that call `table.draw()` or `table.drawMany()`, also enable **Use Roll+ for table draws** and reload the world.

## Module integrations

Item Piles is required. Enable any of the other modules when you want the features listed below.

| Module                                                                           | How it works with Better Roll Tables                                                                                                                                                                        |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Item Piles](https://github.com/fantasycalendar/FoundryVTT-ItemPiles)            | Adds items and currencies from Loot and Harvest tables to actors and item piles.                                                                                                                            |
| [Better Harvesting and Looting (Harvester)](https://github.com/OhhLoz/Harvester) | Matches a creature to a Harvest table by its **Source Reference**. Set it to the creature’s name and keep the table in the world or the **BRT - Harvest Tables (Harvester Module Integration)** compendium. |
| [Dice So Nice!](https://gitlab.com/riccisi/foundryvtt-dice-so-nice)              | Animates the dice used for Roll+ draws, nested tables and item quantities. See [Dice So Nice settings](#dice-so-nice).                                                                                      |
| [Beaver’s Crafting](https://github.com/AngryBeaver/beavers-crafting)             | In D&D 5e, a skill, ability or tool check can select item rewards from a BRT table. Add the table as a recipe output. See [crafting setup](wiki/Home.md#crafting-rewards).                                  |
| [Mastercrafted](https://foundryvtt.com/packages/mastercrafted)                   | Drag a BRT table into a recipe’s product slot to select the reward using a crafting check. See [crafting setup](wiki/Home.md#crafting-rewards).                                                             |
| [Hexplorer](https://foundryvtt.com/packages/hexplorer)                           | With **Use Roll+ for table draws** enabled (the default with Hexplorer), exploration events respect the table’s chat visibility, including GM-only results.                                                 |
| [Monk’s Active Tile Triggers](https://github.com/ironmonk108/monks-active-tiles) | With **Use Roll+ for table draws** enabled (the default with Monk’s), the **Roll Table** tile action receives the results, and **Add Chat Message** controls whether it posts them.                         |
| [Quick Insert](https://gitlab.com/fvtt-modules-lab/quick-insert)                 | When a compendium result is replaced, BRT updates the item link in chat. This behavior was tested on the BRT side only.                                                                                     |

## [Changelog](./CHANGELOG.md)

## License

- **Project license.** [MIT License](LICENSE).
- **Bundled libWrapper shim.** The compatibility shim in [`src/scripts/lib/libwrapper-shim.js`](src/scripts/lib/libwrapper-shim.js) uses the [MIT License](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/shim/LICENSE). Copyright © 2021 fvtt-lib-wrapper Rui Pinheiro.
- **Separately installed libWrapper module.** Item Piles requires [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper), which uses the [GNU Lesser General Public License, version 3](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/LICENSE).
- **Foundry Virtual Tabletop.** The platform’s [End User License Agreement](https://foundryvtt.com/article/license/) includes the Limited License for Package Development.

See **[Third-party notices](THIRD_PARTY_NOTICES.md)** for the bundled shim’s copyright and permission notice and the upstream license references.

### Optional crafting integrations

The Better Roll Tables contributors wrote both crafting wrappers specifically for this project. They call the separately installed modules at runtime. Better Roll Tables distributes only its own integration code for these modules. Each crafting module retains its own license or terms.

| Module                                                               | Author      | License or terms                                                                                                               |
| -------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [Beaver’s Crafting](https://github.com/AngryBeaver/beavers-crafting) | AngryBeaver | [MIT License](https://github.com/AngryBeaver/beavers-crafting/blob/main/LICENSE) for the module code                           |
| Mastercrafted                                                        | TheRipper93 | Premium module distributed under [TheRipper93’s Terms of Use](https://www.patreon.com/theripper93/posts/terms-of-use-65901721) |

### Third-party credits

| Project                                                                             | Author                                            | License or source                                                                                                           |
| ----------------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [Enhanced RollTable Sheet](https://gitlab.com/koboldworks/agnostic/rolltable-sheet) | [Koboldworks](https://gitlab.com/koboldworks)     | [MIT License](https://gitlab.com/koboldworks/agnostic/rolltable-sheet/-/blob/main/LICENSE)                                  |
| sortable                                                                            | [Code Boxx](https://github.com/code-boxx)         | [Original source and notes](https://gist.github.com/code-boxx/45ebe489b99583dc170564113b1ad24e#file-0-js-sortable-table-md) |
| Roll Table Importer                                                                 | [ClipplerBlood](https://github.com/ClipplerBlood) | [Original repository](https://github.com/ClipplerBlood/roll-table-importer)                                                 |
| [Inline Roll Commands](https://github.com/kaelad02/inline-roll-cmd)                 | [kaelad02](https://github.com/kaelad02)           | [MIT License](https://github.com/kaelad02/inline-roll-cmd/blob/main/LICENSE)                                                |

## Credit

The original authors were [Ultrakorne](https://discordapp.com/users/Ultrakorne#6240), [JackPrince](https://discordapp.com/users/JackPrince#0494), and [Daniel Böttner](https://github.com/DanielBoettner). [elizeuangelo](https://github.com/elizeuangelo) updated the module for Foundry VTT 10 on commission, and [sasquach45932](https://github.com/sasquach45932) contributed updates and bug fixes. [p4535992](https://github.com/p4535992) standardized the module’s translation keys and CSS rules and took over maintenance.
