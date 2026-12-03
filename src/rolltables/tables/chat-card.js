import { BRTUtils } from "../core/utils.js";
import { requestChatCardAsGM } from "../socket.js";

/** Preserve the public and GM views of a card when a player draws with or without a connected GM. */
export async function publishRollCard(card, table, type) {
    const privateCard = card.atLeastOneRollIsHidden || card.rollMode === "gmroll";
    if (!game.user.isGM && privateCard && game.users.activeGM) {
        return requestChatCardAsGM(table, card.betterResults, card.rollMode, card.roll, type);
    }
    await card.findOrCreateItems();
    if (card.itemsData?.length || (!game.user.isGM && !privateCard)) {
        const message = await card.prepareCharCart(table);
        BRTUtils.addRollModeToChatData(message, card.rollMode);
        await ChatMessage.create(message);
    }
    if (card.atLeastOneRollIsHidden) {
        const message = await card.prepareCharCartGM(table);
        // Foundry hides blind content from its player author as well as from other players.
        BRTUtils.addRollModeToChatData(message, game.user.isGM ? "gmroll" : "blindroll");
        await ChatMessage.create(message);
    }
}
