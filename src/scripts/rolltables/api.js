/** @import { Actor, DocumentReference, Item, ItemData, RollOptions, RollTable, TableResult, Token, TokenDocument, UUID } from "./types.js" */

import { CompendiumToRollTableHelpers } from "./apps/compendium-to-rolltable/compendium-to-rollTable-helpers.js";
import { RollFromCompendiumAsRollTableHelpers } from "./apps/roll-from-compendium-as-rolltable/roll-from-compendium-as-rolltable-helpers.js";
import { BRTLootHelpers } from "./tables/loot/loot-helpers.js";
import { BRTStoryHelpers } from "./tables/story/story-helpers.js";
import { BetterTables } from "./better-tables.js";
import { CONSTANTS } from "./constants/constants.js";
import { RollTableToActorHelpers } from "./apps/rolltable-to-actor/rolltable-to-actor-helpers.js";
import { BRTHarvestHelpers } from "./tables/harvest/harvest-helpers.js";
import { registerTableSubtype, listTableSubtypes, getTableSubtype } from "./tables/subtypes.js";
import { openTokenRestock } from "./tables/token-restock-dialog.js";
import { BetterChatCard } from "./tables/better/brt-chat-card.js";
import { BetterResults } from "./core/brt-table-results.js";
import { LootChatCard } from "./tables/loot/loot-chat-card.js";
import { HarvestChatCard } from "./tables/harvest/harvest-chat-card.js";
import { StoryChatCard } from "./tables/story/story-chat-card.js";
import { parseAsArray } from "./lib/lib.js";
import { BetterRollTable } from "./core/brt-table.js";
import Logger from "./lib/logger.js";
import ItemPilesHelpers from "./lib/item-piles-helpers.js";
import { RetrieveHelpers } from "./lib/retrieve-helpers.js";
import { BRTUtils } from "./core/utils.js";
import BRTActorList from "./apps/actor-list/brt-actor-list.js";

/**
 * Gameplay methods exposed to Foundry macros and other modules.
 * @public
 */
const API = {
    /**
     *  Support object for retrocompatbility
     */
    betterTables: new BetterTables(),

    /** Open the GM's restock dialog with optional scene tokens and a preselected RollTable. */
    openTokenRestock,
    /** Register a table subtype on this client for an optional integration. */
    registerTableSubtype,
    /** List built-in, registered and world definitions for a parent type. */
    listTableSubtypes,
    /** Read a table subtype or resolve a result override. */
    getTableSubtype,

    /**
     * Get better rolltable tags from settings
     *
     */
    getTags() {
        return game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.TAGS.USE);
    },

    /**
     * @deprecated remains for retro compatibility for anyone used this ?
     * @param {RollTable} tableEntity rolltable to generate content from
     * @returns {Promise<{itemsData: TableResult[]} | undefined>}
     */
    async rollOld(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`roll | No reference to a rollTable is been passed`, true);
            return;
        }

        return await this.betterTables.roll(tableEntity, options);
    },

    /**
     * Roll a table for an Item Piles integration.
     * @deprecated Use betterTableRoll for new macros.
     * @param {RollTable|string} tableEntity Table document, ID, UUID or name.
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<{itemsData: TableResult[]} | undefined>}
     */
    async roll(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`roll | No reference to a rollTable is been passed`, true);
            return;
        }
        const table = await RetrieveHelpers.getRollTableAsync(tableEntity);
        const brtTable = new BetterRollTable(table, options);
        await brtTable.initialize();
        const resultBrt = await brtTable.betterRoll();

        const results = resultBrt?.results;

        const br = new BetterResults(table, results, options?.stackResultsWithBRTLogic);
        const betterResults = await br.buildResults(resultBrt?.rowCurrencies, resultBrt?.nestedCurrencies, resultBrt?.awardTableCurrency);

        const data = {};
        foundry.utils.setProperty(data, `itemsData`, betterResults);
        return data;
    },

    /**
     *
     * @param {RollTable|string|UUID} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<TableResult[] | undefined>}
     */
    async betterTableRoll(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`betterTableRoll | No reference to a rollTable is been passed`, true);
            return;
        }
        const table = await RetrieveHelpers.getRollTableAsync(tableEntity);
        return await this.betterTables.betterTableRoll(table, options);
    },

    /**
     *
     * @param {RollTable|string|UUID} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<{results:TableResult[], currenciesData: Record<string,number> | undefined} | undefined>}
     */
    async betterTableRollV2(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`betterTableRollV2 | No reference to a rollTable is been passed`, true);
            return;
        }
        const table = await RetrieveHelpers.getRollTableAsync(tableEntity);
        return await this.betterTables.betterTableRollV2(table, options);
    },

    // async updateSpellCache(pack = null) {
    //   return await this.betterTables.updateSpellCache(pack);
    // },

    /**
     *
     * @param {String} compendium ID of the compendium to roll
     * @returns {Promise<object | undefined>}
     */
    async rollCompendiumAsRolltable(compendium = null, hideChatMessage) {
        if (!compendium) {
            Logger.warn(`rollCompendiumAsRolltable | No reference to a compendium is been passed`, true);
            return;
        }
        return await RollFromCompendiumAsRollTableHelpers.rollCompendiumAsRollTable(compendium, hideChatMessage);
    },

    /**
     *
     * Create a new RollTable by extracting entries from a compendium.
     *
     * @since 1.8.7
     *
     * @param {string} compendiumName the name of the compendium to use for the table generation
     * @param {string} tableName the name of the table entity that will be created
     * @param {object} [options] Table creation options.
     * @param {(entry: DocumentReference) => number} [options.weightPredicate] A function that returns a weight (number) that will be used
     * for the tableResult weight for that given entity. returning 0 will exclude the entity from appearing in the table
     *
     * @returns {Promise<RollTable | undefined>} the table entity that was created
     */
    async createRolltableFromCompendium(
        compendiumName,
        tableName = compendiumName + " RollTable",
        { weightPredicate = null } = {},
    ) {
        if (!compendiumName) {
            Logger.warn(`createRolltableFromCompendium | No reference to a compendiumName is been passed`, true);
            return;
        }
        return await CompendiumToRollTableHelpers.compendiumToRollTable(
            compendiumName,
            tableName ?? compendiumName + " RollTable",
            { weightPredicate },
        );
    },

    /**
     * Create a new RollTable by extracting entries from a compendium.
     * @param {string} compendiumName the name of the compendium to use for the table generation
     * @param {string} tableName the name of the table entity that will be created
     * @param {object} [options] Table creation options.
     * @param {(entry: DocumentReference) => number} [options.weightPredicate] A function that returns a weight (number) that will be used
     * for the tableResult weight for that given entity. returning 0 will exclude the entity from appearing in the table
     *
     * @returns {Promise<RollTable | undefined>} the table entity that was created
     */
    async createTableFromCompendium(
        compendiumName,
        tableName = compendiumName + " RollTable",
        { weightPredicate = null } = {},
    ) {
        if (!compendiumName) {
            Logger.warn(`createTableFromCompendium | No reference to a compendiumName is been passed`, true);
            return;
        }
        return await CompendiumToRollTableHelpers.compendiumToRollTable(
            compendiumName,
            tableName ?? compendiumName + " RollTable",
            { weightPredicate },
        );
    },

    /* ================================================ */
    /* LOOT */
    /* ================================================ */

    /**
     * Roll a table an add the resulting loot to a given token.
     *
     * @param {RollTable} tableEntity
     * @param {TokenDocument} token
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<void>}
     */
    async addLootToSelectedToken(tableEntity, token = null, options = {}) {
        if (!tableEntity) {
            Logger.warn(`addLootToSelectedToken | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTLootHelpers.addLootToSelectedToken(tableEntity, token, options);
    },

    /**
     *
     * @param {RollTable} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<void>}
     */
    async generateLoot(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`generateLoot | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTLootHelpers.generateLoot(tableEntity, options);
    },

    /**
     *
     * @param {RollTable} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<void>}
     */
    async generateLootOnSelectedToken(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`generateLootOnSelectedToken | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTLootHelpers.addLootToSelectedToken(tableEntity, null, options);
    },

    /**
     * Populate an item pile from the population tables saved in its Item Piles data.
     * The token flag `better-rolltables.brt-auto-populated` includes or excludes that token;
     * an absent flag follows the world setting.
     * @param {Token|TokenDocument|Actor} target The token or actor to populate.
     * @param {object} [options] Options for this run.
     * @param {boolean} [options.force=false] Ignore the opt-in flag and the completed marker.
     * @param {boolean} [options.removeExistingActorItems=false] Clear the actor's existing items before adding the rolled ones. Requires a token target.
     * @param {boolean} [options.unlinkToken=false] Unlink the token before adding the rolled items, so they stay on the token's actor.
     * @param {boolean} [options.addCurrencies=true] Credit the currencies from the configured table draws.
     * @returns {Promise<{items: ItemData[], skipped: boolean, reason?: string}>} The items added and why the run was skipped.
     */
    async autoPopulateItemPile(target, options = {}) {
        return await ItemPilesHelpers.runAutoPopulation("pile", target, options);
    },

    /**
     * Populate a standard actor from its Better Roll Tables actor list.
     * The token flag `better-rolltables.brt-auto-populated` includes or excludes that token;
     * an absent flag follows the world setting.
     * @param {Token|TokenDocument|Actor} target The token or actor to populate.
     * @param {object} [options] Options for this run.
     * @param {boolean} [options.force=false] Ignore the opt-in flag and the completed marker.
     * @param {boolean} [options.removeExistingActorItems=false] Clear the actor's existing items before adding the rolled ones. Requires a token target.
     * @param {boolean} [options.unlinkToken=false] Unlink the token before adding the rolled items, so they stay on the token's actor.
     * @param {('none'|'better'|'loot'|'harvest'|'story')[]} [options.brtTypes] Roll only these table types; omit to roll every entry.
     * @param {boolean} [options.addCurrencies=true] Add the currencies saved in the actor list.
     * @returns {Promise<{items: ItemData[], skipped: boolean, reason?: string}>} The items added and why the run was skipped.
     */
    async autoPopulateActorList(target, options = {}) {
        return await ItemPilesHelpers.runAutoPopulation("actorList", target, options);
    },

    /**
     * Populate a token from its Item Piles data or, for a standard actor, from its BRT actor list.
     * @param {Token|TokenDocument|Actor} target The token or actor to populate.
     * @param {object} [options] Options for this run.
     * @param {boolean} [options.force=false] Ignore the opt-in flag and the completed marker.
     * @param {boolean} [options.removeExistingActorItems=false] Clear the actor's existing items before adding the rolled ones. Requires a token target.
     * @param {boolean} [options.unlinkToken=false] Unlink the token before adding the rolled items, so they stay on the token's actor.
     * @param {('none'|'better'|'loot'|'harvest'|'story')[]} [options.brtTypes] Roll only these actor-list table types; omit to roll every entry.
     * @param {boolean} [options.addCurrencies=true] Credit the pile table rewards or the currencies configured on the actor list.
     * @returns {Promise<{items: ItemData[], skipped: boolean, reason?: string}>} The items added and why the run was skipped.
     */
    async autoPopulateToken(target, options = {}) {
        return await ItemPilesHelpers.runAutoPopulation("token", target, options);
    },

    /**
     *
     * @param {RollTable} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<void>}
     */
    async generateChatLoot(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`generateChatLoot | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTLootHelpers.generateChatLoot(tableEntity, options);
    },

    /* ================================================ */
    /* HARVEST */
    /* ================================================ */

    /**
     *
     * @param {RollTable} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<void>}
     */
    async generateHarvest(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`generateHarvest | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTHarvestHelpers.generateHarvest(tableEntity, options);
    },

    /**
     *
     * @param {RollTable} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<void>}
     */
    async generateHarvestOnSelectedToken(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`generateHarvestOnSelectedToken | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTHarvestHelpers.addHarvestToSelectedToken(tableEntity, null, options);
    },

    /**
     *
     * @param {RollTable} tableEntity
     * @param {RollOptions} [options] Options for this draw.
     * @returns {Promise<void>}
     */
    async generateChatHarvest(tableEntity, options = {}) {
        if (!tableEntity) {
            Logger.warn(`generateChatHarvest | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTHarvestHelpers.generateChatHarvest(tableEntity, options);
    },

    /**
     * Utility method to retrieve the minimal dc value present on the table
     * @param {RollTable|string|UUID} tableEntity
     * @returns {Promise<number | undefined>} The minimum DC for the supplied table.
     */
    async retrieveMinDCOnTable(tableEntity) {
        if (!tableEntity) {
            Logger.warn(`retrieveMinDCOnTable | No reference to a RollTable is been passed`, true);
            return;
        }
        const minDC = await BRTHarvestHelpers.retrieveMinDCOnTable(tableEntity);
        return minDC;
    },

    /* ================================================ */
    /* STORY */
    /* ================================================ */

    /**
     * Get story results
     * @param {RollTable} tableEntity
     * @returns {Promise<{storyHtml: string, storyGMHtml: string} | undefined>}
     */
    async getStoryResults(tableEntity) {
        if (!tableEntity) {
            Logger.warn(`getStoryResults | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTStoryHelpers.getStoryResults(tableEntity);
    },

    /**
     * Get story results
     * @param {RollTable} tableEntity
     * @returns {Promise<void>}
     */
    async generateChatStory(tableEntity) {
        if (!tableEntity) {
            Logger.warn(`generateChatStory | No reference to a RollTable is been passed`, true);
            return;
        }
        return await BRTStoryHelpers.generateChatStory(tableEntity);
    },

    /* ======================================================== */
    /* NEW API INTEGRATION */
    /* ======================================================== */

    /**
     * Open the compendium conversion dialog with the selected pack and filters.
     * @param {string} compendiumName Pack name or ID.
     * @param {{weightPredicate?: (entry: DocumentReference) => number}} [options] Optional weighting function.
     */
    async compendiumToRollTableWithDialog(compendiumName = null, { weightPredicate = null } = {}) {
        if (!compendiumName) {
            Logger.warn(`compendiumToRollTableWithDialog | No reference to a compendiumName is been passed`, true);
            return;
        }
        return await CompendiumToRollTableHelpers.compendiumToRollTableWithDialog(compendiumName, { weightPredicate });
    },

    /** Build harvest tables from the Harvester compendium. */
    async compendiumToRollTableWithDialogSpecialCaseHarvester() {
        return await CompendiumToRollTableHelpers.compendiumToRollTableWithDialogSpecialCaseHarvester();
    },

    /**
     * Create a table from the named compendium. Entries with zero weight are excluded.
     * @param {{compendiumName: string, tableName?: string, weightPredicate?: (entry: DocumentReference) => number}} inAttributes Table creation options.
     * @returns {Promise<RollTable | undefined>} The created table.
     */
    async createRollTableFromCompendium(inAttributes) {
        // if (!Array.isArray(inAttributes)) {
        //   throw Logger.error("createRollTableFromCompendium | inAttributes must be of type array");
        // }
        // const [uuidOrItem] = inAttributes;
        if (typeof inAttributes !== "object") {
            throw Logger.error("createRollTableFromCompendium | inAttributes must be of type object");
        }

        const compendiumName = inAttributes.compendiumName;
        const tableName = inAttributes.tableName ?? compendiumName + " RollTable";
        const weightPredicate = inAttributes.weightPredicate;
        if (!compendiumName) {
            Logger.warn(`createRollTableFromCompendium | No reference to a compendiumName is been passed`, true);
            return;
        }
        return await CompendiumToRollTableHelpers.compendiumToRollTable(compendiumName, tableName, { weightPredicate });
    },

    /**
     * Draw a random compendium entry using the socket argument envelope.
     * @param {{compendium: string, hideChatMessage?: boolean}} inAttributes Draw settings.
     */
    async rollCompendiumAsRollTable(inAttributes) {
        // if (!Array.isArray(inAttributes)) {
        //   throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type array");
        // }
        // const [uuidOrItem] = inAttributes;
        if (typeof inAttributes !== "object") {
            throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type object");
        }
        const compendium = inAttributes.compendium;
        const hideChatMessage = inAttributes.hideChatMessage;
        if (!compendium) {
            Logger.warn(`rollCompendiumAsRollTable | No reference to a compendium is been passed`, true);
            return;
        }
        const obj = await RollFromCompendiumAsRollTableHelpers.rollCompendiumAsRollTable(compendium, hideChatMessage);
        return obj;
    },

    /**
     * Add items selected by the roll table to the target actor.
     * @param {{table: RollTable|string, actor: Actor|string, options?: RollOptions}} inAttributes Inventory target and draw options.
     */
    async addRollTableItemsToActor(inAttributes) {
        // if (!Array.isArray(inAttributes)) {
        //   throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type array");
        // }
        // const [uuidOrItem] = inAttributes;
        if (typeof inAttributes !== "object") {
            throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type object");
        }
        const table = inAttributes.table;
        const actor = inAttributes.actor;
        const options = inAttributes.options;
        const actorWithItems = await RollTableToActorHelpers.addRollTableItemsToActor(table, actor, options);
        return actorWithItems ?? [];
    },

    /**
     * Resolve the drawn table results into item data.
     * @param {{table: RollTable|string, options?: RollOptions}} inAttributes Source table and draw options.
     * @returns {Promise<ItemData[]>} Item Data Array.  An array of objects, each containing the item that was added or updated, and the quantity that was added
     */
    async retrieveItemsDataFromRollTableResult(inAttributes) {
        // if (!Array.isArray(inAttributes)) {
        //   throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type array");
        // }
        // const [uuidOrItem] = inAttributes;
        if (typeof inAttributes !== "object") {
            throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type object");
        }
        const table = inAttributes.table;
        const options = inAttributes.options;
        const itemsDataToReturn = await RollTableToActorHelpers.retrieveItemsDataFromRollTableResult(table, options);
        return itemsDataToReturn ?? [];
    },

    /**
     * Prepare inventory data for a Harvester table result.
     * @param {{table: RollTable|string, options?: RollOptions}} inAttributes Source table and draw options.
     */
    async retrieveItemsDataFromRollTableResultSpecialHarvester(inAttributes) {
        // if (!Array.isArray(inAttributes)) {
        //   throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type array");
        // }
        // const [uuidOrItem] = inAttributes;
        if (typeof inAttributes !== "object") {
            throw Logger.error("rollCompendiumAsRollTable | inAttributes must be of type object");
        }
        const table = inAttributes.table;
        const options = inAttributes.options;
        const itemsDataToReturn = await RollTableToActorHelpers.retrieveItemsDataFromRollTableResultSpecialHarvester(
            table,
            options,
        );
        return itemsDataToReturn ?? [];
    },

    /**
     * Converts the provided token to a item piles lootable sheet check out the documentation from the itempiles page
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/api?id=turntokensintoitempiles
     * @see https://github.com/trioderegion/fvtt-macros/blob/master/honeybadger-macros/tokens/single-loot-pile.js#L77
     * @param {Array<Token|TokenDocument>} tokens
     * @param {object} options	object	Options to pass to the function
     * @param {string} [options.untouchedImage] little utility for lazy people apply a default image
     * @param {boolean} options.applyDefaultLight little utility for lazy people apply a default light
     * @param {boolean} options.isSinglePile little utility it need 'warpgate' module installed and active for merge all the token items in one big item piles
     * @param {boolean} options.deleteTokens only if singlePile is true it will delete all tokens
     * @param {object} tokenSettings Overriding settings that will update the tokens settings
     * @param {object} pileSettings Overriding settings to be put on the item piles’ settings - see pile flag defaults
     * @returns {Promise<Array>} The uuids of the targets after they were turned into item piles
     */
    async convertTokensToItemPiles(
        tokens,
        options = {
            applyDefaultLight: true,
            untouchedImage: "",
            isSinglePile: false,
            deleteTokens: false,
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
        let tokensTmp = tokens || [];
        if (tokensTmp?.length <= 0) {
            tokensTmp = canvas.tokens.controlled;
        }
        if (tokensTmp?.length > 0) {
            return await ItemPilesHelpers.convertTokensToItemPiles(tokensTmp, options, tokenSettings, pileSettings);
        } else {
            Logger.warn(`No tokens are selected`, true);
        }
    },

    /**
     * Converts the provided token to a item piles lootable sheet check out the documentation from the itempiles page
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/api?id=turntokensintoitempiles
     * @see https://github.com/trioderegion/fvtt-macros/blob/master/honeybadger-macros/tokens/single-loot-pile.js#L77
     * @param {Array<Token|TokenDocument>} tokens
     * @param {boolean} deleteTokens only if singlePile is true it will delete all tokens
     * @returns {Promise<Array>} The uuids of the targets after they were turned into item piles
     */
    async convertTokensToSingleItemPile(tokens, deleteTokens = false) {
        let tokensTmp = tokens || [];
        if (tokensTmp?.length <= 0) {
            tokensTmp = canvas.tokens.controlled;
        }
        if (tokensTmp?.length > 0) {
            const options = {
                applyDefaultLight: true,
                untouchedImage: "",
                isSinglePile: true,
                deleteTokens: deleteTokens,
                addCurrency: false,
            };
            return await ItemPilesHelpers.convertTokensToItemPiles(tokensTmp, options);
        } else {
            Logger.warn(`No tokens are selected`, true);
        }
    },

    /**
     * Rolls on a table of items and collates them to be able to be added to actors and such
     * @see https://fantasycomputer.works/FoundryVTT-ItemPiles/#/sample-macros?id=populate-loot-via-table
     * @param {string|Actor|Token} targetActor The name, ID, UUID, or the actor itself, or an array of such
     * @param {string|RollTable} tableReference                     The name, ID, UUID, or the table itself, or an array of such
     * @param {object} options                                      Options to pass to the function
     * @param {string|number} [options.timesToRoll="1"]             The number of times to roll on the tables, which can be a roll formula
     * @param {boolean} [options.resetTable=true]                   Whether to reset the table before rolling it
     * @param {boolean} [options.normalizeTable=false]               Whether to normalize the table before rolling it
     * @param {boolean} [options.displayChat=false]                 Whether to display the rolls to the chat
     * @param {object} [options.rollData={}]                        Data to inject into the roll formula
     * @param {Actor|string|boolean} [options.targetActor=false]    The target actor to add the items to, or the UUID of an actor
     * @param {boolean} [options.removeExistingActorItems=false]    Whether to clear the target actor's items before adding the ones rolled
     * @param {boolean|string} [options.customCategory=false]       Whether to apply a custom category to the items rolled
     *
     * @returns {Promise<Array<Item>>}                              An array of object containing the item data and their quantity
     */
    async rollItemTable(targetActor, tableReference, options = {}) {
        return await ItemPilesHelpers.rollItemTable(targetActor, tableReference, options);
    },

    /**
     * Covert a Table Result Data to Item Data
     * NOTE: text,actor and scene are treated in different ways...)
     * @param {TableResult} tableResult Table result data to convert
     * @return {Promise<{ItemData}>} item data retrieve fro the current Table result Data
     */
    async resultToItemData(tableResult) {
        return await RollTableToActorHelpers.resultToItemData(tableResult);
    },

    // ===============================
    // SOCKET UTILITY
    // ================================

    /**
     * Invoke Roll+ with positional socket arguments.
     * @param {[tableUuid: UUID, options?: RollOptions]} inAttributes Table reference and draw options.
     * @returns {Promise<TableResult[] | undefined>}
     */
    async invokeBetterTableRollArr(...inAttributes) {
        if (!Array.isArray(inAttributes)) {
            throw Logger.error("invokeBetterTableRollArr | inAttributes must be of type array");
        }
        const [tableReferenceUuid, options] = inAttributes;
        const tableEntity = await fromUuid(tableReferenceUuid);
        return await this.betterTables.betterTableRoll(tableEntity, options);
    },

    /** Create a Roll+ chat card from the positional compatibility arguments. */
    async invokeGenericChatCardCreateArr(...inAttributes) {
        if (!Array.isArray(inAttributes)) {
            throw Logger.error("invokeGenericTableRollArr | inAttributes must be of type array");
        }

        const [tableReferenceUuid, results, rollMode, roll, stackResultsWithBRTLogic, rollAsTableType, additionalRolls = [], currencyTotals = null] = inAttributes;
        const tableEntity = await fromUuid(tableReferenceUuid);

        const br = new BetterResults(tableEntity, results, stackResultsWithBRTLogic, rollAsTableType); // NOTE: Stack is always false here
        const betterResults = currencyTotals === null ? await br.buildResults() : await br.buildRows();
        const currencyData = currencyTotals ?? br.getCurrencyData();

        const brtTypeToCheck = BRTUtils.retrieveBRTType(tableEntity, rollAsTableType);

        if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_BETTER) {
            const betterChatCard = new BetterChatCard(betterResults, rollMode, roll);
            await betterChatCard.createChatCard(tableEntity, additionalRolls);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_LOOT) {
            const lootChatCard = new LootChatCard(betterResults, currencyData, rollMode, roll);
            await lootChatCard.createChatCard(tableEntity, additionalRolls);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_STORY) {
            const storyChatCard = new StoryChatCard(betterResults, rollMode, roll);
            await storyChatCard.createChatCard(tableEntity, { additionalRolls });
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST) {
            const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll, currencyData);
            await harvestChatCard.createChatCard(tableEntity, additionalRolls);
        } else {
            const brtTable = new BetterRollTable(tableEntity, { rollMode });
            brtTable.mainRoll = roll;
            await brtTable.createChatCard(betterResults, rollMode, { additionalRolls });
        }
    },

    // ===================================================
    // ACTOR LIST API
    // =====================================================

    /**
     * Method to add some rolltables to the actor list
     * @param {Actor|UUID|string} actor
     * @param {UUID|string} data Can be a RollTable a Folder aCompendiumCollection reference
     * @param {Object} [options={}]
     * @returns {Promise<RollTable[]>}
     */
    async addRollTablesToActorList(actor, data, options = {}) {
        const actorTmp = await RetrieveHelpers.getActorAsync(actor);
        return await BRTActorList.addRollTablesToActorList(actorTmp, data, options);
    },

    /**
     * Method to add some rolltables to the actor list
     * @param {Actor|UUID|string} actor
     * @param {Object} [options={}]
     * @param {('none'|'better'|'loot'|'harvest'|'story')[]} [options.brtTypes=null]
     * @returns {Promise<{rollTableList:{rollTable:RollTable;options:{rollsAmount:string;rollAsTableType:string;}}[];currencies:string}>}
     */
    async retrieveActorList(actor, options = {}) {
        const brtTypes = parseAsArray(options.brtTypes);
        const actorTmp = await RetrieveHelpers.getActorAsync(actor);
        return await BRTActorList.retrieveActorList(actorTmp, brtTypes);
    },

    /**
     *
     * @param {Actor|UUID|string} actor
     * @param {Object} [options={}]
     * @param {('none'|'better'|'loot'|'harvest'|'story')[]} [options.brtTypes=null]
     * @returns {Promise<ItemData[]>} Item Data Array.  An array of objects, each containing the item that was added or updated, and the quantity that was added
     */
    async retrieveItemsDataFromRollTableResultActorList(actor, options = {}) {
        const brtTypes = parseAsArray(options.brtTypes);
        const actorTmp = await RetrieveHelpers.getActorAsync(actor);
        const brtActorList = await this.retrieveActorList(actorTmp, {
            brtTypes: brtTypes,
        });
        const rolltableList = brtActorList.rollTableList;

        const itemsDataToReturnTotal = [];

        for (const rollTableElement of rolltableList) {
            const table = rollTableElement.rollTable;
            const options = rollTableElement.options;
            const itemsDataToReturn = await this.retrieveItemsDataFromRollTableResult({
                table: table,
                options: options,
            });
            itemsDataToReturnTotal.push(...(itemsDataToReturn ?? []));
        }
        return itemsDataToReturnTotal;
    },
};

export default API;
