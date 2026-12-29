# Crafting rewards with Beaver’s Crafting, Mastercrafted and Fabricate

A crafting check can select an item reward from a BRT table. The integration is optional and starts off.

1. As GM, activate the crafting module you use. Open **Configure Settings → Better Roll Tables**. Search for `integration` and enable the provider for your crafting module.
2. Save the settings and reload the world. Each provider has its own world setting.

![Better Roll Tables settings showing the unchecked integrations for Beaver’s Crafting (D&D 5e), Fabricate and Mastercrafted](../img/foundry-14/crafting-settings.png)

## Link a recipe to a table

1. Open the RollTable in **Edit → Summary**. Under **Crafting recipe**, click **Link a recipe**. You can also drop a Beaver recipe Item, a Mastercrafted recipe page or a recipe from Fabricate’s crafting browser or system manager onto this field.

   ![Summary before linking, with the Link a recipe button and the recipe drop area](../img/foundry-14/crafting-link-start.png)

2. Type a recipe name or part of its book or crafting system. Use **All modules** to narrow the results to one provider. Each row shows the recipe name and its source. Click **Link** on the row you want. From the search box, press **↓** to focus the first match, then **Enter** to link it.

   ![Search for Silverleaf showing three matching recipes, their modules and a Link action on each row](../img/foundry-14/crafting-recipe-search.png)

3. Back in **Summary**, check the linked recipe and select the check or stage that determines the reward. Click **Update Roll Table** to save. **Change** opens the search again. **Unlink** removes the association when you save. **Disabled (0)** turns off the reward and stays selected when you replace the recipe. A first link proposes stage 1 if the recipe has a check and the table has no configured stage. The **Unsaved changes** hint clears when you save or restore the saved recipe and stage. Tables already used as native recipe outputs can still use the numeric check field.

   ![Summary after linking Distil silverleaf from Fabricate, with Change, Unlink, the selected reward stage and the Unsaved changes hint](../img/foundry-14/fabricate-recipe.png)

4. In **Results**, link Item documents and give them inclusive ranges. For example, set **1–14** for a minor healing draught and **15–20** for two greater healing draughts. A successful check of **15** selects the second row. The GM can see its configured quantity beside its name. [See the result ranges](../img/foundry-14/fabricate-result-ranges.png).

## Provider behavior

- **Fabricate 1.14.6** adds BRT items to the successful stage’s native rewards. A recipe with a single stage uses position 1.
- **Beaver’s Crafting on D&D 5e** supports skill, ability and tool checks. The 4.20 integration also recognizes native RollTable outputs. With Beaver 5.6 and Beaver’s System Interface supplying a check margin, BRT uses the recorded margin and the chosen check’s DC. Configure the BRT table on the table side for this workflow. A table already used as a native Beaver 5 output retains Beaver’s output behavior.
- **Mastercrafted 7.0.4–7.0.5** can use a table-side link for the recipe or a table placed in a specific product slot. A product slot pointing to the same table takes precedence for that product.

For each recipe stage, BRT uses matching observable world tables first. If none match, it looks in visible RollTable compendiums. The table-side association is saved on the RollTable and works with read-only recipes.

The [Fabricate chat message](../img/foundry-14/fabricate-craft-chat.png) shows its range reward alongside the native product. The [BRT chat card](../img/foundry-14/fabricate-brt-chat.png) shows an ordinary draw from the same table with Chat Portrait active.

## Adding a crafting integration

Create `src/scripts/rolltables/crafting/integrations/<module-id>/index.js` and export a `CraftingProvider` as its default export. Give the provider the Foundry module ID and a synchronous `install` function. Check the external API before wrapping any methods and return `true` once installation completes. Set `systems` to restrict the provider to specific game systems. Provide `addControls(summary, table)` to contribute provider-specific fields to the table summary. Supply `readyHook` if the external module publishes its API on its own hook. Otherwise BRT activates the provider during Foundry's `ready` hook.

Add the provider to `crafting/integrations/registry.js` and translate its setting label at `better-rolltables.Settings.CraftingIntegrations.<module-id>`. BRT registers the world setting and shows the shared check-number field when a provider activates.

## Related

- [Loot tables](loot-tables.md)
- [Module integrations](module-integrations.md)

## Earlier crafting demonstrations

These recordings show the earlier sheet. The screenshots in [Link a recipe to a table](#link-a-recipe-to-a-table) show the current controls.

### GM view

![The two crafting integration settings and the reward table they read](../images/gm/crafting-rewards.gif)

[Download the GM WebM](../videos/gm/crafting-rewards.webm)

### Player view

![The same reward table on the player client](../images/player/crafting-rewards.gif)

[Download the Player WebM](../videos/player/crafting-rewards.webm)
