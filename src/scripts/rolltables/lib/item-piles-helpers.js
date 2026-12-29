/** @import { Actor, Item, ItemData, RollTable, TableResult, Token, TokenDocument } from "../types.js" */

import { CONSTANTS } from "../constants/constants.js";
import { commercialName, isEmptyObject, itemFilterMatchesResult, normalizeItemFilters } from "./lib.js";
import { prepareRollPlus } from "../core/brt-table.js";
import { BetterResults } from "../core/brt-table-results.js";
import Logger from "./logger.js";
import { moduleSocket } from "../../socket/module-socket.js";
import { BRTBetterHelpers } from "../tables/better/brt-helper.js";
import { RetrieveHelpers } from "./retrieve-helpers.js";

/** Extra draws allowed to reach the requested number of matching results. */
const ITEM_FILTER_MAX_ATTEMPTS = 20;
const activePopulation = new Set();

function addCurrencyTotals(totals, amounts) {
    for (const [unit, amount] of Object.entries(amounts)) {
        totals[unit] = (totals[unit] ?? 0) + amount;
    }
}

/** Translate table items, stacks and currencies into Item Piles operations. */
export default class ItemPilesHelpers {
    static FLAGS = {
        VERSION: `flags.item-piles.version`,
        PILE: `flags.item-piles.data`,
        ITEM: `flags.item-piles.item`,
        NO_VERSION: `flags.item-piles.-=version`,
        NO_PILE: `flags.item-piles.-=data`,
        NO_ITEM: `flags.item-piles.-=item`,
        LOG: `flags.item-piles.log`,
        SHARING: `flags.item-piles.sharing`,
        PUBLIC_TRADE_ID: `flags.item-piles.publicTradeId`,
        TRADE_USERS: `flags.item-piles.tradeUsers`,
        TEMPORARY_ITEM: `flags.item-piles.temporary_item`,
        CUSTOM_CATEGORY: `flags.item-piles.item.customCategory`,
    };

    /** Flags on the token that opt it in or out and remember a completed run. */
    static AUTO_POPULATE_FLAGS = {
        ENABLED: CONSTANTS.FLAGS.GENERIC_AUTO_POPULATED,
        COMPLETED_AT: CONSTANTS.FLAGS.GENERIC_AUTO_POPULATED_AT,
        PENDING_CURRENCY: "brt-auto-populate-pending-currency",
    };

    /** Read the RollTable references in Item Piles population settings, including legacy world table IDs. */
    static populationTableUuids(tables) {
        const entries = Array.isArray(tables) ? tables : [tables];
        return [...new Set(entries.map(entry => entry?.uuid || (entry?.id && `RollTable.${entry.id}`)).filter(Boolean))];
    }

    /** Read the document's own inventory table assignments, independently of global pile defaults. */
    static getPopulationTables(document) {
        return document && foundry.utils.getProperty(document, `${ItemPilesHelpers.FLAGS.PILE}.tablesForPopulate`);
    }

    // ===================
    // CURRENCIES HELPERS
    // ===================

    /**
     * List primary and secondary currencies registered by the active Item Piles system.
     *
     * @returns {{primary: boolean, name: string, data: Object, img: string, abbreviation: string, exchange: number}[]} An array of object containing the data name and abbreviation for each currency
     */
    static retrieveCurrenciesRegistered() {
        const dic = [];
        const currenciesPrimary = game.itempiles.API.CURRENCIES;
        for (const currency of currenciesPrimary) {
            dic.push({
                primary: currency.primary,
                name: currency.name,
                data: currency.data,
                img: currency.img,
                abbreviation: currency.abbreviation,
                exchange: currency.exchange,
            });
        }
        const currenciesSecondary = game.itempiles.API.SECONDARY_CURRENCIES;
        for (const currency of currenciesSecondary) {
            dic.push({
                primary: currency.primary,
                name: currency.name,
                data: currency.data,
                img: currency.img,
                abbreviation: currency.abbreviation.toLowerCase().replace("{#}", "").trim(),
                exchange: currency.exchange,
            });
        }
        return dic;
    }

    // /**
    //  *
    //  * @param {Actor} actor
    //  * @param {string} currencyAbbreviation
    //  * @returns {number}
    //  */
    // static retrieveCurrency(actor, currencyAbbreviation) {
    //     // TODO
    //     return game.itempiles.API.getActorCurrencies(target, options);
    // }

    /** Return the normalized primary and secondary denominations of the active Item Piles system. */
    static currencyUnits() {
        const api = game.itempiles.API;
        const configured = api.getCurrenciesAbbreviations?.() ?? [...(api.CURRENCIES ?? []), ...(api.SECONDARY_CURRENCIES ?? [])]
            .map(currency => currency.abbreviation);
        return [...new Set(configured.map(unit => unit?.replace("{#}", "").trim().toLowerCase()).filter(Boolean))];
    }

    /**
     * Turns a string of currencies into an array containing the data and quantities for each currency
     *
     * @param {string} currenciesS                               A string of currencies to convert (eg, "5gp 25sp")
     *
     * @returns {Array<Record<string,number>>}                                 An array of object containing the data and quantity for each currency
     */
    static async retrieveCurrenciesSimpleFromString(currenciesS) {
        const totals = {};
        for (const [formula, unit] of ItemPilesHelpers.currencyFormulas(currenciesS)) {
            const roll = await Roll.create(formula).evaluate();
            totals[unit] = (totals[unit] ?? 0) + roll.total;
        }
        return totals;
    }

    /** Parse validated Item Piles denominations without rolling their formulas. */
    static currencyFormulas(currenciesS) {
        const input = ItemPilesHelpers.generateCurrenciesStringFromString(currenciesS);
        if (!input) return [];
        const abbreviations = ItemPilesHelpers.currencyUnits();
        if (!abbreviations.length) return [];
        const units = abbreviations.sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
        // Validate the entire input before rolling: ordinary text rows are not currency.
        const token = new RegExp(`\\s*(.+?)\\s*(${units})(?=\\s|[0-9(]|$)`, "giy");
        let offset = 0;
        const parts = [];
        while (offset < input.length) {
            const match = token.exec(input);
            if (!match || !Roll.validate(match[1].trim())) return [];
            parts.push([match[1].trim(), match[2].toLowerCase()]);
            offset = token.lastIndex;
        }
        return parts;
    }

    /**
     * Turns a string of currencies into an array containing the data and quantities for each currency
     *
     * @param {string|object} currenciesS                               A string of currencies to convert (eg, "5gp 25sp")
     *
     * @returns {string}                                 A string of currencies to convert (eg, "5gp 25sp")
     */
    static generateCurrenciesStringFromString(currenciesS) {
        if (!currenciesS) {
            return "";
        }

        if (typeof currenciesS === "string" || currenciesS instanceof String) {
            let currenciesSTmp = currenciesS;
            // Convert old brt format 100*1d6[gp],4d4+4[sp] to 100*1d6gp 4d4+4sp
            currenciesSTmp = currenciesSTmp.replaceAll("[", "");
            currenciesSTmp = currenciesSTmp.replaceAll("]", "");
            currenciesSTmp = currenciesSTmp.replaceAll(",", " ");
            // Convert old harvester [[/r 5d6]]{Copper} and [[/r 1d6*100]]{Electrum}[[/r 2d6*10]]{Gold}
            currenciesSTmp = currenciesSTmp.replaceAll(/{Copper}/gi, "cp");
            currenciesSTmp = currenciesSTmp.replaceAll(/{Silver}/gi, "sp");
            currenciesSTmp = currenciesSTmp.replaceAll(/{Electrum}/gi, "ep");
            currenciesSTmp = currenciesSTmp.replaceAll(/{Gold}/gi, "gp");
            currenciesSTmp = currenciesSTmp.replaceAll(/{Platinum}/gi, "pp");
            currenciesSTmp = currenciesSTmp.replaceAll("/r", "");
            // Convert old brt loot currency formula {(2d8+1)*10[cp], 6d8+3 [sp]}
            currenciesSTmp = currenciesSTmp.replaceAll("}", "");
            currenciesSTmp = currenciesSTmp.replaceAll("{", "");
            // Remove html code base
            currenciesSTmp = currenciesSTmp.replaceAll("</p>", "");
            currenciesSTmp = currenciesSTmp.replaceAll("<p>", "");
            return currenciesSTmp.trim();
        }
        // Convert old brt currency data {gp: 3, cp: 2}
        else if (
            (typeof currenciesS === "object" || currenciesS instanceof Object) &&
            Object.keys(currenciesS)?.length > 0
        ) {
            let currenciesSTmp = "";
            for (const currencyKey of Object.keys(currenciesS)) {
                currenciesSTmp = currenciesSTmp + " " + currenciesS[currencyKey] + currencyKey;
            }
            return currenciesSTmp.trim();
        } else {
            Logger.error(`Cannot parse this currencies`, currenciesS);
            return "";
        }
    }

    /**
     * Credit the target's inventory with the supplied Item Piles currencies.
     *
     * @param {Actor|Token|TokenDocument} actorOrToken The actor or token to update
     * @param {Array<{cost: string|number, abbreviation: string}>|string} currencies - The array of currencies to pass to the actor
     */
    static async addCurrencies(actorOrToken, currencies) {
        Logger.debug("addCurrencies | Currencies:", currencies);
        if (typeof currencies === "string" || currencies instanceof String) {
            if (!currencies) {
                return;
            }
            return game.itempiles.API.addCurrencies(actorOrToken, currencies);
        } else {
            if (ItemPilesHelpers._isEmptyObject(currencies)) {
                return;
            }
            // TODO waiting for item piles to fix this const currencyS = game.itempiles.API.getStringFromCurrencies(currencies);
            const currenciesForItemPiles = [];
            for (const currency of currencies) {
                if (currency.cost && currency.abbreviation) {
                    const currencyForItemPilesS = (Math.abs(Number(currency.cost)) + currency.abbreviation).trim();
                    Logger.debug("addCurrencies | Currency for Item Piles:", currencyForItemPilesS);
                    currenciesForItemPiles.push(currencyForItemPilesS);
                }
            }
            Logger.debug("addCurrencies | Currencies for Item Piles:", currenciesForItemPiles);
            const currenciesForItemPilesS = currenciesForItemPiles.join(" ");
            Logger.debug("addCurrencies | Currencies string for Item Piles:" + currenciesForItemPilesS);
            return game.itempiles.API.addCurrencies(actorOrToken, currenciesForItemPilesS);
        }
    }

    /**
     *
     * @param {Actor|Token|TokenDocument} actorOrToken The actor or token to update
     * @param {Array<{cost: string|number, abbreviation: string}>|string} currencies - The array of currencies to pass to the actor
     * @returns {void}
     */
    static async removeCurrencies(actorOrToken, currencies) {
        Logger.debug("removeCurrencies | Currencies:", currencies);
        if (typeof currencies === "string" || currencies instanceof String) {
            if (!currencies) {
                return;
            }
            await game.itempiles.API.removeCurrencies(actorOrToken, currencies);
        } else {
            if (ItemPilesHelpers._isEmptyObject(currencies)) {
                return;
            }
            // TODO waiting for item piles to fix this const currencyS = game.itempiles.API.getStringFromCurrencies(currencies);
            const currenciesForItemPiles = [];
            for (const currency of currencies) {
                if (currency.cost && currency.abbreviation) {
                    const currencyForItemPilesS = (Math.abs(Number(currency.cost)) + currency.abbreviation).trim();
                    Logger.debug("removeCurrencies | Currency for Item Piles:", currencyForItemPilesS);
                    currenciesForItemPiles.push(currencyForItemPilesS);
                }
            }
            Logger.debug("removeCurrencies | Currencies for Item Piles:", currenciesForItemPiles);
            const currenciesForItemPilesS = currenciesForItemPiles.join(" ");
            Logger.debug("removeCurrencies | Currencies string for Item Piles:" + currenciesForItemPilesS);
            await game.itempiles.API.removeCurrencies(actorOrToken, currenciesForItemPilesS);
        }
    }

    /**
     * Apply the requested currency amounts to the target inventory.
     *
     * @param {Actor|Token|TokenDocument} actorOrToken The actor or token to update
     * @param {Array<{cost: string|number, abbreviation: string}>|string} currencies - The array of currencies to pass to the actor
     */
    static async updateCurrencies(actorOrToken, currencies) {
        Logger.debug("updateCurrencies | Currencies:", currencies);
        if (typeof currencies === "string" || currencies instanceof String) {
            if (!currencies) {
                return;
            }
            await game.itempiles.API.updateCurrencies(actorOrToken, currencies);
        } else {
            if (ItemPilesHelpers._isEmptyObject(currencies)) {
                return;
            }
            // TODO waiting for item piles to fix this const currencyS = game.itempiles.API.getStringFromCurrencies(currencies);
            const currenciesForItemPiles = [];
            for (const currency of currencies) {
                if (currency.cost && currency.abbreviation) {
                    const currencyForItemPilesS = (Math.abs(Number(currency.cost)) + currency.abbreviation).trim();
                    Logger.debug("updateCurrencies | Currency for Item Piles:", currencyForItemPilesS);
                    currenciesForItemPiles.push(currencyForItemPilesS);
                }
            }
            Logger.debug("updateCurrencies | Currencies for Item Piles:", currenciesForItemPiles);
            const currenciesForItemPilesS = currenciesForItemPiles.join(" ");
            Logger.debug("updateCurrencies | Currencies string for Item Piles:" + currenciesForItemPilesS);
            await game.itempiles.API.updateCurrencies(actorOrToken, currenciesForItemPilesS);
        }
    }

    /**
     *
     * @param {Actor|Token|TokenDocument} actorOrToken The actor or token to update
     * @param {Array<{cost: string|number, abbreviation: string}>|string} currencies - The array of currencies to pass to the actor
     * @returns {boolean} The actor or token has enough money
     */
    static hasEnoughCurrencies(actorOrToken, currencies) {
        Logger.debug("hasEnoughCurrencies | Currencies:", currencies);
        if (typeof currencies === "string" || currencies instanceof String) {
            if (!currencies) {
                return;
            }
            const currencyInfo = game.itempiles.API.getPaymentData(currencies, { target: actorOrToken });
            return currencyInfo.canBuy;
        } else {
            if (ItemPilesHelpers._isEmptyObject(currencies)) {
                return;
            }
            // TODO waiting for item piles to fix this const currencyS = game.itempiles.API.getStringFromCurrencies(currencies);
            const currenciesForItemPiles = [];
            for (const currency of currencies) {
                if (currency.cost && currency.abbreviation) {
                    const currencyForItemPilesS = (Math.abs(Number(currency.cost)) + currency.abbreviation).trim();
                    Logger.debug("hasEnoughCurrencies | Currency for Item Piles:", currencyForItemPilesS);
                    currenciesForItemPiles.push(currencyForItemPilesS);
                }
            }
            Logger.debug("hasEnoughCurrencies | Currencies for Item Piles:", currenciesForItemPiles);
            const currenciesForItemPilesS = currenciesForItemPiles.join(" ");
            Logger.debug("hasEnoughCurrencies | Currencies string for Item Piles:" + currenciesForItemPilesS);
            const currencyInfo = game.itempiles.API.getPaymentData(currenciesForItemPilesS, { target: actorOrToken });
            return currencyInfo.canBuy;
        }
    }

    // ===================
    // LOOT HELPERS
    // ===================

    /**
     * Adds item to an actor, increasing item quantities if matches were found
     *
     * @param {Actor|TokenDocument|Token} actorOrToken            The target to add an item to
     * @param {Array} itemsToAdd                                  An array of objects, with the key "item" being an item object or an Item class (the foundry class), with an optional key of "quantity" being the amount of the item to add
     * @param {object} options                                    Options to pass to the function
     * @param {boolean} [options.removeExistingActorItems=false]  Whether to remove the actor's existing items before adding the new ones
     * @param {boolean} [options.skipVaultLogging=false]          Whether to skip logging this action to the target actor if it is a vault
     * @param {string|boolean} [options.interactionId=false]      The interaction ID of this action
     *
     * @returns {Promise<Array>}                                  An array of objects, each containing the item that was added or updated, and the quantity that was added
     */
    static async addItems(
        actorOrToken,
        itemsToAdd,
        options = {
            removeExistingActorItems: false,
            skipVaultLogging: false,
            interactionId: false,
            mergeSimilarItems: true,
        },
    ) {
        const newOptions = foundry.utils.mergeObject(
            {
                removeExistingActorItems: false,
                skipVaultLogging: false,
                interactionId: false,
                mergeSimilarItems: true,
            },
            options,
        );

        if (newOptions.removeExistingActorItems && actorOrToken instanceof Actor) {
            Logger.error(
                `Sorry i don't trust you i will not let you destroy some actor, you can use the 'removeExistingActorItems' options only with tokens`,
            );
            return [];
        }

        const itemsData = await game.itempiles.API.addItems(actorOrToken, itemsToAdd, {
            mergeSimilarItems: newOptions.mergeSimilarItems, // NOT SUPPORTED ANYMORE FROM ITEM PILES TO REMOVE IN THE FUTURE
            removeExistingActorItems: newOptions.removeExistingActorItems,
            skipVaultLogging: newOptions.skipVaultLogging,
            interactionId: newOptions.interactionId,
        });
        Logger.debug(`addItems | Added ${itemsToAdd.length} items to ${actorOrToken.name}`, itemsData);
        return itemsData;
    }

    /**
     * Rolls on a table of items and collates them to be able to be added to actors and such
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/sample-macros?id=populate-loot-via-table
     * @param {string|Actor|Token} targetActor The name, ID, UUID, or the actor itself, or an array of such
     * @param {TableResult[]} tableResults                          The tables results
     * @param {object} options                                      Options to pass to the function
     * @param {string|number} [options.timesToRoll="1"]             The number of times to roll on the tables, which can be a roll formula
     * @param {boolean} [options.resetTable=true]                   Whether to reset the table before rolling it
     * @param {boolean} [options.normalizeTable=true]               Whether to normalize the table before rolling it
     * @param {boolean} [options.displayChat=false]                 Whether to display the rolls to the chat
     * @param {object} [options.rollData={}]                        Data to inject into the roll formula
     * @param {Actor|string|boolean} [options.targetActor=false]    The target actor to add the items to, or the UUID of an actor
     * @param {boolean} [options.removeExistingActorItems=false]    Whether to clear the target actor's items before adding the ones rolled
     * @param {boolean|string} [options.customCategory=false]       Whether to apply a custom category to the items rolled
     *
     * @returns {Promise<Array<Item>>}                              An array of object containing the item data and their quantity
     */
    static async populateActorOrTokenViaTableResults(targetActor, tableResults, options = {}) {
        const newOptions = foundry.utils.mergeObject(
            {
                formula: "",
                timesToRoll: "1",
                resetTable: true,
                normalizeTable: false,
                displayChat: false,
                rollData: {},
                targetActor: false,
                removeExistingActorItems: false,
                customCategory: false,
            },
            options,
        );

        // TODO Why did wasp do this ??
        // if (newOptions.resetTable && table.uuid.startsWith("Compendium")) {
        //   newOptions.resetTable = false;
        // }
        // const tableResultsStacked = ItemPilesHelpers.stackTableResults(tableResults);

        const itemsToAdd = await ItemPilesHelpers._convertResultsToStackedItems(tableResults);
        let items = [];
        if (targetActor) {
            items = await ItemPilesHelpers.addItems(targetActor, itemsToAdd, {
                removeExistingActorItems: newOptions.removeExistingActorItems,
            });
        }

        return items;
    }

    /**
     * Rolls on a table of items and collates them to be able to be added to actors and such
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/sample-macros?id=populate-loot-via-table
     * @param {string|Actor|Token} targetActor The name, ID, UUID, or the actor itself, or an array of such
     * @param {string|RollTable} tableReference                     The name, ID, UUID, or the table itself, or an array of such
     * @param {object} options                                      Options to pass to the function
     * @param {string|number} [options.timesToRoll="1"]             The number of times to roll on the tables, which can be a roll formula
     * @param {boolean} [options.resetTable=true]                   Whether to reset the table before rolling it
     * @param {boolean} [options.normalizeTable=true]               Whether to normalize the table before rolling it
     * @param {boolean} [options.displayChat=false]                 Whether to display the rolls to the chat
     * @param {object} [options.rollData={}]                        Data to inject into the roll formula
     * @param {Actor|string|boolean} [options.targetActor=false]    The target actor to add the items to, or the UUID of an actor
     * @param {boolean} [options.removeExistingActorItems=false]    Whether to clear the target actor's items before adding the ones rolled
     * @param {boolean|string} [options.customCategory=false]       Whether to apply a custom category to the items rolled
     *
     * @returns {Promise<Array<Item>>}                              An array of object containing the item data and their quantity
     */
    static async rollItemTable(targetActor, tableReference, options = {}) {
        return await ItemPilesHelpers.populateActorOrTokenViaTable(targetActor, tableReference, options);
    }

    /**
     * Rolls on a table of items and collates them to be able to be added to actors and such
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/sample-macros?id=populate-loot-via-table
     * @param {string|Actor|Token} targetActor The name, ID, UUID, or the actor itself, or an array of such
     * @param {string|RollTable} tableReference                     The name, ID, UUID, or the table itself, or an array of such
     * @param {object} options                                      Options to pass to the function
     * @param {string|number} [options.timesToRoll="1"]             The number of times to roll on the tables, which can be a roll formula
     * @param {boolean} [options.resetTable=true]                   Whether to reset the table before rolling it
     * @param {boolean} [options.normalizeTable=true]               Whether to normalize the table before rolling it
     * @param {boolean} [options.displayChat=false]                 Whether to display the rolls to the chat
     * @param {object} [options.rollData={}]                        Data to inject into the roll formula
     * @param {Actor|string|boolean} [options.targetActor=false]    The target actor to add the items to, or the UUID of an actor
     * @param {boolean} [options.removeExistingActorItems=false]    Whether to clear the target actor's items before adding the ones rolled
     * @param {boolean|string} [options.customCategory=false]       Whether to apply a custom category to the items rolled
     *
     * @returns {Promise<Array<Item>>}                              An array of object containing the item data and their quantity
     */
    static async populateActorOrTokenViaTable(targetActor, tableReference, options = {}) {
        const table = await RetrieveHelpers.getRollTableAsync(tableReference);
        const newOptions = foundry.utils.mergeObject(
            {
                timesToRoll: "1",
                resetTable: true,
                normalizeTable: false,
                displayChat: false,
                rollData: {},
                targetActor: false,
                removeExistingActorItems: false,
                customCategory: false,
            },
            options,
        );

        if (!(typeof newOptions.timesToRoll === "string" || typeof newOptions.timesToRoll === "number")) {
            throw Logger.error(`populateActorOrTokenViaTable | timesToRoll must be of type string or number`);
        }

        if (typeof newOptions.rollData !== "object") {
            throw Logger.error(`populateActorOrTokenViaTable | rollData must be of type object`);
        }

        if (typeof newOptions.removeExistingActorItems !== "boolean") {
            throw Logger.error(`populateActorOrTokenViaTable | removeExistingActorItems of type boolean`);
        }

        // TODO Why did wasp do this ??
        if (newOptions.resetTable && table.uuid.startsWith("Compendium")) {
            newOptions.resetTable = false;
        }

        // START MOD 4535992
        /*
    let items = await ItemPilesHelpers.rollTable({
      tableUuid: table,
      formula: timesToRoll,
      normalizeTable: normalizeTable,
      resetTable: resetTable,
      displayChat,
      rollData,
      customCategory,
    });
    if (targetActor) {
        const itemsToAdd = items.map((item) => {
            const actualItem = item.item.toObject();
            return Utilities.setItemQuantity(actualItem, item.quantity);
        });
        items = await this._addItems(targetActor, itemsToAdd, userId, { removeExistingActorItems });
    }
    */
        let itemsToAdd = await ItemPilesHelpers.rollTable(table, newOptions);
        let items = [];
        // END MOD 4535992

        if (targetActor) {
            items = await ItemPilesHelpers.addItems(targetActor, itemsToAdd, {
                removeExistingActorItems: newOptions.removeExistingActorItems,
            });
        }

        return items;
    }

    /** Coordinate placement and macro calls on the active GM, with one delivery per target at a time. */
    static async runAutoPopulation(mode, target, options = {}) {
        if (!game.user.isGM) return { items: [], skipped: true, reason: "not-gm" };
        const doc = ItemPilesHelpers._getAutoPopulateDocument(target);
        if (!doc) return { items: [], skipped: true, reason: "not-an-actor" };
        const gm = game.users?.activeGM;
        if (gm && gm.id !== game.user.id) {
            const definedOptions = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
            return moduleSocket.executeAsUser("populateInventory", gm.id, { mode, uuid: doc.uuid, options: definedOptions });
        }
        const key = doc.token?.uuid ?? doc.uuid ?? doc;
        if (activePopulation.has(key)) return { items: [], skipped: true, reason: "in-progress" };
        activePopulation.add(key);
        try {
            if (mode === "pile") return await ItemPilesHelpers.autoPopulateItemPile(doc, options);
            if (mode === "actorList") return await ItemPilesHelpers.autoPopulateActorList(doc, options);
            if (mode === "token") return await ItemPilesHelpers.autoPopulateToken(doc, options);
            throw new Error("Unknown auto-population mode.");
        } finally {
            activePopulation.delete(key);
        }
    }

    /**
     * Populate an item pile from the population tables saved in its Item Piles data.
     *
     * The token flag `better-rolltables.brt-auto-populated` overrides the world setting:
     * `true` includes the token, `false` excludes it and an absent flag follows the
     * setting. A completed run writes `better-rolltables.brt-auto-populated-at`, so the
     * same token is not populated twice.
     *
     * @param {Token|TokenDocument|Actor} target The token or actor to populate.
     * @param {object} [options] Options for this run.
     * @param {boolean} [options.force=false] Ignore the opt-in flag and the completed marker.
     * @param {boolean} [options.removeExistingActorItems=false] Clear the actor's existing items before adding the rolled ones. Requires a token target.
     * @param {boolean} [options.unlinkToken=false] Unlink the token before adding the rolled items, so they stay on the token's actor.
     * @param {boolean} [options.addCurrencies=true] Credit the currencies from the configured table draws.
     * @returns {Promise<{items: ItemData[], skipped: boolean, reason?: string}>} The items added and why the run was skipped.
     */
    static async autoPopulateItemPile(target, options = {}) {
        const targetDocument = ItemPilesHelpers._getAutoPopulateDocument(target);
        const actor = targetDocument?.actor ?? targetDocument;
        if (!actor || !ItemPilesHelpers.isValidItemPile(actor)) {
            return { items: [], skipped: true, reason: "not-an-item-pile" };
        }
        const decision = ItemPilesHelpers._shouldAutoPopulate(
            targetDocument,
            CONSTANTS.AUTO_POPULATE_ITEM_PILES,
            options,
        );
        if (!decision.run) {
            return { items: [], skipped: true, reason: decision.reason };
        }
        const pending = targetDocument.getFlag(CONSTANTS.MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.PENDING_CURRENCY);
        if (pending) return ItemPilesHelpers._resumePopulationPayment(targetDocument, options, pending);
        const pileData = actor.getFlag("item-piles", "data") ?? {};
        const tables = Array.isArray(pileData.tablesForPopulate)
            ? pileData.tablesForPopulate
            : pileData.tablesForPopulate
              ? [pileData.tablesForPopulate]
              : [];
        const items = [];
        const totals = {};
        let drewTable = false;
        for (const tableData of tables) {
            const draw = await ItemPilesHelpers._rollPopulationTable(tableData);
            if (!draw) continue;
            drewTable = true;
            items.push(...draw.items);
            addCurrencyTotals(totals, draw.currencies);
        }
        if (!drewTable) return { items: [], skipped: true, reason: "no-tables" };
        const currency = options.addCurrencies !== false && Object.entries(totals)
            .filter(([, amount]) => amount > 0).map(([unit, amount]) => `${amount}${unit}`).join(" ");
        return ItemPilesHelpers._deliverPopulation(targetDocument, actor, options, items, currency);
    }

    /**
     * Check the token opt-in flag and the completed marker for an auto-populate run.
     *
     * @param {TokenDocument|Actor} targetDocument The document that stores the flags.
     * @param {string} settingKey The world setting used when the token has no flag.
     * @param {{force?: boolean, removeExistingActorItems?: boolean}} [options] Options for this run.
     * @returns {{run: boolean, reason?: string}} Whether the run should continue.
     */
    static _shouldAutoPopulate(targetDocument, settingKey, options = {}) {
        if (
            !options.force &&
            targetDocument.getFlag(CONSTANTS.MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT)
        ) {
            return { run: false, reason: "already-populated" };
        }
        const enabled = targetDocument.getFlag(CONSTANTS.MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.ENABLED);
        const setting = game.settings.get(CONSTANTS.MODULE_ID, settingKey);
        if (!options.force && enabled !== true && (enabled === false || !setting)) {
            return { run: false, reason: "disabled" };
        }
        if (options.removeExistingActorItems && targetDocument instanceof Actor) {
            return { run: false, reason: "token-required" };
        }
        return { run: true };
    }

    /**
     * Start a new delivery and detach the token if its inventory should be local.
     * @param {TokenDocument|Actor} targetDocument The document that stores the flags.
     * @param {{force?: boolean, unlinkToken?: boolean}} [options] Options for this run.
     * @returns {Promise<boolean>} Whether delivery can proceed to the requested inventory.
     */
    static async _beginAutoPopulateDelivery(targetDocument, options = {}) {
        const changes = {};
        const completed = ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT;
        if (options.force && targetDocument.getFlag(CONSTANTS.MODULE_ID, completed)) {
            changes[`flags.${CONSTANTS.MODULE_ID}.${completed}`] = new foundry.data.operators.ForcedDeletion();
        }
        const needsLocalActor = options.unlinkToken && targetDocument instanceof TokenDocument;
        const actorId = targetDocument.actorId;
        if (needsLocalActor && targetDocument.actorLink) changes.actorLink = false;
        if (Object.keys(changes).length) await targetDocument.update(changes);
        return !needsLocalActor || (targetDocument.actorLink === false && targetDocument.actorId === actorId && !!targetDocument.actor);
    }

    /**
     * Choose the document that receives the rolled items and currencies.
     * @param {TokenDocument|Actor} targetDocument The document that stores the flags.
     * @param {Actor} actor The resolved actor.
     * @param {{removeExistingActorItems?: boolean, unlinkToken?: boolean}} [options] Options for this run.
     * @returns {TokenDocument|Actor}
     */
    static _autoPopulateTarget(targetDocument, actor, options = {}) {
        return options.removeExistingActorItems || options.unlinkToken ? targetDocument : actor;
    }

    /**
     * Populate a standard actor from its Better Roll Tables actor list when a token is placed.
     * Item piles are handled by {@link ItemPilesHelpers.autoPopulateItemPile}.
     *
     * The same `better-rolltables.brt-auto-populated` and
     * `better-rolltables.brt-auto-populated-at` token flags used by the item pile
     * population control this run.
     *
     * @param {Token|TokenDocument|Actor} target The token or actor to populate.
     * @param {object} [options] Options for this run.
     * @param {boolean} [options.force=false] Ignore the opt-in flag and the completed marker.
     * @param {boolean} [options.removeExistingActorItems=false] Clear the actor's existing items before adding the rolled ones. Requires a token target.
     * @param {boolean} [options.unlinkToken=false] Unlink the token before adding the rolled items, so they stay on the token's actor.
     * @param {('none'|'better'|'loot'|'harvest'|'story')[]} [options.brtTypes] Roll only these table types; omit to roll every entry.
     * @param {boolean} [options.addCurrencies=true] Add the currencies saved in the actor list.
     * @returns {Promise<{items: ItemData[], skipped: boolean, reason?: string}>} The items added and why the run was skipped.
     */
    static async autoPopulateActorList(target, options = {}) {
        const targetDocument = ItemPilesHelpers._getAutoPopulateDocument(target);
        const actor = targetDocument?.actor ?? targetDocument;
        if (!actor) {
            return { items: [], skipped: true, reason: "not-an-actor" };
        }
        if (ItemPilesHelpers.isValidItemPile(actor)) {
            return { items: [], skipped: true, reason: "item-pile" };
        }
        const decision = ItemPilesHelpers._shouldAutoPopulate(
            targetDocument,
            CONSTANTS.AUTO_POPULATE_ACTOR_LIST,
            options,
        );
        if (!decision.run) {
            return { items: [], skipped: true, reason: decision.reason };
        }
        const pending = targetDocument.getFlag(CONSTANTS.MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.PENDING_CURRENCY);
        if (pending) return ItemPilesHelpers._resumePopulationPayment(targetDocument, options, pending);
        const api = game.modules.get(CONSTANTS.MODULE_ID).api;
        const actorList = await api.retrieveActorList(actor, { brtTypes: options.brtTypes });
        const tables = (actorList?.rollTableList ?? []).filter(entry => entry.rollTable);
        const hasCurrencies = options.addCurrencies !== false && !!actorList?.currencies;
        if (!tables.length && !hasCurrencies) {
            return { items: [], skipped: true, reason: "no-tables" };
        }
        const items = [];
        for (const tableData of tables) {
            items.push(
                ...(await ItemPilesHelpers.rollTable(tableData.rollTable, {
                    timesToRoll: tableData.options?.rollsAmount ?? "1",
                    rollAsTableType: tableData.options?.rollAsTableType,
                    resetTable: true,
                })),
            );
        }
        return ItemPilesHelpers._deliverPopulation(targetDocument, actor, options, items, hasCurrencies && actorList.currencies);
    }

    /** Deliver the draw to the selected inventory before completing its currency payment. */
    static async _deliverPopulation(targetDocument, actor, options, items, currency) {
        if ((items.length || currency) && !await ItemPilesHelpers._beginAutoPopulateDelivery(targetDocument, options)) {
            return { items: [], skipped: true, reason: "inventory-changed" };
        }
        const itemTarget = ItemPilesHelpers._autoPopulateTarget(targetDocument, actor, options);
        const payment = { currency };
        if (targetDocument instanceof TokenDocument) {
            payment.actorId = targetDocument.actorId;
            payment.actorLink = targetDocument.actorLink;
        }
        if (items.length) {
            const delivered = await ItemPilesHelpers.addItems(itemTarget, items, {
                removeExistingActorItems: !!options.removeExistingActorItems,
            });
            if (delivered === false || (Array.isArray(delivered) && !delivered.length)) {
                return { items: [], skipped: true, reason: "items-cancelled" };
            }
        }
        return ItemPilesHelpers._finishPopulation(targetDocument, itemTarget, items, payment);
    }

    /** Resume a saved payment only against its original inventory. */
    static async _resumePopulationPayment(targetDocument, options, pending) {
        if (options.addCurrencies === false) return { items: [], skipped: true, reason: "currency-pending" };
        const payment = Object.hasOwn(pending, "currency") ? pending : { currency: pending };
        if (targetDocument instanceof TokenDocument) {
            if (payment.actorId != null && targetDocument.actorId !== payment.actorId) {
                return { items: [], skipped: true, reason: "inventory-changed" };
            }
            // A legacy payment has no recipient identity. A linked token needs an explicit choice.
            if (payment.actorLink == null && targetDocument.actorLink && options.unlinkToken == null) {
                return { items: [], skipped: true, reason: "inventory-changed" };
            }
            if (payment.actorLink === true && (!targetDocument.actorLink || options.unlinkToken)) {
                return { items: [], skipped: true, reason: "inventory-changed" };
            }
            if (targetDocument.actorLink && options.unlinkToken) await targetDocument.update({ actorLink: false });
            if (options.unlinkToken && targetDocument.actorLink) {
                return { items: [], skipped: true, reason: "inventory-changed" };
            }
        }
        return ItemPilesHelpers._finishPopulation(targetDocument, targetDocument.actor ?? targetDocument, [], payment, true);
    }

    /** Resume only the currency step if the items of this delivery have already been added. */
    static async _finishPopulation(targetDocument, itemTarget, items, payment, resuming = false) {
        const { ENABLED, COMPLETED_AT, PENDING_CURRENCY } = ItemPilesHelpers.AUTO_POPULATE_FLAGS;
        const scope = `flags.${CONSTANTS.MODULE_ID}`;
        // Persist the evaluated amount even for a coins-only draw that Item Piles may decline.
        if (payment.currency && !resuming) await targetDocument.update({ [`${scope}.${PENDING_CURRENCY}`]: payment });
        if (payment.currency && targetDocument instanceof TokenDocument &&
            ((payment.actorId != null && payment.actorId !== targetDocument.actorId) ||
             (payment.actorLink != null && payment.actorLink !== targetDocument.actorLink))) {
            return { items, skipped: true, reason: "inventory-changed" };
        }
        if (payment.currency && await ItemPilesHelpers.addCurrencies(itemTarget, payment.currency) === false) {
            return { items, skipped: true, reason: "currency-cancelled" };
        }
        const update = { [`${scope}.${ENABLED}`]: true, [`${scope}.${COMPLETED_AT}`]: new Date().toISOString() };
        if (payment.currency) update[`${scope}.${PENDING_CURRENCY}`] = new foundry.data.operators.ForcedDeletion();
        await targetDocument.update(update);
        return { items, skipped: false };
    }

    /**
     * Populate a token from the source that matches its actor: the Item Piles population
     * tables for an item pile, otherwise the Better Roll Tables actor list.
     *
     * @param {Token|TokenDocument|Actor} target The token or actor to populate.
     * @param {object} [options] Options for this run.
     * @param {boolean} [options.force=false] Ignore the opt-in flag and the completed marker.
     * @param {boolean} [options.removeExistingActorItems=false] Clear the actor's existing items before adding the rolled ones. Requires a token target.
     * @param {boolean} [options.unlinkToken=false] Unlink the token before adding the rolled items, so they stay on the token's actor.
     * @param {('none'|'better'|'loot'|'harvest'|'story')[]} [options.brtTypes] Roll only these actor-list table types; omit to roll every entry.
     * @param {boolean} [options.addCurrencies=true] Credit the pile table rewards or the currencies configured on the actor list.
     * @returns {Promise<{items: ItemData[], skipped: boolean, reason?: string}>} The items added and why the run was skipped.
     */
    static async autoPopulateToken(target, options = {}) {
        const itemPileResult = await ItemPilesHelpers.autoPopulateItemPile(target, options);
        if (itemPileResult.reason !== "not-an-item-pile") {
            return itemPileResult;
        }
        return await ItemPilesHelpers.autoPopulateActorList(target, options);
    }

    /**
     * Resolve the document that stores the auto-populate flags.
     * @param {Token|TokenDocument|Actor} target
     * @returns {TokenDocument|Actor|null}
     */
    static _getAutoPopulateDocument(target) {
        if (target instanceof TokenDocument) {
            return target;
        }
        if (target instanceof Token) {
            return target.document;
        }
        if (target instanceof Actor) {
            return target;
        }
        return null;
    }

    /**
     * Roll one entry of `flags.item-piles.data.tablesForPopulate`.
     * @param {{uuid?: string, id?: string, timesToRoll?: string|number, addAll?: boolean, items?: Object<string,string>, customCategory?: string}} tableData
     * @returns {Promise<{items: ItemData[], currencies: Record<string, number>}|null>} Null when the configured reference cannot be resolved.
     */
    static async _rollPopulationTable(tableData) {
        const [uuid] = ItemPilesHelpers.populationTableUuids(tableData);
        if (!uuid) return null;
        const table = await RetrieveHelpers.getRollTableAsync(uuid, true);
        if (!table) return null;
        const customCategory =
            typeof tableData.customCategory === "string" && tableData.customCategory.trim()
                ? tableData.customCategory.trim()
                : false;
        if (tableData.addAll) {
            return await ItemPilesHelpers._rollAddAllPopulationTable(table, tableData, customCategory);
        }
        return ItemPilesHelpers._drawPileStock(table, tableData.timesToRoll ?? "1", customCategory);
    }

    /** Convert the accepted Roll+ rows and retain the currency totals from that same draw. */
    static async _drawPileStock(table, rollsAmount, customCategory, itemFilters) {
        const { draw, resolvedItems } = await prepareRollPlus(table, {
            rollsAmount, resetTable: true, displayChat: false, stackResultsWithBRTLogic: false, itemFilters,
        }, { filterInventory: true });
        const items = await ItemPilesHelpers._convertResultsToStackedItems(draw.results, { customCategory }, resolvedItems);
        return { items, currencies: draw.currenciesData, awarded: draw.results.length > 0 || Object.keys(draw.currenciesData).length > 0 };
    }

    /**
     * Roll every item of an `addAll` population table with its own quantity formula.
     * @param {RollTable} table
     * @param {{items?: Object<string,string>}} tableData
     * @param {string|false} customCategory
     * @returns {Promise<{items: ItemData[], currencies: Record<string, number>}>}
     */
    static async _rollAddAllPopulationTable(table, tableData, customCategory) {
        const api = game.modules.get(CONSTANTS.MODULE_ID).api;
        const items = [];
        const currencies = {};
        const awarded = [];
        const textRows = [];
        const filters = ItemPilesHelpers.inventoryFilters(table, {});
        const rowFilters = filters.filter(filter => filter.scope === "result");
        const itemFilters = filters.filter(filter => filter.scope !== "result");
        for (const [itemId, formula] of Object.entries(tableData.items ?? {})) {
            const result = table.results.get(itemId);
            if (!result || !rowFilters.every(filter => itemFilterMatchesResult(result, null, filter))) continue;
            const roll = await Roll.create(String(formula)).evaluate();
            if (roll.total <= 0) {
                continue;
            }
            if (result.type === CONST.TABLE_RESULT_TYPES.TEXT && !result.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_UUID]) {
                textRows.push(result);
                awarded.push(result);
                continue;
            }
            const itemData = await api.resultToItemData(result);
            const document = itemData ?? (await BRTBetterHelpers.resolveResultLink(result)).document;
            if (document instanceof RollTable) {
                const childFilters = [...ItemPilesHelpers.inventoryFilters(document, {}), ...itemFilters];
                const child = await ItemPilesHelpers._drawPileStock(document, roll.total, customCategory, childFilters);
                items.push(...child.items);
                addCurrencyTotals(currencies, child.currencies);
                if (child.awarded) awarded.push(result);
                continue;
            }
            if (!itemData) {
                if (document && !itemFilters.length) awarded.push(result);
                continue;
            }
            if (!itemFilters.every(filter => itemFilterMatchesResult(result, itemData, filter))) continue;
            awarded.push(result);
            const quantity = roll.total * Math.max(ItemPilesHelpers.getItemQuantity(itemData), 1);
            const item = ItemPilesHelpers.setItemQuantity(itemData, quantity);
            if (commercialName(item)) delete item._id;
            if (customCategory) {
                foundry.utils.setProperty(item, ItemPilesHelpers.FLAGS.CUSTOM_CATEGORY, customCategory);
            }
            items.push(item);
        }
        // Item Piles selects these rows explicitly. Their item quantity does not multiply the row's currency.
        const builder = new BetterResults(table, textRows, false);
        const rowCurrencies = awarded.flatMap(row => row.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_CURRENCIES] ?? []);
        await builder.buildResults(rowCurrencies, [], awarded.length > 0 || !table.results.size);
        addCurrencyTotals(currencies, builder.currencyData);
        return { items, currencies };
    }

    /**
     * @returns {Promise<ItemData[]>} Item Data Array.  An array of objects, each containing the item that was added or updated, and the quantity that was added
     */
    static async retrieveItemsDataFromRollTable(table, options) {
        return await ItemPilesHelpers.rollTable(table, options);
    }

    /**
     * @see https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/master/src/helpers/pile-utilities.js#L1885
     * Declarative filters are read from `options.itemFilters` or, when omitted, from the
     * `brt-item-filters` flag saved on the table by the sheet dialog.
     * The filters run before the conversion: a rejected draw is drawn again, so the caller
     * receives the requested number of matching results instead of a filtered subset.
     * @param {RollTable|string} tableReference
     * @param {Object} options
     * @param {Array<{path: string, operator?: string, value?: *, enabled?: boolean, negate?: boolean, scope?: string}>} [options.itemFilters] Declarative filters applied to the drawn results.
     * @returns {Promise<ItemData[]>} Item Data Array
     */
    static async rollTable(tableReference, options) {
        const table = await RetrieveHelpers.getRollTableAsync(tableReference);

        options = {
            ...options,
            formula: options.formula || table.formula,
            displayChat: false,
            rollsAmount: isEmptyObject(options.rollsAmount) ? options.timesToRoll : options.rollsAmount,
        };
        const filters = ItemPilesHelpers.inventoryFilters(table, options);
        const { results, resolvedItems } = await ItemPilesHelpers._drawFilteredResults(table, options, filters);
        return ItemPilesHelpers._convertResultsToStackedItems(results, options, resolvedItems);
    }

    /**
     * Draw the requested results and draw again the rejected ones, so the caller receives the
     * requested number of matching results instead of a filtered subset.
     * The filters run before the conversion, so a condition on a result flag
     * (`flags.better-rolltables.brt-skill-value`) is evaluated on the drawn result and a
     * condition on the item (`system.rarity`) on the item resolved from that result.
     * @param {RollTable} table The table to draw from.
     * @param {Object} options Draw options.
     * @param {Array<{path: string, operator: string, value: *, enabled: boolean, negate: boolean, scope?: string}>} filters
     * The active filters.
     * @returns {Promise<{results: TableResult[], resolvedItems: Map<TableResult, ItemData>}>}
     * The accepted results and the item data already resolved for them.
     */
    static async _drawFilteredResults(table, options, filters) {
        const { betterTables } = game.modules.get(CONSTANTS.MODULE_ID).api;
        const packDraws = new Set();
        const draw = async (drawOptions) => (await betterTables.executeRollPlus(table, drawOptions, { packDraws })).results;
        const first = await draw(options);
        return ItemPilesHelpers.selectFilteredResults(table, first, filters, amount =>
            draw({ ...options, rollsAmount: amount, resetTable: false }), false, packDraws);
    }

    /** Read active inventory filters for this delivery, honoring a caller's explicit override. */
    static inventoryFilters(table, options) {
        return normalizeItemFilters(options.itemFilters ?? table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_ITEM_FILTERS_KEY))
            .filter(filter => filter.enabled);
    }

    /** Select matching rows and retry rejected slots with the caller's draw and exhaustion rules. */
    static async selectFilteredResults(table, first, filters, redraw, keepText = false, packDraws = new Set()) {
        const target = first.length;
        const accepted = [];
        const resolvedItems = new Map();
        if (!filters.length || !target) return { results: first, resolvedItems };
        const api = game.modules.get(CONSTANTS.MODULE_ID).api;
        let pending = first;
        for (let attempt = 0; attempt <= ITEM_FILTER_MAX_ATTEMPTS; attempt++) {
            for (const result of pending) {
                if (accepted.length >= target) {
                    break;
                }
                if (keepText && result.type === CONST.TABLE_RESULT_TYPES.TEXT && !result.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_UUID]) {
                    // Keep the original text/currency draws. A retry is filling an item slot.
                    if (attempt === 0) {
                        accepted.push(result);
                        resolvedItems.set(result, null);
                    }
                    continue;
                }
                const itemData = await api.resultToItemData(result);
                if (itemData && filters.every((filter) => itemFilterMatchesResult(result, itemData, filter))) {
                    accepted.push(result);
                    resolvedItems.set(result, itemData);
                }
            }
            if (accepted.length >= target || attempt === ITEM_FILTER_MAX_ATTEMPTS) {
                break;
            }
            if (table.replacement === false && !table.results.some(row => !row.drawn && !packDraws.has(row.uuid ?? row))) break;
            pending = await redraw(target - accepted.length);
        }
        return { results: accepted, resolvedItems };
    }

    /**
     * Convert drawn results to inventory data and combine matching items.
     * @param {TableResult[]} results The accepted drawn results.
     * @param {Object} [options] Conversion options.
     * @param {Map<TableResult, ItemData>} [resolvedItems] Item data already resolved while filtering.
     * @returns {Promise<ItemData[]>} The stacked item data.
     */
    static async _convertResultsToStackedItems(results, options = {}, resolvedItems = new Map()) {
        // const formula = options.formula;
        const resetTable = !!options.resetTable; // true;
        const normalizeTable = !!options.normalizeTable; // false;
        const displayChat = options.displayChat;
        const customCategory = !!options.customCategory; // false

        const rolledItems = [];
        for (const rollData of results) {
            // START MOD 4535992
            /*
            let rolledQuantity = rollData?.quantity ?? 1;
            let item;
            if (rollData.documentCollection === "Item") {
            item = game.items.get(rollData.documentId);
            } else {
            const compendium = game.packs.get(rollData.documentCollection);
            if (compendium) {
                item = await compendium.getDocument(rollData.documentId);
            }
            }
            if (item instanceof RollTable) {
            Logger.error(
                `'item instanceof RollTable', It shouldn't never go here something go wrong with the code please contact the brt developer`
            );
            rolledItems.push(
                ...(await ItemPilesHelpers.rollTable({ tableUuid: item.uuid, resetTable, normalizeTable, displayChat }))
            );
            } else if (item instanceof Item) {
            const quantity = Math.max(ItemPilesHelpers.getItemQuantity(item) * rolledQuantity, 1);
            rolledItems.push({
                ...rollData,
                item,
                quantity,
            });
            }
            */
            // TODO find a better way for do this, BRT already manage the one quantity behaviour
            // let rolledQuantity = rollData?.quantity ?? 1;
            let rolledQuantity = 1;
            const itemTmp = resolvedItems.has(rollData)
                ? resolvedItems.get(rollData)
                : await game.modules.get(CONSTANTS.MODULE_ID).api.resultToItemData(rollData);
            if (!itemTmp) {
                Logger.debug(
                    `No inventory item for result '${rollData.name ?? rollData.text ?? rollData.id}'`,
                    true,
                );
                continue;
            }
            if (itemTmp instanceof RollTable) {
                Logger.error(
                    `'itemTmp instanceof RollTable', It shouldn't never go here something go wrong with the code please contact the brt developer`,
                );
                rolledItems.push(
                    ...(await ItemPilesHelpers.rollTable({
                        tableUuid: itemTmp.uuid,
                        resetTable: resetTable,
                        normalizeTable: normalizeTable,
                        displayChat: displayChat,
                    })),
                );
            } else {
                const quantity = Math.max(ItemPilesHelpers.getItemQuantity(itemTmp) * rolledQuantity, 1);
                rolledItems.push({
                    ...rollData,
                    item: itemTmp,
                    quantity: quantity,
                });
            }
            // END MOD 4535992
        }

        const items = [];
        rolledItems.forEach((newItem) => {
            // MOD 4535992
            const origin = newItem.item.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_UUID];
            const alias = commercialName(newItem.item);
            const variants = items.filter(entry => commercialName(entry.item) === alias);
            const existingItem = (options.preserveSources || alias) && origin
                ? variants.find(entry => entry.item.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_UUID] === origin)
                : ItemPilesHelpers.findSimilarItem(variants, newItem);
            //  const existingItem = items.find((item) => item.documentId === newItem.documentId);
            if (existingItem) {
                existingItem.quantity += Math.max(newItem.quantity, 1);
            } else {
                foundry.utils.setProperty(
                    newItem,
                    ItemPilesHelpers.FLAGS.ITEM,
                    foundry.utils.getProperty(newItem.item, ItemPilesHelpers.FLAGS.ITEM),
                );
                if (
                    game.itempiles.API.QUANTITY_FOR_PRICE_ATTRIBUTE &&
                    !foundry.utils.getProperty(newItem, game.itempiles.API.QUANTITY_FOR_PRICE_ATTRIBUTE)
                ) {
                    foundry.utils.setProperty(
                        newItem,
                        game.itempiles.API.QUANTITY_FOR_PRICE_ATTRIBUTE,
                        ItemPilesHelpers.getItemQuantity(newItem.item),
                    );
                }
                if (customCategory) {
                    foundry.utils.setProperty(newItem, ItemPilesHelpers.FLAGS.CUSTOM_CATEGORY, customCategory);
                }
                items.push({
                    ...newItem,
                });
            }
        });

        const itemsRetrieved = items.map((item) => {
            const itemData = item.item instanceof Item ? item.item.toObject() : item.item;
            const actualItem = itemData; // item.item.toObject();
            // Item Piles prefers embedded IDs to similarity. Variants need their own inventory IDs.
            if (commercialName(actualItem)) delete actualItem._id;
            return ItemPilesHelpers.setItemQuantity(actualItem, item.quantity);
        });

        return itemsRetrieved;
    }

    /**
     * Returns a given item's quantity
     *
     * @param {Item|Object} item
     * @returns {number}
     */
    static getItemQuantity(item) {
        const itemData = item instanceof Item ? item.toObject() : item;
        return Number(foundry.utils.getProperty(itemData, game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE) ?? 0);
    }

    /**
     * Returns whether an item has the quantity property
     *
     * @param {Item|Object} item
     * @returns {Boolean}
     */
    static hasItemQuantity(item) {
        const itemData = item instanceof Item ? item.toObject() : item;
        return foundry.utils.hasProperty(itemData, game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE);
    }

    /**
     * Returns a given item's quantity
     *
     * @param {Object} item
     * @param {Number} quantity
     * @param {Boolean} requiresExistingQuantity
     * @returns {Object}
     */
    static setItemQuantity(item, quantity, requiresExistingQuantity = false) {
        const itemData = item instanceof Item ? item.toObject() : item;
        // if (!requiresExistingQuantity || ItemPilesHelpers.getItemTypesThatCanStack().has(itemData.type) || ItemPilesHelpers.hasItemQuantity(itemData)) {
        if (!requiresExistingQuantity || ItemPilesHelpers.hasItemQuantity(itemData)) {
            foundry.utils.setProperty(itemData, game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE, quantity);
        }
        return itemData;
    }

    /**
     * Returns a given item's cost/price
     *
     * @param {Item|Object} item
     * @returns {number}
     */
    static getItemCost(item) {
        const itemData = item instanceof Item ? item.toObject() : item;
        return foundry.utils.getProperty(itemData, game.itempiles.API.ITEM_PRICE_ATTRIBUTE) ?? 0;
    }

    /**
     * Returns whether an item has the cost/price property
     *
     * @param {Item|Object} item
     * @returns {Boolean}
     */
    static hasItemCost(item) {
        const itemData = item instanceof Item ? item.toObject() : item;
        return foundry.utils.hasProperty(itemData, game.itempiles.API.ITEM_PRICE_ATTRIBUTE);
    }

    /**
     * Returns a given item's cost/price
     *
     * @param {Object} item
     * @param {Number} cost
     * @param {Boolean} requiresExistingCost
     * @returns {Object}
     */
    static setItemCost(item, cost, requiresExistingCost = false) {
        const itemData = item instanceof Item ? item.toObject() : item;
        if (!requiresExistingCost || ItemPilesHelpers.hasItemCost(itemData)) {
            foundry.utils.setProperty(itemData, game.itempiles.API.ITEM_PRICE_ATTRIBUTE, cost);
        }
        return itemData;
    }

    /**
     * Find and retrieves an item in a list of items
     *
     * @param {Array<Item|Object>} itemsToSearch
     * @param {Item|Object} itemToFind
     * @param {object} options
     * @param {boolean} [options.returnOne]
     * @returns {*}
     */
    static findSimilarItem(itemsToSearch, itemToFind, { returnOne = true } = {}) {
        return game.itempiles.API.findSimilarItem(itemsToSearch, itemToFind, {
            returnOne: returnOne,
        });
    }

    // ==============================
    // ADDITIONAL HELPER
    // =============================

    /** Combine repeated results while retaining their total quantity. */
    static stackTableResults(rolledResult) {
        const resultsStacked = [];
        rolledResult.forEach((newResult) => {
            let isResultHidden =
                foundry.utils.getProperty(newResult, `flags.${CONSTANTS.MODULE_ID}.brt-hidden-table`) || false;
            // MOD 4535992
            //const existingItem = resultsStacked.find((item) => ItemPilesHelpers.findSimilarItem(item, newResult));
            const existingItem = resultsStacked.find((r) => {
                if (commercialName(r) !== commercialName(newResult)) return false;
                // Merge by hidden property
                let isResultHidden2 = foundry.utils.getProperty(r, `flags.${CONSTANTS.MODULE_ID}.brt-hidden-table`) || false;
                // MOD 4535992
                  if (r.documentUuid || newResult.documentUuid) {
                      return r.documentUuid === newResult.documentUuid && isResultHidden === isResultHidden2;
                  } else if (r.documentId && newResult.type !== CONST.TABLE_RESULT_TYPES.TEXT && newResult.documentId) {
                    return r.documentCollection === newResult.documentCollection && r.documentId === newResult.documentId && isResultHidden === isResultHidden2;
                } else {
                    return Boolean(r._id) && r._id === newResult._id && r.text === newResult.text && isResultHidden === isResultHidden2;
                }
            });
            const quantity = ItemPilesHelpers._isRealNumber(newResult.quantity) ? newResult.quantity : 1;
            if (existingItem) {
                existingItem.quantity += quantity;
            } else {
                resultsStacked.push({
                    ...newResult,
                    ...(newResult.toObject?.(false) ?? {}),
                    id: newResult.id ?? newResult._id,
                    uuid: newResult.uuid,
                    quantity,
                });
            }
        });

        return resultsStacked;
    }

    /**
     * Converts the provided token to a item piles lootable sheet check out the documentation from the itempiles page
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/api?id=turntokensintoitempiles
     * @see https://github.com/trioderegion/fvtt-macros/blob/master/honeybadger-macros/tokens/single-loot-pile.js#L77
     * @param {Array<Token|TokenDocument>} tokensTarget
     * @param {object} options	object	Options to pass to the function
     * @param {boolean} [options.untouchedImage=""] little utility for lazy people apply a default image
     * @param {boolean} [options.applyDefaultLight=false] little utility for lazy people apply a default light
     * @param {boolean} [options.addCurrency=false] Add some random currency
     * @param {boolean} [options.isSinglePile=false] little utility it need 'warpgate' module installed and active for merge all the token items in one big item piles
     * @param {boolean} [options.deleteTokens=false] only if singlePile is true it will delete all tokens
     * @param {boolean} [options.warpgatePermanent=false] Set the warpgate mutate setting to permanent
     * @param {object} tokenSettings Overriding settings that will update the tokens settings
     * @param {object} pileSettings Overriding settings to be put on the item piles’ settings - see pile flag defaults
     * @returns {Promise<string[]>} The uuids of the targets after they were turned into item piles
     */
    static async convertTokensToItemPiles(
        tokensTarget,
        options = {
            applyDefaultLight: false,
            untouchedImage: "",
            isSinglePile: false,
            deleteTokens: false,
            addCurrency: false,
            warpgatePermanent: false,
        },
        tokenSettings = { rotation: 0 },
        pileSettings = {
            openedImage: "",
            emptyImage: "",
            type: game.itempiles.pile_types.CONTAINER,
            deleteWhenEmpty: false,
            activePlayers: true,
            closed: true,
        },
    ) {
        options = foundry.utils.mergeObject(
            {
                applyDefaultLight: false,
                untouchedImage: "",
                isSinglePile: false,
                deleteTokens: false,
                addCurrency: false,
                warpgatePermanent: false,
            },
            options,
        );

        tokenSettings = foundry.utils.mergeObject({ rotation: 0 }, tokenSettings);

        pileSettings = foundry.utils.mergeObject(
            {
                openedImage: "",
                emptyImage: "",
                type: game.itempiles.pile_types.CONTAINER,
                deleteWhenEmpty: false,
                activePlayers: true,
                closed: true,
            },
            pileSettings,
        );

        const tokens = Array.isArray(tokensTarget) ? tokensTarget : [tokensTarget];
        const token = tokens[0];
        const { applyDefaultLight, untouchedImage, addCurrency, isSinglePile, deleteTokens, warpgatePermanent } =
            options;

        if (applyDefaultLight) {
            let light = {
                dim: 0.2,
                bright: 0.2,
                luminosity: 0,
                alpha: 1,
                color: "#ad8800",
                coloration: 6,
                animation: {
                    // type:"sunburst",
                    type: "radialrainbow",
                    speed: 3,
                    intensity: 10,
                },
            };
            foundry.utils.mergeObject(tokenSettings, { light: light });
        }

        if (game.modules.get("warpgate")?.active && isSinglePile) {
            let activeEffectUpdates = token.actor.effects.reduce((acc, curr) => {
                acc[curr.data.label] = globalThis.warpgate.CONST.DELETE;
                return acc;
            }, {});

            let updates = {
                token: {
                    "texture.src": untouchedImage ? untouchedImage : token.img,
                    name: `Pile of ${token.name}`,
                },
                actor: {
                    // system: { currency: token.actor?.system?.currency ?? { gp: 0, sp: 0, cp: 0 } },
                    name: `Pile of ${token.name}`,
                },
                embedded: {
                    ActiveEffect: activeEffectUpdates ? activeEffectUpdates : null,
                    Item: {},
                },
            };

            //map the update data
            const singlePile = tokens.reduce((acc, tok) => {
                if (tok.id === token.id) {
                    return acc;
                }
                // get their items
                const items = tok.actor.items.reduce((acc, item) => {
                    if (ItemPilesHelpers._shouldBeLoot(item)) {
                        const itemData = item instanceof Item ? item.toObject() : item;
                        acc[foundry.utils.randomID()] = itemData;
                    }
                    return acc;
                }, {});

                foundry.utils.mergeObject(acc.embedded.Item, items);

                if (addCurrency) {
                    // TODO BETTER MAYBE WITH BRT ??
                    /*
                    // Adjust as needed -- this very loosely approximates individual treasure by CR
                    const exponent = 0.15 * (foundry.utils.getProperty(tok.actor, "system.details.cr") ?? 0);
                    let gold = Math.round(0.6 * 10 * (10 ** exponent));

                    // ensure it can devide evenly across all looting players (convienence)
                    gold = gold + (numPlayers) - (gold % Math.max(numPlayers, 1)) ?? 0;

                    // split a random percentage to silver (no more than half)
                    const silverPct = Math.random()/2;
                    const convertedGold = Math.floor(gold * silverPct);
                    let silver = convertedGold * 10;
                    gold -= convertedGold

                    // split a random percentage to copper (no more than half silver)
                    const cprPct = Math.random()/2;
                    const convertedSilver = Math.floor(silver * cprPct);
                    let copper = convertedSilver * 10;
                    silver -= convertedSilver

                    // Add onto any currency the actor may already have
                    gold += acc.actor.system.currency.gp + foundry.utils.getProperty(tok.actor, 'system.currency.gp') ?? 0
                    silver += acc.actor.system.currency.sp + foundry.utils.getProperty(tok.actor, 'system.currency.sp') ?? 0
                    copper += acc.actor.system.currency.cp + foundry.utils.getProperty(tok.actor, 'system.currency.cp') ?? 0

                    acc.actor.system.currency = {gp: gold, sp: silver, cp: copper};
                    */
                }

                return acc;
            }, updates);

            if (deleteTokens) {
                const toDelete = tokens.filter((t) => t.id !== token.id).map((t) => t.id);
                await canvas.scene.deleteEmbeddedDocuments("Token", toDelete);
            }

            await globalThis.warpgate.mutate(
                token.document,
                singlePile,
                {},
                { permanent: warpgatePermanent, comparisonKeys: { ActiveEffect: "label", Item: "id" } },
            );

            const newTargets = await game.itempiles.API.turnTokensIntoItemPiles([token], {
                pileSettings: pileSettings,
                tokenSettings: tokenSettings,
            });
            return newTargets;
        } else if (isSinglePile) {
            Logger.warn(`You select the "single pile" feature but the module 'warpgate' is not installed`, true);
            return [];
        } else {
            const newTargets = await game.itempiles.API.turnTokensIntoItemPiles(tokens, {
                pileSettings: pileSettings,
                tokenSettings: tokenSettings,
            });
            return newTargets;
        }
    }

    /**
     * Converts the provided token to a item piles lootable sheet check out the documentation from the itempiles page
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/api?id=turntokensintoitempiles
     * @see https://github.com/trioderegion/fvtt-macros/blob/master/honeybadger-macros/tokens/single-loot-pile.js#L77
     * @param {Token|TokenDocument} tokenTarget
     * @param {object} options	object	Options to pass to the function
     * @param {boolean} [options.untouchedImage=""] little utility for lazy people apply a default image
     * @param {boolean} [options.applyDefaultLight=false] little utility for lazy people apply a default light
     * @param {boolean} [options.addCurrency=false] Add some random currency
     * @param {object} tokenSettings Overriding settings that will update the tokens settings
     * @param {object} pileSettings Overriding settings to be put on the item piles’ settings - see pile flag defaults
     * @returns {Promise<string[]>} The uuids of the targets after they were turned into item piles
     */
    static async convertTokenToItemPilesContainer(
        tokenTarget,
        options = {
            applyDefaultLight: false,
            untouchedImage: "",
            addCurrency: false,
        },
        tokenSettings = { rotation: 0 },
        pileSettings = {
            openedImage: "",
            emptyImage: "",
            type: game.itempiles.pile_types.CONTAINER,
            deleteWhenEmpty: false,
            activePlayers: true,
            closed: true,
        },
    ) {
        // if (ItemPilesHelpers.isValidItemPile(tokenTarget)) {
        //     Logger.warn(`The targeted token is already a item piles`, false, tokenTarget);
        //     return [tokenTarget];
        // }

        options = foundry.utils.mergeObject(
            {
                applyDefaultLight: false,
                untouchedImage: "",
                addCurrency: false,
            },
            options,
        );

        tokenSettings = foundry.utils.mergeObject({ rotation: 0 }, tokenSettings);

        pileSettings = foundry.utils.mergeObject(
            {
                openedImage: "",
                emptyImage: "",
                type: game.itempiles.pile_types.CONTAINER,
                deleteWhenEmpty: false,
                activePlayers: true,
                closed: true,
            },
            pileSettings,
        );

        const tokens = [tokenTarget];
        const { applyDefaultLight } = options;

        if (applyDefaultLight) {
            let light = {
                dim: 0.2,
                bright: 0.2,
                luminosity: 0,
                alpha: 1,
                color: "#ad8800",
                coloration: 6,
                animation: {
                    // type:"sunburst",
                    type: "radialrainbow",
                    speed: 3,
                    intensity: 10,
                },
            };
            foundry.utils.mergeObject(tokenSettings, { light: light });
        }

        // await warpgate.mutate(
        //     tokenTarget,
        //     {},
        //     {},
        //     { permanent: warpgatePermanent },
        // ); // TODO NOT WORK...

        const newTargets = await game.itempiles.API.turnTokensIntoItemPiles(tokens, {
            pileSettings: pileSettings,
            tokenSettings: tokenSettings,
        });
        return newTargets;
    }

    /**
     * Whether an item pile is locked. If it is not enabled or not a container, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isItemPileLocked(target, data = false) {
        return game.itempiles.API.isItemPileLocked(target, data);
    }

    /**
     * Whether an item pile is closed. If it is not enabled or not a container, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isItemPileClosed(target, data = false) {
        return game.itempiles.API.isItemPileClosed(target, data);
    }

    /**
     * Whether an item pile is a valid item pile. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isValidItemPile(target, data = false) {
        return game.itempiles.API.isValidItemPile(target, data);
    }

    /**
     * Whether an item pile is a regular item pile. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isRegularItemPile(target, data = false) {
        return game.itempiles.API.isRegularItemPile(target, data);
    }

    /**
     * Whether an item pile is a container. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isItemPileContainer(target, data = false) {
        return game.itempiles.API.isItemPileContainer(target, data);
    }

    /**
     * Whether an item pile is a lootable. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isItemPileLootable(target, data = false) {
        return game.itempiles.API.isItemPileLootable(target, data);
    }

    /**
     * Whether an item pile is a vault. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isItemPileVault(target, data = false) {
        return game.itempiles.API.isItemPileVault(target, data);
    }

    /**
     * Whether an item pile is a merchant. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isItemPileMerchant(target, data = false) {
        return game.itempiles.API.isItemPileMerchant(target, data);
    }

    /**
     * Whether an item pile is a merchant. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @param {Object|boolean} [data=false] data existing flags data to use
     * @return {boolean}
     */
    static isItemPileAuctioneer(target, data = false) {
        return game.itempiles.API.isItemPileAuctioneer(target, data);
    }

    /**
     * Whether an item pile is empty pile. If it is not enabled, it is always false.
     *
     * @param {Token|TokenDocument} target
     * @return {boolean}
     */
    static isItemPileEmpty(target) {
        return game.itempiles.API.isItemPileEmpty(target);
    }
    /**
     * Whether an item pile is stackable. If it is not enabled, it is always false.
     *
     * @param {Item} target
     * @return {boolean}
     */
    static isItemStackable(target) {
        return game.itempiles.API.canItemStack(target);
    }

    /**
     * Unlink the token
     * @param {Token|TokenDocument|string} token
     */
    static async unlinkToken(token) {
        const tokenTarget = RetrieveHelpers.getTokenSync(token);
        if (tokenTarget instanceof Token) {
            await tokenTarget.document.update({ actorLink: false });
        } else if (tokenTarget instanceof TokenDocument) {
            await tokenTarget.update({ actorLink: false });
        } else {
            Logger.log(`Cannot unlink this token ?`, tokenTarget);
        }
    }

    /**
     * Update prototype token linking for the actor.
     * @param {Actor|string} actor Actor or UUID.
     */
    static async unlinkActor(actor) {
        const actorTarget = await RetrieveHelpers.getActorAsync(actor);
        const isNowLinked = actorTarget.prototypeToken.actorLink;
        if (isNowLinked) {
            actorTarget.update({ "token.actorLink": false });
        } else {
            Logger.log(`Cannot unlink this actor ?`, actorTarget);
        }
    }

    /**
     * Update prototype token linking for the actor.
     * @param {Actor|string} actor Actor or UUID.
     */
    static async linkActor(actor) {
        const actorTarget = await RetrieveHelpers.getActorAsync(actor);
        const isNowLinked = actorTarget.prototypeToken.actorLink;
        if (!isNowLinked) {
            actorTarget.update({ "token.actorLink": true });
        } else {
            Logger.log(`Cannot link this actor ?`, actorTarget);
        }
    }

    // ======================================
    // PRIVATE METHODS
    // ========================================

    /**
     * It is recommended to add the following filter to Item Pile's default filter: system.weaponType | natural. Which will filter out the natural weapons found on many creatures. Alternatively, define the `shouldBeLoot` filter function
     * @param {Item} item
     * @returns {boolean}
     */
    static _shouldBeLoot(item) {
        // TODO
        return game.itempiles.API.canItemStack(item);
    }

    /** Check whether the supplied value contains any entries. */
    static _isEmptyObject(obj) {
        // because Object.keys(new Date()).length === 0;
        // we have to do some additional check
        if (obj === null || obj === undefined) {
            return true;
        }
        if (ItemPilesHelpers._isRealNumber(obj)) {
            return false;
        }
        if (obj instanceof Object && Object.keys(obj).length === 0) {
            return true;
        }
        if (obj instanceof Array && obj.length === 0) {
            return true;
        }
        if (obj && Object.keys(obj).length === 0) {
            return true;
        }
        return false;
    }

    /** Check whether the supplied value is a finite number. */
    static _isRealNumber(inNumber) {
        return !isNaN(inNumber) && typeof inNumber === "number" && isFinite(inNumber);
    }
}
