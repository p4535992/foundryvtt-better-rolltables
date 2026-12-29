import { CONSTANTS } from "../constants/constants.js";
import { BRTUtils } from "../core/utils.js";
import { requestChatCardAsGM } from "../socket.js";

/** Preserve the public and GM views of a card when a player draws with or without a connected GM. */
export async function publishRollCard(card, table, type, additionalRolls = []) {
    const missed = !card.betterResults?.length && card.roll?.options?.[CONSTANTS.MODULE_ID]?.percentageMiss;
    const hasCurrency = Object.values(card.currencyData ?? {}).some(amount => amount > 0);
    const hasCurrencyRow = card.betterResults?.some(result => result.currencyRowLabel !== undefined);
    const hiddenOutcome = (missed || (hasCurrency && !card.betterResults?.length)) && String(table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HIDDEN_TABLE)) === "true";
    const rollMode = hiddenOutcome ? (game.user.isGM ? "gmroll" : "blindroll") : card.rollMode;
    const privateCard = card.atLeastOneRollIsHidden || rollMode === "gmroll";
    if (!game.user.isGM && privateCard && game.users.activeGM) {
        return requestChatCardAsGM(table, card.betterResults, rollMode, card.roll, type, additionalRolls, card.currencyData ?? {});
    }
    await card.findOrCreateItems();
    if (missed || ((hasCurrency || hasCurrencyRow) && !card.atLeastOneRollIsHidden) || card.itemsData?.length || (card.speaker && !card.atLeastOneRollIsHidden) || (!game.user.isGM && !privateCard)) {
        const message = await card.prepareCharCart(table, additionalRolls);
        if (card.speaker) message.speaker = card.speaker;
        if (missed) {
            message.flavor = game.i18n.format(`${CONSTANTS.MODULE_ID}.DrawNoMatch`, { name: foundry.utils.escapeHTML(table.name) });
        }
        if (card.restockSummary && rollMode === "gmroll") message.content += `<p>${foundry.utils.escapeHTML(card.restockSummary)}</p>`;
        BRTUtils.addRollModeToChatData(message, rollMode);
        await ChatMessage.create(message);
    }
    if (card.atLeastOneRollIsHidden) {
        const message = await card.prepareCharCartGM(table, additionalRolls);
        if (card.restockSummary) message.content += `<p>${foundry.utils.escapeHTML(card.restockSummary)}</p>`;
        if (card.speaker) message.speaker = card.speaker;
        // Foundry hides blind content from its player author as well as from other players.
        BRTUtils.addRollModeToChatData(message, game.user.isGM ? "gmroll" : "blindroll");
        await ChatMessage.create(message);
    }
}
