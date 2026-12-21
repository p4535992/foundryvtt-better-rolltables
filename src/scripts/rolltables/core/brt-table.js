/** @import { Folder, Roll, RollTable, RollTableDraw, TableResult } from "../types.js" */

import { drawObserverRow } from "../observer-draw.js";
import { NATIVE_TABLE_DRAW } from "../default-roll-plus.js";
import { CONSTANTS } from "../constants/constants.js";
import { BRTBetterHelpers } from "../tables/better/brt-helper.js";
import { BetterResults } from "./brt-table-results.js";
import { BRTUtils } from "./utils.js";
import { LootChatCard } from "../tables/loot/loot-chat-card.js";
import { StoryChatCard } from "../tables/story/story-chat-card.js";
import { HarvestChatCard } from "../tables/harvest/harvest-chat-card.js";
import { BetterChatCard } from "../tables/better/brt-chat-card.js";
import Logger from "../lib/logger.js";
import { RetrieveHelpers } from "../lib/retrieve-helpers.js";
import ItemPilesHelpers from "../lib/item-piles-helpers.js";
import { resetTableResults } from "../lib/lib.js";
import { BRTHarvestHelpers } from "../tables/harvest/harvest-helpers.js";

/** Foundry cannot serialize an empty dice pool as a valid dice formula. */
function poolTableRolls(rolls) {
    if (!rolls.length) return Roll.create("0").evaluate();
    const pool = (CONFIG.Dice?.termTypes?.PoolTerm ?? globalThis.PoolTerm).fromRolls(rolls);
    const roll = Roll.defaultImplementation.fromTerms([pool]);
    if (rolls.every(r => r.options?.[CONSTANTS.MODULE_ID]?.percentageMiss)) {
        roll.options[CONSTANTS.MODULE_ID] = { percentageMiss: true };
    }
    return roll;
}

function isHiddenResult(result) {
    return result.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_HIDDEN_TABLE];
}

function copyDrawnResult(entry, document, changes) {
    const data = entry.clone ? entry.clone(changes, { keepId: true }) : Object.assign(foundry.utils.deepClone(entry), changes);
    if (data.type === CONST.TABLE_RESULT_TYPES.TEXT) return data;
    const flags = `flags.${CONSTANTS.MODULE_ID}`;
    if (document?.uuid) foundry.utils.setProperty(data, `${flags}.${CONSTANTS.FLAGS.GENERIC_RESULT_UUID}`, document.uuid);
    if (!data.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME]) {
        foundry.utils.setProperty(data, `${flags}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME}`, entry.text);
    }
    foundry.utils.setProperty(data, `${flags}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_ICON}`, entry.icon ?? entry.img);
    return data;
}

function percentageBound(value, fallback) {
    if (typeof value === "string" && value.trim()) value = Number(value);
    return Number.isFinite(value) ? value : fallback;
}

/** Draw once with Roll+ and retain the same rows, currency totals and dice for delivery and chat. */
export async function prepareRollPlus(tableEntity, options, { number = null, forTokenRestock = false, filterInventory = forTokenRestock, tokenRoll = null, packDraws = new Set() } = {}) {
    const additionalRolls = [];
    const chatRolls = tableEntity.displayRoll && options.displayChat !== false ? additionalRolls : null;
    const brtTable = new BetterRollTable(tableEntity, options, forTokenRestock, tokenRoll);
    await brtTable.initialize(number == null && !options.customRole && !options.customRoll ? chatRolls : null);
    const filters = filterInventory ? ItemPilesHelpers.inventoryFilters(tableEntity, options) : [];
    // Each accepted copy keeps the currency awards along its path through nested tables.
    const currencyByResult = filters.length ? new WeakMap() : null;
    const rolled = await brtTable.betterRoll(number, { poolRolls: number != null, additionalRolls: chatRolls, currencyByResult, packDraws });
    let resolvedItems;
    if (filters.length) {
        const primaryRoll = brtTable.mainRoll;
        const selected = await ItemPilesHelpers.selectFilteredResults(tableEntity, rolled.results, filters, async amount => {
            brtTable.options.resetTable = false;
            const retry = await brtTable.betterRoll(amount, { additionalRolls: chatRolls, currencyByResult, packDraws });
            if (chatRolls && retry.roll?.dice?.length && !retry.results.some(isHiddenResult)) chatRolls.push(retry.roll);
            return retry.results;
        }, true, packDraws);
        brtTable.mainRoll = primaryRoll;
        brtTable.hiddenCurrency = rolled.hiddenCurrency;
        if (rolled.results.length && !selected.results.length && !rolled.currencyOnlyAwards?.size) rolled.awardTableCurrency = false;
        rolled.results = selected.results;
        brtTable.results = selected.results;
        resolvedItems = selected.resolvedItems;
        const awards = new Set([...(rolled.currencyOnlyAwards ?? []), ...rolled.results.flatMap(result => currencyByResult.get(result) ?? [])]);
        rolled.rowCurrencies = [...awards].flatMap(award => award.rows ?? []);
        rolled.nestedCurrencies = [...awards].flatMap(award => award.table ?? []);
    }
    const builder = new BetterResults(tableEntity, rolled.results, options.stackResultsWithBRTLogic, options.rollAsTableType);
    const results = await builder.buildResults(rolled.rowCurrencies, rolled.nestedCurrencies, rolled.awardTableCurrency);
    // Restocking uses unstacked rows. Reuse the item data checked by the filter for delivery.
    const items = resolvedItems && new Map(results.map((result, i) => [result, resolvedItems.get(rolled.results[i])]));
    return { brtTable, additionalRolls, resolvedItems: items, draw: { roll: brtTable.mainRoll, results, currenciesData: builder.currencyData } };
}

/** Execute a draw with the table's configured BRT rules. */
export class BetterRollTable {
    // extends RollTable {

    /** Read the effective visibility mode for this draw. */
    get rollMode() {
        if (this.hiddenCurrency) return game.user.isGM ? "gmroll" : "blindroll";
        return this.options.rollMode;
    }

    constructor(table, options, forTokenRestock = false, tokenRoll = null) {
        this.table = table;
        this.forTokenRestock = forTokenRestock;
        this.tokenRoll = tokenRoll;
        this.childOverrides = {
            usePercentage: options?.usePercentage, useDynamicDc: options?.useDynamicDc,
            distinct: options?.distinct, distinctKeepRolling: options?.distinctKeepRolling,
        };
        this.options = foundry.utils.mergeObject(
            {
                roll: null,
                results: [],
                recursive: true,
                displayChat: false,
                rollMode: null,
                _depth: 0,
            },
            options,
        );
        this.mainRoll = undefined;
        this.drawnDistinct = new Set();
        this.preparedWorldTables = new Set();
        if (tokenRoll && this.options.roll == null) this.options.roll = tokenRoll(table);
        this.rollAsTableType = this.options.rollAsTableType
            ? this.options.rollAsTableType
            : this.table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY);
        this.options.rollAsTableType = this.rollAsTableType;
    }

    /** Inherit explicit mode overrides while allowing each nested table to supply its own defaults. */
    async childRoller(table) {
        const child = new BetterRollTable(table, {
            ...this.options,
            ...this.childOverrides,
            roll: null,
            rollAsTableType: this.options.rollAsTableTypeAllTheTables ? this.rollAsTableType : undefined,
        }, this.forTokenRestock, this.tokenRoll);
        await child.initialize();
        child.preparedWorldTables = this.preparedWorldTables;
        return child;
    }

    /** Resolve the draw options and reset per-draw state. */
    async initialize(amountRolls = null) {
        let optionsTmp = await BRTUtils.updateOptions(this.table, this.options, amountRolls, this.forTokenRestock);
        this.options = foundry.utils.mergeObject(
            {
                roll: null,
                results: [],
                recursive: true,
                displayChat: false,
                rollMode: null,
                _depth: 0,
            },
            optionsTmp,
        );
        this.mainRoll = undefined;
        this.tableUuid = this.table.uuid;
        this.preparedWorldTables = new Set();
        this.rollAsTableType = this.options.rollAsTableType
            ? this.options.rollAsTableType
            : this.table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY);
        this.options.rollAsTableType = this.rollAsTableType;
    }

    /** Apply world-table mutations once, when a positive draw actually starts. */
    async prepareTableForDraw(amount) {
        if (!(amount > 0) || !this.table.isOwner || this.table.pack || this.tableUuid?.startsWith("Compendium")) return;
        const key = this.tableUuid ?? this.table;
        if (this.preparedWorldTables.has(key)) return;
        this.preparedWorldTables.add(key);
        if (this.options.resetTable) {
            await resetTableResults(this.table);
        }

        if (this.options.normalizeTable) {
            await this.table.update({
                results: this.table.results.map((result) => ({
                    _id: result.id,
                    weight: result.range[1] - (result.range[0] - 1),
                })),
            });
            await this.table.normalize();
        }
    }

    /* -------------------------------------------- */
    /*  Methods                                     */
    /* -------------------------------------------- */

    /**
     * Display a result drawn from a RollTable in the Chat Log along.
     * Optionally also display the Roll which produced the result and configure aspects of the displayed messages.
     *
     * @param {TableResult[]} results         An Array of one or more TableResult Documents which were drawn and should
     *                                        be displayed.
     * @param {object} [options={}]           Additional options which modify message creation
     * @param {Roll} [options.roll]                 An optional Roll instance which produced the drawn results
     * @param {Object} [options.messageData={}]     Additional data which customizes the created messages
     * @param {Object} [options.messageOptions={}]  Additional options which customize the created messages
     * @param {Roll[]} [options.additionalRolls] Extra evaluated dice to include in the message.
     */
    async toMessage(results, { roll = null, messageData = {}, messageOptions = {}, additionalRolls = [] } = {}) {
        const speaker = ChatMessage.getSpeaker();

        // Construct chat data
        const flavorKey = `TABLE.DrawFlavor${results.length > 1 ? "Plural" : ""}`;
        messageData = foundry.utils.mergeObject(
            {
                flavor: game.i18n.format(flavorKey, { number: results.length, name: this.table.name }),
                user: game.user.id,
                speaker: speaker,
                rolls: this.table.displayRoll && roll ? [roll, ...additionalRolls] : [],
                sound: roll ? CONFIG.sounds.dice : null,
                flags: { "core.RollTable": this.table.id },
            },
            messageData,
        );

        // // Render the chat card which combines the dice roll with the drawn results
        // // messageData.content = await renderTemplate(CONFIG.RollTable.resultTemplate, {
        // messageData.content = await renderTemplate(`modules/${CONSTANTS.MODULE_ID}/templates/card/better-chat-card.hbs`, {
        //   description: await TextEditor.enrichHTML(this.table.description, { documents: true }),
        //   results: results.map((result) => {
        //     const r = result.toObject(false);
        //     r.text = result.getChatText();
        //     r.icon = result.icon ?? result.img ?? result.src ?? `icons/svg/d20-highlight.svg`;
        //     return r;
        //   }),
        //   rollHTML: this.table.displayRoll && roll ? await roll.render() : null,
        //   table: this.table,
        // });

        // // Create the chat message
        // return ChatMessage.implementation.create(messageData, messageOptions);
        // const rollHTML = this.table.displayRoll && roll ? await roll.render() : null;
        let betterResults = results.map((result) => {
            if (result instanceof TableResult) {
                const r = result.toObject(false);
                r.text = result.getChatText();
                r.icon = result.icon ?? result.img ?? result.src ?? `icons/svg/d20-highlight.svg`;
                return r;
            } else {
                const r = result;
                r.icon = result.icon ?? result.img ?? result.src ?? `icons/svg/d20-highlight.svg`;
                return r;
            }
        });

        if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_BETTER) {
            const betterChatCard = new BetterChatCard(betterResults, this.rollMode, roll);
            await betterChatCard.createChatCard(this.table, additionalRolls);
        } else if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_LOOT) {
            const br = new BetterResults(this.table, results, false, CONSTANTS.TABLE_TYPE_LOOT);
            betterResults = await br.buildResults();
            const currencyData = br.getCurrencyData();
            const lootChatCard = new LootChatCard(betterResults, currencyData, this.rollMode, roll);
            await lootChatCard.createChatCard(this.table, additionalRolls);
        } else if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_STORY) {
            const storyChatCard = new StoryChatCard(betterResults, this.rollMode, roll);
            await storyChatCard.createChatCard(this.table, { additionalRolls });
        } else if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_HARVEST) {
            const harvestChatCard = new HarvestChatCard(betterResults, this.rollMode, roll);
            await harvestChatCard.createChatCard(this.table, additionalRolls);
        } else {
            // Render the chat card which combines the dice roll with the drawn results
            messageData.content = await renderTemplate(CONFIG.RollTable.resultTemplate, {
                // messageData.content = await renderTemplate(`modules/${CONSTANTS.MODULE_ID}/templates/card/better-chat-card.hbs`, {
                description: await TextEditor.enrichHTML(this.table.description, { documents: true }),
                results: results.map((result) => {
                    if (result instanceof TableResult) {
                        const r = result.toObject(false);
                        r.text = result.getChatText();
                        r.icon = result.icon ?? result.img ?? result.src ?? `icons/svg/d20-highlight.svg`;
                        return r;
                    } else {
                        const r = result;
                        r.icon = result.icon ?? result.img ?? result.src ?? `icons/svg/d20-highlight.svg`;
                        return r;
                    }
                }),
                rollHTML: this.table.displayRoll && roll ? await roll.render() : null,
                table: this.table,
            });

            // Create the chat message
            return ChatMessage.implementation.create(messageData, messageOptions);
        }
    }

    /* -------------------------------------------- */

    /**
     * Draw a result from the RollTable based on the table formula or a provided Roll instance
     * @param {object} [options={}]         Optional arguments which customize the draw behavior
     * @param {Roll} [options.roll]                   An existing Roll instance to use for drawing from the table
     * @param {boolean} [options.recursive=true]      Allow drawing recursively from inner RollTable results
     * @param {TableResult[]} [options.results]       One or more table results which have been drawn
     * @param {boolean} [options.displayChat=true]    Whether to automatically display the results in chat
     * @param {string} [options.rollMode]             The chat roll mode to use when displaying the result
     * @returns {Promise<RollTableDraw>}  A Promise which resolves to an object containing the executed roll and the
     *                                      produced results.
     */
    async draw({ roll, recursive = true, results = [], displayChat = true, rollMode } = {}) {
        const draw = await this.table.draw({ roll, recursive, results, displayChat: false, rollMode, [NATIVE_TABLE_DRAW]: true });

        let newResults = [];
        for (let i = 0; i < draw.results.length; i++) {
            const r = draw.results[i];

            let formulaAmount = "";
            if (
                foundry.utils.hasProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
                )
            ) {
                formulaAmount =
                    foundry.utils.getProperty(
                        r,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
                    ) || "";
            }
            if (
                !formulaAmount &&
                foundry.utils.getProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA}`,
                )
            ) {
                formulaAmount =
                    foundry.utils.getProperty(
                        r,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA}`,
                    ) || "";
            }
            if (r.type === CONST.TABLE_RESULT_TYPES.TEXT) {
                formulaAmount = "";
            }
            const qtFormula = await BRTBetterHelpers.tryRoll(formulaAmount);

            if (qtFormula == null || qtFormula === "" || qtFormula === "1") {
                newResults.push(r);
            } else {
                const qtRoll = Roll.create(qtFormula);
                const qt = (await qtRoll.evaluate()).total;
                Logger.log(qt);
                newResults = newResults.concat(Array(qt).fill(r));
            }
        }
        draw.results = newResults;

        Logger.log(draw);

        // Forward drawn results to create chat messages
        if (displayChat) {
            await this.toMessage(draw.results, {
                roll: roll,
                messageOptions: { rollMode },
            });
        }
        Logger.log(`Draw results:`, false, draw.results);
        return draw;
    }

    /* -------------------------------------------- */

    /**
     * Draw multiple results from a RollTable, constructing a final synthetic Roll as a dice pool of inner rolls.
     * @param {number} number               The number of results to draw
     * @param {object} [options={}]         Optional arguments which customize the draw
     * @param {Roll} [options.roll]                   An optional pre-configured Roll instance which defines the dice roll to use
     * @param {boolean} [options.recursive=true]      Allow drawing recursively from inner RollTable results
     * @param {boolean} [options.displayChat=true]    Automatically display the drawn results in chat? Default is true
     * @param {string} [options.rollMode]             Customize the roll mode used to display the drawn results
     * @param {number} [options._depth] Nested table depth.
     * @param {Set<string|TableResult>} [options.packDraws] Compendium results already consumed during this draw.
     * @returns {Promise<RollTableDraw>}  The drawn results
     */
    async drawMany(number, { roll = null, recursive = true, displayChat = false, rollMode = null, _depth = 0, packDraws = new Set() } = {}) {
        await this.prepareTableForDraw(number);
        const observerDraw = !this.table.replacement && !this.table.pack && !this.table.isOwner;
        let results = [];
        let updates = [];
        const rolls = [];

        // Roll the requested number of times, marking results as drawn
        for (let n = 0; n < number; n++) {
            const draw = observerDraw ? await drawObserverRow(this, roll, _depth) : await this.roll({ roll, recursive, _depth, packDraws });
            if (!draw.results.length) {
                // A percentage roll can legitimately miss every interval. It still counts as a roll.
                if (this.options.usePercentage && draw.roll) {
                    rolls.push(draw.roll);
                    continue;
                }
                break;
            }
            rolls.push(draw.roll);
            results = results.concat(draw.results);

            // Mark results as drawn, if replacement is not used, and we are not in a Compendium pack
            if (!observerDraw && !this.table.replacement && !this.table.pack) {
                updates = updates.concat(
                    draw.results.map((r) => {
                        r.drawn = true;
                        return { _id: r.id, drawn: true };
                    }),
                );
            }
        }

        roll = await poolTableRolls(rolls);

        // Commit updates to child results
        if (updates.length) {
            await this.table.updateEmbeddedDocuments("TableResult", updates, { diff: false });
        }

        // PATCH SET FLAG FOR HIDDEN RESULT
        const isTableHidden = foundry.utils.getProperty(
            this.table,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HIDDEN_TABLE}`,
        );
        const isShowHiddenResultOnChat = foundry.utils.getProperty(
            this.table,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_SHOW_HIDDEN_RESULT_ON_CHAT}`,
        );
        results = results.map((source) => {
            const r = source.clone ? source.clone({}, { keepId: true }) : foundry.utils.deepClone(source);
            if (
                isTableHidden ||
                String(
                    foundry.utils.getProperty(
                        r,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_HIDDEN_TABLE}`,
                    ),
                ) === "true"
            ) {
                foundry.utils.setProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_HIDDEN_TABLE}`,
                    true,
                );
            } else {
                foundry.utils.setProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_HIDDEN_TABLE}`,
                    false,
                );
            }
            if (
                isShowHiddenResultOnChat ||
                String(
                    foundry.utils.getProperty(
                        r,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_SHOW_HIDDEN_RESULT_ON_CHAT}`,
                    ),
                ) === "true"
            ) {
                foundry.utils.setProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_SHOW_HIDDEN_RESULT_ON_CHAT}`,
                    true,
                );
            } else {
                foundry.utils.setProperty(
                    r,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_SHOW_HIDDEN_RESULT_ON_CHAT}`,
                    false,
                );
            }
            return r;
        });

        // Forward drawn results to create chat messages
        if (displayChat && results.length) {
            await this.toMessage(results, {
                roll: roll,
                messageOptions: { rollMode },
            });
        }

        // Return the Roll and the array of results
        return { roll, results };
    }

    /* -------------------------------------------- */

    // /**
    //  * Normalize the probabilities of rolling each item in the RollTable based on their assigned weights
    //  * @returns {Promise<RollTable>}
    //  */
    // async normalize() {
    //   let totalWeight = 0;
    //   let counter = 1;
    //   const updates = [];
    //   for (let result of this.table.results) {
    //     const w = result.weight ?? 1;
    //     totalWeight += w;
    //     updates.push({ _id: result.id, range: [counter, counter + w - 1] });
    //     counter = counter + w;
    //   }
    //   return this.table.update({ results: updates, formula: `1d${totalWeight}` });
    // }

    /* -------------------------------------------- */

    // /**
    //  * Reset the state of the RollTable to return any drawn items to the table
    //  * @returns {Promise<RollTable>}
    //  */
    // async resetResults() {
    //   const updates = this.table.results.map((result) => ({ _id: result.id, drawn: false }));
    //   return this.table.updateEmbeddedDocuments("TableResult", updates, { diff: false });
    // }

    /* -------------------------------------------- */

    /**
     * Evaluate a RollTable by rolling its formula and retrieving a drawn result.
     *
     * Note that this function only performs the roll and identifies the result, the RollTable#draw function should be
     * called to formalize the draw from the table.
     *
     * @param {object} [options={}]       Options which modify rolling behavior
     * @param {Roll} [options.roll]                   An alternative dice Roll to use instead of the default table formula
     * @param {boolean} [options.recursive=true]   If a RollTable document is drawn as a result, recursively roll it
     * @param {number} [options._depth]            An internal flag used to track recursion depth
     * @param {boolean} [options.allowTableUpdates] Allow updating drawn rows.
     * @param {Set<string|TableResult>} [options.packDraws] Compendium results consumed across recursive draws.
     * @returns {Promise<RollTableDraw>}  The Roll and results drawn by that Roll
     *
     * @example Draw results using the default table formula
     * ```js
     * const defaultResults = await table.roll();
     * ```
     *
     * @example Draw results using a custom roll formula
     * ```js
     * const roll = new Roll("1d20 + @abilities.wis.mod", actor.getRollData());
     * const customResults = await table.roll({roll});
     * ```
     */
    async roll({ roll, recursive = true, _depth = 0, allowTableUpdates = this.table.isOwner && !this.table.pack, packDraws = new Set() } = {}) {
        // Prevent excessive recursion
        if (_depth > 5) {
            throw Logger.error(
                `Maximum recursion depth exceeded when attempting to draw from RollTable ${this.table.id}`,
            );
        }

        let results = [];
        if (this.options.usePercentage) {
            if (!this.table.results.some(row => this.isResultAvailable(row, packDraws))) {
                Logger.warn(game.i18n.localize("TABLE.NoAvailableResults"), true);
                return { roll: null, results };
            }
            roll = await Roll.create("1d1000").evaluate();
            const matches = this.getResultsForRoll(roll.total, packDraws);
            if (matches.length) results = [matches[Math.floor(Math.random() * matches.length)]];
            else roll.options[CONSTANTS.MODULE_ID] = { percentageMiss: true };
        } else {
            if (!this.table.formula && allowTableUpdates) await this.table.normalize();
            if (this.options.roll) {
                roll = this.options.roll instanceof Roll ? this.options.roll : Roll.create(this.options.roll);
            }
            // Reference the provided roll formula
            const formula = this.table.formula || `1d${this.table.results.reduce((max, row) => Math.max(max, row.range[1]), 1)}`;
            roll = roll instanceof Roll ? roll : Roll.create(formula);

            // Ensure that at least one non-drawn result remains
            const available = this.table.results.filter((r) => this.isResultAvailable(r, packDraws));
            if (!available.length) {
                Logger.warn(game.i18n.localize("TABLE.NoAvailableResults"), true);
                return { roll, results };
            }

            if (this.options.distinct && !this.options.distinctKeepRolling && available.every(row => this.drawnDistinct.has(row.id))) {
                return { roll, results };
            }

            // Ensure that results are available within the minimum/maximum range
            let minRoll = (await roll.reroll({ minimize: true })).total;
            let maxRoll = (await roll.reroll({ maximize: true })).total;
            let availableRange = available.reduce(
                (range, result) => {
                    const r = result.range;
                    if (range[0] == null || r[0] < range[0]) range[0] = r[0];
                    if (range[1] == null || r[1] > range[1]) range[1] = r[1];
                    return range;
                },
                [null, null],
            );
            if (availableRange[0] > maxRoll || availableRange[1] < minRoll) {
                if (allowTableUpdates && game.settings.get(CONSTANTS.MODULE_ID, "forceNormalizeIfNoResultAreDrawn")) {
                    await resetTableResults(this.table);
                    await this.table.update({
                        results: this.table.results.map((result) => ({
                            _id: result.id,
                            weight: result.range[1] - (result.range[0] - 1),
                        })),
                    });
                    await this.table.normalize();
                    roll = Roll.create(this.table.formula);
                    minRoll = (await roll.reroll({ minimize: true })).total;
                    maxRoll = (await roll.reroll({ maximize: true })).total;

                    availableRange = await BRTBetterHelpers.retrieveAvailableRange(this.table);
                    if (availableRange[0] > maxRoll || availableRange[1] < minRoll) {
                        Logger.error(
                            "Sorry i tried everything ! No results can possibly be drawn from this table and formula.",
                            true,
                            this.table,
                        );
                        return { roll, results };
                    }
                } else {
                    Logger.warn("No results can possibly be drawn from this table and formula.", true, this.table);
                    return { roll, results };
                }
            }

            // Continue rolling until one or more results are recovered
            let iter = 0;
            while (!results.length) {
                if (iter >= 10000) {
                    Logger.error(`Failed to draw an available entry from Table ${this.table.name}, maximum iteration reached`, true);
                    break;
                }
                roll = await roll.reroll();
                results = this.getResultsForRoll(roll.total, packDraws);
                // A failed harvest check is an outcome, not a reason to roll a different result.
                if (!this.forTokenRestock && this.rollAsTableType === CONSTANTS.TABLE_TYPE_HARVEST &&
                    available.some((r) => roll.total >= r.range[0] && roll.total <= r.range[1])) break;
                iter++;
            }
        }

        if (this.options.distinct) {
            for (const row of results) this.drawnDistinct.add(row.id);
        }
        // Consume the compendium's own rows before a recursive draw replaces them with their children.
        if (this.table.pack && !this.table.replacement) {
            for (const row of results) packDraws.add(row.uuid ?? row);
        }

        // Draw results recursively from any inner Roll Tables
        if (recursive) {
            let inner = [];
            for (let result of results) {
                let formulaAmount = "";
                if (
                    foundry.utils.hasProperty(
                        result,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
                    )
                ) {
                    formulaAmount =
                        foundry.utils.getProperty(
                            result,
                            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
                        ) || "";
                }
                if (
                    !formulaAmount &&
                    foundry.utils.getProperty(
                        result,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA}`,
                    )
                ) {
                    formulaAmount =
                        foundry.utils.getProperty(
                            result,
                            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA}`,
                        ) || "";
                }

                if (result.type === CONST.TABLE_RESULT_TYPES.TEXT) {
                    formulaAmount = "";
                }
                const resultAmount = await BRTBetterHelpers.tryRoll(formulaAmount);

                let pack;
                let documentName;
                if (result.type === CONST.TABLE_RESULT_TYPES.DOCUMENT) {
                    documentName = result.documentCollection;
                } else if (result.type === CONST.TABLE_RESULT_TYPES.COMPENDIUM) {
                    pack = await RetrieveHelpers.getCompendiumCollectionAsync(result.documentCollection, false, false);
                    documentName = pack?.documentName;
                }
                if (documentName === "RollTable") {
                    const id = result.documentId;
                    const innerTable = pack ? await pack.getDocument(id) : RetrieveHelpers.getRollTableSync(id, true);
                    if (innerTable) {
                        const brtInnerTable = await this.childRoller(innerTable);
                        const innerRoll = await brtInnerTable.drawMany(resultAmount, {
                            roll: null,
                            recursive: true,
                            displayChat: false,
                            rollMode: "gmroll",
                            _depth: _depth + 1,
                            packDraws,
                        });
                        inner = inner.concat(innerRoll.results);
                    }
                } else {
                    inner.push(result);
                }
            }
            results = inner;
        }

        // Return the Roll and the results
        return { roll, results };
    }

    /* -------------------------------------------- */

    /**
     * Check whether the result is eligible for the current draw.
     * @param {TableResult} row
     * @param {Set<string|TableResult>} [packDraws]
     */
    isResultAvailable(row, packDraws) {
        return !row.drawn && !this.previewDrawn?.has(row.id) && !(this.table.pack && packDraws?.has(row.uuid ?? row));
    }

    /**
     * Get an Array of valid results for a given rolled total
     * @param {number} value    The rolled value
     * @param {Set<string|TableResult>} [packDraws] Compendium results already consumed during this draw.
     * @returns {TableResult[]} An Array of results
     */
    getResultsForRoll(value, packDraws) {
        // return this.table.results.filter((r) => !r.drawn && Number.between(value, ...r.range));
        const dc = this.options.dc;
        const skills = this.options.skills;

        //  let resultsUpdate = this.table.results.filter((r) => !r.drawn && Number.between(value, ...r.range));
        // START PATCH USE PERCENTAGE
        let resultsUpdate;
        if (this.options.usePercentage) {
            resultsUpdate = this.table.results.filter((r) => {
                const flags = r.flags?.[CONSTANTS.MODULE_ID] ?? {};
                const low = percentageBound(flags[CONSTANTS.FLAGS.GENERIC_RESULT_PERCENTAGE_LOW_VALUE], 0);
                const high = percentageBound(flags[CONSTANTS.FLAGS.GENERIC_RESULT_PERCENTAGE_HIGH_VALUE], 100);
                return this.isResultAvailable(r, packDraws) && value >= low * 10 && value <= high * 10;
            });
        } else {
            resultsUpdate = this.table.results.filter((r) => {
                return this.isResultAvailable(r, packDraws) && value >= r.range[0] && value <= r.range[1];
            });
        }

        if (this.options.rollAsTableType === CONSTANTS.TABLE_TYPE_HARVEST) {
            if (Number.isFinite(dc) && dc < this.options.minimumDc) return [];
            if (this.options.useDynamicDc) {
                // Filter by dc
                if (Number.isFinite(dc)) {
                    resultsUpdate = resultsUpdate.filter((r) => {
                        const thresholds = BRTHarvestHelpers.prepareMapDynamicDcSync(
                            foundry.utils.getProperty(
                                r,
                                `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE}`,
                            ),
                        );
                        return (skills ?? []).some((skill) => thresholds.has(skill) && dc >= thresholds.get(skill));
                    });
                }
            } else {
                // Filter by dc
                if (Number.isFinite(dc)) {
                    resultsUpdate = resultsUpdate.filter((r) => {
                        return (
                            Number(foundry.utils.getProperty(
                                r,
                                `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_DC_VALUE_KEY}`,
                            ) ?? 0) <= dc
                        );
                    });
                }
                // Filter by skill
                if (skills?.length > 0) {
                    resultsUpdate = resultsUpdate.filter((r) => {
                        return skills.includes(
                            foundry.utils.getProperty(
                                r,
                                `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_SKILL_VALUE_KEY}`,
                            ),
                        );
                    });
                }
            }
        }

        if (this.options.distinct && this.drawnDistinct.size) {
            const allowRepeats = this.options.distinctKeepRolling && !this.table.results.some(
                row => this.isResultAvailable(row, packDraws) && !this.drawnDistinct.has(row.id),
            );
            if (!allowRepeats) return resultsUpdate.filter(row => !this.drawnDistinct.has(row.id));
        }
        return resultsUpdate;
    }

    /* -------------------------------------------- */
    /*  Event Handlers                              */
    /* -------------------------------------------- */

    // /** @inheritdoc */
    // _onCreateDescendantDocuments(parent, collection, documents, data, options, userId) {
    //   this.table.table._onCreateDescendantDocuments(parent, collection, documents, data, options, userId);
    //   if (options.render !== false) this.table.collection.render();
    // }

    /* -------------------------------------------- */

    // /** @inheritdoc */
    // _onDeleteDescendantDocuments(parent, collection, documents, ids, options, userId) {
    //   this.table.table._onDeleteDescendantDocuments(parent, collection, documents, ids, options, userId);
    //   if (options.render !== false) this.table.collection.render();
    // }

    /* -------------------------------------------- */
    /*  Importing and Exporting                     */
    /* -------------------------------------------- */

    // /** @override */
    // toCompendium(pack, options = {}) {
    //   const data = this.table.toCompendium(pack, options);
    //   if (options.clearState) {
    //     for (let r of data.results) {
    //       r.drawn = false;
    //     }
    //   }
    //   return data;
    // }

    /* -------------------------------------------- */

    /**
     * Create a new RollTable document using all of the Documents from a specific Folder as new results.
     * @param {Folder} folder       The Folder document from which to create a roll table
     * @param {object} options      Additional options passed to the RollTable.create method
     * @returns {Promise<RollTable>}
     */
    static async fromFolder(folder, options = {}) {
        const results = folder.contents.map((e, i) => {
            return {
                text: e.name,
                type: folder.pack ? CONST.TABLE_RESULT_TYPES.COMPENDIUM : CONST.TABLE_RESULT_TYPES.DOCUMENT,
                documentCollection: folder.pack ? folder.pack : folder.type,
                documentId: e.id,
                img: e.thumbnail || e.img,
                weight: 1,
                range: [i + 1, i + 1],
                drawn: false,
            };
        });
        options.renderSheet = options.renderSheet ?? true;
        return this.create(
            {
                name: folder.name,
                description: `A random table created from the contents of the ${folder.name} Folder.`,
                results: results,
                formula: `1d${results.length}`,
            },
            options,
        );
    }

    /* -------------------------------------------- */
    /*  Methods BRT                                   */
    /* -------------------------------------------- */

    /**
     * @param {number} rollsAmount               The number of results to draw
     *
     * @returns {Promise<RollTableDraw>}  The Roll and results drawn by that Roll
     */
    async betterRoll(rollsAmount = null, { poolRolls = false, additionalRolls = null, currencyByResult = null, packDraws = new Set() } = {}) {
        this.previewDrawn = null;
        const amount = rollsAmount != null
            ? await BRTBetterHelpers.tryRoll(rollsAmount, 1, additionalRolls)
            : this.options?.customRoll ?? this.options?.rollsAmount;

        this.mainRoll = undefined;
        // TODO add this setting to the API ??? (DONE ?)
        const rowCurrencies = [];
        const nestedCurrencies = [];
        const currencyOnlyAwards = new Set();
        const firstResults = {
            packDraws,
            rowCurrencies,
            nestedCurrencies,
            currencyOnlyAwards,
            currencyByResult,
            additionalRolls,
            roll: this.options.roll,
            recursive: this.options.recursive,
            displayChat: this.options.displayChat,
            _depth: 0,
        };
        const rolls = poolRolls || (this.options.usePercentage && amount > 1) ? [] : null;
        const { results: resultsTmp, awardTableCurrency } = await this.rollManyOnTable(amount, firstResults, rolls);
        if (rolls) this.mainRoll = await poolTableRolls(rolls);
        if (amount > 0 && !awardTableCurrency && !resultsTmp.length && !this.mainRoll?.options?.[CONSTANTS.MODULE_ID]?.percentageMiss) {
            Logger.warn(
                `No results are be drawn with this table and with these options`,
                true,
                this.table,
                this.options,
            );
        }

        this.results = resultsTmp;
        this.hiddenCurrency = [...currencyOnlyAwards].some(award => award.hidden);
        return {
            roll: this.mainRoll,
            results: this.results,
            currencyOnlyAwards,
            hiddenCurrency: this.hiddenCurrency,
            awardTableCurrency,
            rowCurrencies,
            nestedCurrencies,
        };
    }

    /**
     * Publish the drawn results using the table's chat visibility.
     *
     * @param {Array} results
     */
    async createChatCard(results, rollMode = null, { additionalRolls = [] } = {}) {
        let msgData = { roll: this.mainRoll, messageData: {}, additionalRolls };
        let rollModeToUse = rollMode ? rollMode : this.options.rollMode;
        BRTUtils.addRollModeToChatData(msgData.messageData, rollModeToUse);
        await this.toMessage(results, msgData);
    }

    /**
     * Draw multiple results from a RollTable, constructing a final synthetic Roll as a dice pool of inner rolls.
     * @param {number} amount               The number of results to draw
     * @param {object} [options={}]         Optional arguments which customize the draw
     * @param {Roll} [options.roll]                   An optional pre-configured Roll instance which defines the dice roll to use
     * @param {boolean} [options.recursive=true]      Allow drawing recursively from inner RollTable results
     * @param {boolean} [options.displayChat=false]    Automatically display the drawn results in chat? Default is false for brt (is true on standard)
     * @param {number} [options._depth]  The rolls amount value
     *
     * @param {Roll[]} [options.additionalRolls] Accumulator for quantity dice.
     * @param {Array} [options.rowCurrencies] Currency formulas collected once per selected row, before item quantities expand.
     * @param {string[]} [options.nestedCurrencies] Table-wide formula strings collected once per successful child draw.
     * @param {WeakMap} [options.currencyByResult] Currency awards belonging to individual results when inventory filters are active.
     * @param {Set} [options.currencyOnlyAwards] Awards from successful branches without item rows.
     * @param {boolean} [options.hiddenBranch] Whether a parent link or table conceals this branch.
     * @param {Array} [options.parentAwards] Awards inherited from the current branch.
     * @param {Set<string|TableResult>} [options.packDraws] Compendium results shared by all branches of this draw.
     * @returns {Promise<RollTableDraw>}  The Roll and results drawn by that Roll
     */
    async rollManyOnTable(amount, { roll = null, recursive = true, _depth = 0, additionalRolls = null,
        rowCurrencies = null, nestedCurrencies = null, currencyByResult = null, parentAwards = [], currencyOnlyAwards = new Set(),
        hiddenBranch = false, packDraws = new Set() } = {}, rolls = null) {
        const maxRecursions = 5;
        // Prevent infinite recursion
        if (_depth > maxRecursions) {
            let msg = game.i18n.format(`${CONSTANTS.MODULE_ID}.Strings.Warnings.MaxRecursion`, {
                maxRecursions: maxRecursions,
                tableId: this.table.id,
            });
            throw Logger.error(msg);
        }

        await this.prepareTableForDraw(amount);
        const drawnResults = [];
        // A table with only a currency formula can pay out once for a positive draw.
        const rowCount = this.table.results?.size ?? this.table.results?.length;
        const tableCurrency = this.table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.LOOT_CURRENCY_STRING_KEY);
        const hidden = hiddenBranch || String(this.table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HIDDEN_TABLE)) === "true";
        if (rowCount === 0 && tableCurrency) {
            if (_depth > 0 && amount > 0) {
                for (const award of parentAwards) currencyOnlyAwards.add(award);
                for (let i = 0; i < amount; i++) {
                    nestedCurrencies?.push(tableCurrency);
                    currencyOnlyAwards.add({ table: tableCurrency, hidden });
                }
            }
            return { roll: this.mainRoll, results: [], awardTableCurrency: amount > 0 };
        }
        let awardTableCurrency = false;

        while (amount > 0) {
            // let resultToDraw = amount;
            // if we draw without replacement we need to reset the table once all entries are drawn
            if (!this.table.replacement) {
                const resultsLeft = this.table.results.reduce((n, r) => n + this.isResultAvailable(r, packDraws), 0);

                if (!this.table.results.size && !this.table.results.length) break;
                if (resultsLeft === 0) {
                    if (this.options.resetTable === false || !this.table.isOwner || this.table.pack) break;
                    await this.table.resetResults();
                    continue;
                }

                // resultToDraw = Math.min(resultsLeft, amount);
            }

            if (!this.options.usePercentage && !this.table.formula && this.table.isOwner && !this.table.pack) {
                await this.table.normalize();
                if (!this.table.formula) break;
            }

            const draw = await this.drawMany(1, { roll, recursive: false, displayChat: false, _depth, packDraws });

            if (rolls) rolls.push(...(draw.roll.terms[0].rolls ?? []));
            // The primary roll contains the first draw, or every top-level draw when pooling.
            const isAdditionalDraw = _depth > 0 || (!rolls && this.mainRoll);
            if (additionalRolls && isAdditionalDraw && draw.roll.dice?.length && !draw.results.some(isHiddenResult)) {
                additionalRolls.push(draw.roll);
            }
            if (!this.mainRoll) {
                this.mainRoll = draw.roll;
            }

            if (draw.results.length) awardTableCurrency = true;
            let drawAwards = parentAwards;
            if (_depth > 0 && tableCurrency && draw.results.length) {
                nestedCurrencies?.push(tableCurrency);
                if (currencyByResult) drawAwards = [...parentAwards, { table: tableCurrency }];
            }
            for (const entry of draw.results) {
                const flags = entry.flags?.[CONSTANTS.MODULE_ID] ?? {};
                const currencies = flags[CONSTANTS.FLAGS.GENERIC_RESULT_CURRENCIES];
                if (Array.isArray(currencies)) rowCurrencies?.push(...currencies);
                const awards = currencyByResult && currencies?.length ? [...drawAwards, { rows: currencies }] : drawAwards;
                const quantity = flags[CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY];
                const formula = quantity === "" || quantity == null ? flags[CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA] : quantity;
                const visibleRolls = isHiddenResult(entry) ? null : additionalRolls;
                const entryAmount = entry.type === CONST.TABLE_RESULT_TYPES.TEXT ? 1 : await BRTBetterHelpers.tryRoll(formula, 1, visibleRolls);

                const { document, changes } = await BRTBetterHelpers.resolveResultLink(entry);
                const innerTable = recursive && document?.documentName === "RollTable" ? document : null;
                const count = Math.max(0, Math.floor(entryAmount));
                if (innerTable) {
                    const child = await this.childRoller(innerTable);
                    const concealDice = innerTable.displayRoll === false
                        || innerTable.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HIDDEN_TABLE);
                    const nested = await child.rollManyOnTable(count, {
                        packDraws,
                        rowCurrencies,
                        nestedCurrencies,
                        currencyByResult,
                        parentAwards: awards,
                        currencyOnlyAwards,
                        hiddenBranch: hidden || isHiddenResult(entry),
                        recursive: true,
                        _depth: _depth + 1,
                        additionalRolls: concealDice ? null : visibleRolls,
                    });
                    drawnResults.push(...nested.results);
                } else {
                    for (let i = 0; i < count; i++) {
                        const result = copyDrawnResult(entry, document, changes);
                        if (currencyByResult) currencyByResult.set(result, awards);
                        drawnResults.push(result);
                    }
                }
            }
            if (this.options.usePercentage) {
                if (draw.results?.length > 0) {
                    amount = amount - draw.results?.length;
                } else {
                    amount = amount - 1;
                }
            } else {
                // amount = amount - resultToDraw ?? 1;
                amount = amount - 1;
            }
        }

        return {
            roll: this.mainRoll,
            results: drawnResults,
            awardTableCurrency,
        };
    }

    // /**
    //  * Evaluate a RollTable by rolling its formula and retrieving a drawn result.
    //  *
    //  * Note that this function only performs the roll and identifies the result, the RollTable#draw function should be
    //  * called to formalize the draw from the table.
    //  *
    //  * @param {object} [options={}]       Options which modify rolling behavior
    //  * @param {Roll} [options.roll]                   An alternative dice Roll to use instead of the default table formula
    //  * @param {boolean} [options.recursive=true]   If a RollTable document is drawn as a result, recursively roll it
    //  * @param {number} [options._depth]            An internal flag used to track recursion depth
    //  *
    //  * @returns {Promise<RollTableDraw>}  The Roll and results drawn by that Roll
    //  *
    //  * @example Draw results using the default table formula
    //  * ```js
    //  * const defaultResults = await table.roll();
    //  * ```
    //  *
    //  * @example Draw results using a custom roll formula
    //  * ```js
    //  * const roll = new Roll("1d20 + @abilities.wis.mod", actor.getRollData());
    //  * const customResults = await table.roll({roll});
    //  * ```
    //  */
    // async roll({ roll = null, recursive = true, displayChat = false, _depth = 0 } = {}) {
    //   let resultsBrt = await this.rollManyOnTable(1, { roll, recursive, displayChat, _depth });
    //   // Patch add uuid to every each result for better module compatibility
    //   let resultsTmp = [];
    //   for (const r of resultsBrt?.results ?? []) {
    //     let rTmp = r;
    //     if (rTmp.type !== CONST.TABLE_RESULT_TYPES.TEXT) {
    //       let rDoc = await BRTBetterHelpers.retrieveDocumentFromResultOnlyUuid(r, false);
    //      if(!rDoc || !rDoc.uuid) {
    //        Logger.warn(`Cannot find document for result`, false, r);
    //        if(!rDoc) {
    //          rDoc = {};
    //        }
    //      }
    //       if (!foundry.utils.getProperty(rTmp, `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_UUID}`) && rDoc.uuid) {
    //         foundry.utils.setProperty(rTmp, `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_UUID}`, rDoc.uuid ?? "");
    //       }
    //     }
    //     resultsTmp.push(rTmp);
    //   }
    //   return {
    //     roll: resultsBrt.roll,
    //     results: resultsTmp,
    //   };
    // }
}
