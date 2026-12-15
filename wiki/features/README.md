# Better Roll Tables features

Each page describes one feature, the controls in Foundry VTT 14.371 and an example to try. The screenshots come from a D&D 5e 6.1.2 world with Item Piles 3.3.4.

> [!IMPORTANT]
> **Item Piles is required.** Better Roll Tables declares `item-piles` as a required module in its manifest, so Foundry does not start the world without it. Item Piles adds the items and currencies drawn by Loot and Harvest tables to actors and item piles. If you use Item Piles 3.3.4, enable **socketlib** and **libWrapper** as well.
>
> | Module | When active | When inactive |
> | --- | --- | --- |
> | [Item Piles](https://github.com/fantasycalendar/FoundryVTT-ItemPiles) | Loot and Harvest results reach actors and item piles, and a merchant populated from a BRT table keeps only the items allowed by its [item filters](item-filters.md). | The world cannot start: the module is a required dependency. |
> | [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) and [socketlib](https://github.com/foundryvtt/socketlib) | Item Piles 3.3.4 uses them for its wrappers and its socket transport. | Item Piles reports missing dependencies and its item transfers do not work. |
> | [Dice So Nice!](https://gitlab.com/riccisi/foundryvtt-dice-so-nice) | Roll+ draws animate the table dice, the nested table dice and the item quantity dice. | Chat cards still show the evaluated formulas. |
> | [Better Harvesting and Looting (Harvester)](https://github.com/OhhLoz/Harvester) | Harvester finds a Harvest table by its **Source Reference**. | Harvest tables still work when you roll the check and click **Roll+** yourself. |
> | [Beaver’s Crafting](https://github.com/AngryBeaver/beavers-crafting) | A recipe check selects an item reward from the table. | The integration setting has no effect. |
> | [Mastercrafted](https://foundryvtt.com/packages/mastercrafted) | A recipe check selects an item reward from the table. | The integration setting has no effect. |
> | [Hexplorer](https://foundryvtt.com/packages/hexplorer) | **Use Roll+ for table draws** defaults to on, so exploration events use Roll+ chat visibility. | Standard table draws are used. |
> | [Monk’s Active Tile Triggers](https://github.com/ironmonk108/monks-active-tiles) | **Use Roll+ for table draws** defaults to on, so the **Roll Table** tile action receives the processed results. | The tile action uses the native draw. |
> | [Quick Insert](https://gitlab.com/fvtt-modules-lab/quick-insert) | Replacing a compendium result updates the item link in chat. | Chat keeps the original link. |

## Sheets

- [Better tables: dice formulas, ranges, nested tables and inline rolls](better-tables.md)
- [Percentage ranges for Roll+](percentage-ranges.md)
- [Loot tables with linked items, quantities and currencies](loot-tables.md)
- [Harvest tables with skill checks, a table DC and dynamic DC](harvest-tables.md)
- [Story tables from journal pages, definitions and GM-only passages](story-tables.md)

## Results and drawing

- [Roll+ workflow, Jump to result and Reset Results](roll-plus.md)
- [Roll+ from the Rollable Tables directory context menu](rolltable-context-menu.md)
- [Player draws with Observer permission and GM-assisted results](player-draws.md)

## Item Piles and rewards

- [Populate Item Piles merchants, loot piles and vaults from a table](item-piles-population.md)
- [Item filters that hide results before the Item Piles population](item-filters.md)
- [Crafting rewards with Beaver’s Crafting and Mastercrafted](crafting-rewards.md)
- [Actor table lists](actor-list.md)

## Integrations and reference

- [Dice So Nice! formulas and 3D dice](dice-so-nice.md)
- [Compendium tools: build a table from a compendium](compendium-tools.md)
- [Harvester, Hexplorer, Monk’s Active Tile Triggers and Quick Insert](module-integrations.md)
- [Bundled compendiums](compendiums.md)
- [Macro and module API](../api/api.md)

The illustrated walkthrough for a first table is in the [user guide](../Home.md).
