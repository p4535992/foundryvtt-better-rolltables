# Actor table lists

An actor can keep a list of roll tables with a quantity and a table type. The list is stored in the actor flags and can be populated, granted to a target or cleared from one window.

1. Open an actor sheet as GM and click **BRT Actor List** in the sheet header.
2. Drag a roll table onto the drop area, or add it from the list. Set the **Quantity** and choose the table type (Better, Loot, Harvest or Story).
3. Use **Populate** to draw every listed table into the actor, **Grant to target** to send the items to a target, or **Clear** to empty the list.

> [!NOTE]
> **Availability.** The header button is added through Foundry’s legacy actor-sheet header hook. Sheets that use the ApplicationV2 framework, including D&D 5e 6.x, do not emit that hook, so the window is not reachable from their header. The same data and operations are available through the API on every supported system.

## API

| Method | Use |
| --- | --- |
| `addRollTablesToActorList(actor, data, options)` | Adds tables and quantities to the actor list. |
| `retrieveActorList(actor, options)` | Returns the saved list and currencies. |
| `retrieveItemsDataFromRollTableResultActorList(actor, options)` | Draws every listed table and returns the items. |

The list is stored in `flags.better-rolltables.brt-actor-list-roll-table-list` and the currencies in `flags.better-rolltables.brt-actor-list-currencies`. See the [API reference](../api/api.md).

## Related

- [Populate Item Piles from a table](item-piles-population.md)
- [Roll+ workflow](roll-plus.md)
