# Auto-populate on placement

A GM can fill a pile as soon as its token is placed on the canvas. Enable **Auto-populate item piles on placement** in **Configure Settings → Better Roll Tables**. When the GM creates a token whose Item Piles data has population tables, BRT rolls them and adds the results to the pile.

For example, configure a merchant with a Loot table that awards `1d6gp` and an item row that awards `4sp`. Placing the merchant gives it the selected item, the rolled gold and four silver from that row. A table containing only currency can also fill a pile. In Item Piles’ **Add All** mode, each selected row contributes its currency once, regardless of the item quantity. Use `addCurrencies: false` in the API to deliver items alone.

Drawing an Actor result from another RollTable has no effect on that actor’s inventory. Placing the actor’s token on the scene triggers auto-population.

The token flag `better-rolltables.brt-auto-populated` decides per token:

| Value | Effect |
| --- | --- |
| `true` | The token is populated even when the setting is off. |
| `false` | The token is not populated even when the setting is on. |
| absent | The token follows the setting. |

Set the flag on the prototype token to apply the choice to every token of that actor, or on a placed token to change only that token. After a successful run the module writes `better-rolltables.brt-auto-populated-at`; the same token is not populated twice. Remove that timestamp and call `api.autoPopulateItemPile(token, { force: true })` to populate it again.

Foundry designates one active GM to handle each placement. An Assistant Game Master can handle it when they are the only GM online. An unlinked token keeps the rolled inventory on its synthetic actor, so each placement can have its own contents; a linked token shares the inventory of the base actor. BRT accepts both current table UUIDs and legacy world table IDs. A token with no available table stays linked and can be populated after the GM fixes its settings. Both Item Piles population modes are supported: `timesToRoll` draws the table the configured number of times, while `addAll` adds every configured result with its own quantity formula. Pass `unlinkToken: true` to unlink the token before adding the items, so a linked token keeps its own rolled inventory; combine it with `removeExistingActorItems: true` to replace the token's inventory.

For a standard actor that is not an item pile, the **Auto-populate actor lists on placement** setting uses the [actor table list](actor-list.md) instead; the same opt-in flags apply.

## Related

- [Populate Item Piles from a table](item-piles-population.md)
- [Restock scene tokens from a table](restock-tokens.md)
- [Actor table lists](actor-list.md)

## Demonstrations

### GM view

![Placing a pile token fills it with the rolled items on the spot](../images/gm/auto-populate-on-placement.gif)

[Download the GM WebM](../videos/gm/auto-populate-on-placement.webm)

### Player view

![The same pile opened from the token on the player client](../images/player/auto-populate-on-placement.gif)

[Download the Player WebM](../videos/player/auto-populate-on-placement.webm)
