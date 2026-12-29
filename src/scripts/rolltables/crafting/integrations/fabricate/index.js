import { enableFabricateDrag } from "../../recipe-catalog.js";
import { recipeRewardTables } from "../recipe-tables.js";
import { CraftingProvider } from "../../crafting-provider.js";
import { craftingRewards } from "../../tables.js";

function install() {
  const api = game.fabricate;
  const engine = api?.getCraftingEngine?.();
  const manager = api?.getRecipeManager?.();
  if (typeof engine?._createResultItems !== "function" || typeof manager?.getRecipes !== "function" || typeof engine.resolutionModeService?.resolveResultGroups !== "function"
    || typeof engine._isMisconfigurationDisposition !== "function" || typeof engine._isFailureAwardDisposition !== "function") return false;

  enableFabricateDrag();
  const create = engine._createResultItems;
  engine._createResultItems = async function (...args) {
    const [, recipe, stage, , , , check] = args;
    const total = check?.data?.total ?? check?.value;
    if (check?.success !== true || check.cancelled || check.misconfigured || check.data?.zeroPool || !Number.isFinite(total)
      || !recipe?.id || !stage?.id) return create.apply(this, args);
    // Fabricate supplies the accepted recipe snapshot, including its original stage order.
    const stages = recipe.steps ?? [];
    const step = stages.length ? stages.findIndex(entry => entry.id === stage.id) + 1 : Number(stage.id === "implicit-step");
    if (!step) return create.apply(this, args);
    const results = [];
    for (const table of await recipeRewardTables("fabricate", recipe.id, step)) {
      for (const { item, quantity } of await craftingRewards(table, total)) {
        results.push({ itemUuid: item.uuid, quantity });
      }
    }
    if (!results.length) return create.apply(this, args);

    // Keep routing, receipts and deferred awards inside this single native attempt.
    const service = this.resolutionModeService;
    const attempt = Object.create(this);
    attempt.resolutionModeService = Object.create(service);
    attempt.resolutionModeService.resolveResultGroups = (...options) => {
      const selection = service.resolveResultGroups(...options);
      const disposition = selection?.meta?.disposition;
      if (!Array.isArray(selection?.groups) || disposition === "miss" || this._isMisconfigurationDisposition(disposition)
        || this._isFailureAwardDisposition(disposition)) return selection;
      return { ...selection, groups: [...selection.groups, { results }] };
    };
    return create.apply(attempt, args);
  };
  return true;
}

export default new CraftingProvider({ id: "fabricate", readyHook: "fabricate.ready", install });
