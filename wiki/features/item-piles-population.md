# Populate Item Piles merchants, loot piles and vaults from a table

Better Roll Tables converts the drawn rows into Item Piles item data. A merchant, a loot pile or a vault can then receive the items and the currencies of a Loot or Harvest table.

1. Build a Loot or Harvest table with linked Item results and, if you need coins, a currency row such as `/currency 32gp 1d2sp`.
2. Open the merchant or pile in Item Piles and use the table as its item source. Item Piles calls the BRT API and adds the converted rows to the actor or pile.
3. Draw or populate again to add more items. The module stacks repeated rows with the Item Piles quantity attribute, and the chat card names the items that were added.

![The Surveyor’s Satchel, a Loot table whose results become Item Piles items](../img/foundry-14/loot-table.png)

## Item filters

A merchant populated from a table can keep only the items allowed by the table’s [item filters](item-filters.md). The filter runs before the conversion, so a rejected draw is drawn again and the merchant still receives the requested number of results.

## API

| Method | Use |
| --- | --- |
| `retrieveItemsDataFromRollTableResult(table, options)` | Returns the drawn rows as Item Piles item data. |
| `retrieveItemsDataFromRollTableResultSpecialHarvester(table, options)` | The same conversion for a Harvester table. |
| `addRollTableItemsToActor(table, actor, options)` | Draws the table and adds the items to an actor. |

The `itemFilters` option applies the same conditions as the dialog. `rollsAmount` or `timesToRoll` sets how many times the table is drawn. See the [API reference](../api/api.md).

## Related

- [Loot tables](loot-tables.md)
- [Harvest tables](harvest-tables.md)
- [Item filters](item-filters.md)
