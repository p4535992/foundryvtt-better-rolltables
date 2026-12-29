/**
 * Connect the shared lifecycle to the roll table sheets, API and native Foundry 14 queries.
 * @module
 */

import { moduleApi } from "../api.js";
import { MODULE_ID } from "../constants.js";
import { registerHooks } from "../hooks/index.js";
import { onInit } from "../hooks/init.js";
import { onReady } from "../hooks/ready.js";
import { onSetup } from "../hooks/setup.js";
import { activateReadyCraftingProviders, registerCraftingHooks } from "./crafting/integrations/registry.js";
import API from "./api.js";
import { BetterRolltableHooks } from "./hooks/init.js";
import { registerGameplayQueries } from "./socket.js";

/** Register the module and its optional developer-mode integration. */
export function registerRolltablesHooks() {
  registerCraftingHooks();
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
      activateReadyCraftingProviders();
      await BetterRolltableHooks.foundryReady();
      await onReady();
    },
  });
}
