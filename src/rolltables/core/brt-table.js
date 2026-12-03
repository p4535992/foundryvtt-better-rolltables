import { drawObserverRow } from "../observer-draw.js";
import { NATIVE_TABLE_DRAW } from "../default-roll-plus.js";
import { CONSTANTS } from "../constants/constants.js";
import { isRealNumber } from "../lib/lib.js";
import { BRTBetterHelpers } from "../tables/better/brt-helper.js";
import { BetterResults } from "./brt-table-results.js";
import { BRTUtils } from "./utils.js";
import { LootChatCard } from "../tables/loot/loot-chat-card.js";
import { StoryChatCard } from "../tables/story/story-chat-card.js";
import { HarvestChatCard } from "../tables/harvest/harvest-chat-card.js";
import { BetterChatCard } from "../tables/better/brt-chat-card.js";
import Logger from "../lib/Logger.js";
import { RetrieveHelpers } from "../lib/retrieve-helpers.js";
import { BRTHarvestHelpers } from "../tables/harvest/harvest-helpers.js";

export class BetterRollTable {
    // extends RollTable {

    get rollMode() {
        return this.options.rollMode;
    }

    constructor(table, options) {
        this.table = table;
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
        this.blackListForDistinct = [];
        this.rollAsTableType = this.options.rollAsTableType
            ? this.options.rollAsTableType
            : this.table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY);
        this.options.rollAsTableType = this.rollAsTableType;
    }

    async initialize() {
        let optionsTmp = await BRTUtils.updateOptions(this.table, this.options);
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
        if (this.table.isOwner && !this.tableUuid.startsWith("Compendium")) {
            if (this.options.resetTable) {
                await this.table.reset();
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
        this.rollAsTableType = this.options.rollAsTableType
            ? this.options.rollAsTableType
            : this.table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY);
        this.options.rollAsTableType = this.rollAsTableType;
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
     */
    async toMessage(results, { roll = null, messageData = {}, messageOptions = {} } = {}) {
        const speaker = ChatMessage.getSpeaker();

        // Construct chat data
        const flavorKey = `TABLE.DrawFlavor${results.length > 1 ? "Plural" : ""}`;
        messageData = foundry.utils.mergeObject(
            {
                flavor: game.i18n.format(flavorKey, { number: results.length, name: this.table.name }),
                user: game.user.id,
                speaker: speaker,
                type: roll ? CONST.CHAT_MESSAGE_TYPES.ROLL : CONST.CHAT_MESSAGE_TYPES.OTHER,
                rolls: this.table.displayRoll && roll ? [roll] : [],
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
            await betterChatCard.createChatCard(this.table);
        } else if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_LOOT) {
            const br = new BetterResults(this.table, results, false, CONSTANTS.TABLE_TYPE_LOOT);
            betterResults = await br.buildResults();
            const currencyData = br.getCurrencyData();
            const lootChatCard = new LootChatCard(betterResults, currencyData, this.rollMode, roll);
            await lootChatCard.createChatCard(this.table);
        } else if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_STORY) {
            const storyChatCard = new StoryChatCard(betterResults, this.rollMode, roll);
            await storyChatCard.createChatCard(this.table);
        } else if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_HARVEST) {
            const harvestChatCard = new HarvestChatCard(betterResults, this.rollMode, roll);
            await harvestChatCard.createChatCard(this.table);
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
     * @returns {Promise<{RollTableDraw}>}  A Promise which resolves to an object containing the executed roll and the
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
     * @returns {Promise<{RollTableDraw}>}  The drawn results
     */
    async drawMany(number, { roll = null, recursive = true, displayChat = false, rollMode = null, _depth = 0 } = {}) {
        const observerDraw = !this.table.replacement && !this.table.pack && !this.table.isOwner;
        let results = [];
        let updates = [];
        const rolls = [];

        // Roll the requested number of times, marking results as drawn
        for (let n = 0; n < number; n++) {
            const draw = observerDraw ? await drawObserverRow(this, roll, _depth) : await this.roll({ roll, recursive, _depth });
            if (draw.results.length) {
                rolls.push(draw.roll);
                results = results.concat(draw.results);
            } else break;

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

        // Construct a Roll object using the constructed pool
        const pool = (CONFIG.Dice?.termTypes?.PoolTerm ?? globalThis.PoolTerm).fromRolls(rolls);
        roll = Roll.defaultImplementation.fromTerms([pool]);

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
    async roll({ roll, recursive = true, _depth = 0, allowTableUpdates = this.table.isOwner } = {}) {
        // Prevent excessive recursion
        if (_depth > 5) {
            throw Logger.error(
                `Maximum recursion depth exceeded when attempting to draw from RollTable ${this.table.id}`,
            );
        }

        // If there is no formula, automatically calculate an even distribution
        if (!this.table.formula && allowTableUpdates) {
            await this.table.normalize();
        }

        let results = [];

        // // Ensure that at least one non-drawn result remains
        // const available = this.table.results.filter((r) => !r.drawn);
        // if (!available.length) {
        //   Logger.warn(game.i18n.localize("TABLE.NoAvailableResults"), true);
        //   return { roll, results };
        // }

        if (this.options.usePercentage) {
            // Reference the provided roll formula
            roll = Roll.create(`1d1000`);

            // Ensure that at least one non-drawn result remains
            const available = this.table.results.filter((r) => this.isResultAvailable(r));
            if (!available.length) {
                Logger.warn(game.i18n.localize("TABLE.NoAvailableResults"), true);
                return { roll, results };
            }

            // Ensure that results are available within the minimum/maximum range
            const minRoll = 1;
            const maxRoll = 1000;
            const availableRange = available.reduce(
                (range, result) => {
                    const percentageValueLFlag =
                        foundry.utils.getProperty(
                            result,
                            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_PERCENTAGE_LOW_VALUE}`,
                        ) ?? null;
                    let percentageValueLTmp = isRealNumber(percentageValueLFlag) ? percentageValueLFlag : 0;
                    percentageValueLTmp = percentageValueLTmp * 10;

                    const percentageValueHFlag =
                        foundry.utils.getProperty(
                            result,
                            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_PERCENTAGE_HIGH_VALUE}`,
                        ) ?? null;
                    let percentageValueHTmp = isRealNumber(percentageValueHFlag) ? percentageValueHFlag : 100;
                    percentageValueHTmp = percentageValueHTmp * 10;

                    const r = [percentageValueLTmp, percentageValueHTmp];
                    if (!range[0] || r[0] < range[0]) range[0] = r[0];
                    if (!range[1] || r[1] > range[1]) range[1] = r[1];
                    return range;
                },
                [null, null],
            );
            if (availableRange[0] > maxRoll || availableRange[1] < minRoll) {
                // Logger.warn("No results can possibly be drawn from this table and formula.", true);
                return { roll, results };
            }

            roll = await roll.reroll();
            // results = this.getResultsForRoll(roll.total);
            let resultsTmp = this.getResultsForRoll(roll.total);
            if (resultsTmp?.length > 0) {
                let resultTmp = resultsTmp[Math.floor(Math.random() * resultsTmp.length)];
                results = [resultTmp];
            }
        } else {
            if (this.options.roll) {
                roll = this.options.roll instanceof Roll ? this.options.roll : Roll.create(this.options.roll);
            }
            // Reference the provided roll formula
            const formula = this.table.formula || `1d${this.table.results.reduce((max, row) => Math.max(max, row.range[1]), 1)}`;
            roll = roll instanceof Roll ? roll : Roll.create(formula);

            // Ensure that at least one non-drawn result remains
            const available = this.table.results.filter((r) => this.isResultAvailable(r));
            if (!available.length) {
                Logger.warn(game.i18n.localize("TABLE.NoAvailableResults"), true);
                return { roll, results };
            }

            // Ensure that results are available within the minimum/maximum range
            let minRoll = (await roll.reroll({ minimize: true })).total;
            let maxRoll = (await roll.reroll({ maximize: true })).total;
            let availableRange = available.reduce(
                (range, result) => {
                    const r = result.range;
                    if (!range[0] || r[0] < range[0]) range[0] = r[0];
                    if (!range[1] || r[1] > range[1]) range[1] = r[1];
                    return range;
                },
                [null, null],
            );
            if (availableRange[0] > maxRoll || availableRange[1] < minRoll) {
                if (allowTableUpdates && game.settings.get(CONSTANTS.MODULE_ID, "forceNormalizeIfNoResultAreDrawn")) {
                    await this.table.reset();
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
                    // START PATCH DISTINCT VALUES
                    const isTableDistinct = foundry.utils.getProperty(
                        this.table,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_DISTINCT_RESULT}`,
                    );
                    const isTableDistinctKeepRolling = foundry.utils.getProperty(
                        this.table,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_DISTINCT_RESULT_KEEP_ROLLING}`,
                    );
                    if (isTableDistinct && !isTableDistinctKeepRolling) {
                        // Failed to draw an available entry from Table ${this.table.name}, maximum iteration reached, but is ok because is under the 'distinct' behavior
                    } else {
                        Logger.error(
                            `Failed to draw an available entry from Table ${this.table.name}, maximum iteration reached`,
                            true,
                        );
                    }
                    // END PATCH
                    // Logger.error(
                    //   `Failed to draw an available entry from Table ${this.table.name}, maximum iteration reached`, true
                    // );
                    break;
                }
                roll = await roll.reroll();
                results = this.getResultsForRoll(roll.total);
                // A failed harvest check is an outcome, not a reason to roll a different result.
                if (this.rollAsTableType === CONSTANTS.TABLE_TYPE_HARVEST &&
                    available.some((r) => roll.total >= r.range[0] && roll.total <= r.range[1])) break;
                iter++;
            }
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
                        const innerOptions = { ...this.options, roll: null };
                        innerOptions.rollAsTableType = this.options.rollAsTableTypeAllTheTables
                            ? innerOptions.rollAsTableType
                            : undefined; // ONLY THE FIRST LEVEL TABLE USE THIS RIGHT
                        const brtInnerTable = new BetterRollTable(innerTable, innerOptions);
                        await brtInnerTable.initialize();
                        const innerRoll = await brtInnerTable.drawMany(resultAmount, {
                            roll: null,
                            recursive: true,
                            displayChat: false,
                            rollMode: "gmroll",
                            _depth: _depth + 1,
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

    isResultAvailable(row) {
        return !row.drawn && !this.previewDrawn?.has(row.id);
    }

    /**
     * Get an Array of valid results for a given rolled total
     * @param {number} value    The rolled value
     * @returns {TableResult[]} An Array of results
     */
    getResultsForRoll(value) {
        // return this.table.results.filter((r) => !r.drawn && Number.between(value, ...r.range));
        const dc = this.options.dc;
        const skills = this.options.skills;

        //  let resultsUpdate = this.table.results.filter((r) => !r.drawn && Number.between(value, ...r.range));
        // START PATCH USE PERCENTAGE
        let resultsUpdate = [];
        if (this.options.usePercentage) {
            resultsUpdate = this.table.results.filter((r) => {
                const percentageValueLFlag =
                    foundry.utils.getProperty(
                        r,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_PERCENTAGE_LOW_VALUE}`,
                    ) ?? null;
                let percentageValueLTmp = isRealNumber(percentageValueLFlag) ? percentageValueLFlag : 0;
                percentageValueLTmp = percentageValueLTmp * 10;

                const percentageValueHFlag =
                    foundry.utils.getProperty(
                        r,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_PERCENTAGE_HIGH_VALUE}`,
                    ) ?? null;
                let percentageValueHTmp = isRealNumber(percentageValueHFlag) ? percentageValueHFlag : 100;
                percentageValueHTmp = percentageValueHTmp * 10;
                return this.isResultAvailable(r) && value >= percentageValueLTmp && value <= percentageValueHTmp;
            });
        } else {
            resultsUpdate = this.table.results.filter((r) => {
                return this.isResultAvailable(r) && value >= r.range[0] && value <= r.range[1];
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

        // START PATCH DISTINCT VALUES
        const isTableDistinct = foundry.utils.getProperty(
            this.table,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_DISTINCT_RESULT}`,
        );
        const isTableDistinctKeepRolling = foundry.utils.getProperty(
            this.table,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_DISTINCT_RESULT_KEEP_ROLLING}`,
        );

        const available = this.table.results.filter((r) => this.isResultAvailable(r));

        if (isTableDistinct) {
            resultsUpdate = resultsUpdate.filter((r) => {
                const blackId = this.table.uuid + "|" + r.id;
                if (this.blackListForDistinct.includes(blackId)) {
                    if (this.blackListForDistinct.length >= available.length) {
                        if (isTableDistinctKeepRolling) {
                            return true;
                        }
                    }
                    return false;
                } else {
                    this.blackListForDistinct.push(blackId);
                    return true;
                }
            });
        }
        // END PATCH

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
    async betterRoll(rollsAmount = null, { poolRolls = false } = {}) {
        this.previewDrawn = null;
        const amount = rollsAmount != null
            ? await BRTBetterHelpers.tryRoll(rollsAmount)
            : this.options?.customRoll ?? this.options?.rollsAmount;

        this.mainRoll = undefined;
        // TODO add this setting to the API ??? (DONE ?)
        const firstResults = {
            roll: this.options.roll,
            recursive: this.options.recursive,
            displayChat: this.options.displayChat,
            _depth: 0,
        };
        const rolls = poolRolls ? [] : null;
        const { results: resultsTmp } = await this.rollManyOnTable(amount, firstResults, rolls);
        if (rolls) {
            const pool = (CONFIG.Dice?.termTypes?.PoolTerm ?? globalThis.PoolTerm).fromRolls(rolls);
            this.mainRoll = Roll.defaultImplementation.fromTerms([pool]);
        }
        if (resultsTmp.length === 0) {
            Logger.warn(
                `No results are be drawn with this table and with these options`,
                true,
                this.table,
                this.options,
            );
        }

        this.results = resultsTmp;
        return {
            roll: this.mainRoll,
            results: this.results,
        };
    }

    /**
     *
     * @param {array} results
     */
    async createChatCard(results, rollMode = null) {
        let msgData = { roll: this.mainRoll, messageData: {} };
        let rollModeToUse = rollMode ? rollMode : this.options.rollMode;
        BRTUtils.addRollModeToChatData(msgData.messageData, rollModeToUse);
        await this.toMessage(results, msgData);
    }

    /**
     * Draw multiple results from a RollTable, constructing a final synthetic Roll as a dice pool of inner rolls.
     * @param {amount} amount               The number of results to draw
     * @param {object} [options={}]         Optional arguments which customize the draw
     * @param {Roll} [options.roll]                   An optional pre-configured Roll instance which defines the dice roll to use
     * @param {boolean} [options.recursive=true]      Allow drawing recursively from inner RollTable results
     * @param {boolean} [options.displayChat=false]    Automatically display the drawn results in chat? Default is false for brt (is true on standard)
     * @param {number} [options._depth]  The rolls amount value
     *
     * @returns {Promise<RollTableDraw>}  The Roll and results drawn by that Roll
     */
    async rollManyOnTable(amount, { roll = null, recursive = true, _depth = 0 } = {}, rolls = null) {
        const maxRecursions = 5;
        // Prevent infinite recursion
        if (_depth > maxRecursions) {
            let msg = game.i18n.format(`${CONSTANTS.MODULE_ID}.Strings.Warnings.MaxRecursion`, {
                maxRecursions: maxRecursions,
                tableId: this.table.id,
            });
            throw Logger.error(msg);
        }

        let drawnResults = [];

        while (amount > 0) {
            // let resultToDraw = amount;
            // if we draw without replacement we need to reset the table once all entries are drawn
            if (!this.table.replacement) {
                const resultsLeft = this.table.results.reduce((n, r) => n + this.isResultAvailable(r), 0);

                if (!this.table.results.size && !this.table.results.length) break;
                if (resultsLeft === 0) {
                    if (this.options.resetTable === false || !this.table.isOwner || this.table.pack) break;
                    await this.table.resetResults();
                    continue;
                }

                // resultToDraw = Math.min(resultsLeft, amount);
            }

            if (!this.table.formula && this.table.isOwner) {
                await this.table.normalize();
                if (!this.table.formula) break;
            }

            const draw = await this.drawMany(1, { roll, recursive: false, displayChat: false, _depth });

            if (rolls && draw.results.length) rolls.push(...draw.roll.terms[0].rolls);
            if (!this.mainRoll) {
                this.mainRoll = draw.roll;
            }

            for (const entry of draw.results) {
                const flags = entry.flags?.[CONSTANTS.MODULE_ID] ?? {};
                const quantity = flags[CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY];
                const formula = quantity === "" || quantity == null ? flags[CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA] : quantity;
                const entryAmount = entry.type === CONST.TABLE_RESULT_TYPES.TEXT ? 1 : await BRTBetterHelpers.tryRoll(formula);

                let innerTable;
                if (recursive && entry.type !== CONST.TABLE_RESULT_TYPES.TEXT) {
                    const doc = await BRTBetterHelpers.retrieveDocumentFromResult(entry, false);
                    if (doc?.documentName === "RollTable") innerTable = doc;
                }
                const count = Math.max(0, Math.floor(entryAmount));
                if (innerTable) {
                    const innerOptions = {
                        ...this.options,
                        roll: null,
                        rollAsTableType: this.options.rollAsTableTypeAllTheTables ? this.rollAsTableType : undefined,
                    };
                    const child = new BetterRollTable(innerTable, innerOptions);
                    await child.initialize();
                    const nested = await child.rollManyOnTable(count, { recursive: true, displayChat: false, _depth: _depth + 1 });
                    drawnResults.push(...nested.results);
                } else {
                    for (let i = 0; i < count; i++) drawnResults.push(entry);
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

        const resultsTmp = [];
        for (const result of drawnResults) {
            const { document, changes } = await BRTBetterHelpers.resolveResultLink(result);
            const data = result.clone
                ? result.clone(changes, { keepId: true })
                : Object.assign(foundry.utils.deepClone(result), changes);
            if (data.type !== CONST.TABLE_RESULT_TYPES.TEXT) {
                const flags = `flags.${CONSTANTS.MODULE_ID}`;
                if (document?.uuid) foundry.utils.setProperty(data, `${flags}.${CONSTANTS.FLAGS.GENERIC_RESULT_UUID}`, document.uuid);
                if (!data.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME]) {
                    foundry.utils.setProperty(data, `${flags}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME}`, result.text);
                }
                foundry.utils.setProperty(data, `${flags}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_ICON}`, result.icon ?? result.img);
            }
            resultsTmp.push(data);
        }

        return {
            roll: this.mainRoll,
            results: resultsTmp,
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
