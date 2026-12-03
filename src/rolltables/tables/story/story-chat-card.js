/** @import { RollTable } from "../../types.js" */
import { CONSTANTS } from "../../constants/constants.js";
import { BRTUtils } from "../../core/utils.js";
import { getRollMode } from "../../lib/lib.js";
import { StoryBuilder } from "./story-builder.js";

/** Render a generated story using the table's chat visibility. */
export class StoryChatCard {
    /**
     * @param {object} betterResults
     */
    constructor(betterResults, rollMode, roll) {
        this.betterResults = betterResults;
        this.rollMode = getRollMode(rollMode);
        this.roll = roll;
    }

    /**
     * Create a chat card to display the story string
     * @param {RollTable} table Source of the story.
     * @param {Object} options set of options, if gmOnly = true then the card will be set to shown only to GM regardless of the chat preferences
     */
    async createChatCard(table, options = {}) {
        const builder = new StoryBuilder(table);
        await builder.drawStory(this.betterResults);
        let story = options.gmOnly ? builder.getGeneratedStoryGM() : builder.getGeneratedStory();
        if (!story) return;
        // quickfix for textselection of stories
        story = '<div class="better-rolltables-story-text-selectable">' + story + "</div>";

        const hidden = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HIDDEN_TABLE)
            || this.betterResults.some(result => result.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_HIDDEN_TABLE]);

        const chatData = {
            rolls: table.displayRoll && this.roll && (options.gmOnly || !hidden) ? [this.roll, ...(options.additionalRolls ?? [])] : [],
            flags: { core: { RollTable: table.id } },
            flavor: table.name,
            sound: "sounds/dice.wav",
            user: game.user._id,
            content: story,
        };

        if (options.gmOnly) {
            chatData.whisper = [game.users.find((u) => u.isGM).id];
        } else {
            BRTUtils.addRollModeToChatData(chatData, this.rollMode);
        }

        return ChatMessage.create(chatData);
    }
}
