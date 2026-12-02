/**
 * Bind module lifecycle stages to Foundry hooks.
 * @module
 */

import { failModuleInitialization, moduleApi } from "../api.js";
import { logger, reportError } from "../logger.js";
import { onInit } from "./init.js";
import { onSetup } from "./setup.js";
import { onReady } from "./ready.js";

let registered = false;

/**
 * Run one lifecycle stage and capture its startup failures.
 * @param {string} name
 * @param {() => void | Promise<void>} handler
 * @returns {Promise<void>}
 */
async function runStage(name, handler) {
  if (moduleApi.status === "failed") return;
  try {
    await handler();
    logger.debug(`Lifecycle stage completed: ${name}`);
  } catch (error) {
    failModuleInitialization(error);
    reportError(`Initialization (${name})`, error);
  }
}

/**
 * Bind initialization, setup and ready callbacks once.
 * @param {{init?: () => void, setup?: () => void, ready?: () => Promise<void>}} [stages]
 * @returns {void}
 */
export function registerHooks({ init = onInit, setup = onSetup, ready = onReady } = {}) {
  if (registered) return;
  registered = true;

  Hooks.once("init", () => runStage("init", init));
  Hooks.once("setup", () => runStage("setup", setup));
  Hooks.once("ready", () => runStage("ready", ready));
}
