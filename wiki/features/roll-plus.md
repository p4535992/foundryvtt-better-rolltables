# Roll+ workflow, Jump to result and Reset Results

**Roll+** draws from the table sheet and posts the result in chat. Browsing the rows first does not consume them, so you can read the possible results before you draw.

1. Open a BRT table in **View**. Hover over **Draw Result** for the native Foundry draw or **Roll+** for the BRT draw. GMs and assistant GMs also see **Restock Tokens** when they select an owned token with an actor. It opens a confirmation dialog for inventory delivery.
2. Use **Jump to result** to move the focus to a row. Tab reaches the selector, the arrow keys choose a row and Enter confirms. The rows stay available.
3. Click **Roll+**. The chat card names the table, shows the drawn result and keeps the evaluated dice.
4. A GM can use **Reset Results** to make previously drawn rows available again. **Draw with Replacement** on an editable table lets the same result appear more than once.

![Encounters on the North Road with The orchard in focus and Roll+ in the footer](../img/foundry-14/better-draw.png)

## Draws from macros and other modules

The **Use Roll+ for table draws** world setting routes single and multiple draws from macros and other modules through Roll+. Silent draws return the results to the caller. The setting defaults to on when Hexplorer or Monk’s Active Tile Triggers is active, and it respects the GM’s saved choice. A GM can change it and reload the world.

## Related

- [Better tables](better-tables.md)
- [Percentage ranges](percentage-ranges.md)
- [Roll+ from the directory context menu](rolltable-context-menu.md)
- [Player draws](player-draws.md)

## Demonstrations

### GM view

![Roll+ marks the drawn row and Reset Results makes every row available again](../images/gm/roll-plus.gif)

[Download the GM WebM](../videos/gm/roll-plus.webm)

### Player view

![Both draws arrive in the player chat log](../images/player/roll-plus.gif)

[Download the Player WebM](../videos/player/roll-plus.webm)
