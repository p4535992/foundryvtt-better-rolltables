import { MODULE_ID } from "../../constants.js";
import { logger } from "../../logger.js";

/** One optional crafting integration and its installation state on this client. */
export class CraftingProvider {
  #install;
  #active = false;
  #failed = false;

  /** The synchronous install callback returns true once all integration hooks are installed. */
  constructor({ id, systems = [], readyHook = null, install, addControls = null }) {
    this.id = id;
    this.systems = systems;
    this.readyHook = readyHook;
    this.#install = install;
    this.addControls = addControls;
  }

  /** The existing world setting for this module ID. */
  get settingKey() {
    return `integration-${this.id}`;
  }

  /** Check the active module and the supported game systems. */
  isActivable() {
    return !!game.modules.get(this.id)?.active && (!this.systems.length || this.systems.includes(game.system?.id));
  }

  /** Check that this world opted into an available integration. */
  isEnabled() {
    return this.isActivable() && game.settings.get(MODULE_ID, this.settingKey) === true;
  }

  /** Whether this client has successfully installed the integration. */
  get active() {
    return this.#active;
  }

  /** Connect to the module at its ready hook, forwarding the hook arguments. */
  activate(...args) {
    if (this.#active || this.#failed) return this.#active;
    try {
      if (!this.isEnabled()) return false;
      this.#active = this.#install(...args) === true;
      if (!this.#active) logger.warn(`Crafting integration ${this.id} could not find a compatible API.`);
    } catch (error) {
      // An installer may have already wrapped a method. Retrying could wrap it twice.
      this.#failed = true;
      logger.warn(`Could not activate crafting integration ${this.id}.`, error);
    }
    return this.#active;
  }
}
