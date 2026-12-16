/**
 * Register Better Roll Tables with the Foundry 14 lifecycle.
 * @module
 */

import "./styles/module.scss";
import "./styles/brt.scss";
import "./styles/brt-actor-list.css";
import { registerRolltablesHooks } from "./scripts/rolltables/lifecycle.js";

registerRolltablesHooks();
