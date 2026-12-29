import { CONSTANTS } from "../constants/constants.js";
import { BRTBetterHelpers } from "../tables/better/brt-helper.js";

const { MODULE_ID, FLAGS } = CONSTANTS;
export const CRAFTING_STEP = "crafting-check-step";

/** Read the one-based recipe check number, or zero when disabled. */
export function craftingStep(table) {
  const step = Number(table?.getFlag(MODULE_ID, CRAFTING_STEP));
  return Number.isSafeInteger(step) && step > 0 ? step : 0;
}

/** Keep a disabled reward on replacement. A first link proposes the first available check. */
export function stepForRecipeLink(current, count, replacing) {
  if (!count || (replacing && current === 0)) return 0;
  return current > 0 && current <= count ? current : 1;
}

/** Show the localized crafting warning for the affected table. */
export function craftingNotice(key, table) {
  ui.notifications.warn(game.i18n.format(`${MODULE_ID}.Crafting.${key}`, { name: table.name }));
}

/** Configured result quantity, including the field used by older BRT tables. */
export function resultQuantityFormula(row) {
  const custom = row.getFlag(MODULE_ID, FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY);
  return custom == null || custom === "" ? row.getFlag(MODULE_ID, FLAGS.RESULTS_FORMULA_KEY_FORMULA) : custom;
}

/** Select Item rows using the actual check total. Crafting recipes use table ranges without consuming the rows. */
export async function craftingRewards(table, total) {
  if (!Number.isFinite(total)) return [];
  const rewards = [];
  for (const row of table.getResultsForRoll(total)) {
    const { document: item } = await BRTBetterHelpers.resolveResultLink(row);
    if (item?.documentName !== "Item") continue;
    const quantity = Math.floor(await BRTBetterHelpers.tryRoll(resultQuantityFormula(row), 1));
    if (quantity > 0) rewards.push({ item, quantity });
  }
  return rewards;
}

/** Add the check-number field to the summary when a supported crafting module is active. */
export function addCraftingControl(summary, table) {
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
