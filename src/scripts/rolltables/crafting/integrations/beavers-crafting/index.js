import { recipeRewardTables } from "../recipe-tables.js";
import { registerWrapper } from "../../../../wrappers.js";
import { CraftingProvider } from "../../crafting-provider.js";
import { craftingNotice, craftingRewards, craftingStep } from "../../tables.js";

const STATE = "betterRolltablesRewards";
const craftClass = 'game["beavers-crafting"].Crafting.prototype';
const captures = new WeakMap();
const installed = new WeakSet();
const initialized = new WeakSet();
const supported = new Set(["SkillTest", "AbilityTest", "ToolTest"]);

async function rollTool(bsi, actor, uuid) {
  const source = await bsi.uuidToDocument(uuid);
  const match = source && bsi.itemListComponentFind(actor.items, bsi.componentFromEntity(source)).components[0];
  const tool = await match?.getEntity();
  if (!tool) throw new Error(game.i18n.localize("better-rolltables.Crafting.MissingTool"));
  return bsi.actorRollTool(actor, tool);
}

// A factory's render method and all untracked tests retain the adapter's own implementation.
function trackChoice(bsi, choice, state) {
  const factory = bsi.testClasses[choice.type];
  if (!factory || !supported.has(choice.type)) return;
  captures.set(choice.data, state);
  if (installed.has(factory)) return;
  const type = choice.type;
  registerWrapper(`beaversSystemInterface.testClasses.${type}.create`, function (wrapped, data) {
    const test = wrapped(data);
    const capture = captures.get(data);
    if (!capture) return test;
    test.action = async (initiator) => {
      const actor = bsi.initiator(initiator).actor;
      let roll;
      if (type === "SkillTest") roll = await bsi.actorRollSkill(actor, data.skill);
      else if (type === "AbilityTest") roll = await bsi.actorRollAbility(actor, data.ability);
      else roll = await rollTool(bsi, actor, data.tool);
      if (!Number.isFinite(roll?.total)) return { success: 0, fail: 0 };
      capture.total = roll.total;
      const success = roll.total >= (data.dc ?? 0);
      return { success: Number(success), fail: Number(!success) };
    };
    return test;
  });
  installed.add(factory);
}

async function tablesForRecipe(id) {
  if (!id) return [];
  const item = await foundry.utils.fromUuid(id, { strict: false });
  return recipeRewardTables("beavers-crafting", [id, item?._stats?.compendiumSource, item?._stats?.duplicateSource, item?.getFlag("core", "sourceId")]);
}

// In Beaver 5.x the final log contains the measured margin, after rerolls.
// Remember the chosen test's DC since two alternatives can have different DCs.
function installModern() {
  Hooks.on("beavers-crafting.start", (_recipe, _actor, waitFor, ctx) => {
    if (!ctx?.recipeUuid || ctx.preview) return;
    waitFor(tablesForRecipe(ctx.recipeUuid).then(tables => {
      const native = new Set(ctx.recipe.results.flatMap(slot => slot.options.filter(i => i.kind === "table").map(i => i.ref)));
      const linked = tables.filter(table => !native.has(table.uuid)).map(table => ({ uuid: table.uuid, step: craftingStep(table) }));
      if (linked.length) ctx.data[STATE] = { linked, dcs: {} };
    }));
  });
  Hooks.on("beavers-crafting.check", (ctx, info) => {
    const state = ctx.data[STATE];
    if (!state || ctx.preview || !ctx.crafting || !supported.has(info.check?.type)) return;
    const dc = Number(info.check.data?.dc ?? 0);
    if (Number.isFinite(dc)) state.dcs[ctx.crafting.checks.log.length] = dc;
  });
  Hooks.on("beavers-crafting.finish", (ctx, success) => {
    if (success && !ctx.preview && ctx.data[STATE]) ctx.waitFor(addModernRewards(ctx, ctx.data[STATE]));
  });
  return true;
}

async function addModernRewards(ctx, state) {
  const totals = new Map();
  const stages = ctx.recipe.checks?.steps ?? [];
  let hits = 0;
  let index = 0;
  for (const [i, check] of ctx.crafting.checks.log.entries()) {
    while (index < stages.length && (!stages[index].options?.length || hits >= stages[index].hits)) {
      hits -= stages[index].hits;
      index++;
    }
    const dc = state.dcs[i];
    if (check.success > 0) totals.set(index + 1, Number.isFinite(dc) && Number.isFinite(check.margin) ? dc + check.margin : undefined);
    hits += check.success;
  }
  for (const { uuid, step } of state.linked) {
    const table = await foundry.utils.fromUuid(uuid, { strict: false });
    if (!table?.testUserPermission(game.user, "OBSERVER")) continue;
    const total = totals.get(step);
    if (!Number.isFinite(total)) { craftingNotice("MissingTotal", table); continue; }
    for (const { item, quantity } of await craftingRewards(table, total)) {
      ctx.results.add({ kind: "item", ref: item.uuid, name: item.name, img: item.img, qty: quantity });
    }
  }
}

/** Beaver resolves normal tables before any checks. Keep opted-in rewards inside the serialized crafting instead. */
function install(api) {
  const bsi = globalThis.beaversSystemInterface;
  if (typeof api?.recipeOf === "function" && typeof api?.craftingsOf === "function" && typeof api?.registerKind === "function") return installModern();
  const prototype = api?.Crafting?.prototype;
  if (!bsi || !["_rollTableToComponents", "checkTests", "executeOutputMacros"].every(key => typeof prototype?.[key] === "function")) {
    return false;
  }
  if (typeof api.Recipe?.prototype?.addOutput === "function") {
    Hooks.on("beavers-crafting.start", (recipe, _actor, waitFor) => {
      if (!recipe?.uuid || typeof waitFor !== "function") return;
      waitFor(tablesForRecipe(recipe.uuid).then(tables => {
        const native = new Set(Object.values(recipe.output).flatMap(group => Object.values(group).map(c => c.uuid)));
        for (const table of tables) {
          if (!native.has(table.uuid)) recipe.addOutput(bsi.componentFromEntity(table), table.uuid);
        }
      }));
    });
  }
  registerWrapper(
    `${craftClass}._rollTableToComponents`,
    async function (wrapped, component, result) {
      const table = await bsi.uuidToDocument(component.uuid);
      const index = craftingStep(table);
      if (!index) return wrapped(component, result);
      if (!initialized.has(this)) {
        this.recipe.beaversTests = foundry.utils.deepClone(this.recipe.beaversTests);
        initialized.add(this);
      }
      const step = Object.values(this.recipe.beaversTests?.ands ?? {})[index - 1];
      const choices = Object.values(step?.ors ?? {});
      if (!choices.length || choices.some((c) => !supported.has(c.type) || !c.data || !bsi.testClasses[c.type])) {
        craftingNotice("MissingCheck", table);
        result._hasException = true;
        return [];
      }
      const state = (step[STATE] ??= { tables: [], total: null });
      state.tables.push({ uuid: table.uuid, quantity: component.quantity });
      return [];
    },
    "MIXED",
  );

  registerWrapper(`${craftClass}.checkTests`, function (wrapped, ...args) {
    for (const step of Object.values(this.recipe.beaversTests?.ands ?? {})) {
      if (step[STATE]) for (const choice of Object.values(step.ors)) trackChoice(bsi, choice, step[STATE]);
    }
    return wrapped(...args);
  });

  registerWrapper(
    `${craftClass}.executeOutputMacros`,
    async function (wrapped, ...args) {
      const states = Object.values(this.recipe.beaversTests?.ands ?? {})
        .map((step) => step[STATE])
        .filter((s) => s?.tables.length);
      const additions = [];
      for (const state of states) {
        for (const { uuid, quantity } of state.tables) {
          const table = await fromUuid(uuid);
          if (!table || !Number.isFinite(state.total)) {
            craftingNotice("MissingTotal", table ?? { name: uuid });
            this.result._hasException = true;
            return;
          }
          for (let n = 0; n < quantity; n++) {
            for (const reward of await craftingRewards(table, state.total)) {
              const component = bsi.componentFromEntity(reward.item);
              component.quantity = reward.quantity;
              additions.push(component);
            }
          }
        }
      }
      for (const item of additions) this.result.updateComponent("produced", item);
      for (const state of states) state.tables = [];
      return wrapped(...args);
    },
    "MIXED",
  );
  return true;
}

export default new CraftingProvider({
  id: "beavers-crafting",
  systems: ["dnd5e"],
  readyHook: "beavers-crafting.ready",
  install,
});
