/**
 * Compile-only example of an integration consuming the generated declarations.
 * @module
 */

/** @import { BetterRollTablesApi } from "../../.generated/types/src/scripts/api.js" */

/** Read diagnostics and dispatch a native query once the module is ready.
 * @param {BetterRollTablesApi} api - The registered module API.
 */
export async function checkConsumer(api) {
  const ready = await api.whenReady;
  /** @type {boolean} */
  const active = ready.getStatus().socketActive;
  const socket = ready.socket;
  if (!("compat" in socket)) return { active, version: ready.version };
  const status = await socket.executeAsGM("getStatus");
  /** @type {string} */
  const version = status.version;
  await socket.compat.executeForUsers("getStatus", ["user-id"]);
  // @ts-expect-error Native recipients have string IDs.
  await socket.executeAsUser("getStatus", 17);
  // @ts-expect-error Native payloads must be JSON objects or arrays.
  await socket.executeAsGM("getStatus", true);
  return { active, version };
}

/**
 * Compile a macro against the registered gameplay API and its generated result types.
 * @param {BetterRollTablesApi} api - API retrieved from the Foundry module record.
 * @param {import("../../.generated/types/src/scripts/rolltables/types.js").Token} token - A token on the viewed scene.
 */
export async function checkRollTableMacro(api, token) {
  const ready = await api.whenReady;
  await ready.openTokenRestock();
  await ready.openTokenRestock({ tokens: [token, token.document], tableUuid: "RollTable.example" });
  // @ts-expect-error Restock targets must be scene tokens.
  await ready.openTokenRestock({ tokens: ["Actor.example"] });
  const draw = await ready.betterTableRollV2("RollTable.example", {
    displayChat: false,
    rollAsTableType: "harvest",
    dc: 15,
  });
  /** @type {string | null | undefined} */
  const uuid = draw?.results[0]?.documentUuid;
  // @ts-expect-error Roll+ expects a table document or a string reference.
  await api.betterTableRoll(42);
  // @ts-expect-error The displayChat option is a boolean.
  await api.betterTableRoll("RollTable.example", { displayChat: "yes" });
  return uuid;
}
