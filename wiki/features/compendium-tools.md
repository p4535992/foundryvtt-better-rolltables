# Compendium tools: build a table from a compendium

A compendium can become a roll table without exporting its documents by hand. The option is in the compendium context menu and in the API.

1. Open **Compendium Packs** in the sidebar and right-click a compendium.
2. Choose **BRT Generate rolltable.** to create a table from every entry, or **BRT [BETA] Generate rolltable with Filters (Dnd5e Only).** to choose what to include.
3. In the filter dialog, pick the compendium, the item types, the spell levels and the rarity, and add a name filter or a custom filter. Click **OK** to create the table.

![The compendium to roll table dialog with the item type, spell level and rarity filters](../img/features/compendium-to-rolltable.png)

![The compendium context menu with the BRT generation entries](../img/context_menu_compendium.png)

The optional **Roll compendium as rolltable** entry draws the compendium directly. Enable **Add Roll+ on compendium contextmenu** in the module settings to show it.

## API

| Method | Use |
| --- | --- |
| `createRollTableFromCompendium(inAttributes)` | Creates a table from the named compendium. Entries with zero weight are excluded. |
| `compendiumToRollTableWithDialog(compendiumName, options)` | Opens the filter dialog. |
| `compendiumToRollTableWithDialogSpecialCaseHarvester()` | Builds Harvest tables from the Harvester compendium. |

The filter examples use the current D&D 5e property paths (`system.rarity` and `system.type.value`), so copying them does not produce an empty table. See the [API reference](../api/api.md).

## Related

- [Bundled compendiums](compendiums.md)
- [Harvest tables](harvest-tables.md)
- [Module integrations](module-integrations.md)
