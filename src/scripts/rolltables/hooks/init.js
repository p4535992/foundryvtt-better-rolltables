import API from "../api.js";
import { registerDefaultRollPlus } from "../default-roll-plus.js";
import { CONSTANTS } from "../constants/constants.js";
import { BetterTables } from "../better-tables.js";
import { registerResultLinkControls } from "../tables/result-link-controls.js";
import { registerRestockButtonHooks } from "../tables/rolltable-sheet.js";
import { registerItemPilesRestock } from "../tables/token-restock-dialog.js";
import { BRTUtils } from "../core/utils.js";
import { addSubtypeSettings } from "../tables/subtype-controls.js";
import { addIssueTrackerLink, registerSettings } from "../settings.js";
import { BetterRollTableBetterConfig } from "../tables/better/brt-rolltable-config.js";
import SETTINGS from "../constants/settings.js";
import { BetterRollTableLootConfig } from "../tables/loot/loot-rolltable-config.js";
import { BetterRollTableStoryConfig } from "../tables/story/story-rolltable-config.js";
import { BetterRollTableHarvestConfig } from "../tables/harvest/harvest-rolltable-config.js";
import { isEmptyObject } from "../lib/lib.js";
import CompendiumsHelpers from "../lib/compendiums-helpers.js";
import BRTActorList from "../apps/actor-list/brt-actor-list.js";
import Logger from "../lib/logger.js";

/**
 * @module BetterRollTables.BetterRolltableHooks
 *
 *
 */
/** Connect sheet actions, compendium menus and chat cards to Foundry hooks. */
class BetterRolltableHooks {
    // /**
    //  * Hooks on game hooks and attaches methods
    //  */
    // static init() {
    //   Hooks.once("init", BetterRolltableHooks.foundryInit);
    //   Hooks.once("ready", BetterRolltableHooks.foundryReady);
    //   Hooks.once("aipSetup", BetterRolltableHooks.onAIPSetup);
    //   Hooks.once("devModeReady", BetterRolltableHooks.onDevModeReady);
    //   Hooks.once("setup", BetterRolltableHooks.foundrySetup);
    // }

    /** Expose the API and register the module's template helpers. */
    static foundrySetup(api = API) {
        game.modules.get(CONSTANTS.MODULE_ID).api = api;
        if (game.settings.get(CONSTANTS.MODULE_ID, SETTINGS.DEFAULT_ROLL_PLUS)) {
            registerDefaultRollPlus(api.betterTables);
        }

        // For retrocompatibility only...
        // game.betterTables
        game.betterTables = game.modules.get(CONSTANTS.MODULE_ID).api.betterTables;

        // game.modules.get(CONSTANTS.MODULE_ID).public.API;
        game.modules.get(CONSTANTS.MODULE_ID).public = {
            API: game.modules.get(CONSTANTS.MODULE_ID).api,
        };

        // Freeze the public API so it can't be modified.
        Object.freeze(game.modules.get(CONSTANTS.MODULE_ID).public);
    }

    /** Prepare the module's integrations once the world is ready. */
    static async foundryReady() {
        // const moduleSettings = new Settings();
        // moduleSettings.registerSettings();

        // if (game.settings.get(CONSTANTS.MODULE_ID, SETTINGS.ENABLE_OLD_BEHAVIOR)) {
        //   Hooks.on("renderRollTableConfig", BetterRT.enhanceRollTableView);
        // }
        Hooks.on("renderSettingsConfig", addIssueTrackerLink);
        Hooks.on("renderSettingsConfig", addSubtypeSettings);
        registerItemPilesRestock();
        registerRestockButtonHooks();
        Hooks.on("renderRollTableConfig", BetterTables.checkRenderDefaultRollTableConfig);
        Hooks.on("createToken", (tokenDocument) => {
            if (game.users.activeGM !== game.user) return;
            API.autoPopulateToken(tokenDocument).catch((error) => {
                Logger.error("autoPopulateToken | Could not populate the token", false, error);
            });
        });

        // TODO OTHER MODULES DO THIS
        // Hooks.on("renderJournalPageSheet", BetterTables.handleRolltableLink);
        // Hooks.on("renderItemSheet", BetterTables.handleRolltableLink);
        // Hooks.on("dropRollTableSheetData", BetterTables.handleDropRollTableSheetData);

        // Handlebars.registerHelper("brt-ifequals", function (arg1, arg2, options) {
        //   return arg1 == arg2 ? options.fn(this) : options.inverse(this);
        // });

        // https://stackoverflow.com/questions/47681668/handlebars-if-else-if-else-with-string-equality-function
        // Handlebars.registerHelper("brt-eq", function () {
        //   const args = Array.prototype.slice.call(arguments, 0, -1);
        //   return args.every(function (expression) {
        //       return args[0] === expression;
        //   });
        // });

        /** Register Handlebar helpers **/
        /** checks if the first argument is equal to any of the subsequent arguments */
        Handlebars.registerHelper("ifcontain", function () {
            const options = arguments[arguments.length - 1];
            for (let i = 1; i < arguments.length - 1; i++) {
                if (arguments[0] === arguments[i]) {
                    return options.fn(this);
                }
            }
            return options.inverse(this);
        });

        // Handlebars.registerHelper("brt-ifEquals", function (arg1, arg2, options) {
        //   return arg1 == arg2 ? options.fn(this) : options.inverse(this);
        // });

        /** checks if the first argument is greater than the second argument */
        Handlebars.registerHelper("ifgt", function (a, b, options) {
            return a > b ? options.fn(this) : options.inverse(this);
        });

        // Handlebars.registerHelper("brt-ifeq", function (a, b, options) {
        //   return a == b ? options.fn(this) : options.inverse(this);
        // });

        // Handlebars.registerHelper("brt-uneq", function (a, b, options) {
        //   return a != b ? options.fn(this) : options.inverse(this);
        // });

        /** return fas icon based on document name */
        Handlebars.registerHelper("entity-icon", function (documentName) {
            return BRTUtils.getIconByEntityType(documentName);
        });

        Handlebars.registerHelper("format-currencies", function (currenciesData) {
            const api = game.itempiles?.API;
            const units = api?.getCurrenciesAbbreviations?.() ?? [...(api?.CURRENCIES ?? []), ...(api?.SECONDARY_CURRENCIES ?? [])].map(c => c.abbreviation);
            const labels = new Map(units.filter(Boolean).map(unit => {
                const label = unit.replace("{#}", "").trim();
                return [label.toLowerCase(), label];
            }));
            return Object.entries(currenciesData).map(([unit, amount]) => `${amount} ${labels.get(unit.toLowerCase()) ?? unit}`).join(", ");
        });

        Handlebars.registerHelper("switch", function (value, options) {
            this.switch_value = value;
            return options.fn(this);
        });

        Handlebars.registerHelper("brt-isEmpty", function (value, options) {
            // return value === undefined ||
            //   value === null ||
            //   (value instanceof Object && Object.keys(value).length === 0) ||
            //   (value instanceof Array && value.length === 0)
            //   ? options.fn(this)
            //   : options.inverse(this);
            return isEmptyObject(value) || value === "" ? options.fn(this) : options.inverse(this);
        });

        Handlebars.registerHelper("brt-unlessEmpty", function (value, options) {
            // return value !== undefined &&
            //   value !== null &&
            //   ((value instanceof Object && Object.keys(value).length > 0) || (value instanceof Array && value.length > 0))
            //   ? options.fn(this)
            //   : options.inverse(this);
            return !isEmptyObject(value) && value !== "" ? options.fn(this) : options.inverse(this);
        });

        Handlebars.registerHelper("case", function (value, options) {
            if (value === this.switch_value) {
                return options.fn(this);
            }
        });

        // await API.updateSpellCache();
        await CompendiumsHelpers.initializeCompendiumCache();
    }

    /** Register sheet classes, settings and macros during Foundry initialization. */
    static foundryInit() {
        registerSettings();
        registerResultLinkControls();
        Hooks.on("renderChatMessageHTML", BetterTables.handleChatMessageButtons);

        Hooks.on("getCompendiumDirectoryEntryContext", BetterTables.enhanceCompendiumContextMenu);
        Hooks.on("getRollTableContextOptions", BetterTables.enhanceRolltableContextMenu);
        Hooks.once("aipSetup", BetterRolltableHooks.onAIPSetup);

        Hooks.on("getActorSheetHeaderButtons", (app, array, _options) => {
            BRTActorList.initializeActorList(app, array);
        });

        // WE DON'T NEED THIS WITH BRT WE ALREADY OVERRRIDE THE ROLL MODE
        // libWrapper.register(CONSTANTS.MODULE_ID, "RollTable.prototype.draw", BetterTables.rolltableDrawHandler, "MIXED");

        RollTables.registerSheet(CONSTANTS.MODULE_ID, BetterRollTableBetterConfig, {
            label: "BRT - Better Rolltable",
            makeDefault: false,
        });
        RollTables.registerSheet(CONSTANTS.MODULE_ID, BetterRollTableLootConfig, {
            label: "BRT - Loot Rolltable",
            makeDefault: false,
        });
        RollTables.registerSheet(CONSTANTS.MODULE_ID, BetterRollTableStoryConfig, {
            label: "BRT - Story Rolltable",
            makeDefault: false,
        });
        RollTables.registerSheet(CONSTANTS.MODULE_ID, BetterRollTableHarvestConfig, {
            label: "BRT - Harvest Rolltable",
            makeDefault: false,
        });
    }

    /**
     * Register with AIP
     *
     * Register fields with autocomplete inline properties
     */
    static async onAIPSetup() {
        const autocompleteInlinePropertiesApi = game.modules.get("autocomplete-inline-properties").API;
        const DATA_MODE = autocompleteInlinePropertiesApi.CONST.DATA_MODE;

        // AIP
        // Define the config for our package
        const config = {
            packageName: CONSTANTS.MODULE_ID,
            sheetClasses: [
                {
                    name: "RolltableConfig", // this _must_ be the class name of the `Application` you want it to apply to
                    fieldConfigs: [
                        {
                            selector: `.tags .tagger input`,
                            showButton: true,
                            allowHotkey: true,
                            dataMode: DATA_MODE.OWNING_ACTOR_DATA,
                        },
                    ],
                },
            ],
        };

        // Add our config
        autocompleteInlinePropertiesApi.PACKAGE_CONFIG.push(config);
    }

    //   static onDevModeReady({ registerPackageDebugFlag }) {
    //     registerPackageDebugFlag(CONSTANTS.MODULE_ID);
    //   }
}

export { BetterRolltableHooks };
