import beaversCrafting from "./beavers-crafting/index.js";
import fabricate from "./fabricate/index.js";
import mastercrafted from "./mastercrafted/index.js";

/** Add a module's provider here to include its world setting, ready hook and sheet control. */
export const craftingProviders = Object.freeze([beaversCrafting, fabricate, mastercrafted]);

/** Listen for providers whose modules announce their own API readiness. */
export function registerCraftingHooks() {
  for (const provider of craftingProviders) {
    if (provider.readyHook) Hooks.once(provider.readyHook, (...args) => provider.activate(...args));
  }
}

/** Activate providers whose APIs become available at Foundry ready. */
export function activateReadyCraftingProviders() {
  for (const provider of craftingProviders) {
    if (!provider.readyHook) provider.activate();
  }
}
