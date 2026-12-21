# Populate Item Piles merchants, loot piles and vaults from a table

Better Roll Tables converts the drawn rows into Item Piles item data. A merchant, a loot pile or a vault can then receive the items and the currencies of a Loot or Harvest table.

1. Build a Loot or Harvest table with linked Item results and, if you need coins, a currency row such as `/currency 32gp 1d2sp`.
2. Open the merchant or pile in Item Piles and use the table as its item source. Item Piles calls the BRT API and adds the converted rows to the actor or pile.
3. Draw or populate again to add more items. The module stacks repeated rows with the Item Piles quantity attribute, and the chat card names the items that were added.

![The Surveyor’s Satchel, a Loot table whose results become Item Piles items](../img/foundry-14/loot-table.png)

## Give rewards to scene tokens

**Restock tokens** rolls a table and adds the items and coins to the selected scene tokens, from the token HUD, a table dropped on a token or a multi-token selection. The chooser, the per-group tables, the unlink and conversion options and the add or top-up modes are described in [Restock scene tokens from a table](restock-tokens.md).

## Item filters

A merchant populated from a table can keep only the items allowed by the table’s [item filters](item-filters.md). The filter runs before the conversion, so a rejected draw is drawn again and the merchant still receives the requested number of results.

**Restock tokens** uses the filters on the selected table, including when a GM drops the table onto a token or assigns a different table to each group. Up to 20 extra draws fill rejected slots. The chat card and inventory use the accepted results. Currency-only text rows remain eligible, and retries cannot multiply the selected table’s currency bonus.

## Auto-populate on placement

The **Auto-populate item piles on placement** setting fills a pile as soon as its token is placed. The token opt-in flags, the unlink and replace options and the API calls are described in [Auto-populate on placement](auto-populate-on-placement.md).

## API

| Method | Use |
| --- | --- |
| `retrieveItemsDataFromRollTableResult(table, options)` | Returns the drawn rows as Item Piles item data. |
| `retrieveItemsDataFromRollTableResultSpecialHarvester(table, options)` | The same conversion for a Harvester table. |
| `addRollTableItemsToActor(table, actor, options)` | Draws the table and adds the items to an actor. |
| `autoPopulateItemPile(target, options)` | Rolls the population tables of a pile and adds the results; `force` ignores the opt-in flag and the completed marker. |
| `autoPopulateToken(target, options)` | Uses the pile tables for an item pile and the actor list for every other actor. |

Passing an actor to auto-population with `removeExistingActorItems: true` returns `token-required` before drawing. Pass the scene token to replace its inventory. If Foundry cancels a requested unlink, the call returns `inventory-changed` before delivering items or coins.

A cancelled item delivery returns `skipped: true`, `reason: "items-cancelled"`, and an empty `items` array. The next eligible attempt can retry. If the items arrived and Item Piles cancels the coins, the result contains the delivered items and `reason: "currency-cancelled"`. Calling the population action again pays the outstanding currency once. A retry with `addCurrencies: false` leaves the payment pending. Completion is recorded after payment. If the token was relinked, use `unlinkToken: true` to resume a payment to its original local inventory. A different actor or an incompatible inventory choice returns `inventory-changed` and keeps the payment pending. For older pending payments on linked tokens, explicitly choose `unlinkToken: true` for the local inventory or `false` for the shared actor. Concurrent calls for the same target return `in-progress` while the active GM finishes the delivery.

The `itemFilters` option applies the same conditions as the dialog. `rollsAmount` or `timesToRoll` sets how many times the table is drawn. See the [API reference](../api/api.md).

## Related

- [Loot tables](loot-tables.md)
- [Harvest tables](harvest-tables.md)
- [Item filters](item-filters.md)
- [Restock scene tokens from a table](restock-tokens.md)
- [Auto-populate on placement](auto-populate-on-placement.md)

## Demonstrations

### GM view

![Populate Items rolls the configured BRT table into the merchant stock](../images/gm/item-piles-population.gif)

[Download the GM WebM](../videos/gm/item-piles-population.webm)

### Player view

![The merchant window opened from the same pile on the player client](../images/player/item-piles-population.gif)

[Download the Player WebM](../videos/player/item-piles-population.webm)
