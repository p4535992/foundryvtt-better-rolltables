/**
 * Register services and settings at initialization.
 * @module
 */

import { moduleApi } from "../api.js";
import { HandlebarsHelpers } from "../handlebars-helpers.js";
import { registerModuleApi } from "../module-registry.js";
import { registerSettings } from "../settings.js";
import { registerSocketHandlers } from "../socket/handlers.js";

/**
 * Register the API, client settings, Handlebars helpers and query handlers.
 * @param {() => void} [registerTransport] Configure the transport for this Foundry generation.
 * @returns {void}
 */
export function onInit(registerTransport = registerSocketHandlers) {
  registerModuleApi(moduleApi);
  registerSettings();
  HandlebarsHelpers.register();
  registerTransport();
}
