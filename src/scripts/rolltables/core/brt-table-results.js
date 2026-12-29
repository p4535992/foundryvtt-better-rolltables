/** @import { TableResult } from "../types.js" */

import { CONSTANTS } from "../constants/constants.js";
import { BRTBetterHelpers } from "../tables/better/brt-helper.js";
import { BRTUtils } from "./utils.js";
import { isEmptyObject, isRealBoolean } from "../lib/lib.js";
import Logger from "../lib/logger.js";
import ItemPilesHelpers from "../lib/item-piles-helpers.js";

/** Prepare rolled rows and accumulate currencies for a Roll+ draw. */
export class BetterResults {
    constructor(table, tableResults, stackResults, rollAsTableType) {
        this.results = [];
        this.currencyData = {}; // cp: 0, ep: 0, gp: 0, pp: 0, sp: 0 };
        this.table = table;
        this.tableResults = tableResults;
        this.stackResults = isRealBoolean(stackResults) ? (String(stackResults) === "true" ? true : false) : false;
        this.rollAsTableType = BRTUtils.retrieveBRTType(table, rollAsTableType);
    }

    /**
     * @param {Array<{unit:string, formula:string}>} [rowCurrencies] Formulas from the actual draws, including parent tables.
     * @param {string[]} [nestedCurrencies] Table-wide currency for each successful child draw.
     * @param {boolean} [awardTableCurrency] Whether this draw earned the root table currency.
     * @returns {Promise<TableResult[]>}
     */
    async buildResults(rowCurrencies, nestedCurrencies = [], awardTableCurrency = this.tableResults.length > 0) {
        const currencyString = this.table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.LOOT_CURRENCY_STRING_KEY);
        this.currencyData = awardTableCurrency ? await ItemPilesHelpers.retrieveCurrenciesSimpleFromString(currencyString) : {};
        for (const currency of nestedCurrencies) {
            const amounts = await ItemPilesHelpers.retrieveCurrenciesSimpleFromString(currency);
            for (const [unit, amount] of Object.entries(amounts)) {
                this.currencyData[unit] = (this.currencyData[unit] ?? 0) + amount;
            }
        }
        const formulas = rowCurrencies ?? this.tableResults.flatMap(row =>
            row.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_CURRENCIES] ?? []);
        if (formulas.length) {
            const units = ItemPilesHelpers.currencyUnits();
            for (const { unit, formula } of formulas) {
                if (!units.includes(unit) || !Roll.validate(formula)) continue;
                const { total } = await Roll.create(formula).evaluate();
                if (Number.isFinite(total) && total > 0) this.currencyData[unit] = (this.currencyData[unit] ?? 0) + total;
            }
        }
        return this.buildRows(true);
    }

    /** Prepare the visible rows. A delegated card already has its evaluated currency totals. */
    async buildRows(rollTextCurrency = false) {
        for (const source of this.tableResults) {
            const data = source.toObject ? source.toObject(false) : foundry.utils.deepClone(source);
            const { result, linkChanges } = await BRTBetterHelpers.updateTableResult(data);
            if (result.isText) {
                const text = result.innerText;
                if (text.startsWith(CONSTANTS.PRE_RESULT_TEXT_ROLL)) {
                    const total = await BRTBetterHelpers.tryRoll(text.slice(CONSTANTS.PRE_RESULT_TEXT_ROLL.length), 0);
                    result.text = result.html = CONSTANTS.PRE_RESULT_TEXT_ROLLED + total;
                    foundry.utils.setProperty(result, `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME}`, result.text);
                } else {
                    const command = CONSTANTS.PRE_RESULT_TEXT_CURRENCY;
                    const name = result.name?.trim() ?? "";
                    const alias = result.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME]?.trim();
                    // A Foundry text row can put its command in the name and narrative in the description, or vice versa.
                    const source = text.startsWith(command) ? text : name.startsWith(command) ? name : text;
                    const explicit = source.startsWith(command);
                    if (explicit || this.rollAsTableType === CONSTANTS.TABLE_TYPE_LOOT) {
                        const value = explicit ? source.slice(command.length).trim() : source;
                        const extra = rollTextCurrency ? await ItemPilesHelpers.retrieveCurrenciesSimpleFromString(value) : null;
                        const recognized = extra ? Object.keys(extra).length > 0 : ItemPilesHelpers.currencyFormulas(value).length > 0;
                        if (recognized) {
                            result.currencyRowLabel = [alias, text !== source ? result.text : "", name]
                                .find(label => label && label !== source && label !== value && !label.startsWith(command)) ?? "";
                        }
                        if (explicit && text === source) result.text = value;
                        for (const [key, quantity] of Object.entries(extra ?? {})) {
                            this.currencyData[key] = (this.currencyData[key] ?? 0) + quantity;
                        }
                    }
                }
            }
            if (source.clone) {
                const changes = { ...linkChanges, img: result.img, flags: result.flags };
                if ("description" in data && "name" in data) {
                    if (result.isText && result.text !== result.textOriginal) {
                        changes.description = result.text;
                        if (!data.name || data.name === result.innerText) changes.name = result.text;
                    }
                } else {
                    changes.text = result.text;
                }
                const copy = source.clone(changes, { keepId: true });
                for (const [key, value] of Object.entries(result)) {
                    if (!(key in copy)) copy[key] = value;
                }
                this.results.push(copy);
            } else {
                this.results.push(result);
            }
        }

        // Option to stack results
        if (this.stackResults) {
            this.results = ItemPilesHelpers.stackTableResults(this.results);
        }

        // END PATCH 2024-03-02
        return this.results;
    }

    /** Return the processed results collected for this draw. */
    getResults() {
        return this.results;
    }

    /** Return accumulated currency totals when the draw produced any. */
    getCurrencyData() {
        return isEmptyObject(this.currencyData) ? undefined : this.currencyData;
    }

    // /**
    //  * @deprecated not used anymore there is a method on the loot helpers now ?
    //  * @param {*} result
    //  * @returns
    //  */
    // async _parseResult(result) {
    //     let betterResults = [];
    //     if (result.type === CONST.TABLE_RESULT_TYPES.TEXT) {
    //         const textResults = result.text.split("|");

    //         for (let t of textResults) {
    //             // if the text is a currency, we process that first
    //             t = await this._processTextAsCurrency(t);
    //             t = await this._rollInlineDice(t);

    //
    //             const regex = /(\s*[^\[@]*)@*(\w+)*\[([\w.,*+-\/\(\)]+)\]/g;
    //             let textString = t;
    //             const commands = [];
    //             let table;
    //             const betterResult = foundry.utils.mergeObject({}, result.toObject(false));
    //             let matches;

    //             while ((matches = regex.exec(t)) !== null) {
    //                 // matches[1] is undefined in case we are matching [tablename]
    //                 // if we are matching @command[string] then matches[2] is the command and [3] is the arg inside []
    //                 // Logger.log(`match 0: ${matches[0]}, 1: ${matches[1]}, 2: ${matches[2]}, 3: ${matches[3]}`);
    //                 if (matches[1] !== undefined && matches[1].trim() !== "") {
    //                     textString = matches[1];
    //                 }
    //                 // textString = matches[1] || textString; //the first match is the text outside [], a rollformula
    //                 const commandName = matches[2];
    //                 const innerTableName = matches[3];

    //                 if (!commandName && innerTableName) {
    //                     const out = BRTUtils.separateIdComendiumName(innerTableName);
    //                     const tableName = out.nameOrId;
    //                     const tableCompendiumName = out.compendiumName;

    //                     if (tableCompendiumName) {
    //                         table = await BRTUtils.findInCompendiumByName(tableCompendiumName, tableName);
    //                     } else {
    //                         table = RetrieveHelpers.getRollTableSync(tableName, true, false);
    //                     }

    //                     if (!table) {
    //                         msg = game.i18n.format(NotTableByNameInPack, {
    //                             tableName: tableName,
    //                             packName: tableCompendiumName,
    //                         });
    //                         Logger.warn(msg, true);
    //                     }
    //                     break;
    //                 } else if (commandName) {
    //                     commands.push({
    //                         command: commandName.toLowerCase(),
    //                         arg: matches[3],
    //                     });
    //                     if (commandName.toLowerCase() === "compendium") {
    //                         betterResult.collection = matches[3];
    //                     }
    //                 }
    //             }

    //             // if a table definition is found, the textString is the rollFormula to be rolled on that table
    //             if (table) {
    //                 const numberRolls = await BRTBetterHelpers.tryRoll(textString);
    //                 const options = {
    //                     rollsAmount: numberRolls,
    //                 };
    //                 const innerBrtTable = new BetterRollTable(table, options);
    //                 await innerBrtTable.initialize();
    //                 const innerResultsBrt = await innerBrtTable.betterRoll();

    //                 const innerResults = innerResultsBrt?.results;

    //                 // this.tableResults = this.tableResults.concat(innerResults);
    //                 betterResults = betterResults.concat(innerResults);
    //             } else if (textString) {
    //                 // if no table definition is found, the textString is the item name
    //                 Logger.log(`results text ${textString.trim()} and commands ${commands}`);
    //                 betterResult.img =
    //                     result.thumbnail ??
    //                     result.img ??
    //                     CONFIG.RollTable.resultIcon ??
    //                     result.src ??
    //                     `icons/svg/d20-black.svg`;
    //                 betterResult.text = textString.trim();
    //                 // if there is command, then it's not a pure text but a generated item
    //                 if (!commands || commands.length === 0) {
    //                     betterResult.type = CONST.TABLE_RESULT_TYPES.TEXT;
    //                 }
    //                 betterResult.commands = commands;

    //                 // PATCH 2023-10-04
    //                 if (isEmptyObject(betterResult.flags)) {
    //                     betterResult.flags = {};
    //                 }
    //                 foundry.utils.mergeObject(betterResult.flags, result.flags);

    //                 betterResults.push(betterResult);
    //             }
    //         }
    //     } else {
    //         const betterResult = foundry.utils.mergeObject({}, result.toObject(false));
    //         betterResult.img =
    //             result.thumbnail || result.img || CONFIG.RollTable.resultIcon || `icons/svg/d20-black.svg`;
    //         betterResult.collection = result.documentCollection;
    //         betterResult.text = result.text;

    //         // PATCH 2023-10-04
    //         if (isEmptyObject(betterResult.flags)) {
    //             betterResult.flags = {};
    //         }
    //         foundry.utils.mergeObject(betterResult.flags, result.flags);

    //         betterResults.push(betterResult);
    //     }

    //     return betterResults;
    // }

    /**
     * @deprecated not used anymore there is a method on the loot helpers now ?
     * @param {String} tableText
     * @returns
     */
    async _processTextAsCurrency(tableText) {
        const regex = /{([^}]+)}/g;
        let matches;

        while ((matches = regex.exec(tableText)) != null) {
            this._addCurrency(await this._generateCurrency(matches[1]));
        }

        return tableText.replace(regex, "");
    }

    /**
     * Add given currency to existing currency
     * @deprecated not used anymore there is a method on the loot helpers now ?
     * @param {Array} currencyData
     */
    _addCurrency(currencyData) {
        for (const key in currencyData) {
            this.currencyData[key] = (this.currencyData[key] || 0) + currencyData[key];
        }
    }

    /**
     * @deprecated not used anymore there is a method on the loot helpers now ?
     * @param {string} tableText
     * @returns
     */
    async _rollInlineDice(tableText) {
        const regex = /\[{2}(\w*[^\]])\]{2}/g;
        let matches;
        while ((matches = regex.exec(tableText)) != null) {
            tableText = tableText.replace(matches[0], await BRTBetterHelpers.tryRoll(matches[1]));
        }

        return tableText;
    }

    /**
     * Check given string and parse it against a regex to generate currency array
     * @deprecated not used anymore there is a method on the loot helpers now ?
     * @param {String} currencyString
     *
     * @returns
     */
    async _generateCurrency(currencyString) {
        const currenciesToAdd = {};
        if (currencyString) {
            const currenciesPieces = currencyString.split(",");
            for (const currency of currenciesPieces) {
                const match = /(.*)\[(.*?)\]/g.exec(currency); // capturing 2 groups, the formula and then the currency symbol in brakets []
                if (!match || match.length < 3) {
                    let msg = game.i18n.format(`${CONSTANTS.MODULE_ID}.Strings.Warnings.CurrencyFormat`, {
                        currencyString: currency,
                    });
                    Logger.warn(msg, true);
                    continue;
                }
                const rollFormula = match[1];
                const currencyString = match[2];
                const amount = await BRTBetterHelpers.tryRoll(rollFormula);

                currenciesToAdd[currencyString] = (currenciesToAdd[currencyString] || 0) + amount;
            }
        }
        return currenciesToAdd;
    }
}
