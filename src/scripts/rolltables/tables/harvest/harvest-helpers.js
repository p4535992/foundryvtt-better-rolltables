/** @import { RollTable, TokenDocument, UUID } from "../../types.js" */

import { populateSceneTokens } from "../token-rewards.js";
import { CONSTANTS } from "../../constants/constants.js";
import { BRTBetterHelpers } from "../better/brt-helper.js";
import { BetterResults } from "../../core/brt-table-results.js";
import { HarvestChatCard } from "./harvest-chat-card.js";
import { BetterRollTable } from "../../core/brt-table.js";
import ItemPilesHelpers from "../../lib/item-piles-helpers.js";
import {
    isRealBoolean,
    isRealNumber,
    parseAsArray,
    tryToConvertToNumber,
    tryToConvertToNumberSync,
} from "../../lib/lib.js";
import { RetrieveHelpers } from "../../lib/retrieve-helpers.js";

function dynamicDcEntries(value) {
    return parseAsArray(value)
        .map(entry => String(entry).split("=").map(part => part.trim()))
        .filter(([skill, formula]) => skill && formula);
}

function dynamicHarvestSkills(table) {
    const configured = parseAsArray(table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HARVEST_SKILL_VALUE_KEY))
        .map(skill => skill.trim()).filter(Boolean);
    const choices = new Set(configured);
    if (choices.size) return choices;
    for (const row of table.results) {
        const thresholds = row.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE];
        for (const [skill] of dynamicDcEntries(thresholds)) choices.add(skill);
    }
    return choices;
}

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
        await populateSceneTokens(tableEntity, token, { rollAsTableType: CONSTANTS.TABLE_TYPE_HARVEST, ...options });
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
        const betterResults = await br.buildResults(resultsBrt?.rowCurrencies, resultsBrt?.nestedCurrencies, resultsBrt?.awardTableCurrency);

        const actor = await BRTHarvestHelpers.createActor(tableEntity);
        // await RollTableToActorHelpers.addItemsToActorOld(actor, betterResults, stackSame, itemLimit);
        await ItemPilesHelpers.populateActorOrTokenViaTableResults(actor, results);
        await ItemPilesHelpers.addCurrencies(actor, ItemPilesHelpers.generateCurrenciesStringFromString(br.getCurrencyData()));

        // if (game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.ALWAYS_SHOW_GENERATED_HARVEST_AS_MESSAGE)) {
        if (isRealBoolean(options.displayChat)) {
            if (!options.displayChat) {
                return;
            }
        }

        const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll, br.getCurrencyData());
        await harvestChatCard.createChatCard(tableEntity);
        // }
    }

    /** Run the harvest draw using the active sheet's settings. */
    static async rollFromSheet(table, draw = (source, options) => this.generateChatHarvest(source, options)) {
        const { HARVEST_DC_VALUE_KEY: dcFlag, HARVEST_RESULT_DYNAMIC_DC_VALUE: dynamicFlag } = CONSTANTS.FLAGS;
        const dynamic = String(table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HARVEST_USE_DYNAMIC_DC)) === "true";
        const hasThreshold = (value) => Boolean(value) && Number(value) !== 0;
        const needsCheck = hasThreshold(table.getFlag(CONSTANTS.MODULE_ID, dcFlag)) || table.results.some((row) => {
            const flags = row.flags?.[CONSTANTS.MODULE_ID];
            return dynamic ? Boolean(flags?.[dynamicFlag]) : hasThreshold(flags?.[dcFlag]);
        });
        if (!needsCheck) return draw(table);
        const title = game.i18n.localize(`${CONSTANTS.MODULE_ID}.label.harvestCheck`);
        const label = game.i18n.localize(`${CONSTANTS.MODULE_ID}.label.harvestCheckTotal`);
        const skills = dynamic ? dynamicHarvestSkills(table) : new Set();
        let skillField = "";
        if (skills.size) {
            const options = Array.from(skills, skill => {
                const name = game.system.id === "dnd5e" && CONFIG.DND5E?.skills?.[skill]?.label;
                const text = name ? game.i18n.localize(name) : skill;
                const value = foundry.utils.escapeHTML(skill).replaceAll('"', "&quot;");
                return `<option value="${value}">${foundry.utils.escapeHTML(text)}</option>`;
            });
            if (skills.size > 1) options.unshift('<option value="" selected disabled>—</option>');
            const skillLabel = game.i18n.localize(`${CONSTANTS.MODULE_ID}.label.skill`);
            skillField = `<label class="form-group">${skillLabel}<select name="skill" required>${options.join("")}</select></label>`;
        }
        const values = await foundry.applications.api.DialogV2.input({
            window: { title }, modal: true, rejectClose: false,
            content: `${skillField}<label class="form-group">${label}<input type="number" name="check" required step="1" autofocus></label>`,
        });
        if (values?.check == null || values.check === "" || (skills.size && !skills.has(values.skill))) return;
        const dc = Number(values.check);
        if (Number.isFinite(dc)) return draw(table, skills.size ? { dc, skill: values.skill } : { dc });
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
        const betterResults = await br.buildResults(resultsBrt?.rowCurrencies, resultsBrt?.nestedCurrencies, resultsBrt?.awardTableCurrency);

        const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll, br.getCurrencyData());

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
        return new Map(dynamicDcEntries(dynamicDcValue)
            .map(([skill, formula]) => [skill, BRTBetterHelpers.tryRollSync(formula)]));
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
