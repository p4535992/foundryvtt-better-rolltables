import { CONSTANTS } from "../constants/constants.js";
import { prepareRollPlus } from "../core/brt-table.js";
import ItemPilesHelpers from "../lib/item-piles-helpers.js";
import { HarvestChatCard } from "./harvest/harvest-chat-card.js";
import { BRTHarvestHelpers } from "./harvest/harvest-helpers.js";
import { LootChatCard } from "./loot/loot-chat-card.js";

const busy = new Set();
const key = name => `${CONSTANTS.MODULE_ID}.TokenRewards.${name}`;

function sceneToken(reference) {
    const token = canvas.scene?.tokens.get(reference.id);
    if (!token?.actor || token.uuid !== reference.uuid) throw new Error("The selected scene token is unavailable.");
    return token;
}

function inventoryActor(reference) {
    const token = sceneToken(reference);
    if (token.actorLink !== false || !token.actor.isToken || token.actor.token !== token) {
        throw new Error("Could not verify the selected token's synthetic actor.");
    }
    return token.actor;
}

/** Snapshot the selection and distribute an independent Roll+ draw to each scene token. */
export async function populateSceneTokens(table, targets = null, options = {}, promptHarvest = false) {
    if (!game.user.isGM || !table?.testUserPermission(game.user, "OBSERVER")) return;
    const selected = targets ?? canvas.tokens?.controlled ?? [];
    const documents = (Array.isArray(selected) ? selected : [selected]).map(token => token.document ?? token);
    if (!documents.length) {
        ui.notifications.warn(game.i18n.localize(key("Select")));
        return;
    }
    const pending = [...new Map(documents.map(doc => [doc.uuid, doc])).values()];
    if (pending.some(doc => busy.has(doc.uuid))) return;
    const type = options.rollAsTableType ?? table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY) ?? table.sheet?.constructor.brtTableType;
    const harvest = type === CONSTANTS.TABLE_TYPE_HARVEST;
    const drawForSelection = async (_table, check) => {
        for (const reference of pending) {
            let stage = "Draw";
            try {
                const actor = sceneToken(reference).actor;
                const path = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_TOKEN_ROLL_PATH);
                const rollOptions = { ...options };
                if (path && rollOptions.roll == null) {
                    const value = foundry.utils.getProperty(actor, path);
                    if (value == null || value === "" || !Number.isFinite(Number(value)) || Number(value) < 0) {
                        stage = "MissingValue";
                        throw new Error(`Missing numeric actor value at ${path}`);
                    }
                    rollOptions.roll = String(Math.floor(Number(value)));
                }
                const { draw, brtTable, additionalRolls } = await prepareRollPlus(table, {
                    rollMode: "gmroll", ...rollOptions, ...check, rollAsTableType: type, stackResultsWithBRTLogic: false,
                });
                const items = await ItemPilesHelpers._convertResultsToStackedItems(draw.results);
                const money = Object.entries(draw.currenciesData).filter(([, amount]) => amount > 0)
                    .map(([unit, amount]) => `${amount}${unit}`).join(" ");
                if (items.length || money) {
                    stage = "Unlink";
                    const target = sceneToken(reference);
                    if (target.actorLink) await target.update({ actorLink: false });
                    const actor = inventoryActor(reference);
                    if (items.length) {
                        stage = "Items";
                        await ItemPilesHelpers.addItems(actor, items);
                    }
                    if (money) {
                        stage = items.length ? "MoneyAfterItems" : "Money";
                        await ItemPilesHelpers.addCurrencies(inventoryActor(reference), money);
                    }
                }
                if (options.displayChat === false) continue;
                stage = "Chat";
                const card = harvest
                    ? new HarvestChatCard(draw.results, brtTable.rollMode, draw.roll, draw.currenciesData)
                    : new LootChatCard(draw.results, draw.currenciesData, brtTable.rollMode, draw.roll);
                card.speaker = ChatMessage.getSpeaker({ token: sceneToken(reference) });
                await card.createChatCard(table, additionalRolls);
            } catch (error) {
                console.error(`${CONSTANTS.MODULE_ID} | ${reference.uuid} | ${stage}`, error);
                ui.notifications.error(game.i18n.format(key("Failed"), { name: reference.name, stage: game.i18n.localize(key(stage)) }));
            }
        }
    };
    for (const doc of pending) busy.add(doc.uuid);
    try {
        if (harvest && promptHarvest) await BRTHarvestHelpers.rollFromSheet(table, drawForSelection);
        else await drawForSelection(table);
    } finally {
        for (const doc of pending) busy.delete(doc.uuid);
    }
}
