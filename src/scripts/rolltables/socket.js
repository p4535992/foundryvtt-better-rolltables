/** Roll table actions delivered by the template's positional adapter over Foundry user queries. */
import { moduleSocket } from "../socket/module-socket.js";
import API from "./api.js";
import { registerObserverDraw } from "./observer-draw.js";
import { CONSTANTS } from "./constants/constants.js";
import ItemPilesHelpers from "./lib/item-piles-helpers.js";

const { MODULE_ID, FLAGS } = CONSTANTS;

function requireTablePermission(level) {
  return async (user, uuid) => {
    if (!game.user.isGM || typeof uuid !== "string") return false;
    const table = await fromUuid(uuid);
    return table?.documentName === "RollTable" && table.testUserPermission(user, level);
  };
}

const canReadTable = requireTablePermission("OBSERVER");
const canRollAsOwner = requireTablePermission("OWNER");
const delegatedCards = [CONSTANTS.TABLE_TYPE_BETTER, CONSTANTS.TABLE_TYPE_LOOT, CONSTANTS.TABLE_TYPE_HARVEST];

/** Send row references and the evaluated roll. Foundry documents never cross the transport boundary. */
export function requestChatCardAsGM(
  table,
  results,
  rollMode,
  roll,
  tableType,
  additionalRolls = [],
  currencyTotals = null,
) {
  const rows = results.map((result) => ({
    uuid: result.uuid || table.results.get(result.id ?? result._id)?.uuid,
    quantity: result.quantity ?? 1,
    text: result.description ?? result.text ?? "",
    hidden: !!result.flags?.[MODULE_ID]?.[FLAGS.GENERIC_RESULT_HIDDEN_TABLE],
  }));
  return moduleSocket.compat.executeAsGM(
    "invokeGenericChatCardCreateArr",
    table.uuid,
    rows,
    rollMode ?? null,
    roll ? JSON.parse(JSON.stringify(roll)) : null,
    false,
    tableType,
    JSON.parse(JSON.stringify(additionalRolls)),
    currencyTotals,
  );
}

async function createChatCard(uuid, rows, rollMode, roll, stack, type, additionalRolls = [], currencyTotals = null) {
  const table = await fromUuid(uuid);
  const sender = game.users.get(this.socketdata.userId);
  if (!Array.isArray(rows) || !delegatedCards.includes(type)) throw new Error("Invalid Roll+ chat card.");
  if (currencyTotals !== null) {
    if (typeof currencyTotals !== "object" || Array.isArray(currencyTotals))
      throw new Error("Invalid Roll+ currency totals.");
    const entries = Object.entries(currencyTotals);
    if (entries.length) {
      const units = ItemPilesHelpers.currencyUnits();
      if (entries.some(([unit, amount]) => !units.includes(unit) || !Number.isFinite(amount))) {
        throw new Error("Invalid Roll+ currency totals.");
      }
    }
  }
  const results = [];
  for (const row of rows) {
    const source = typeof row?.uuid === "string" && (await fromUuid(row.uuid));
    if (source?.documentName !== "TableResult" || !source.parent.testUserPermission(sender, "OBSERVER")) {
      throw new Error("The requested table result is unavailable to this user.");
    }
    const data = source.toObject(false);
    data.uuid = source.uuid;
    data.quantity = Number.isSafeInteger(row.quantity) && row.quantity > 0 ? row.quantity : 1;
    // Preserve an inline result already evaluated by the drawing client without accepting arbitrary chat content.
    if (
      source.type === CONST.TABLE_RESULT_TYPES.TEXT &&
      source.description
        ?.replace(/<[^>]*>/g, "")
        .trim()
        .startsWith(CONSTANTS.PRE_RESULT_TEXT_ROLL) &&
      /^Rolled: -?\d+(?:\.\d+)?$/.test(row.text)
    ) {
      data.description = row.text;
      foundry.utils.setProperty(data, `flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_CUSTOM_NAME}`, row.text);
    }
    if (
      row.hidden ||
      table.getFlag(MODULE_ID, FLAGS.HIDDEN_TABLE) ||
      source.parent.getFlag(MODULE_ID, FLAGS.HIDDEN_TABLE)
    ) {
      foundry.utils.setProperty(data, `flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_HIDDEN_TABLE}`, true);
    }
    if (source.parent.getFlag(MODULE_ID, FLAGS.GENERIC_SHOW_HIDDEN_RESULT_ON_CHAT)) {
      foundry.utils.setProperty(data, `flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_SHOW_HIDDEN_RESULT_ON_CHAT}`, true);
    }
    results.push(data);
  }
  await API.invokeGenericChatCardCreateArr(
    uuid,
    results,
    rollMode,
    roll ? Roll.fromData(roll) : null,
    stack,
    type,
    additionalRolls.map((data) => Roll.fromData(data)),
    currencyTotals,
  );
}

async function rollTable(uuid, options) {
  const results = await API.invokeBetterTableRollArr(uuid, options);
  return JSON.parse(JSON.stringify(results));
}

/** Register gameplay actions before the shared native transport is activated at ready. */
export function registerGameplayQueries() {
  registerObserverDraw();
  moduleSocket.register("populateInventory", async ({ mode, uuid, options }) => {
    if (game.users.activeGM !== game.user) throw new Error("The active GM changed during auto-population.");
    const target = await fromUuid(uuid);
    const result = await ItemPilesHelpers.runAutoPopulation(mode, target, options);
    return JSON.parse(JSON.stringify(result));
  });
  moduleSocket.compat.register("invokeGenericChatCardCreateArr", createChatCard, { authorize: canReadTable });
  moduleSocket.compat.register("invokeBetterTableRollArr", rollTable, { authorize: canRollAsOwner });
}
