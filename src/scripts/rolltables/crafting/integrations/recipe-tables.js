import { MODULE_ID } from "../../../constants.js";
import { logger } from "../../../logger.js";
import { CRAFTING_STEP } from "../tables.js";

/** Resolve explicitly linked tables. A world's tables override pack tables for the same recipe stage. */
export async function recipeRewardTables(provider, ids, step) {
  const keys = new Set([ids].flat().filter(Boolean));
  if (!keys.size) return [];
  const recipeFlag = provider + "-recipe";
  function stage(table) {
    const flags = table.flags?.[MODULE_ID];
    if (!keys.has(flags?.[recipeFlag])) return 0;
    const value = Number(flags[CRAFTING_STEP]);
    return Number.isSafeInteger(value) && value > 0 && (!step || value === step) ? value : 0;
  }
  const visible = table => table.testUserPermission(game.user, "OBSERVER");
  const world = game.tables.filter(table => stage(table) && visible(table));
  if (step && world.length) return world;
  const overridden = new Set(world.map(stage));
  const fields = [recipeFlag, CRAFTING_STEP].map(key => `flags.${MODULE_ID}.${key}`);
  const tables = [...world];
  for (const pack of game.packs.values()) {
    if (!pack.visible || pack.documentName !== "RollTable") continue;
    try {
      const index = await pack.getIndex({ fields });
      for (const entry of index.values()) {
        const number = stage(entry);
        if (!number || overridden.has(number)) continue;
        const table = await pack.getDocument(entry._id);
        if (table && stage(table) === number && visible(table)) tables.push(table);
      }
    } catch (error) {
      logger.warn(`Could not read recipe rewards in ${pack.collection}.`, error);
    }
  }
  return tables;
}
