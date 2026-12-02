/**
 * Connect the shared lifecycle to the Foundry 12 sheets, API and socketlib transport.
 * @module
 */

import { moduleApi } from "../scripts/api.js";
import { MODULE_ID, MODULE_PATH } from "../scripts/constants.js";
import { registerHooks } from "../scripts/hooks/index.js";
import { onInit } from "../scripts/hooks/init.js";
import { announceReady } from "../scripts/hooks/ready.js";
import { onSetup } from "../scripts/hooks/setup.js";
import API from "./API.js";
import { BetterRolltableHooks } from "./hooks/init.js";
import { registerSocket } from "./socket.js";

/** Register the module and its optional developer-mode integration. */
export function registerRolltablesHooks() {
  Hooks.once("devModeReady", ({ registerPackageDebugFlag }) => registerPackageDebugFlag(MODULE_ID));
  Hooks.once("socketlib.ready", registerSocket);

  registerHooks({
    init() {
      Object.assign(moduleApi, API);
      onInit(BetterRolltableHooks.foundryInit);
    },
    setup() {
      onSetup();
      BetterRolltableHooks.foundrySetup(moduleApi);
    },
    async ready() {
      for (const id of ["socketlib", "item-piles"]) {
        if (!game.modules.get(id)?.active) throw new Error(`Enable the required module: ${id}.`);
      }
      registerSocket();
      await globalThis.loadTemplates([`${MODULE_PATH}/templates/module-settings.hbs`]);
      await BetterRolltableHooks.foundryReady();
      announceReady();
    },
  });
}
