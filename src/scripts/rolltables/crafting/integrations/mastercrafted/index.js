import { CraftingProvider } from "../../crafting-provider.js";
import { craftingNotice, craftingRewards, craftingStep } from "../../tables.js";

import { recipeRewardTables } from "../recipe-tables.js";

const MODULE = "mastercrafted";
const PAGE_TYPE = "mastercrafted.mastercrafted";
const canceled = new Error("Canceled crafting check");

function isTableComponent(component) {
  return component.uuid && foundry.utils.parseUuid(component.uuid)?.type === "RollTable";
}

async function addTableProducts(selections, totals, product, productData, rsa) {
  const customPath = game.settings.get(MODULE, "customQuantityPath");
  for (const { table, step, component } of selections) {
    const total = totals[step - 1];
    if (!Number.isFinite(total)) {
      craftingNotice("MissingTotal", table);
      throw canceled;
    }
    for (const { item, quantity } of await craftingRewards(table, total)) {
      const amount = quantity * Number(component?.quantity ?? 1);
      const data = item.toObject();
      if (customPath) foundry.utils.setProperty(data.system, customPath, amount);
      else if (rsa.item.isStackable(item)) {
        const changes = rsa.item.setQuantity(item, amount, { update: false });
        foundry.utils.mergeObject(data, foundry.utils.expandObject(changes));
      }
      if (component) product.components.push(component.clone({ uuid: item.uuid, name: item.name, img: item.img, quantity: amount }));
      else product.addComponent(item.uuid, item.name, item.img).quantity = amount;
      productData.push(data);
    }
  }
}

function wrapCraft(prototype, rsa) {
  const craft = prototype._craft;
  prototype._craft = async function (actor, inventory, ingredients, product, options) {
    if (!product?.components) return craft.apply(this, arguments);
    const checks = this.checks.filter(Boolean);
    const selections = [];
    for (const component of product.components.filter(isTableComponent)) {
      const table = await fromUuid(component.uuid);
      const step = craftingStep(table);
      if (!step || step > checks.length) {
        craftingNotice(step ? "MissingCheck" : "Disabled", table ?? component);
        return;
      }
      selections.push({ component, table, step });
    }

    const nativeTables = new Set(selections.map(entry => entry.table.uuid));
    for (const table of await recipeRewardTables(MODULE, this.pageUuid)) {
      if (nativeTables.has(table.uuid)) continue;
      const step = craftingStep(table);
      if (step > checks.length) {
        craftingNotice("MissingCheck", table);
        return;
      }
      selections.push({ table, step });
    }
    if (!selections.length) return craft.apply(this, arguments);

    // Mastercrafted prepares its product data before making its checks. Use its pre-check
    // macro callback to resolve this attempt's checks and fill both native product arrays.
    const attempt = Object.create(this);
    attempt.checks = [];
    const scopedProduct = new product.constructor({
      ...product.toObject(),
      recipe: attempt,
      components: product.components.filter((c) => !isTableComponent(c)).map((c) => c.toObject()),
    });
    attempt._executeMacro = async (...args) => {
      const outcome = (await this._executeMacro(...args)) ?? { success: true, consume: false };
      if (!outcome.success) return outcome;
      const totals = [];
      let last;
      for (const check of checks) {
        try {
          last = await rsa.tests.processCheck(actor, check);
        } catch (error) {
          console.error(error);
          this._onCraftError(game.i18n.localize("mastercrafted.recipeApp.checkError"));
          throw canceled;
        }
        if (!last || last.canceled) throw canceled;
        if (last.success === false) return { ...outcome, success: false, consume: true };
        totals.push(last.result);
      }
      await addTableProducts(selections, totals, scopedProduct, args[4], rsa);
      const checkResult = rsa.tests.getResultType() === "outcome" ? last.levelOfSuccess : last.result;
      return { ...outcome, checkResult };
    };
    try {
      return await craft.call(attempt, actor, inventory, ingredients, scopedProduct, options);
    } catch (error) {
      if (error !== canceled) throw error;
    }
  };
}

function wrapProductDrop(sheet) {
  const drop = sheet._onDrop;
  sheet._onDrop = async function (event) {
    const target = event.target.closest(".mastercrafted-result");
    if (!target || this.document.type !== PAGE_TYPE || !this.editMode) return drop.call(this, event);
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data.type !== "RollTable") return drop.call(this, event);
    const table = await fromUuid(data.uuid);
    if (!table || !craftingStep(table)) return craftingNotice("Disabled", table ?? { name: data.uuid });
    return this.recipe.addProduct(target.dataset.resultId, table.uuid, table.name, table.img);
  };
}

/** Mastercrafted exposes its recipe model through the recipe book's page adapter. */
function install() {
  const book = game.modules.get(MODULE)?.API?.RecipeBookApplication?.prototype;
  const rsa = game.modules.get("ripper-system-abstraction")?.API;
  if (typeof book?.toRecipe !== "function" || typeof rsa?.tests?.processCheck !== "function") return false;
  // Resolve the registered model and sheet even in a world whose first recipe is yet to be created.
  const parent = new CONFIG.JournalEntry.documentClass({ name: MODULE });
  const page = new CONFIG.JournalEntryPage.documentClass({ name: MODULE, type: PAGE_TYPE }, { parent });
  const model = book.toRecipe(page);
  const recipe = model && Object.getPrototypeOf(model);
  const sheets = Object.values(CONFIG.JournalEntryPage.sheetClasses[PAGE_TYPE] ?? {});
  const sheet = sheets.find((entry) => entry.id.startsWith(MODULE + "."))?.cls.prototype;
  if (typeof recipe?._craft !== "function" || typeof recipe?._executeMacro !== "function" || typeof sheet?._onDrop !== "function") return false;
  wrapCraft(recipe, rsa);
  wrapProductDrop(sheet);
  return true;
}

export default new CraftingProvider({ id: MODULE, install });
