# Player draws with Observer permission

Players with **Observer** permission can use **Roll+** on a BRT sheet. A table with **Draw with Replacement** works with the player alone.

1. Give the player **Observer** permission on the table.
2. With **Draw with Replacement** enabled, the player opens the table in **View** and clicks **Roll+**. The draw needs no TableResult update.
3. On a world table without replacement, a connected GM or the table owner records the draw for everyone. If neither is connected, Roll+ tells the player it is drawing without consuming the result, so the row stays available.
4. A GM can use **Reset Results** to make previously drawn rows available again.

![A player’s table sheet with Roll+ in the footer](../img/features/player-rollplus.png)

![The Roll+ chat card produced by the player draw](../img/features/player-draw.png)

Hidden results and repeated clicks are handled by the module: hidden draws go to the GM, and a second click while a draw is running does not create a duplicate card.

## Item filters

The [item filters](item-filters.md) configured by the GM apply to the Item Piles population, not to the Roll+ card. A player cannot edit the filters: the **Configure item filters** control appears only on an editable sheet.

## Related

- [Roll+ workflow](roll-plus.md)
- [Roll+ from the directory context menu](rolltable-context-menu.md)
- [Item filters](item-filters.md)

## Demonstrations

### GM view

![The table shared with the players as Observer](../images/gm/player-draws.gif)

[Download the GM WebM](../videos/gm/player-draws.webm)

### Player view

![The player opens the shared table and draws with Roll+](../images/player/player-draws.gif)

[Download the Player WebM](../videos/player/player-draws.webm)
