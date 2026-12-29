# Restock scene tokens from a table

Only Game Masters and Assistant Game Masters can use **Restock tokens**. The table sheet shows this button when at least one selected token has an actor and you have Owner permission for that token. The button follows the current selection. Confirming a delivery rolls the table and adds the items and optional coins to the eligible tokens.

1. Right-click a token and choose **Restock from token** (the open-box icon). The chooser keeps tables configured in Item Piles or the actor’s BRT table list alongside suggestions based on the token and actor names. Name suggestions show world tables first, then matches from readable compendiums. The search field accepts approximate names and Tagger tags. Each match includes its source. Other eligible tables are listed under the world or their pack name.
2. Pick the table, review the token and the options, then confirm. **Add the rolled quantity** adds the draw to existing stock; **Top up to the rolled quantity** adds only the shortfall. For a draw of three potions, a token with two receives one in top-up mode.
3. Clear **Unlink from actor before restocking** to deliver to the shared actor inventory. Leave it checked to detach the token first and keep its own rolled inventory.

Drag a RollTable from the sidebar or a compendium onto a token on the scene to open the same dialog for that token, even if other tokens are selected. Closing the dialog cancels the drop. To restock several tokens, select them on the canvas and choose **Restock tokens** in the BRT table sheet, the table’s sidebar context menu or an Item Piles merchant, pile and vault window.

You can also drop the table onto an open Item Piles inventory, merchant or vault. The dialog targets the token that opened that window. When the window was opened directly from a world actor, the dialog names that actor as the inventory owner. A Loot table dropped on a pile starts with **Also add the rolled currencies** selected. Confirm to deliver items and currencies together, or clear the checkbox for items only. Dropping the same table again opens a new confirmation for another draw.

With tokens from different actors selected, enable **Choose a table per group** to see a searchable selector for each base actor. For three wolves and a bandit, you can assign **Wolf harvest** to the wolves and leave the bandit on the common **Bandit loot** table. Each group has its own suggestions. The **Unlink** choice determines whether each wolf rolls separately or the linked wolves share one draw.

Selected tokens linked to the same actor appear in one row with their names, count and an **Unlink from actor before restocking** checkbox. BRT checks required actor values, prepares the draw and checks the stock before detaching a token for delivery or conversion. A missing challenge rating, failed draw or empty delivery leaves the token linked when no conversion is requested.

Each token with inventory tables configured in Item Piles shows their names beside its controls. An unavailable table appears with its saved reference. For example, a merchant linked to **Carpenter’s stock** can receive one delivery from **Winter supplies** and keep **Carpenter’s stock** for future Item Piles rolls. The notice follows the **Unlink** checkbox when a token has its own configuration.

Conversion starts off. With **Unlink** checked, each token has its own **Convert to Item Pile** checkbox and type dropdown. With **Unlink** cleared, the first token’s controls become the group controls and show the number of selected tokens. Conversion runs after inventory delivery.

Enable the currency checkbox to credit rolled coins, including draws from currency-only tables. The GM chat card identifies the token used for the draw and shows the quantities added. Restocking uses the table’s ranges, quantities and [item filters](item-filters.md), including when a parent draws a Harvest table. To resolve a character’s harvesting attempt against a skill or DC, use **Roll+** on the Harvest sheet.

## Related

- [Populate Item Piles from a table](item-piles-population.md)
- [Auto-populate on placement](auto-populate-on-placement.md)
- [Item filters](item-filters.md)
- [Harvest tables](harvest-tables.md)

## Demonstrations

### GM view

![Right-click a token, choose the table and confirm the delivery](../images/gm/restock-tokens.gif)

[Download the GM WebM](../videos/gm/restock-tokens.webm)

### Player view

![The delivered items in the player character inventory](../images/player/restock-tokens.gif)

[Download the Player WebM](../videos/player/restock-tokens.webm)
