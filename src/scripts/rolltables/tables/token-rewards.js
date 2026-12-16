import { CONSTANTS } from "../constants/constants.js";
import { prepareRollPlus } from "../core/brt-table.js";
import ItemPilesHelpers from "../lib/item-piles-helpers.js";
import { HarvestChatCard } from "./harvest/harvest-chat-card.js";
import { BRTHarvestHelpers } from "./harvest/harvest-helpers.js";
import { LootChatCard } from "./loot/loot-chat-card.js";
import { planTokenStock } from "./token-stock.js";

const busy = new Set();
const key = name => `${CONSTANTS.MODULE_ID}.TokenRewards.${name}`;
const keepLocalTables = "preserveLocalPopulationTables";

function sceneToken(reference) {
    const token = canvas.scene?.tokens.get(reference.id);
    if (!token?.actor || token.uuid !== reference.uuid || token.actorId !== reference.actorId) {
        throw new Error("The selected scene token or its actor has changed.");
    }
    return token;
}

function selectedToken(reference) {
    const token = sceneToken(reference);
    if (token.actorLink !== reference.actorLink) throw new Error("Token link changed after selection.");
    return token;
}

function inventoryActor(reference, worldActorUuid) {
    const token = sceneToken(reference);
    if (worldActorUuid) {
        if (token.actorLink !== true || token.actor.uuid !== worldActorUuid || game.actors.get(token.actorId) !== token.actor) {
            throw new Error("The token is no longer linked to the selected world actor.");
        }
        return token.actor;
    }
    if (token.actorLink !== false || !token.actor.isToken || token.actor.token !== token) {
        throw new Error("Could not verify the selected token's synthetic actor.");
    }
    return token.actor;
}

async function unlinkInventoryToken(token) {
    const current = ItemPilesHelpers.getPopulationTables(token.actor);
    const local = ItemPilesHelpers.getPopulationTables(token);
    const changes = { actorLink: false };
    if (ItemPilesHelpers.populationTableUuids(current).length && !ItemPilesHelpers.populationTableUuids(local).length) {
        changes[`${ItemPilesHelpers.FLAGS.PILE}.tablesForPopulate`] = foundry.utils.deepClone(current);
    }
    return token.update(changes);
}

/** Keep a linked token's own table settings in a BRT conversion performed by the Item Piles GM. */
export function preserveLocalPopulationTables(token, changes) {
    const request = changes.flags?.[CONSTANTS.MODULE_ID];
    if (!request?.[keepLocalTables]) return;
    delete request[keepLocalTables];
    if (!Object.keys(request).length) delete changes.flags[CONSTANTS.MODULE_ID];
    const pile = changes.flags["item-piles"]?.data;
    const local = ItemPilesHelpers.getPopulationTables(token);
    if (pile && token.actorLink && ItemPilesHelpers.populationTableUuids(local).length) {
        pile.tablesForPopulate = foundry.utils.deepClone(local);
    }
}

async function convertRestockedTokens(references, type) {
    const api = game.itempiles.API;
    const targets = [];
    const pileSettings = { type };
    for (const reference of references) {
        inventoryActor(reference, reference.worldActorUuid);
        const token = sceneToken(reference);
        const flags = api.getActorFlagData(token);
        if (flags?.enabled && flags.type === type) continue;
        // Each delivery has one inventory owner, even when several linked tokens represent it.
        // Item Piles applies the default pile actor's settings before these overrides.
        if (!targets.length && ItemPilesHelpers.populationTableUuids(flags?.tablesForPopulate).length) {
            pileSettings.tablesForPopulate = flags.tablesForPopulate;
        }
        targets.push(token);
    }
    if (!targets.length) return;
    const conversion = { pileSettings };
    if (targets.some(token => token.actorLink && ItemPilesHelpers.populationTableUuids(
        ItemPilesHelpers.getPopulationTables(token),
    ).length)) {
        // The native API uses one pileSettings object for the linked actor and each TokenDocument.
        // Consume this request in preUpdateToken so each token keeps its own settings if unlinked later.
        conversion.tokenSettings = { flags: { [CONSTANTS.MODULE_ID]: { [keepLocalTables]: true } } };
    }
    const converted = await api.turnTokensIntoItemPiles(targets, conversion);
    if (!Array.isArray(converted) || !targets.every(token => converted.includes(token.uuid))) {
        throw new Error("Item Piles did not confirm the requested conversion.");
    }
}

/** Draw for each requested inventory. Shared-actor recipients are explicitly chosen in the GM dialog. */
export async function populateSceneTokens(table, targets = null, options = {}, promptHarvest = false, restock = null) {
    if (!game.user.isGM || !table?.testUserPermission(game.user, "OBSERVER")) return;
    const selected = targets ?? canvas.tokens?.controlled ?? [];
    const documents = (Array.isArray(selected) ? selected : [selected]).map(token => token.document ?? token);
    if (!documents.length) {
        ui.notifications.warn(game.i18n.localize(key("Select")));
        return;
    }
    const pending = new Map();
    const locks = new Set();
    for (const { id, uuid, name, actorId, actorLink } of documents) {
        if (locks.has(uuid)) continue;
        const worldActorUuid = restock?.worldActors?.get(uuid);
        const destination = worldActorUuid ?? uuid;
        if (!pending.has(destination)) pending.set(destination, []);
        pending.get(destination).push({ id, uuid, name, actorId, actorLink, worldActorUuid });
        locks.add(uuid);
        locks.add(destination);
    }
    if ([...locks].some(id => busy.has(id))) return ui.notifications.warn(game.i18n.localize(key("Busy")));
    const drawForSelection = async ({ source, type, recipients, check }) => {
        for (const references of recipients) {
            const reference = references[0];
            const { worldActorUuid } = reference;
            let stage = "TargetChanged";
            try {
                const token = selectedToken(reference);
                const actor = worldActorUuid ? inventoryActor(reference, worldActorUuid) : token.actor;
                stage = "Draw";
                const path = source.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_TOKEN_ROLL_PATH);
                const rollOptions = { ...options };
                if (path && rollOptions.roll == null) {
                    const value = foundry.utils.getProperty(actor, path);
                    if (value == null || value === "" || !Number.isFinite(Number(value)) || Number(value) < 0) {
                        stage = "MissingValue";
                        throw new Error(`Missing numeric actor value at ${path}`);
                    }
                    rollOptions.roll = String(Math.floor(Number(value)));
                }
                const { draw, brtTable, additionalRolls, resolvedItems } = await prepareRollPlus(source, {
                    rollMode: "gmroll", ...rollOptions, ...check, rollAsTableType: type, stackResultsWithBRTLogic: false,
                }, null, !!restock);
                const rolledItems = await ItemPilesHelpers._convertResultsToStackedItems(draw.results, { preserveSources: !!restock }, resolvedItems);
                const currency = !restock || restock.includeCurrency ? draw.currenciesData : {};
                const money = Object.entries(currency).filter(([, amount]) => amount > 0)
                    .map(([unit, amount]) => `${amount}${unit}`).join(" ");
                stage = "TargetChanged";
                const current = selectedToken(reference);
                const unlink = current.actorLink && !worldActorUuid;
                const targetActor = restock && !unlink ? inventoryActor(reference, worldActorUuid) : current.actor;
                stage = "Stock";
                let items = restock ? planTokenStock(targetActor, rolledItems, restock.topUp) : rolledItems;
                const pileType = restock?.conversions?.get(reference.uuid);
                if (unlink && (items.length || money || pileType)) {
                    stage = "Unlink";
                    await unlinkInventoryToken(current);
                    const localActor = inventoryActor(reference);
                    // A token's existing delta can change its stock or stack IDs after detachment.
                    stage = "Stock";
                    if (restock && rolledItems.length) items = planTokenStock(localActor, rolledItems, restock.topUp);
                }
                let delivered = [];
                if (items.length) {
                    stage = "Items";
                    const result = await ItemPilesHelpers.addItems(inventoryActor(reference, worldActorUuid), items);
                    if (result === false) throw new Error("Item Piles cancelled delivery.");
                    delivered = result ?? items;
                }
                if (money) {
                    stage = items.length ? "MoneyAfterItems" : "Money";
                    if (await ItemPilesHelpers.addCurrencies(inventoryActor(reference, worldActorUuid), money) === false) throw new Error("Item Piles cancelled delivery.");
                }
                if (pileType) {
                    try {
                        await convertRestockedTokens(references, pileType);
                    } catch (error) {
                        console.error(`${CONSTANTS.MODULE_ID} | ${reference.uuid} | Conversion`, error);
                        ui.notifications.warn(game.i18n.format(key("ConversionFailed"), { name: reference.name }));
                    }
                }
                restock?.onRestocked?.(sceneToken(reference), source);
                if (options.displayChat === false) continue;
                stage = "Chat";
                const card = type === CONSTANTS.TABLE_TYPE_HARVEST
                    ? new HarvestChatCard(draw.results, brtTable.rollMode, draw.roll, currency)
                    : new LootChatCard(draw.results, currency, brtTable.rollMode, draw.roll);
                card.speaker = ChatMessage.getSpeaker({ token: sceneToken(reference) });
                if (restock) card.restockSummary = delivered.length
                    ? game.i18n.format(key("Added"), { items: delivered.map(({ item, quantity }) => `${quantity} × ${item.name}`).join(", ") })
                    : game.i18n.localize(key("NoItems"));
                await card.createChatCard(source, additionalRolls);
            } catch (error) {
                console.error(`${CONSTANTS.MODULE_ID} | ${reference.uuid} | ${stage}`, error);
                ui.notifications.error(game.i18n.format(key("Failed"), { name: reference.name, stage: stage === "Stock" ? error.message : game.i18n.localize(key(stage)) }));
            }
        }
    };
    for (const id of locks) busy.add(id);
    try {
        const batches = new Map();
        for (const references of pending.values()) {
            const source = restock?.tablesByToken?.get(references[0].uuid) ?? table;
            if (!batches.has(source)) {
                if (!source.testUserPermission(game.user, "OBSERVER")) return ui.notifications.warn(game.i18n.localize(key("DropFailed")));
                const type = (source === table ? options.rollAsTableType : undefined)
                    ?? source.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY) ?? source.sheet?.constructor.brtTableType;
                batches.set(source, { source, type, recipients: [], check: {} });
            }
            batches.get(source).recipients.push(references);
        }
        // Collect every harvest check before unlinking the first token or delivering inventory.
        for (const batch of batches.values()) {
            if (batch.type !== CONSTANTS.TABLE_TYPE_HARVEST || !promptHarvest) continue;
            batch.check = await BRTHarvestHelpers.rollFromSheet(batch.source, (_source, check = {}) => check);
            if (!batch.check) return;
        }
        for (const batch of batches.values()) await drawForSelection(batch);
    } finally {
        for (const id of locks) busy.delete(id);
    }
}
