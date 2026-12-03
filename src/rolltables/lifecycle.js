/**
 * Connect the shared lifecycle to the roll table sheets, API and native Foundry 14 queries.
 * @module
 */

import { moduleApi } from "../scripts/api.js";
import { MODULE_ID } from "../scripts/constants.js";
import { logger } from "../scripts/logger.js";
import { registerHooks } from "../scripts/hooks/index.js";
import { onInit } from "../scripts/hooks/init.js";
import { onReady } from "../scripts/hooks/ready.js";
import { onSetup } from "../scripts/hooks/setup.js";
import { registerBeaverCrafting } from "./crafting/beavers.js";
import { registerMastercrafted } from "./crafting/mastercrafted.js";
import API from "./API.js";
import { BetterRolltableHooks } from "./hooks/init.js";
import { registerGameplayQueries } from "./socket.js";

/** Register the module and its optional developer-mode integration. */
export function registerRolltablesHooks() {
  Hooks.once("beavers-crafting.ready", registerBeaverCrafting);
  Hooks.once("devModeReady", ({ registerPackageDebugFlag }) => registerPackageDebugFlag(MODULE_ID));

  registerHooks({
    init() {
      Object.assign(moduleApi, API);
      onInit();
      BetterRolltableHooks.foundryInit();
      registerGameplayQueries();
    },
    setup() {
      onSetup();
      BetterRolltableHooks.foundrySetup(moduleApi);
    },
    async ready() {
      if (!game.modules.get("item-piles")?.active) throw new Error("Enable the required module: item-piles.");
      try {
        registerMastercrafted();
      } catch (error) {
        logger.warn("Could not register the Mastercrafted recipe integration.", error);
      }
      await BetterRolltableHooks.foundryReady();
      await onReady();
    },
  });
}
