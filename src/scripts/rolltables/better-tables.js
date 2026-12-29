/** @import { ChatMessage, DocumentReference, RollTable, TableResult, TokenDocument, UUID } from "./types.js" */

import { LootChatCard } from "./tables/loot/loot-chat-card.js";
import { BetterResults } from "./core/brt-table-results.js";
import { BRTUtils } from "./core/utils.js";
import API from "./api.js";
import { CONSTANTS } from "./constants/constants.js";
import { isRealBoolean } from "./lib/lib.js";
import { HarvestChatCard } from "./tables/harvest/harvest-chat-card.js";
import { StoryChatCard } from "./tables/story/story-chat-card.js";
import { BetterChatCard } from "./tables/better/brt-chat-card.js";
import { BetterRollTable, prepareRollPlus } from "./core/brt-table.js";
import Logger from "./lib/logger.js";
import { RetrieveHelpers } from "./lib/retrieve-helpers.js";
import { StoryBuilder } from "./tables/story/story-builder.js";
import { setTableTypeIcon } from "./tables/subtypes.js";
import { tableRelinkOption } from "./tables/result-link-controls.js";
import { promptTokenRestock } from "./tables/token-restock-dialog.js";

const pendingRerolls = new WeakSet();

/** Provide the legacy macro facade and coordinate Roll+ draws. */
export class BetterTables {
    constructor() {
        // this._spellCache = undefined;
    }

    // /**
    //  * Get spells in cache for
    //  * @returns {*}
    //  */
    // getSpellCache() {
    //   return this._spellCache;
    // }

    /**
     * Resolve the loot table and prepare its item and currency rewards.
     *
     * @param {*} tableEntity
     */
    async generateLoot(tableEntity, options = {}) {
        return await API.generateLoot(tableEntity, options);
    }

    /**
     * Roll a table an add the resulting loot to a given token.
     *
     * @param {RollTable} tableEntity
     * @param {TokenDocument} token
     * @param {object} [options]
     * @returns
     */
    async addLootToSelectedToken(tableEntity, token = null, options = {}) {
        return await API.addLootToSelectedToken(tableEntity, token, options);
    }

    /** Draw the loot table and display its rewards in chat. */
    async generateChatLoot(tableEntity, options = {}) {
        return await API.generateChatLoot(tableEntity, options);
    }

    /** Generate both the player-visible and GM-only story text. */
    async getStoryResults(tableEntity) {
        return await API.getStoryResults(tableEntity);
    }

    /** Publish the player and GM versions of a generated story. */
    async generateChatStory(tableEntity) {
        return await API.generateChatStory(tableEntity);
    }

    /**
     * @param {*} tableEntity
     * @param {*} options
     * @returns {Promise<TableResult[]>}
     */
    async getBetterTableResults(tableEntity, options = {}) {
        const brtTable = new BetterRollTable(tableEntity, options);
        await brtTable.initialize();
        const resultBrt = await brtTable.betterRoll();

        const results = resultBrt?.results;

        const br = new BetterResults(tableEntity, results, options?.stackResultsWithBRTLogic, options?.rollAsTableType);
        const betterResults = await br.buildResults(resultBrt?.rowCurrencies, resultBrt?.nestedCurrencies, resultBrt?.awardTableCurrency);

        return betterResults;
    }

    /**
     * @param {*} tableEntity
     * @param {*} options
     * @returns {Promise<TableResult[]>}
     */
    async betterTableRoll(tableEntity, options = {}) {
        const draw = await this.executeRollPlus(tableEntity, options);
        return draw.results;
    }

    /**
     * @param {RollTable|string|UUID} tableEntity
     * @param {object} options
     * @returns {Promise<{results:TableResult[], currenciesData:Record<string,number}>}
     */
    async betterTableRollV2(tableEntity, options = {}) {
        const { results, currenciesData } = await this.executeRollPlus(tableEntity, options);
        return { results, currenciesData };
    }

    /** Draw once and use the same processed results for the caller and the Roll+ chat card. */
    async executeRollPlus(tableEntity, options, { number = null, skipEmptyChat = false, packDraws = new Set() } = {}) {
        const { brtTable, draw, additionalRolls } = await prepareRollPlus(tableEntity, options, { number, packDraws });
        const { roll, results: betterResults, currenciesData } = draw;
        const rollMode = brtTable.rollMode;
        if (isRealBoolean(options.displayChat) && !options.displayChat) return draw;
        const brtTypeToCheck = BRTUtils.retrieveBRTType(tableEntity, options?.rollAsTableType);
        if (skipEmptyChat && !betterResults.length) {
            const currencyCard = brtTypeToCheck === CONSTANTS.TABLE_TYPE_LOOT || brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST;
            if (!currencyCard || !Object.values(currenciesData ?? {}).some(amount => amount > 0)) return draw;
        }

        if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_BETTER) {
            const betterChatCard = new BetterChatCard(betterResults, rollMode, roll);
            await betterChatCard.createChatCard(tableEntity, additionalRolls);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_LOOT) {
            const lootChatCard = new LootChatCard(betterResults, currenciesData, rollMode, roll);
            await lootChatCard.createChatCard(tableEntity, additionalRolls);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_STORY) {
            const storyChatCard = new StoryChatCard(betterResults, rollMode, roll);
            await storyChatCard.createChatCard(tableEntity, { additionalRolls });
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST) {
            const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll, currenciesData);
            await harvestChatCard.createChatCard(tableEntity, additionalRolls);
        } else {
            await brtTable.createChatCard(betterResults, rollMode, { additionalRolls });
        }
        return draw;
    }

    /**
     * @deprecated TO REMOVE
     * @param {RollTable} tableEntity rolltable to generate content from
     * @returns {Promise<{flavor: *, sound: string, user: *, content: *}>}
     */
    async rollOld(tableEntity, options = {}) {
        // const data = await BetterTables.prepareCardData(tableEntity, options);
        const brtTable = new BetterRollTable(tableEntity, options);
        await brtTable.initialize();
        const resultBrt = await brtTable.betterRoll();

        const results = resultBrt?.results;

        let rollMode = options?.rollMode || brtTable.rollMode || null;
        let roll = options?.roll || brtTable.mainRoll || null;

        const br = new BetterResults(tableEntity, results, options?.stackResultsWithBRTLogic, options?.rollAsTableType);
        const betterResults = await br.buildResults(resultBrt?.rowCurrencies, resultBrt?.nestedCurrencies, resultBrt?.awardTableCurrency);

        if (isRealBoolean(options.displayChat)) {
            if (!options.displayChat) {
                return betterResults;
            }
        }

        const brtTypeToCheck = BRTUtils.retrieveBRTType(tableEntity, options?.rollAsTableType);

        if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_BETTER) {
            const betterChatCard = new BetterChatCard(betterResults, rollMode, roll);
            await betterChatCard.findOrCreateItems();
            await betterChatCard.prepareCharCart(tableEntity);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_LOOT) {
            const currencyData = br.getCurrencyData();
            const lootChatCard = new LootChatCard(betterResults, currencyData, rollMode, roll);
            await lootChatCard.findOrCreateItems();
            await lootChatCard.prepareCharCart(tableEntity);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_STORY) {
            const storyChatCard = new StoryChatCard(betterResults, rollMode, roll);
            await storyChatCard.prepareCharCart(tableEntity);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST) {
            const harvestChatCard = new HarvestChatCard(betterResults, rollMode, roll, br.getCurrencyData());
            await harvestChatCard.findOrCreateItems();
            await harvestChatCard.prepareCharCart(tableEntity);
        }
        return betterResults;
    }

    /**
     * @param {RollTable} tableEntity rolltable to generate content from
     * @returns {Promise<TableResult[]>}
     */
    async roll(tableEntity, options = {}) {
        return await API.roll(tableEntity, options);
    }

    /**
     * Create a new RollTable by extracting entries from a compendium.
     *
     * @param {string} tableName the name of the table entity that will be created
     * @param {string} compendiumName the name of the compendium to use for the table generation
     * @param {object} [options] Table creation options.
     * @param {(entry: DocumentReference) => number} [options.weightPredicate] A function that returns a weight (number) that will be used
     * for the tableResult weight for that given entity. returning 0 will exclude the entity from appearing in the table
     *
     * @deprecated use api.createRolltableFromCompendium instead
     */

    async createTableFromCompendium(tableName, compendiumName, { weightPredicate = null } = {}) {
        return await API.createTableFromCompendium(tableName, compendiumName, { weightPredicate });
    }

    // /**
    //  * Update spell cache used for random spell scroll generation
    //  *
    //  * @returns {Promise<void>}
    //  */
    // async updateSpellCache(pack) {
    //   if (game.user.isGM) {
    //     const defaultPack = game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.SPELL_COMPENDIUM_KEY),
    //       spellCompendium = await RetrieveHelpers.getCompendiumCollectionAsync(defaultPack);

    //     if ((!pack && spellCompendium) || pack === defaultPack) {
    //       const spellCompendiumIndex = await spellCompendium.getIndex({
    //         fields: [SETTINGS.SPELL_LEVEL_PATH, "img"],
    //       });
    //       this._spellCache = spellCompendiumIndex
    //         .filter((entry) => entry.type === "spell")
    //         .map((i) => foundry.utils.mergeObject(i, { collection: spellCompendium.collection }));
    //     } else {
    //       Logger.error(`Spell cache could not be initialized/updated.`);
    //     }
    //   }
    // }

    /** Build the document link used by the legacy macro interface. */
    createLink(item) {
        if (!item) {
            return undefined;
        }
        if (!item.type || item.type > 0) {
            const id = item.id;
            const uuid = item.uuid;
            const text = item.name || item.text;
            const entity = item.documentName;
            const pack = item.pack || game.collections.get(item.collectionName)?.documentName || "";
            const packPart = pack !== "" ? `data-pack="${pack}"` : "";
            const icon = BRTUtils.getIconByEntityType(entity);
            return `<a class="content-link" 
                draggable="true" 
                ${packPart} 
                data-entity="${entity}" 
                data-link=""
                data-type="${entity}"
                data-id="${id}" 
                data-uuid="${uuid}">
                <i class="fas ${icon}"></i>${text}</a>`;
        }

        return item.text;
    }

    /* =================================== */
    /* STATIC METHODS */
    /* =================================== */

    /**
     * Add BRT conversion and draw actions to the compendium menu.
     *
     * @param {HTMLElement} html
     * @param {Array} options
     */
    static async enhanceCompendiumContextMenu(html, options) {
        if (game.user.isGM) {
            options.push({
                name: Logger.i18n(`${CONSTANTS.MODULE_ID}.api.msg.generateRolltableFromCompendium`),
                icon: '<i class="fas fa-th-list"></i>',
                callback: (li) => {
                    API.createRolltableFromCompendium(li.data("pack"));
                },
            });

            options.push({
                name: Logger.i18n(`${CONSTANTS.MODULE_ID}.api.msg.generateRolltableFromCompendiumWithFilters`),
                icon: '<i class="fa-solid fa-arrows-split-up-and-left"></i>',
                callback: (li) => {
                    API.compendiumToRollTableWithDialog(li.data("pack"));
                },
            });

            if (game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.ADD_ROLL_IN_COMPENDIUM_CONTEXTMENU)) {
                options.push({
                    name: Logger.i18n(`${CONSTANTS.MODULE_ID}.api.msg.rollCompendiumAsRolltable`),
                    icon: '<i class="fa-solid fa-dice"></i>',
                    callback: (li) => {
                        API.rollCompendiumAsRolltable(li.data("pack"));
                    },
                });
            }
        }
    }

    /** Add Roll+ to the Foundry 14 world table directory. Settings and permissions can change while it is open. */
    static enhanceRolltableContextMenu(directory, options) {
        if (directory.collection !== game.tables) return;
        options.push(tableRelinkOption());
        options.push({
            label: `${CONSTANTS.MODULE_ID}.TokenRewards.Action`,
            icon: "fa-solid fa-box-open",
            visible: entry => game.user.isGM && !!game.tables.get(entry.dataset.entryId)?.testUserPermission(game.user, "OBSERVER"),
            onClick: (_event, entry) => {
                const table = game.tables.get(entry.dataset.entryId);
                if (table) return promptTokenRestock(table);
            },
        });
        const isEnabled = () => game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.ADD_ROLL_IN_ROLLTABLE_CONTEXTMENU);
        options.unshift({
            label: `${CONSTANTS.MODULE_ID}.label.betterRolltableRollPlus`,
            icon: "fa-solid fa-dice",
            visible: (entry) => isEnabled() && !!game.tables.get(entry.dataset.entryId)?.testUserPermission(game.user, "OBSERVER"),
            onClick: (_event, entry) => {
                if (isEnabled()) return BetterTables.menuCallBackRollTable(entry.dataset.entryId);
            },
        });
    }

    /** Run the draw action for a roll table directory entry. */
    static async menuCallBackRollTable(rolltableId) {
        const table = game.tables.get(rolltableId);
        if (!table?.testUserPermission(game.user, "OBSERVER")) return;
        const type = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY) ?? table.sheet?.constructor.brtTableType;
        return API.betterTableRoll(table, { rollAsTableType: type });
    }

    /**
     * Create card content from compendium content
     *
     * @param {String} compendium compendium name
     *
     * @returns {Promise<{flavor: string, sound: string, user: *, content: *}>}
     *
     * @deprecated use api.rollCompendiumAsRolltable instead
     */
    static async rollCompendiumAsRolltable(compendium) {
        API.rollCompendiumAsRolltable(compendium);
    }

    /** Set up BRT controls when a chat message is rendered. */
    static async _renderMessage(message) {
        const dataMessageLoot =
            foundry.utils.getProperty(message, `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.LOOT}`) || {};
        if (!dataMessageLoot.compendium) {
            dataMessageLoot.compendium = "";
        }
        if (!dataMessageLoot.id) {
            dataMessageLoot.id = "";
        }
        const cardHtml = await renderTemplate(
            `modules/${CONSTANTS.MODULE_ID}/templates/card/loot-chat-card.hbs`,
            dataMessageLoot, //message.flags.betterTables.loot
        );
        message.content = cardHtml;
        return message;
        /*
    return {
      flavor: message.data.flavor,
      sound: message.data.sound,
      user: message.data.user,
      content: cardHtml,
      flags: {
        better-rolltables: {
          loot: data
        }
      }
    }
    */
    }

    /**
     * Run the draw action for a compendium directory entry.
     *
     * @param {String} compendium ID of the compendium to roll
     */
    static async menuCallBackRollCompendium(compendium) {
        const chatData = await API.rollCompendiumAsRolltable(compendium);
        ChatMessage.create(chatData);
    }

    /**
     * Create card content from rolltable
     * @param {RollTable} tableEntity rolltable to generate content from
     * @returns {TableResult[]}
     */
    static async prepareCardData(tableEntity, options = {}) {
        const { brtTable, draw, additionalRolls } = await prepareRollPlus(tableEntity, options);
        const { results, currenciesData, roll } = draw;
        if (options.displayChat === false) return results;
        const type = BRTUtils.retrieveBRTType(tableEntity, options.rollAsTableType);
        const mode = brtTable.rollMode;
        if (type === CONSTANTS.TABLE_TYPE_STORY) {
            const builder = new StoryBuilder(tableEntity);
            await builder.drawStory(results);
            const text = options.gmDetails ? builder.getGeneratedStoryGM() : builder.getGeneratedStory();
            const passage = text || game.i18n.format(`${CONSTANTS.MODULE_ID}.DrawNoMatch`, { name: foundry.utils.escapeHTML(tableEntity.name) });
            return new StoryChatCard(results, mode, roll).prepareText(tableEntity, passage, { gmOnly: options.gmDetails, additionalRolls });
        }
        let card;
        if (type === CONSTANTS.TABLE_TYPE_LOOT) card = new LootChatCard(results, currenciesData, mode, roll);
        else if (type === CONSTANTS.TABLE_TYPE_HARVEST) card = new HarvestChatCard(results, mode, roll, currenciesData);
        else card = new BetterChatCard(results, mode, roll);
        await card.findOrCreateItems();
        const privateOnly = card.atLeastOneRollIsHidden && !card.itemsData.length;
        const gmDetails = options.gmDetails || privateOnly;
        const data = gmDetails ? await card.prepareCharCartGM(tableEntity, additionalRolls) : await card.prepareCharCart(tableEntity, additionalRolls);
        const miss = !results.length && roll?.options?.[CONSTANTS.MODULE_ID]?.percentageMiss;
        if (miss) data.flavor = game.i18n.format(`${CONSTANTS.MODULE_ID}.DrawNoMatch`, { name: foundry.utils.escapeHTML(tableEntity.name) });
        const hiddenOutcome = !results.length && String(tableEntity.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HIDDEN_TABLE)) === "true";
        BRTUtils.addRollModeToChatData(data, gmDetails || hiddenOutcome ? "gmroll" : mode);
        return data;
    }

    /** Toggle the currency distribution controls on the chat card. */
    static async _toggleCurrenciesShareSection(message, html) {
        const section = html[0].querySelector(`section.${CONSTANTS.MODULE_ID}-share-currencies`);
        section.classList.toggle(`${CONSTANTS.MODULE_ID}-hidden`);
        // await BetterTables.updateChatMessage(message, html, {"force":true});
    }

    /** Decorate an actual BRT message, including cards saved before the V14 action bar. */
    static _addButtonsToMessage(message, html) {
        const flags = message.flags?.[CONSTANTS.MODULE_ID];
        const type = ["better", "loot", "harvest", "story"].find(key => flags?.[key]?.id);
        if (!type || message.isContentVisible === false) return;
        const data = flags[type];
        const content = html.querySelector(".message-content");
        if (!content) return;
        const heading = html.querySelector(".flavor-text") ?? content;
        if (!heading.querySelector(".brt-table-type")) {
            const icon = html.ownerDocument.createElement("i");
            setTableTypeIcon(icon, data.tableData, type);
            heading.prepend(icon);
        }
        if (!game.user.isGM || content.querySelector(".brt-card-actions")) return;
        const reroll = game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.SHOW_REROLL_BUTTONS);
        const open = game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.SHOW_OPEN_BUTTONS);
        if (!reroll && !open) return;
        const actions = html.ownerDocument.createElement("div");
        actions.className = "brt-card-actions";
        const uuid = data.compendium ? `Compendium.${data.compendium}.RollTable.${data.id}` : `RollTable.${data.id}`;
        function button(key, glyph, action) {
            const control = html.ownerDocument.createElement("button");
            control.type = "button";
            control.className = key === "DrawReroll" ? "better-rolltables-roll-table-reroll-button" : "better-rolltables-roll-table-open-table";
            const icon = html.ownerDocument.createElement("i");
            icon.className = "fa-solid " + glyph;
            icon.setAttribute("aria-hidden", "true");
            control.append(icon, game.i18n.localize(CONSTANTS.MODULE_ID + "." + key));
            control.addEventListener("click", async () => {
                control.disabled = true;
                try {
                    const table = await foundry.utils.fromUuid(uuid, { strict: false });
                    if (!table) return ui.notifications.warn(game.i18n.format(CONSTANTS.MODULE_ID + ".label.WarningRollTableNotFoundName", { name: uuid }));
                    await action(table);
                } catch (error) {
                    Logger.error(error, true);
                } finally {
                    control.disabled = false;
                }
            });
            actions.append(control);
        }
        if (reroll) button("DrawReroll", "fa-dice-d20", table => BetterTables.rerollMessage(message, table, type));
        if (open) button("OpenRolltable", "fa-table-list", table => table.sheet.render({ force: true }));
        content.append(actions);
    }

    /** Replace one card after confirmation using a single Roll+ draw and its evaluated dice. */
    static async rerollMessage(message, table, type) {
        if (!game.user.isGM || pendingRerolls.has(message)) return;
        pendingRerolls.add(message);
        try {
            if (game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.SHOW_WARNING_BEFORE_REROLL)) {
                const confirmed = await foundry.applications.api.DialogV2.confirm({
                    window: { title: CONSTANTS.MODULE_ID + ".Settings.RerollWarning.Title" },
                    content: game.i18n.localize(CONSTANTS.MODULE_ID + ".Settings.RerollWarning.Description"),
                    modal: true, rejectClose: false,
                });
                if (!confirmed) return;
            }
            const previous = message.flags[CONSTANTS.MODULE_ID][type];
            const data = await BetterTables.prepareCardData(table, {
                rollAsTableType: type, gmDetails: Boolean(previous.gmTitleLabel || previous.gmOnly),
                rollMode: "publicroll",
            });
            if (!data) return;
            const update = { content: data.content, flavor: data.flavor, rolls: data.rolls,
                [`flags.${CONSTANTS.MODULE_ID}.${type}`]: foundry.data.operators.ForcedReplacement.create(data.flags[CONSTANTS.MODULE_ID][type]) };
            if (data.whisper?.length) {
                const recipients = message.whisper?.length ? data.whisper.filter(id => message.whisper.includes(id)) : data.whisper;
                update.whisper = recipients.length ? recipients : [game.user.id];
            }
            if (data.blind) update.blind = true;
            await message.update(update);
        } finally {
            pendingRerolls.delete(message);
        }
    }

    /**
     *
     * @param {ChatMessage} message
     * @param {HTMLElement} html
     * @returns {Promise<undefined>}
     * @private
     */
    static async _shareCurrenciesToPlayers(message, html) {
        await BetterTables._toggleCurrenciesShareSection(message, html);
        const usersId = Array.from(
            html[0].querySelector(`section.${CONSTANTS.MODULE_ID}-share-currencies`)?.querySelectorAll("input:checked"),
        ).map((x) => x.dataset.userId);
        if (!usersId) return undefined;

        const currenciesToShare = foundry.utils.getProperty(
            message,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.LOOT_CURRENCY}`,
        ); //message.flags.betterTables.loot.currency;
        const usersCount = usersId.length;
        const share = Object.keys(currenciesToShare)
            .map((x) => ({ [x]: Math.floor(currenciesToShare[x] / usersCount) }))
            .reduce((a, b) => Object.assign(a, b), {});

        for (const userId of usersId) {
            const user = game.users.get(userId);
            const currency = user.character.system.currency;
            for (let key of Object.keys(currency)) {
                const increment = share[key] || 0;
                if (increment > 0) {
                    currency[key] += increment;
                }
            }
            await user.character.update({ currency: currency });
        }
        const newMessage = await BetterTables._renderMessage(
            foundry.utils.mergeObject(message, {
                [`flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.LOOT_SHARED}`]: true,
            }), //"flags.betterTables.loot.shared"
        );
        await BetterTables.updateChatMessage(message, newMessage);
    }

    /** Attach roll controls to supported document links. */
    static async _addRollButtonsToEntityLink(html) {
        if (game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.ROLL_TABLE_FROM_JOURNAL)) {
            // handling rolltables imported in campaign
            $(html)
                .find("a.content-link[data-entity='RollTable']")
                .each(async (index, link) => {
                    const uuid = $(link).data("uuid");
                    const rolltable = await RetrieveHelpers.getRollTableAsync(uuid);
                    if (rolltable) {
                        const rollNode = $(
                            `<a class="better-rolltables-roll-table-roll-link" title="${game.i18n.localize(
                                `${CONSTANTS.MODULE_ID}.DrawReroll`,
                            )}"><i class="fas fa-dice-d20"></i></a>`,
                        ).click(async () => {
                            await API.betterTableRoll(rolltable);
                        });
                        $(link).after(rollNode);
                    } else {
                        Logger.warn(`No rolltable found for reference '${uuid}'`);
                    }
                });

            // handling rolltables in compendiums
            $(html)
                .find("a.content-link[data-pack]")
                .each(async (index, link) => {
                    const packName = $(link).data("pack");
                    const myPack = await RetrieveHelpers.getCompendiumCollectionAsync(packName, true, false);
                    const pack = myPack;
                    if (!pack) {
                        return;
                    }
                    const id = $(link).data("id");
                    const document = await pack.getDocument(id);
                    if (!document || document.documentName !== "RollTable") return;

                    const rollNode = $(
                        `<a class="better-rolltables-roll-table-roll-link" title="${game.i18n.localize(
                            `${CONSTANTS.MODULE_ID}.DrawReroll`,
                        )}"><i class="fas fa-dice-d20"></i></a>`,
                    ).click(async () => {
                        await API.generateChatLoot(document);
                    });
                    $(link).after(rollNode);
                });
        }
    }

    /**
     * Handle Reroll buttons on cards
     * @param {ChatMessage} message newly created message
     * @param {Object} html message content
     * @returns {Promise<void>}
     */
    static async handleChatMessageButtons(message, html) {
        BetterTables._addButtonsToMessage(message, html);
        if (game.user.isGM) await BetterTables._addRollButtonsToEntityLink(html);
    }

    /**
     * Update a message with a new content
     * @param {ChatMessage} message message to update
     * @param {ChatMessage} content new HTML content of message
     * @param {Object} options
     * @returns {Promise<void>}
     */
    static async updateChatMessage(message, content, options = {}) {
        if (game.user.isGM) {
            if (!options.force && game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.SHOW_WARNING_BEFORE_REROLL)) {
                Dialog.confirm({
                    title: game.i18n.localize(`${CONSTANTS.MODULE_ID}.Settings.RerollWarning.Title`),
                    content: game.i18n.localize(`${CONSTANTS.MODULE_ID}.Settings.RerollWarning.Description`),
                    yes: () => {
                        BetterTables.updateChatMessage(message, content, { force: true, flags: options.flags });
                    },
                    defaultYes: false,
                });
            } else {
                message.update({
                    content: content,
                    flags: options.flags || {},
                    timestamp: Date.now(),
                });
            }
        }
    }

    /**
     * @deprecated TODO other modules do this ?
     */
    static handleDropRollTableSheetData(rollTable, rollTableSheet, json) {
        if (json.event === "sort") {
            return false;
        } else {
            return true;
        }
    }

    /**
     * @deprecated TODO other modules do this ?
     */
    static async handleRolltableLink(sheet, html) {
        if (game.user.isGM && game.settings.get(CONSTANTS.MODULE_ID, CONSTANTS.ROLL_TABLE_FROM_JOURNAL)) {
            // handling rolltables imported in campaign
            $(html)
                .find("a.content-link[data-uuid^='RollTable']")
                .each((index, link) => {
                    const id = $(link).data("id");
                    const rolltable = RetrieveHelpers.getRollTableSync(id);

                    const rollNode = $(
                        `<a class="better-rolltables-roll-table-roll-link" title="${game.i18n.localize(
                            `${CONSTANTS.MODULE_ID}.DrawReroll`,
                        )}"><i class="fas fa-dice-d20"></i></a>`,
                    ).click(async () => {
                        await API.generateChatLoot(rolltable);
                    });
                    $(link).after(rollNode);
                });

            // handling rolltables in compendiums
            $(html)
                .find("a.content-link[data-pack]")
                .each(async (index, link) => {
                    const packName = $(link).data("pack");
                    const myPack = await RetrieveHelpers.getCompendiumCollectionAsync(packName, true, false);
                    const pack = myPack;
                    if (!pack) {
                        return;
                    }
                    const id = $(link).data("id");
                    const document = await pack.getDocument(id);
                    if (!document || document.documentName !== "RollTable") return;

                    const rollNode = $(
                        `<a class="better-rolltables-roll-table-roll-link" title="${game.i18n.localize(
                            `${CONSTANTS.MODULE_ID}.DrawReroll`,
                        )}"><i class="fas fa-dice-d20"></i></a>`,
                    ).click(async () => {
                        await API.generateChatLoot(document);
                    });
                    $(link).after(rollNode);
                });
        }
    }

    /** Apply the configured behavior when the default roll table sheet opens. */
    static async checkRenderDefaultRollTableConfig(rollTableConfig, _html, _rollTable) {
        if (rollTableConfig.object.sheet.template !== "templates/sheets/roll-table-config.html") {
            /*
      if (rollTableConfig.isEditable) {
        let atLeastOneIsUpdated = false;
        const resultsToUpdate = await Promise.all(
          rollTableConfig.object.results.map(async (result) => {
            const obj = await BRTBetterHelpers.updateTableResult(result);
            if (
              obj?.result &&
              obj.isUpdate &&
              !isEmptyObject(foundry.utils.getProperty(obj.result, `flags.${CONSTANTS.MODULE_ID}`))
            ) {
              let resultToUpdate = result.toObject(false);
              if (!resultToUpdate.flags) {
                resultToUpdate.flags = {};
              }
              if (!resultToUpdate.flags[CONSTANTS.MODULE_ID]) {
                resultToUpdate.flags[CONSTANTS.MODULE_ID] = {};
              }
              foundry.utils.mergeObject(
                resultToUpdate.flags[CONSTANTS.MODULE_ID],
                foundry.utils.getProperty(obj.result, `flags.${CONSTANTS.MODULE_ID}`)
              );
              atLeastOneIsUpdated = true;
              return resultToUpdate;
            }
          })
        );
        if (atLeastOneIsUpdated) {
          //Logger.info(`Try to Update the rolltable`, false, rollTableConfig.object);
          // This little trick seem to refresh the config
          if(isEmptyObject(API.cacheBrtRender)){
            API.cacheBrtRender = {};
          }
          if(!API.cacheBrtRender[rollTableConfig.object.id]) {
            Logger.info(`Update the rolltable`, false, rollTableConfig.object);
            await rollTableConfig.object.updateEmbeddedDocuments("TableResult", resultsToUpdate);
            API.cacheBrtRender[rollTableConfig.object.id] = true;
          }
        }
      }
      */
            // Force a update
            // if(rollTableConfig.rendered) {
            //     Logger.log(`checkRenderDefaultRollTableConfig | ${rollTableConfig.object.name}`);
            //     await rollTableConfig.object.update(rollTableConfig.object.toObject(), {
            //         diff: false,
            //         pack: null,
            //         parent: null,
            //         recursive: false,
            //     });
            // }
        } else {
            Logger.debug(`Set table type to null for default sheet rolltable config`);
            // If the flas is not null
            if (!rollTableConfig.object.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY)) {
                await rollTableConfig.object.setFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY, null);
            }
        }
    }
}
