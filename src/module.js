/**
 * Register Better Roll Tables with the Foundry 12 lifecycle.
 * @module
 */

import "./styles/module.scss";
import "./styles/brt.scss";
import "./styles/brt-actor-list.css";
import { registerRolltablesHooks } from "./rolltables/lifecycle.js";

registerRolltablesHooks();
