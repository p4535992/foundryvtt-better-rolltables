# Better Roll Tables (powered from Item Piles)

> [!NOTE]
> Please [report any issues or feature requests here](https://github.com/p4535992/foundryvtt-better-rolltables/issues)!

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-better-rolltables/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)

[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fbetter-rolltables&colorB=006400&style=for-the-badge)](https://forge-vtt.com/bazaar#package=better-rolltables)

![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-better-rolltables%2Fmaster%2Fsrc%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge)

![Source Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-better-rolltables%2Fmaster%2Fsrc%2Fmodule.json&label=Source%20Version&prefix=v&query=$.version&colorB=red&style=for-the-badge)

[![Foundry Hub Endorsements](https://img.shields.io/endpoint?logoColor=white&url=https%3A%2F%2Fwww.foundryvtt-hub.com%2Fwp-json%2Fhubapi%2Fv1%2Fpackage%2Fbetter-rolltables%2Fshield%2Fendorsements&style=for-the-badge)](https://www.foundryvtt-hub.com/package/better-rolltables/)

![GitHub all releases](https://img.shields.io/github/downloads/p4535992/foundryvtt-better-rolltables/total?style=for-the-badge)

### If you want to buy me a coffee [![alt-text](https://img.shields.io/badge/-Patreon-%23ff424d?style=for-the-badge)](https://www.patreon.com/p4535992)

## Summary

Better Roll Tables extends Foundry VTT's native roll tables with specialized sheets and an enhanced Roll+ workflow for generating encounters, treasure, harvesting rewards and dynamic stories. It gives GMs more control over random results, probabilities, item quantities and chat visibility while supporting automated gameplay and macro integrations.

For the complete and most up-to-date guide, including installation, configuration, usage and API documentation, see the [official project README on GitHub](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/README.md).

## Optional module integrations and compatibility

> [!IMPORTANT]
> **Item Piles is required.** It delivers the items and currencies drawn from Loot and Harvest tables. From the recommended modules, choose the Item Piles adapter for your world's game system. Tagger enables shared-tag suggestions in the restock dialog. BRT includes a libWrapper shim. Item Piles 3.4.0 requires both [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) and [socketlib](https://github.com/foundryvtt/socketlib).
>
> **Dice So Nice! is optional.** Roll+ chat cards show the evaluated formulas without it. With Dice So Nice, enable **Enable 3D dice on Roll Tables** in its settings and **Display Roll Formula to Chat** on the table; Roll+ then animates the table dice, the nested table dice and the item quantity dice in the same chat message.
>
> The other integrations are listed in [Module integrations](wiki/features/module-integrations.md), with what each module changes when it is active and what remains available when it is inactive.

## Features

- [Better tables: dice formulas, percentage ranges, nested tables and inline rolls](wiki/features/better-tables.md)
- [Percentage ranges for Roll+](wiki/features/percentage-ranges.md)
- [Loot tables with linked items, quantities and currencies](wiki/features/loot-tables.md)
- [Harvest tables with skill checks, a table DC and dynamic DC](wiki/features/harvest-tables.md)
- [Story tables from journal pages, definitions and GM-only passages](wiki/features/story-tables.md)
- [Item filters that hide results before the Item Piles population](wiki/features/item-filters.md)
- [Populate Item Piles merchants, loot piles and vaults from a table](wiki/features/item-piles-population.md)
- [Restock from a token’s right-click menu, drag a table onto a token, or restock a selection](wiki/features/restock-tokens.md)
- [Auto-populate item piles and actor lists on placement](wiki/features/auto-populate-on-placement.md)
- [Roll+ workflow, Jump to result and Reset Results](wiki/features/roll-plus.md)
- [Roll+ from the Rollable Tables directory context menu](wiki/features/rolltable-context-menu.md)
- [Repair broken document links](wiki/features/relink-results.md)
- [Player draws with Observer permission and GM-assisted results](wiki/features/player-draws.md)
- [Crafting rewards with Beaver’s Crafting, Mastercrafted and Fabricate](wiki/features/crafting-rewards.md)
- [Dice So Nice! formulas and 3D dice](wiki/features/dice-so-nice.md)
- [Compendium tools: build a table from a compendium](wiki/features/compendium-tools.md)
- [Actor table lists](wiki/features/actor-list.md)
- [Harvester, Hexplorer, Monk’s Active Tile Triggers and Quick Insert](wiki/features/module-integrations.md)
- [Bundled compendiums](wiki/features/compendiums.md)
- [Macro and module API](wiki/api/api.md)

Each feature page ends with a **Demonstrations** section: a short GM video and a short player video, each with a GIF preview and a WebM download.

## Crafting rewards

Use a RollTable when the **quality of a successful craft** should depend on the crafter’s check. For example, put a minor healing draught in the **1–14** range and two greater healing draughts in **15–20**. A successful check of **15** awards two greater draughts. BRT uses the existing check total, so there is no second table roll. The crafting module handles ingredients, success, inventory and its chat message.

1. As GM, enable your provider in **Configure Settings → Better Roll Tables**, then reload the world.
2. Open the RollTable in **Edit → Summary**. Click **Link a recipe**, search by name and optionally filter by crafting module. Click **Link** beside the matching recipe, select its check or stage and save the table. You can also drag a recipe directly onto the field. [Follow the illustrated steps](wiki/features/crafting-rewards.md#link-a-recipe-to-a-table).
3. In **Results**, link Item documents and set their ranges. A quantity or dice formula on a row controls how many items the craft awards. The results remain available for subsequent crafts.

| Provider                   | What to link                                             | When the reward is added                                                                                                                        |
| -------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Fabricate                  | A recipe from the crafting browser or the system manager | When the selected stage succeeds with a numeric total. Stage 1 is the only stage of a simple recipe.                                            |
| Beaver’s Crafting (D&D 5e) | A recipe Item                                            | On successful completion, using the selected skill, ability or tool check. Beaver 4.20 also supports placing the table in a native output slot. |
| Mastercrafted              | A recipe page from a recipe book                         | On successful crafting, using the selected check. For a table specific to one product option, drag the table into that product slot.            |

A table-side link can reference a recipe in a read-only compendium. For each stage, accessible world reward tables take precedence over compendium reward tables. **Disabled (0)** turns off the table-side reward. [See the crafting guide](wiki/features/crafting-rewards.md).

## API

All information about the API can be found here: [API](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/wiki/api/api.md).

## Issues

To report a bug or request a feature, visit the project’s [GitHub Issues page](https://github.com/p4535992/foundryvtt-better-rolltables/issues) and search for similar issues. If you don’t find a match, select **New issue**.

![An encounter table in Foundry VTT 14, with The orchard in focus and Roll+ in the footer](wiki/img/foundry-14/better-draw.png)

## Install and configure

1. In Foundry Setup, open **Add-on Modules → Install Module**. Search for **Better Roll Tables** or paste the [release manifest](https://github.com/p4535992/foundryvtt-better-rolltables/releases/latest/download/module.json) into **Manifest URL**.
2. Launch the world, open **Manage Modules**, enable **Better Roll Tables** and reload.
3. Ensure **Item Piles** and its required dependencies are installed and enabled. In **Configure Settings → Better Roll Tables**, review the available Roll+ options and optional integrations. Reload the world after changing settings that require it. Open **Rollable Tables**, create or open a table, and use **Configure Sheet** to select a Better, Loot, Harvest or Story sheet. See the [feature list](#features) above for detailed instructions.

The installer uses the latest published release.

## License

- **Project license.** [MIT License](LICENSE).
- **Bundled libWrapper shim.** The compatibility shim in [`src/scripts/lib/libwrapper-shim.js`](src/scripts/lib/libwrapper-shim.js) uses the [MIT License](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/shim/LICENSE). Copyright © 2021 fvtt-lib-wrapper Rui Pinheiro.
- **Separately installed libWrapper module.** Item Piles requires [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper), which uses the [GNU Lesser General Public License, version 3](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/LICENSE).
- **Foundry Virtual Tabletop.** The platform’s [End User License Agreement](https://foundryvtt.com/article/license/) includes the Limited License for Package Development.

See **[Third-party notices](THIRD_PARTY_NOTICES.md)** for the bundled shim’s copyright and permission notice and the upstream license references.

### Crafting module credits

The Better Roll Tables contributors wrote the crafting integrations specifically for this project. They call the separately installed modules at runtime. Better Roll Tables distributes only its own integration code for these modules. Each crafting module retains its own license or terms.

| Module                                                               | Author       | License or terms                                                                                                               |
| -------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| [Beaver’s Crafting](https://github.com/AngryBeaver/beavers-crafting) | AngryBeaver  | [MIT License](https://github.com/AngryBeaver/beavers-crafting/blob/main/LICENSE) for the module code                           |
| [Fabricate](https://github.com/mistersilver-uk/fabricate)            | MisterSilver | PolyForm Noncommercial 1.0.0                                                                                                   |
| Mastercrafted                                                        | TheRipper93  | Premium module distributed under [TheRipper93’s Terms of Use](https://www.patreon.com/theripper93/posts/terms-of-use-65901721) |

## Credit

The original authors were [Ultrakorne](https://discordapp.com/users/Ultrakorne#6240), [JackPrince](https://discordapp.com/users/JackPrince#0494), and [Daniel Böttner](https://github.com/DanielBoettner). [elizeuangelo](https://github.com/elizeuangelo) updated the module for Foundry VTT 10 on commission, and [sasquach45932](https://github.com/sasquach45932) contributed updates and bug fixes. [p4535992](https://github.com/p4535992) standardized the module’s translation keys and CSS rules and took over maintenance.
