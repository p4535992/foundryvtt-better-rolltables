# Roll+ from the Rollable Tables directory context menu

The directory context menu can draw a table without opening its sheet. The entry is optional and off by default.

1. As GM, open **Configure Settings → Better Roll Tables** and enable **Roll from rolltable contextmenu**. The setting applies to the world and does not require a reload.
2. Open **Rollable Tables** in the sidebar and right-click a table you can observe.
3. Choose **Roll+**. The draw uses the table type saved on the table and posts the usual Roll+ chat card.

![The Rollable Tables context menu with Roll+ as the first entry](../img/features/rolltable-context-menu.png)

The entry is visible only when the setting is on and the user has at least **Observer** permission on the table. Players can use it on tables they can observe; a table without replacement still needs a connected GM or table owner to record the draw.

## Repair broken document links

The colored icon beside a table identifies its BRT type (default, Better, Harvest, Loot or Story).

The **L** column shows a green chain when a result links to an existing document and a red broken chain when its target is missing. Plain text results have an empty cell. An orange broken chain beside a table in the Rollable Tables sidebar means at least one of its document links needs attention.

Choose **Relink results** in the sheet or right-click the table in the sidebar. To repair several tables, right-click their folder and choose **Relink results in this folder’s tables**. This processes the editable tables directly inside that folder. Each subfolder has its own command.

The table and folder commands use the original document name to look for a unique exact match after normalizing case, accents, and spacing. Item Piles keeps the custom merchant label configured on the result.

If a relevant compendium index is unavailable, the automatic command leaves rows that need that index for manual review. Click the red icon in **L** to see candidates from available sources. **Partial search** identifies an incomplete list. You can select a document or cancel and try again after the compendium becomes available.

For a result that stays red, click the broken chain in column **L**. The picker compares names in world documents and visible compendiums, using the original document type when available. It handles spelling mistakes, word prefixes and words in a different order. For example, **Potion Healing** lists **Healing Potion** before **Greater Healing Potion**. A search for **Dagger +1** can suggest **Dagger +2**. Select a candidate and choose **Link document** to accept it for that row.

The picker also searches Tagger tags saved on a document, including the prototype token of an Actor. For example, a broken Actor result named **Winterfang** can suggest **Dire Wolf** if its prototype token has the tag **Winterfang**. Name matches appear first. A tag match requires confirmation on that row.

## Related

- [Drag a table onto a token or restock a selection](item-piles-population.md#give-rewards-to-scene-tokens)
- [Roll+ workflow](roll-plus.md)
- [Player draws](player-draws.md)
- [Repair broken document links](relink-results.md)

## Demonstrations

### GM view

![Roll+ from the Rollable Tables directory context menu](../images/gm/rolltable-context-menu.gif)

[Download the GM WebM](../videos/gm/rolltable-context-menu.webm)

### Player view

![The player uses the same context menu entry on an observed table](../images/player/rolltable-context-menu.gif)

[Download the Player WebM](../videos/player/rolltable-context-menu.webm)
