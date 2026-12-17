# Item filters before the Item Piles population

Item filters hide the results that do not satisfy a condition before they become items. A merchant populated from a table keeps only the matching items, without a macro.

1. Open a Better, Loot, Harvest or Story table in **Edit → Summary** and click **Configure item filters**.
2. Add a row and fill **Property path**, **Operator** and **Value**. Keep **On** checked to apply the row, and check **Not** to hide the items that match the condition instead of the ones that do not.
3. Use the list button next to the path to open the property picker. It lists the result flags and the properties of the first item the saved results resolve to, each with a sample value, so the path does not have to be typed from memory and the table is not rolled. An array also lists its first entry with the index, for example `system.rarities[0]`.
4. The dialog shows the resulting rule (`A AND NOT B`) and warns when two active rows exclude each other. Click **Save filters**.

![The item filters dialog with one active condition and the resulting rule](../img/features/item-filters-dialog.png)

![The property picker with the table result flags and their sample values](../img/features/item-filters-picker.png)

A long path or value wraps inside its field, so the whole string stays readable without widening the dialog.

![A long property path and a long value wrapped over several lines](../img/features/item-filters-wrap.png)

The **Operator** list is sized on its selected label, so the full text stays visible, and the same label is also available as a tooltip; a native select cannot wrap.

A path can point to a result flag (for example `flags.better-rolltables.brt-skill-value`) or to an item property (for example `system.rarity`, stored as the `system.rarities` array on D&D 5e 6.x). An array entry is read in bracket notation, such as `system.rarities[0].type` or `system["rarities"][0]`.

## Operators and values

| Operator | Matches when |
| --- | --- |
| `eq`, `neq` | The value is equal or not equal. |
| `lt`, `lte`, `gt`, `gte` | The value is lower, lower or equal, greater, greater or equal. |
| `in`, `nin` | The value is in, or not in, a comma separated list. |
| `includes` | An array contains any entry of a comma separated list, or a text contains any entry. |
| `exists` | The property exists, or does not exist with **Not**. |

Values are compared by type: `true`/`false` are booleans, numeric text is a number and text ignores case. Every entry of a list is trimmed. `includes` on a text is a substring match, not an equality check.

## How the filter is applied

The filter runs before the conversion. A rejected draw is drawn again, up to 20 extra draws, so the table still returns the requested number of results instead of a filtered subset. A path is read on the drawn result first and on the resolved item as a fallback; `scope: "result"` or `scope: "item"` skips the fallback. An unknown operator or an incomplete row keeps the result. A row can be stored with `enabled: false` or inverted with `negate: true`.

The filters apply to inventory population through Item Piles and **Restock tokens**. A restock chat card shows the accepted delivery. Standalone Roll+ chat draws use the full table. Filters are saved in the `brt-item-filters` flag of the selected table. The picker lists the first entry of an array. Type a higher index by hand.

## API

`retrieveItemsDataFromRollTableResult` and `retrieveItemsDataFromRollTableResultSpecialHarvester` accept an `itemFilters` option with the same rows. When the option is omitted, the `brt-item-filters` flag of the table is used. See the [API reference](../api/api.md).

## Related

- [Populate Item Piles from a table](item-piles-population.md)
- [Loot tables](loot-tables.md)
- [Harvest tables](harvest-tables.md)

## Demonstrations

### GM view

![The filter dialog, the property picker and the saved condition on the sheet](../images/gm/item-filters.gif)

[Download the GM WebM](../videos/gm/item-filters.webm)

### Player view

![The shared table without the GM-only filter control](../images/player/item-filters.gif)

[Download the Player WebM](../videos/player/item-filters.webm)
