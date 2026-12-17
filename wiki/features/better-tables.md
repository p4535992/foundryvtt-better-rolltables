# Better tables: dice formulas, ranges and nested results

The Better sheet turns a roll table into an encounter or event table. Each result has a range, the table has a dice formula, and **Roll+** draws from the sheet without leaving the table open.

1. Choose **BRT - Better Rolltable** in **Configure Sheet**. In **Edit → Summary**, give the table a name and a **Roll Formula**. The road encounter example uses `1d4`. Enable **Draw with Replacement** if the same encounter can happen again.
2. Under **Results**, use **Add New Result** to create four text rows. Give each a name, a description and a single-number range from 1 through 4. Save the table and switch to **View**.
3. Open **Jump to result** and choose **The orchard**. Focus moves to the third row so you can read it. You can also use Tab to reach the selector, the arrow keys to choose a row, and Enter to confirm. Browsing the rows leaves them all available.
4. Click **Roll+** to draw. The die determines which encounter appears in chat, independently of the row in focus.

![Encounters on the North Road with the third row, The orchard, in focus and Roll+ in the footer](../img/foundry-14/better-draw.png)

## Long result names

A result name is never clipped. In **Edit → Results** a long name wraps on as many lines as it needs and the row grows with it; in **View** the same text stays readable next to the drawn range.

![A long result name wrapped on three lines in the Edit results row](../img/features/rolltable-sheet-wrap.png)

## Inline rolls and nested tables

A text result can evaluate dice. Enter `/roll (1d4)+5` to generate a number from 6 to 9 at draw time. A result can also link to another roll table: a nested result with a BRT quantity of `4d4` draws from the child table that many times. The chat card keeps the evaluated dice for the nested draw and for the item quantities, so Dice So Nice! can animate them.

## Related

- [Percentage ranges](percentage-ranges.md)
- [Roll+ workflow](roll-plus.md)
- [Dice So Nice! formulas](dice-so-nice.md)
- [Item filters](item-filters.md)

## Demonstrations

### GM view

![Jump to result focuses a row and Roll+ draws the encounter](../images/gm/better-tables.gif)

[Download the GM WebM](../videos/gm/better-tables.webm)

### Player view

![The drawn encounter appears in the player chat log](../images/player/better-tables.gif)

[Download the Player WebM](../videos/player/better-tables.webm)
