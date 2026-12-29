# Repair broken document links

A result that points to a deleted or renamed document is shown as a broken link. The **L** column and the directory make the problem visible, and the picker restores the link without rebuilding the table.

The colored icon beside a table identifies its BRT type (default, Better, Harvest, Loot or Story).

The **L** column shows a green chain when a result links to an existing document and a red broken chain when its target is missing. Plain text results have an empty cell. On the Results tab, **Next missing link** shows the count and moves focus to the next red chain. Click the chain or press Enter to review candidates for that row. Converting a document result to text removes its saved link. Older text rows with an explicit BRT link keep it when edited. An orange broken chain beside a table in the Rollable Tables sidebar means at least one of its document links needs attention.

1. Open the table. The rows with a missing target show the red chain in **L**.
2. Click the red chain. The picker compares names in world documents and visible compendiums, using the original document type when available. It handles spelling mistakes, word prefixes and words in a different order. For example, **Potion Healing** lists **Healing Potion** before **Greater Healing Potion**. A search for **Dagger +1** can suggest **Dagger +2**.
3. Select a candidate and choose **Link document** to accept it for that row.

Choose **Relink results** in the sheet or right-click the table in the sidebar to repair every row at once. To repair several tables, right-click their folder and choose **Relink results in this folder’s tables**. This processes the editable tables directly inside that folder. Each subfolder has its own command.

The table and folder commands use the original document name to look for a unique exact match after normalizing case, accents, and spacing. Item Piles keeps the custom merchant label configured on the result.

If a relevant compendium index is unavailable, the automatic command leaves rows that need that index for manual review. Click the red icon in **L** to see candidates from available sources. **Partial search** identifies an incomplete list. You can select a document or cancel and try again after the compendium becomes available.

The picker also searches Tagger tags saved on a document, including the prototype token of an Actor. For example, a broken Actor result named **Winterfang** can suggest **Dire Wolf** if its prototype token has the tag **Winterfang**. Name matches appear first. A tag match requires confirmation on that row.

## Related

- [Roll+ from the Rollable Tables directory context menu](rolltable-context-menu.md)
- [Loot tables](loot-tables.md)
- [Roll+ workflow](roll-plus.md)

## Demonstrations

### GM view

![The broken chain in the L column and the picker that restores the link](../images/gm/relink-results.gif)

[Download the GM WebM](../videos/gm/relink-results.webm)

### Player view

![The repaired table draws its linked item in the player chat log](../images/player/relink-results.gif)

[Download the Player WebM](../videos/player/relink-results.webm)
