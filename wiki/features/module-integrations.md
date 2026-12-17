# Harvester, Hexplorer, Monk’s Active Tile Triggers and Quick Insert

Better Roll Tables works with other modules at runtime. Each integration is optional; the module keeps working when the other module is absent.

## Better Harvesting and Looting (Harvester)

Harvester matches a creature to a Harvest table by its **Source Reference**. Set it to the creature’s name and keep the table in the world or in the **BRT - Harvest Tables (Harvester Module Integration)** compendium.

![A Harvest table with the Source Reference used by Harvester](../img/brt_harvest_source_reference.png)

## Hexplorer

When Hexplorer is active, **Use Roll+ for table draws** defaults to on. Hexplorer’s exploration events then use Roll+ chat visibility, including GM-only hidden results. A GM can change the setting and reload the world.

## Monk’s Active Tile Triggers

When Monk’s Active Tile Triggers is active, **Use Roll+ for table draws** defaults to on. The **Roll Table** tile action receives the processed results, and its **Chat Message** option controls whether it posts its own card.

## Quick Insert

When a compendium result is replaced, BRT updates the item link in chat. This behavior was tested on the BRT side only.

## Related

- [Harvest tables](harvest-tables.md)
- [Crafting rewards](crafting-rewards.md)
- [Dice So Nice!](dice-so-nice.md)
- [Compendium tools](compendium-tools.md)

## Demonstrations

### GM view

![Use Roll+ for table draws routes a macro table.draw() through Roll+](../images/gm/module-integrations.gif)

[Download the GM WebM](../videos/gm/module-integrations.webm)

### Player view

![The routed draw posts the Roll+ card in the player chat log](../images/player/module-integrations.gif)

[Download the Player WebM](../videos/player/module-integrations.webm)
