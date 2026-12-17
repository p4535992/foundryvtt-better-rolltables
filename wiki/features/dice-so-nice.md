# Dice So Nice! formulas and 3D dice

Roll+ sends the dice of the table, of the nested tables and of the item quantities in the same chat message, so Dice So Nice! can animate them.

1. In **Dice So Nice!**, enable **Enable 3D dice on Roll Tables**.
2. On the BRT table, enable **Display Roll Formula to Chat**.
3. Draw with **Roll+**. The card shows the formula and the module sends the original table dice, the visible nested table dice and the item quantity dice together.

![A Roll+ card with the table formula and the drawn result](../img/foundry-14/better-draw.png)

For macros that call `table.draw()` or `table.drawMany()`, also enable **Use Roll+ for table draws** and reload the world. The setting routes those draws through Roll+, so they carry the same dice and visibility.

## Related

- [Roll+ workflow](roll-plus.md)
- [Better tables](better-tables.md)
- [Module integrations](module-integrations.md)

## Demonstrations

### GM view

![Display Roll Formula to Chat on the table and the Roll+ card with the formula](../images/gm/dice-so-nice.gif)

[Download the GM WebM](../videos/gm/dice-so-nice.webm)

### Player view

![The Roll+ card with the evaluated formula in the player chat log](../images/player/dice-so-nice.gif)

[Download the Player WebM](../videos/player/dice-so-nice.webm)
