import { logger } from "../../logger.js";

export const FABRICATE = "fabricate";
const BEAVER = "beavers-crafting";
const MASTER = "mastercrafted";

function isRecipe(provider, doc) {
  if (provider === MASTER) return doc.documentName === "JournalEntryPage" && doc.type === "mastercrafted.mastercrafted";
  return provider === BEAVER && doc.documentName === "Item" && (doc.flags?.[BEAVER]?.subtype === "Recipe"
    || (!game[BEAVER]?.recipeOf && game[BEAVER]?.Recipe?.isRecipe?.(doc) === true));
}

function fabricateEntry(recipe) {
  const group = game.fabricate.getCraftingSystemManager?.()?.getSystem(recipe.craftingSystemId)?.name;
  return { provider: FABRICATE, id: recipe.id, name: recipe.name, group };
}

/** Resolve a stored or dropped reference using its provider's model and the user's access. */
export async function resolveRecipe(provider, id) {
  if (!id) return;
  if (provider === FABRICATE) {
    const recipe = game.fabricate?.getRecipeManager()?.getRecipe(id);
    if (!recipe) return;
    return { ...fabricateEntry(recipe), stages: recipe.getExecutionSteps().map(stage => stage.name) };
  }
  const doc = await foundry.utils.fromUuid(id, { strict: false });
  if (!doc?.testUserPermission(game.user, "OBSERVER") || !isRecipe(provider, doc)) return;
  let stages;
  if (provider === MASTER) {
    const recipe = game.modules.get(MASTER).API.RecipeBookApplication.prototype.toRecipe(doc);
    const tests = game.modules.get("ripper-system-abstraction")?.API?.tests;
    const choices = new Map((tests?.getCheckChoices?.() ?? []).map(c => [c.key, c.label]));
    stages = recipe.checks.filter(Boolean).map(value => {
      const check = tests?.parse?.(value)?.check;
      return choices.get(check) || check || String(value);
    });
  } else {
    const api = game[BEAVER];
    const recipe = api.recipeOf ? await api.recipeOf(id) : api.Recipe.fromItem(doc);
    const steps = recipe.checks?.steps ?? Object.values(recipe.beaversTests?.ands ?? {});
    stages = steps.map(step => (step.options ?? Object.values(step.ors ?? {})).map(option => option.data?.skill || option.data?.ability || option.type).join(" / "));
  }
  return { provider, id, name: doc.name, group: doc.parent?.name ?? doc.compendium?.title, stages };
}

/** Build the searchable list on demand; pack lookups only read index fields. */
export async function recipeCatalog(active) {
  const records = [];
  if (active.has(FABRICATE)) records.push(...game.fabricate.getRecipeManager().getRecipes().map(fabricateEntry));
  const add = (provider, id, name, group) => records.push({ provider, id, name, group });
  if (active.has(BEAVER)) for (const item of game.items) {
    if (isRecipe(BEAVER, item) && item.visible) add(BEAVER, item.uuid, item.name, item.folder?.name);
  }
  if (active.has(MASTER)) for (const book of game.journal) {
    for (const page of book.pages) if (isRecipe(MASTER, page) && page.testUserPermission(game.user, "OBSERVER")) add(MASTER, page.uuid, page.name, book.name);
  }
  await Promise.all([...game.packs.values()].filter(pack => pack.visible).map(async pack => {
    try {
      if (active.has(BEAVER) && pack.documentName === "Item") {
        const index = await pack.getIndex({ fields: ["flags.beavers-crafting.subtype"] });
        for (const row of index.values()) if (row.flags?.[BEAVER]?.subtype === "Recipe") add(BEAVER, pack.getUuid(row._id), row.name, pack.title);
      }
      if (active.has(MASTER) && pack.documentName === "JournalEntry") {
        const index = await pack.getIndex({ fields: ["pages._id", "pages.name", "pages.type"] });
        for (const book of index.values()) for (const page of book.pages ?? []) {
          if (page.type === "mastercrafted.mastercrafted") add(MASTER, pack.getUuid(book._id) + ".JournalEntryPage." + page._id, page.name, [pack.title, book.name].join(" · "));
        }
      }
    } catch (error) {
      logger.warn(`Could not search recipes in ${pack.collection}.`, error);
    }
  }));
  return records.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** Fabricate's authoring and crafting lists use local IDs instead of Foundry documents. */
export function enableFabricateDrag() {
  const selector = ".crafting-recipe-row[data-recipe-id], .manager-recipe-row[data-recipe-id]";
  document.addEventListener("pointerdown", event => {
    const row = event.target.closest?.(selector);
    if (row && game.user.isGM) row.draggable = true;
  }, true);
  document.addEventListener("dragstart", event => {
    const row = event.target.closest?.(selector);
    if (!row || !event.dataTransfer || !game.user.isGM) return;
    const id = row.dataset.recipeId;
    if (!game.fabricate.getRecipeManager().getRecipe(id)) return;
    const payload = JSON.stringify({ type: "BRTFabricateRecipe", recipeId: id });
    event.dataTransfer.setData("application/x-brt-fabricate-recipe", payload);
    if (!event.dataTransfer.getData("text/plain")) event.dataTransfer.setData("text/plain", payload);
  });
}
