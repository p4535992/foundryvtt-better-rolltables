/** @import { RollTable, TokenDocument, UUID } from "../../types.js" */

import { CONSTANTS } from "../../constants/constants.js";
import { BRTBetterHelpers } from "../better/brt-helper.js";
import { BetterResults } from "../../core/brt-table-results.js";
import { HarvestChatCard } from "./harvest-chat-card.js";
import { BetterRollTable } from "../../core/brt-table.js";
import Logger from "../../lib/Logger.js";
import ItemPilesHelpers from "../../lib/item-piles-helpers.js";
import {
    isRealBoolean,
    isRealNumber,
    parseAsArray,
    tryToConvertToNumber,
    tryToConvertToNumberSync,
} from "../../lib/lib.js";
import { RetrieveHelpers } from "../../lib/retrieve-helpers.js";

/** Resolve harvest checks and distribute the resulting materials. */
export class BRTHarvestHelpers {
    /**
     * Roll a table an add the resulting harvest to a given token.
     *
     * @param {RollTable} tableEntity
     * @param {TokenDocument} token
     * @param {object} [options]
     * @returns
     */
    static async addHarvestToSelectedToken(tableEntity, token = null, options = {}) {
        let tokenstack;
        if (null == token && canvas.tokens.controlled.length === 0) {
            return Logger.error("Please select a token first");
        } else {
            tokenstack = token ? (token.constructor === Array ? token : [token]) : canvas.tokens.controlled;
        }
        Logger.info("Harvest generation started.");

        const brtTable = new BetterRollTable(tableEntity, options);
        await brtTable.initialize();

        for (const token of tokenstack) {
            Logger.info(`Harvest generation started on token '${token.name}'`, true);
            /*
            await ItemPilesHelpers.populateActorOrTokenViaTable(token, tableEntity, options);

            const currencyString = tableEntity.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.LOOT_CURRENCY_STRING_KEY);
            const currencyData = ItemPilesHelpers.generateCurrenciesStringFromString(currencyString);
            await ItemPilesHelpers.addCurrencies(token, currencyData);
            */

            const resultsBrt = await brtTable.betterRoll();
            const rollMode = brtTable.rollMode;
            const roll = brtTable.mainRoll;

            const results = resultsBrt?.results;
            const br = new BetterResults(
                tableEntity,
                results,
                options?.stackResultsWithBRTLogic,
                options?.rollAsTableType,
            );
            const betterResults = await br.buildResults();

            await ItemPilesHelpers.populateActorOrTokenViaTableResults(token, results);

            Logger.info(`Harvest generation ended on token '${token.name}'`, true);

            if (isRealBoolean(options.displayChat)) {
                if (!options.displayChat) {
                    continue;
                }
            }

            const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll);
            await harvestChatCard.createChatCard(tableEntity);
        }
        Logger.info("Harvest generation complete.");
        return;
    }

    /**
     * Resolve the harvest table and prepare its rewards.
     *
     * @param {*} tableEntity
     */
    static async generateHarvest(tableEntity, options = {}) {
        const brtTable = new BetterRollTable(tableEntity, options);
        await brtTable.initialize();

        const resultsBrt = await brtTable.betterRoll();


        const rollMode = brtTable.rollMode;
        const roll = brtTable.mainRoll;

        const results = resultsBrt?.results;
        const br = new BetterResults(tableEntity, results, options?.stackResultsWithBRTLogic, options?.rollAsTableType);
        const betterResults = await br.buildResults();

        const actor = await BRTHarvestHelpers.createActor(tableEntity);
        // await RollTableToActorHelpers.addItemsToActorOld(actor, betterResults, stackSame, itemLimit);
        await ItemPilesHelpers.populateActorOrTokenViaTableResults(actor, results);

        // if (game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.ALWAYS_SHOW_GENERATED_HARVEST_AS_MESSAGE)) {
        if (isRealBoolean(options.displayChat)) {
            if (!options.displayChat) {
                return;
            }
        }

        const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll);
        await harvestChatCard.createChatCard(tableEntity);
        // }
    }

    /** Run the harvest draw using the active sheet's settings. */
    static async rollFromSheet(table) {
        const dcFlag = CONSTANTS.FLAGS.HARVEST_DC_VALUE_KEY;
        const hasThreshold = (value) => Boolean(value) && Number(value) !== 0;
        const needsCheck = hasThreshold(table.getFlag(CONSTANTS.MODULE_ID, dcFlag)) || table.results.some((row) => {
            const flags = row.flags?.[CONSTANTS.MODULE_ID];
            return hasThreshold(flags?.[dcFlag]) || Boolean(flags?.[CONSTANTS.FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE]);
        });
        if (!needsCheck) return this.generateChatHarvest(table);
        const title = game.i18n.localize(`${CONSTANTS.MODULE_ID}.label.harvestCheck`);
        const label = game.i18n.localize(`${CONSTANTS.MODULE_ID}.label.harvestCheckTotal`);
        const dc = await Dialog.prompt({
            title,
            content: `<label>${label}<input type="number" name="check" required step="1" autofocus></label>`,
            callback: (html) => html.find("[name=check]")[0].valueAsNumber,
            rejectClose: false,
        });
        if (Number.isFinite(dc)) return this.generateChatHarvest(table, { dc });
    }

    /** Draw the harvest table and display its rewards in chat. */
    static async generateChatHarvest(tableEntity, options = {}) {
        const brtTable = new BetterRollTable(tableEntity, options);
        await brtTable.initialize();
        const resultsBrt = await brtTable.betterRoll();

        const rollMode = brtTable.rollMode;
        const roll = brtTable.mainRoll;
        const results = resultsBrt?.results;

        const br = new BetterResults(tableEntity, results, options?.stackResultsWithBRTLogic, options?.rollAsTableType);
        const betterResults = await br.buildResults();

        const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll);

        await harvestChatCard.createChatCard(tableEntity);
    }

    /** Find the configured recipient actor or create one for the table. */
    static async createActor(table, overrideName = undefined) {
        const actorName = overrideName || table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HARVEST_ACTOR_NAME_KEY);
        let actor = game.actors.getName(actorName);
        if (!actor) {
            actor = await Actor.create({
                name: actorName || "New Harvest",
                type: game.itempiles.API.ACTOR_CLASS_TYPE, // game.settings.get(CONSTANTS.MODULE_ID, SETTINGS.DEFAULT_ACTOR_NPC_TYPE),
                img: `modules/${CONSTANTS.MODULE_ID}/assets/artwork/chest.webp`,
                sort: 12000,
                token: { actorLink: true },
            });
        }

        return actor;
    }

    /**
     *
     * @param {string} dynamicDcValue
     * @param {number} dc
     * @param {string} skill
     * @returns {boolean}
     */
    static calculateDynamicDcSync(dynamicDcValue, dc, skill) {
        if (!isRealNumber(dc) || parseInt(dc) <= 0) {
            return false;
        }
        if (!skill) {
            return false;
        }
        const mapDynamicDc = BRTHarvestHelpers.prepareMapDynamicDcSync(dynamicDcValue);
        if (!mapDynamicDc.has(skill.trim())) {
            return false;
        }
        if (mapDynamicDc.get(skill.trim()) <= parseInt(dc)) {
            return true;
        } else {
            return false;
        }
    }

    /**
     *
     * @param {string} dynamicDcValue
     * @returns {Map<string,string>}
     */
    static prepareMapDynamicDcSync(dynamicDcValue) {
        const dynamicDcValues = parseAsArray(dynamicDcValue);
        const mapDynamicDc = new Map();
        for (const entry of dynamicDcValues) {
            if (!entry || !entry.includes("=")) {
                continue;
            }
            const ss = entry.split("=");
            const skillEntry = ss[0].trim();
            const dcEntry = ss[1].trim();
            mapDynamicDc.set(skillEntry, BRTBetterHelpers.tryRollSync(dcEntry));
        }
        return mapDynamicDc;
    }

    /**
     *
     * @param {string} dynamicDcValue
     * @returns {string} A joiner string of value X=10,Y=20
     */
    static prepareValueDynamicDcSync(dynamicDcValue) {
        const mapDynamicDc = BRTHarvestHelpers.prepareMapDynamicDcSync(dynamicDcValue);
        let asStrings = [];
        for (let [key, value] of mapDynamicDc.entries()) {
            asStrings.push(`${key}=${value}`);
        }
        return asStrings.join(",").trim();
    }

    /**
     * Utility method to retrieve the minimal dc value present on the table
     * @param {RollTable|string|UUID} tableEntity
     * @returns {Promise<number>} The minimal dc founded or 0 otherwise
     */
    static async retrieveMinDCOnTable(tableEntity) {
        const table = await RetrieveHelpers.getRollTableAsync(tableEntity);
        const dcs = [];
        let results = table.results?.contents || [];

        // const brtTypeToCheck = BRTUtils.retrieveBRTType(tableEntity);

        const useDynamicDcOnTable = foundry.utils.getProperty(
            table,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_USE_DYNAMIC_DC}`,
        );
        for (const r of results) {
            if (
                useDynamicDcOnTable
                // && brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST
            ) {
                const dynamicDcValue = foundry.utils.getProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE}`,
                );
                if (dynamicDcValue) {
                    const mapDynamicDc = BRTHarvestHelpers.prepareMapDynamicDcSync(dynamicDcValue);
                    for (const dcValue of mapDynamicDc.values()) {
                        dcs.push(await tryToConvertToNumber(dcValue));
                    }
                }
            } else {
                const dcValue = foundry.utils.getProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_DC_VALUE_KEY}`,
                );
                dcs.push(await tryToConvertToNumber(dcValue));
            }
        }
        const minimalDC = Math.min(...dcs);
        return minimalDC;
    }

    /**
     * Utility method to retrieve the minimal dc value present on the table
     * @param {RollTable|string|UUID} tableEntity
     * @returns {number} The minimal dc founded or 0 otherwise
     */
    static retrieveMinDCOnTableSync(tableEntity) {
        const table = RetrieveHelpers.getRollTableSync(tableEntity);
        const dcs = [];
        let results = table.results?.contents || [];

        // const brtTypeToCheck = BRTUtils.retrieveBRTType(tableEntity);

        const useDynamicDcOnTable = foundry.utils.getProperty(
            table,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_USE_DYNAMIC_DC}`,
        );
        for (const r of results) {
            if (
                useDynamicDcOnTable
                // && brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST
            ) {
                const dynamicDcValue = foundry.utils.getProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE}`,
                );
                if (dynamicDcValue) {
                    const mapDynamicDc = BRTHarvestHelpers.prepareMapDynamicDcSync(dynamicDcValue);
                    for (const dcValue of mapDynamicDc.values()) {
                        dcs.push(tryToConvertToNumberSync(dcValue));
                    }
                }
            } else {
                const dcValue = foundry.utils.getProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_DC_VALUE_KEY}`,
                );
                dcs.push(tryToConvertToNumberSync(dcValue));
            }
        }
        const minimalDC = Math.min(...dcs);
        return minimalDC;
    }
}
