/**
 * Manage client diagnostics and configuration.
 * @module
 */

import { MODULE_ID, translationKey } from "./constants.js";
import { configureLogging } from "./logger.js";

/** Module-scoped settings keys for diagnostics. */
export const SETTING_KEYS = Object.freeze({
  debug: "debug",
});

/**
 * Register the client debug-logging setting.
 * @returns {void}
 */
export function registerSettings() {
  game.settings.register(MODULE_ID, SETTING_KEYS.debug, {
    name: translationKey("Settings.debug.name"),
    hint: translationKey("Settings.debug.hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    /**
     * Update the client logger after a settings change.
     * @param {boolean} debug
     * @returns {void}
     */
    onChange: (debug) => configureLogging({ debug }),
  });
}

/**
 * Apply the saved logging preference during setup.
 * @returns {void}
 */
export function initializeSettings() {
  // Stored settings become readable during setup, after registration in init.
  configureLogging({ debug: game.settings.get(MODULE_ID, SETTING_KEYS.debug) });
}

/**
 * Read this client's debug setting.
 * @returns {boolean}
 */
export function getDebugEnabled() {
  return game.settings.get(MODULE_ID, SETTING_KEYS.debug);
}

/**
 * Persist the client's debug preference.
 * @param {boolean} enabled
 * @returns {Promise<boolean>}
 */
export async function setDebugEnabled(enabled) {
  if (typeof enabled !== "boolean") throw new TypeError("The debug setting must be a boolean.");
  return game.settings.set(MODULE_ID, SETTING_KEYS.debug, enabled);
}
