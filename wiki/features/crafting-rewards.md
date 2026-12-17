# Crafting rewards with Beaver’s Crafting and Mastercrafted

A crafting check can select an item reward from a BRT table. The integration is optional and starts off.

1. As GM, activate the crafting module you use. Open **Configure Settings → Better Roll Tables**. Search for `integration` to find the two world settings shown below. **Enable Beaver’s Crafting integration (D&D 5e)** and **Enable Mastercrafted integration** both start off.
2. Check the integration you want, save the settings and reload the world. You can enable either one individually.

![Better Roll Tables world settings filtered to show the unchecked Beaver’s Crafting and Mastercrafted integrations](../img/foundry-14/crafting-settings.png)

3. Open a BRT table in **Edit → Summary**. Set **Crafting check for item rewards** to the check’s position in the recipe. Use **1** for the first check, **2** for the second, or **0** to disable the feature for this table.
4. Under **Results**, give direct Item links inclusive ranges. For example, use **1–14** for a common potion and **15–25** for a greater potion. Save the table.
5. In **Beaver’s Crafting** on D&D 5e, add the table as a recipe output. In **Mastercrafted**, edit the recipe book and drag the table into a product slot. Complete a successful recipe. A selected check total of **15** awards the greater potion. The lookup uses that check’s final total and leaves the rows available for the next craft.

The integration was tested with D&D 5e 6.1.2, Beaver’s Crafting 4.20.0 and Mastercrafted 7.0.4. Existing table check numbers are preserved when you update the module.

## Related

- [Loot tables](loot-tables.md)
- [Module integrations](module-integrations.md)

## Demonstrations

### GM view

![The two crafting integration settings and the reward table they read](../images/gm/crafting-rewards.gif)

[Download the GM WebM](../videos/gm/crafting-rewards.webm)

### Player view

![The same reward table on the player client](../images/player/crafting-rewards.gif)

[Download the Player WebM](../videos/player/crafting-rewards.webm)
