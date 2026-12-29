# Loot tables with linked items, quantities and currencies

The Loot sheet draws Item documents and currency formulas. Item Piles receives the drawn items and coins and can add them to an actor or an item pile.

1. Choose **BRT - Loot Rolltable**. In **Edit → Results**, drag Item documents from the Items directory or a compendium onto the table. The linked items in the example are a brass compass, a waxed map case and a copper trade token.
2. Give the rows ranges of **1**, **2** and **3**, set the **Roll Formula** to `1d3` in **Summary**, and save. This makes each item equally likely.
3. Switch to **View** and click **Roll+**. The loot card names the drawn item. For a currency result, add a text row such as `/currency 32gp 1d2sp`, extend the formula and ranges to include it, and draw again. Use currency abbreviations supported by Item Piles in your system.

![The Surveyor’s Satchel with three linked Item results, each assigned one face of a d3](../img/foundry-14/loot-table.png)

A linked item can carry a rollable quantity, so one result can award more than one copy. The chat card includes the quantity dice and Dice So Nice! can animate them.

### Using the chat card

With the reroll button enabled in world settings, a GM can reroll from the card. If the warning is enabled, cancelling leaves the table and chat message untouched. A confirmed reroll replaces the displayed draw, including its dice. Inventory delivery is a separate action. A text result such as `/currency 7gp 3sp` displays the evaluated coins once. To label the reward, use a descriptive result name and put the formula in its description.

## Related

- [Populate Item Piles from a table](item-piles-population.md)
- [Item filters](item-filters.md)
- [Crafting rewards](crafting-rewards.md)

## Demonstrations

### GM view

![Roll+ on the Loot sheet with linked items and a currency row](../images/gm/loot-tables.gif)

[Download the GM WebM](../videos/gm/loot-tables.webm)

### Player view

![The loot card with the drawn item and coins in the player chat log](../images/player/loot-tables.gif)

[Download the Player WebM](../videos/player/loot-tables.webm)
