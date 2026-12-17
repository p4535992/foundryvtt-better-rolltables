# Populate Item Piles merchants, loot piles and vaults from a table

Better Roll Tables converts the drawn rows into Item Piles item data. A merchant, a loot pile or a vault can then receive the items and the currencies of a Loot or Harvest table.

1. Build a Loot or Harvest table with linked Item results and, if you need coins, a currency row such as `/currency 32gp 1d2sp`.
2. Open the merchant or pile in Item Piles and use the table as its item source. Item Piles calls the BRT API and adds the converted rows to the actor or pile.
3. Draw or populate again to add more items. The module stacks repeated rows with the Item Piles quantity attribute, and the chat card names the items that were added.

![The Surveyor’s Satchel, a Loot table whose results become Item Piles items](../img/foundry-14/loot-table.png)

## Give rewards to scene tokens

Only Game Masters and Assistant Game Masters can use **Restock tokens**. Drag a RollTable from the sidebar or a compendium onto a token on the scene to open the dialog for that token, even if other tokens are selected. Review the token name and options, then confirm to roll and update its inventory. Closing the dialog cancels the drop.

To start from one token, right-click it and choose **Restock from token** (the open-box icon). The chooser keeps tables configured in Item Piles or the actor’s BRT table list alongside suggestions based on the token and actor names. Name suggestions show world tables first, then matches from readable compendiums. Other eligible tables are listed under the world or their pack name. Choose a compendium table to roll it directly, including its linked child tables. Each option shows the table type and its collection. The GM’s three recent choices for that recipient or matching parent are held in memory during the session.

For example, create a Better table named **Carpenter** and link two Loot tables, **Timber** and **Tools**, as results. The token **Ada the Carpenter** can use **Carpenter** to draw with the parent’s weights and quantities, or **↳ Tools** to draw directly from that child. A **Wolf** table can link Harvest tables in the same way. Suggestions include Better, Loot and Harvest tables, plus standard tables that link to items or tables or award currency. Story tables are omitted from this picker.

Tag **Ada** and the **Workshop stock** table with the same Tagger tag, such as `carpenter`. The table then appears with **Shared tags · carpenter**. BRT reads tags from the token, actor and prototype token and checks tables in the world and readable compendiums. Type a name, tag, table type or collection in the search field to narrow the list.

To restock several tokens, select them on the canvas and choose **Restock tokens** in the BRT table sheet or the table’s sidebar context menu. Starting from a table or dropping it on a token preselects that table. You can choose an alternative for this delivery. Item Piles merchant, pile and vault windows offer the same chooser. Ordinary monsters and NPCs can receive inventory directly and keep their current token type.

With tokens from different actors selected, enable **Choose a table per group** to see a searchable selector for each base actor. For three wolves and a bandit, you can assign **Wolf harvest** to the wolves and leave the bandit on the common **Bandit loot** table. Each group has its own suggestions. The **Unlink** choice determines whether each wolf rolls separately or the linked wolves share one draw. Restocking uses the table’s ranges, quantities and item filters, including when a parent draws a Harvest table. To resolve a character’s harvesting attempt against a skill or DC, use **Roll+** on the Harvest sheet.

Selected tokens linked to the same actor appear in one row with their names, count and an **Unlink from actor before restocking** checkbox. Leave it checked to roll independently for each inventory. BRT checks required actor values, prepares the draw and checks the stock before detaching a token for delivery or conversion. A missing challenge rating, failed draw or empty delivery leaves the token linked when no conversion is requested. Clear the checkbox to roll once for the actor’s shared inventory using the first listed token. Each already-unlinked token receives its own draw.

Each token with inventory tables configured in Item Piles shows their names beside its controls. An unavailable table appears with its saved reference. For example, a merchant linked to **Carpenter’s stock** can receive one delivery from **Winter supplies** and keep **Carpenter’s stock** for future Item Piles rolls. The notice follows the **Unlink** checkbox when a token has its own configuration. A token with no tables of its own keeps the actor’s table settings when detached.

Conversion starts off. With **Unlink** checked, each token has its own **Convert to Item Pile** checkbox and type dropdown. With **Unlink** cleared, the first token’s controls become the group controls and show the number of selected tokens. The choice applies to those tokens and their shared actor. Switching back restores the individual controls. The dropdown includes the types registered by Item Piles and its extensions. Conversion runs after inventory delivery.

Choose **Add the rolled quantity** to add the draw to existing stock, or **Top up to the rolled quantity** to add only the shortfall. For a draw of three potions, a token with two receives one in top-up mode. A token with four keeps all four. BRT recognizes items by their source UUID even when they have a commercial name. Enable the currency checkbox to credit rolled coins, including draws from currency-only tables. The GM chat card identifies the token used for the draw and shows the quantities added.

For an existing Item Piles merchant, these same modes are labeled **Generate new stock** and **Replenish assortment**. Both use a fresh draw. An item absent from the new draw keeps its current quantity. If several tokens are selected, the merchant labels appear when all the targets are merchants.

Two rows can sell the same source item under different commercial names. For example, **Spear of Dawn** and **Spear of Dusk** keep separate stock counts even when both link to the same spear UUID. Replenishing one variant counts the inventory stacks for that variant.

In edit mode on a BRT sheet, choose the coin icon beside a result to configure its currency. Enter a fixed amount or a dice formula for each Item Piles denomination. A linked item can award both the item and coins. The row formulas roll once when the row is selected, independently of its item quantity, and add to any table-wide currency.

When a parent draws a child table, each successful child draw contributes its table-wide currency. A child awarding 5 gp on the table and 2 sp on the selected row delivers both amounts through the parent. A quantity of three on the item row gives three items and one currency award for that draw.

The D&D 5e Loot compendium includes **Individual Treasure By CR**. With selected tokens it reads each actor’s challenge rating and draws the corresponding d100 table (CR 0–4, 5–10, 11–16 or 17+). The four tier tables can also be used directly for any token. Their ranges and currency formulas follow the [D&D 5e defaults in DFreds Pocket Change](https://github.com/DFreds/dfreds-pocket-change/blob/main/src/ts/treasure-table.ts).

## Item filters

A merchant populated from a table can keep only the items allowed by the table’s [item filters](item-filters.md). The filter runs before the conversion, so a rejected draw is drawn again and the merchant still receives the requested number of results.

**Restock tokens** uses the filters on the selected table, including when a GM drops the table onto a token or assigns a different table to each group. Up to 20 extra draws fill rejected slots. The chat card and inventory use the accepted results. Currency-only text rows remain eligible, and retries cannot multiply the selected table’s currency bonus.

## Auto-populate on placement

A GM can fill a pile as soon as its token is placed on the canvas. Enable **Auto-populate item piles on placement** in **Configure Settings → Better Roll Tables**. When the GM creates a token whose Item Piles data has population tables, BRT rolls them and adds the results to the pile.

The token flag `better-rolltables.brt-auto-populated` decides per token:

| Value | Effect |
| --- | --- |
| `true` | The token is populated even when the setting is off. |
| `false` | The token is not populated even when the setting is on. |
| absent | The token follows the setting. |

Set the flag on the prototype token to apply the choice to every token of that actor, or on a placed token to change only that token. After a successful run the module writes `better-rolltables.brt-auto-populated-at`; the same token is not populated twice. Remove that timestamp and call `api.autoPopulateItemPile(token, { force: true })` to populate it again.

Foundry designates one active GM to handle each placement. An Assistant Game Master can handle it when they are the only GM online. An unlinked token keeps the rolled inventory on its synthetic actor, so each placement can have its own contents; a linked token shares the inventory of the base actor. BRT accepts both current table UUIDs and legacy world table IDs. A token with no available table stays linked and can be populated after the GM fixes its settings. Both Item Piles population modes are supported: `timesToRoll` draws the table the configured number of times, while `addAll` adds every configured result with its own quantity formula. Pass `unlinkToken: true` to unlink the token before adding the items, so a linked token keeps its own rolled inventory; combine it with `removeExistingActorItems: true` to replace the token's inventory.

For a standard actor that is not an item pile, `api.autoPopulateToken` uses the [actor table list](actor-list.md) instead; the same opt-in flags apply.

## API

| Method | Use |
| --- | --- |
| `retrieveItemsDataFromRollTableResult(table, options)` | Returns the drawn rows as Item Piles item data. |
| `retrieveItemsDataFromRollTableResultSpecialHarvester(table, options)` | The same conversion for a Harvester table. |
| `addRollTableItemsToActor(table, actor, options)` | Draws the table and adds the items to an actor. |
| `autoPopulateItemPile(target, options)` | Rolls the population tables of a pile and adds the results; `force` ignores the opt-in flag and the completed marker. |
| `autoPopulateToken(target, options)` | Uses the pile tables for an item pile and the actor list for every other actor. |

A cancelled item delivery returns `skipped: true`, `reason: "items-cancelled"`, and an empty `items` array. The next eligible attempt can retry. If the items arrived and Item Piles cancels the coins, the result contains the delivered items and `reason: "currency-cancelled"`. Calling the population action again pays the outstanding currency once. A retry with `addCurrencies: false` leaves the payment pending. Completion is recorded after payment. If the token was relinked, use `unlinkToken: true` to resume a payment to its original local inventory. A different actor or an incompatible inventory choice returns `inventory-changed` and keeps the payment pending. For older pending payments on linked tokens, explicitly choose `unlinkToken: true` for the local inventory or `false` for the shared actor. Concurrent calls for the same target return `in-progress` while the active GM finishes the delivery.

The `itemFilters` option applies the same conditions as the dialog. `rollsAmount` or `timesToRoll` sets how many times the table is drawn. See the [API reference](../api/api.md).

## Related

- [Loot tables](loot-tables.md)
- [Harvest tables](harvest-tables.md)
- [Item filters](item-filters.md)
