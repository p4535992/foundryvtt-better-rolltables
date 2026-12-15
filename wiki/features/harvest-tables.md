# Harvest tables with skill checks and a table DC

The Harvest sheet compares a character’s check total with a table DC before it draws a material. It is designed for harvesting rules and for the Harvester module.

1. Choose **BRT - Harvest Rolltable**. Add the materials as Item results and set their ranges. **Glasswing Harvest** uses three materials, a `1d3` formula and a table DC of **12**.
2. To reproduce the threshold on a new world table, name it **Glasswing Harvest** and run the following once as GM in a script macro. The table description in the screenshot tells players which check to make.

```js
const table = game.tables.getName("Glasswing Harvest");
await table.setFlag("better-rolltables", "brt-dc-value", "12");
```

![Glasswing Harvest with a DC 12 Nature check in the description and three possible material results](../img/foundry-14/harvest-table.png)

3. Roll the character’s Nature check. On the table, click **Roll+**. When **Harvest check** opens, enter the final total, including modifiers, and confirm with the checkmark.
4. In this example **14** clears DC 12 and qualifies for a material. A **12** also succeeds. A lower total yields no material.

![Harvest check dialog with a final total of 14 entered](../img/foundry-14/harvest-check.png)

## Dynamic DC and multiple skills

The Harvest sheet can use a dynamic DC with OR conditions, so the threshold changes with the situation instead of being a single number. A table can also list more than one skill denomination for the check. Both options are configured on the Harvest sheet and are optional.

## Harvester integration

[Better Harvesting and Looting (Harvester)](https://github.com/OhhLoz/Harvester) matches a creature to a Harvest table by its **Source Reference**. Set it to the creature’s name and keep the table in the world or in the **BRT - Harvest Tables (Harvester Module Integration)** compendium. See [module integrations](module-integrations.md).

## Related

- [Loot tables](loot-tables.md)
- [Item filters](item-filters.md)
- [Harvester and the other integrations](module-integrations.md)
