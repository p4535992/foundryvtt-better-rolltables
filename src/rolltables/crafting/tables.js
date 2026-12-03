import { CONSTANTS } from "../constants/constants.js";
import { BRTBetterHelpers } from "../tables/better/brt-helper.js";

const { MODULE_ID, FLAGS } = CONSTANTS;
export const CRAFTING_STEP = "crafting-check-step";

/**
 * Whether the world uses this crafting integration on the current system.
 * @param {"beavers-crafting"|"mastercrafted"} id The crafting module ID.
 * @returns {boolean}
 */
export function craftingIntegrationEnabled(id) {
  return (id !== "beavers-crafting" || game.system?.id === "dnd5e")
    && !!game.modules.get(id)?.active && game.settings.get(MODULE_ID, `integration-${id}`) === true;
}

/** Read the one-based recipe check number, or zero when disabled. */
export function craftingStep(table) {
  const step = Number(table?.getFlag(MODULE_ID, CRAFTING_STEP));
  return Number.isSafeInteger(step) && step > 0 ? step : 0;
}

/** Show the localized crafting warning for the affected table. */
export function craftingNotice(key, table) {
  ui.notifications.warn(game.i18n.format(`${MODULE_ID}.Crafting.${key}`, { name: table.name }));
}

/** Select Item rows using the actual check total. Crafting recipes use table ranges without consuming the rows. */
export async function craftingRewards(table, total) {
  if (!Number.isFinite(total)) return [];
  const rewards = [];
  for (const row of table.getResultsForRoll(total)) {
    const { document: item } = await BRTBetterHelpers.resolveResultLink(row);
    if (item?.documentName !== "Item") continue;
    const custom = row.getFlag(MODULE_ID, FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY);
    const formula =
      custom == null || custom === "" ? row.getFlag(MODULE_ID, FLAGS.RESULTS_FORMULA_KEY_FORMULA) : custom;
    const quantity = Math.floor(await BRTBetterHelpers.tryRoll(formula, 1));
    if (quantity > 0) rewards.push({ item, quantity });
  }
  return rewards;
}

/** Add the check-number field to the summary when a supported crafting module is active. */
export function addCraftingControl(summary, table) {
  if (!craftingIntegrationEnabled("beavers-crafting") && !craftingIntegrationEnabled("mastercrafted")) return;
  const field = new foundry.data.fields.NumberField({ integer: true, min: 0, initial: 0 });
  const name = `flags.${MODULE_ID}.${CRAFTING_STEP}`;
  summary.append(
    field.toFormGroup(
      {
        label: game.i18n.localize(`${MODULE_ID}.Crafting.Step`),
        hint: game.i18n.localize(`${MODULE_ID}.Crafting.Hint`),
      },
      { name, value: craftingStep(table) },
    ),
  );
}
