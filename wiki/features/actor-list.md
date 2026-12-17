# Actor table lists

An actor can keep a list of roll tables with a quantity and a table type. The list is stored in the actor flags and can be populated, granted to a target or cleared from one window.

1. Open an actor sheet as GM and click **BRT Actor List** in the sheet header.
2. Drag a roll table onto the drop area, or add it from the list. Set the **Quantity** and choose the table type (Better, Loot, Harvest or Story).
3. Use **Populate** to draw every listed table into the actor, **Grant to target** to send the items to a target, or **Clear** to empty the list.

> [!NOTE]
> **Availability.** The header button is added through Foundry’s legacy actor-sheet header hook. Sheets that use the ApplicationV2 framework, including D&D 5e 6.x, do not emit that hook, so the window is not reachable from their header. The same data and operations are available through the API on every supported system.

## Populate on token placement

The **Auto-populate actor lists on placement** world setting is off by default. When a GM places a token whose actor is not an Item Piles pile and has an actor list, the module draws every listed table and adds the items to the actor. The token flag `better-rolltables.brt-auto-populated` includes or excludes a single token, and `better-rolltables.brt-auto-populated-at` prevents a second run; the same flags control the Item Piles population. `api.autoPopulateActorList` runs the actor list path and `api.autoPopulateToken` chooses the Item Piles tables for a pile and the actor list for every other actor. The `removeExistingActorItems` option clears the actor's existing items before adding the rolled ones; it requires a token target. The currencies saved in the actor list are added too; pass `addCurrencies: false` to skip them. The `brtTypes` option restricts the table types, for example `['none', 'better', 'loot']`, and `unlinkToken` unlinks the token before adding so a linked token keeps its own rolled inventory. An unlinked token keeps the rolled items on its synthetic actor; a linked token shares the base actor's inventory.

## API

| Method | Use |
| --- | --- |
| `addRollTablesToActorList(actor, data, options)` | Adds tables and quantities to the actor list. |
| `retrieveActorList(actor, options)` | Returns the saved list and currencies. |
| `retrieveItemsDataFromRollTableResultActorList(actor, options)` | Draws every listed table and returns the items. |
| `autoPopulateActorList(target, options)` | Draws the actor list and adds the items to the actor. |
| `autoPopulateToken(target, options)` | Uses the Item Piles tables for a pile and the actor list for every other actor. |

The list is stored in `flags.better-rolltables.brt-actor-list-roll-table-list` and the currencies in `flags.better-rolltables.brt-actor-list-currencies`. See the [API reference](../api/api.md).

## Related

- [Populate Item Piles from a table](item-piles-population.md)
- [Roll+ workflow](roll-plus.md)

## Demonstrations

### GM view

![Populate draws the actor list tables into the character inventory](../images/gm/actor-list.gif)

[Download the GM WebM](../videos/gm/actor-list.webm)

### Player view

![The rolled items in the player character inventory](../images/player/actor-list.gif)

[Download the Player WebM](../videos/player/actor-list.webm)
