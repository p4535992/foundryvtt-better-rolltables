import { registerWrapper } from "../../scripts/wrappers.js";
import { craftingIntegrationEnabled, craftingNotice, craftingRewards, craftingStep } from "./tables.js";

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

/** Beaver resolves normal tables before any checks. Keep opted-in rewards inside the serialized crafting instead. */
export function registerBeaverCrafting(api) {
  if (!craftingIntegrationEnabled("beavers-crafting")) return;
  const bsi = globalThis.beaversSystemInterface;
  if (!api?.Crafting?.prototype?._rollTableToComponents || !bsi) return;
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
}
