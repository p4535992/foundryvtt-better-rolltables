# Better Rolltables (Powered by item Piles)

**Beta.** This version targets Foundry VTT 14 and can be tested from source.

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-better-rolltables/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)

[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fbetter-rolltables&colorB=006400&style=for-the-badge)](https://forge-vtt.com/bazaar#package=better-rolltables)

![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-better-rolltables%2Fmaster%2Fmodule.json&label=Foundry%20Version&query=$.compatibleCoreVersion&colorB=orange&style=for-the-badge)

![Latest Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-better-rolltables%2Fmaster%2Fmodule.json&label=Latest%20Release&prefix=v&query=$.version&colorB=red&style=for-the-badge)

[![Foundry Hub Endorsements](https://img.shields.io/endpoint?logoColor=white&url=https%3A%2F%2Fwww.foundryvtt-hub.com%2Fwp-json%2Fhubapi%2Fv1%2Fpackage%2Fbetter-rolltables%2Fshield%2Fendorsements&style=for-the-badge)](https://www.foundryvtt-hub.com/package/better-rolltables/)

![GitHub all releases](https://img.shields.io/github/downloads/p4535992/foundryvtt-better-rolltables/total?style=for-the-badge)

[![Translation status](https://weblate.foundryvtt-hub.com/widgets/better-rolltables/-/287x66-black.png)](https://weblate.foundryvtt-hub.com/engage/better-rolltables/)

### If you want to buy me a coffee [![alt-text](https://img.shields.io/badge/-Patreon-%23ff424d?style=for-the-badge)](https://www.patreon.com/p4535992)

_better-rolltables_ is Module for FoundryVTT to improve and add functionality to Rollable tables
Implementing for example the Treasure Hoard" Tables from the Dungeon master manual becomes possible!

For every BRT Rolltable there is a specific sheet for manage the many use cases, so make sure to check if you see these before open any issues.

![](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/wiki/img/brt_screen.png)

## Features

- Weight normalization: Generates appropriate weight value to results based on range, as opposed to doing the inverse with base sheet.
- Drag & drop re-ordering: Allows drag & dropping results to re-order them. This involves above weight normalization being called automatically as ordering is based on ranges, and doing it without weights is unnecessarily difficult, so make sure this is intended.
- Text result rich editor: Allows editing a text result in ProseMirror.
- Enhance your RollTables with Drag and Drop, Generate Loot, Encounters and and build your NPC Generator!
- Roll on multiple tables with roll formulas
- Auto create a loot actor to store generated loot
- (REMOVED) Automatically select a random spells when a scroll item is selected
- A table can specify multiple currencies (with roll formulas) to always be awarded
- Adds an option to change the table roll to GM only.
- Adds the option to automatically import rolled items in controlled actors
- Red colored background for broken references to a document on the specific row of the results table
- To roll by percentage, edit a Better Rolltables sheet, open **Results**, and enable **Use percentages for Roll+**. Enter a minimum and maximum for each row in steps of 0.1%. Roll+ rolls 1d1000 and selects one of the rows whose interval includes the roll. If no interval matches, the draw ends with no result and the chat card reports the miss.
- Inline roll for text table result with the prefix `/roll` (e.g. `/roll (1d4)+5`)

### Add some contextual action on the compendium directory

![](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/wiki/img/context_menu_compendium.png)

## Integration with the module [Better Harvesting and Looting](https://github.com/OhhLoz/Harvester)

In the BRT Harvest Rolltable sheet, the "Source Reference" field is the one used by the [Better Harvesting and Looting](https://github.com/OhhLoz/Harvester) module to connect the monster to the rolltable ! So **"Source Reference" === "Name of The Monster"** , and REMEMBER YOU MUST PUT THE NEW ROLLTABLE IN THE BRT COMPENDIUM "better-rolltables.brt-harvest-harvester" or in the Rolltable directory of the world itself (for now).

## NOTE: This module is under maintenance, I have no plans to update or add features. However, I will try to fix any bugs as possible. Any contribution is welcome.

### Intro video (very old now everything is manage from specific sheet)

[![Overview video](https://img.youtube.com/vi/TRg4y0joOKA/0.jpg)](https://www.youtube.com/watch?v=TRg4y0joOKA)

[How to Wiki](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/wiki/Home.md)

## How to use it

### Documentation

At the moment the documentation is in progress, any help on this front is more than welcomed, the module is intuitive enough.

[**Wiki**](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/wiki/Home.md)

## FAQ

**Is there a way to from a rolltable to call another roll table and have it roll 4d4 times?**

The use case you told me is very general, but to roll an inner (or child ) rolltable 4d4 times of you just need to set in the quantity field the string "4d4" and an amount roll of at least 1.

## Api

All informations about the api can be found here [API](https://github.com/p4535992/foundryvtt-better-rolltables/blob/master/wiki/api/api.md)

### Try the bundled Story generator

1. Enable Better Roll Tables and its required modules in your world.
2. Open the **BRT - Story Tables** compendium and import **Random NPC** into the world. The example draws from both **BRT - Story Generators** and **BRT - Story Tables**, so keep both packs accessible.
3. Open the imported roll table, choose **Configure Sheet**, select **BRT - Story Rolltable**, and save. Use **Roll+** to draw a journal and generate the NPC.
4. To write your own generator, create a journal text page. Under `#definition`, write one definition per paragraph, for example `[[2d6]] AS {age}`. Under `#story`, write a paragraph such as `The apprentice is {age} years old.` Use `#storyGM` for text sent to the GM. Drag that page onto a Story roll table and use **Roll+**.

### Harvest checks

On a Harvest table with a configured DC, click **Roll+** and enter the total of your character's skill check, including modifiers. A total equal to the DC succeeds. A lower total yields no item. Macros can supply the total as `options.dc` and the D&D 5e skill identifier as `options.skill`, for example `nat` for Nature.

### Crafting rewards by check total

With Beaver’s Crafting or Mastercrafted active, edit a BRT table and open **Summary**. Set **Crafting check for item rewards** to the step to use (1 for the first check, 2 for the second). Set it to 0 to disable the option. Give the table direct Item results with inclusive ranges. For example, link a common potion at 1–14 and a greater potion at 15–25. The recipe uses the selected check’s total, including modifiers, without rolling the table again.

- **Beaver’s Crafting (D&D 5e)** — Add the table as a recipe output. The selected step can use a skill, ability or tool check. A reroll uses the final total, and a crafting attempt saved for later retains its result.
- **Mastercrafted** — Configure the checks on the recipe. In the recipe book’s edit mode, drag the enabled BRT table into a product slot. Regular items and currencies can share that product. Mastercrafted applies its quantity modifiers and batch size to the selected items.

A failed recipe grants no items. A successful recipe grants all available Item rows matching the total, using their BRT quantities. A gap in the ranges grants nothing from that table. Looking up the reward leaves the rows available for future crafts.

## Development

Generate TypeScript declarations from the JavaScript sources with `npm run types`. Run `npm run types:check` to validate them and `npm run docs` for the HTML reference. The [build guide](build/README.md#javascript-api-declarations-and-reference) includes an integration example.

Use Node.js 24 and run `npm ci`. Build the module with `npm run build` and compile its four compendiums with `npm run pack`. The installable directory is `dist/better-rolltables/`. During development, `npm run watch` preserves existing compendium databases. To launch a local world, copy `foundryconfig.example.json` to `foundryconfig.json`, fill in your Foundry 14 paths and run `npm run link`.

`npm run check` runs the same checks as GitHub Actions. Release packaging compiles clean compendiums from `packs-src/` and writes `module.zip` and `module.json` in isolation. Add a dated entry for the requested version to `CHANGELOG.md` before using the release workflow. The [build guide](build/README.md) lists the available development commands.

Better Roll Tables requires Foundry 14 and Item Piles. BRT uses Foundry's native user queries for GM actions. Item Piles 3.3.4 declares its own dependencies on socketlib and libWrapper. Existing macros use `game.modules.get("better-rolltables").api`, `game.modules.get("better-rolltables").public.API` or `game.betterTables`. The native socket is available at `.api.socket` and `.socket` on the module record. Its `.compat` adapter accepts positional calls.

Players with Observer permission can use **Roll+** on a BRT sheet. Enable **Roll from rolltable contextmenu** in the module settings to also show it in the table directory. Tables with replacement work with the player alone. For a world table without replacement, a connected GM or table owner records the draw. If neither is connected, Roll+ tells the player it is drawing without consuming the result.

A GM can enable **Use Roll+ for table draws** in the module's world settings and reload the world. Hexplorer's exploration events then use Roll+ chat visibility, including GM-only hidden results. Monk's Active Tile Triggers receives the processed results and its **Chat Message** option controls whether it posts its own card.

### Dice So Nice

To see the dice from a Roll+ draw, enable **Enable 3D dice on Roll Tables** in Dice So Nice and enable **Display Roll Formula to Chat** on the table. Roll+ sends the original table dice, visible nested table dice and item quantity dice in the same chat message. For macros that call `table.draw()` or `table.drawMany()`, also enable **Use Roll+ for table draws** and reload the world.

## [Changelog](./CHANGELOG.md)

## Issues

Any issues, bugs, or feature requests are always welcome to be reported directly to the [Issue Tracker](https://github.com/p4535992/foundryvtt-better-rolltables/issues), or using the [Bug Reporter Module](https://foundryvtt.com/packages/bug-reporter/).

## License

- **[Enhanced RollTable Sheet](https://gitlab.com/koboldworks/agnostic/rolltable-sheet)** : [MIT](https://gitlab.com/koboldworks/agnostic/rolltable-sheet/-/blob/main/LICENSE)
- **[sortable](https://gist.github.com/code-boxx/45ebe489b99583dc170564113b1ad24e)** : [Code Boxx](https://gist.github.com/code-boxx/45ebe489b99583dc170564113b1ad24e#file-0-js-sortable-table-md)
- **[Roll Table Importer](https://github.com/ClipplerBlood/roll-table-importer)** : [???]()
- **[Inline Roll Commands](https://github.com/kaelad02/inline-roll-cmd)**: [MIT](https://github.com/kaelad02/inline-roll-cmd/blob/main/LICENSE)

This package is under an [MIT license](LICENSE) and the [Foundry Virtual Tabletop Limited License Agreement for module development](https://foundryvtt.com/article/license/).

## Credit

The module was updated for the 10 by [elizeuangelo](https://github.com/elizeuangelo) on commission and then perfected by [sasquach45932](https://github.com/sasquach45932) with some updates and bug fixing . Finally [p4535992](https://github.com/p4535992) applied some code best practices (module id as prefix of i18n and css rules, etc.) and taking over maintenance of the module.

A special ty to the original authors [Ultrakorne#6240](https://discordapp.com/users/Ultrakorne#6240), [JackPrince#0494](https://discordapp.com/users/JackPrince#0494) and [DanielBöttner](https://github.com/DanielBoettner).

- [code-boxxKoboldworks](https://gitlab.com/koboldworks) and the module [Enhanced RollTable Sheet](https://gitlab.com/koboldworks/agnostic/rolltable-sheet)
- [code-boxx](https://github.com/code-boxx) and the module [sortable](https://gist.github.com/code-boxx/45ebe489b99583dc170564113b1ad24e)
- [ClipplerBlood](https://github.com/ClipplerBlood) and the module [Roll Table Importer](https://github.com/ClipplerBlood/roll-table-importer)
- [kaelad02](https://github.com/kaelad02) and the module [Inline Roll Commands](https://github.com/kaelad02/inline-roll-cmd)
