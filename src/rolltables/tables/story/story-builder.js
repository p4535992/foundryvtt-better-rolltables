import { NATIVE_TABLE_DRAW } from "../../default-roll-plus.js";
import { BRTBetterHelpers } from "../better/brt-helper.js";
import { StoryBoolCondition } from "./story-bool-condition.js";
import { BRTUtils } from "../../core/utils.js";
import { CONSTANTS } from "../../constants/constants.js";
import { BetterRollTable } from "../../core/brt-table.js";
import Logger from "../../lib/Logger.js";
import { RetrieveHelpers } from "../../lib/retrieve-helpers.js";

/** Substitute definitions and nested table results into a story. */
export class StoryBuilder {
    constructor(tableEntity) {
        let brtTable = new BetterRollTable(tableEntity, {});
        this.table = brtTable;
        /** the story tokens with the respective values, either pulled from a rolltable or rolled with a formula */
        this._storyTokens = {};
        /** string containing the story, to be replaced with the tokens */
        this._story = "";
        /** a story part that will only be showned to the GM */
        this._storyGm = "";
    }

    /**
     * Draw story from entity
     *
     */
    async drawStory(results) {
        if (!results) {
            await this.table.initialize();
            ({ results } = await this.table.drawMany(1, { displayChat: false }));
        }

        for (const result of results) {
            const pageUuid = result.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID];
            const document = pageUuid ? await fromUuid(pageUuid) : await BRTBetterHelpers.retrieveDocumentFromResult(result, false);
            const page = document?.documentName === "JournalEntryPage" ? document : document?.pages?.find(p => p.type === "text");
            const content = page?.text?.content ?? document?.content;
            if (typeof content !== "string" || !content.trim()) {
                Logger.warn("Story results must reference a journal with a text page.", true);
                continue;
            }
            await this._parseStoryDefinition(content.replaceAll("</p>", "</p>\n"));
        }
    }

    /**
     * Read definition paragraphs and resolve their story substitutions.
     *
     * @param {string} storyDefinition
     */
    async _parseStoryDefinition(storyDefinition) {
        const PARSE_MODE = {
            NONE: 0,
            DEFINITION: 1,
            STORY: 2,
            STORYGM: 3,
        };

        /** remove html spaces and replacing with a space */
        storyDefinition = storyDefinition.replace(/(&nbsp;|<br>)+/g, " ");
        //splt the content by lines
        let lines = storyDefinition.split(/\r\n|\r|\n/);
        //remove empty lines
        lines = lines.filter((line) => {
            let lineTmp = line;
            return lineTmp?.replaceAll("<p>", "")?.replaceAll("</p>", "").trim().length > 0;
        });

        let parseMode = PARSE_MODE.DEFINITION;

        for (const line of lines) {
            // Logger.log("LINE ", line);
            const sectionMatch = /.*#([a-zA-Z]+)/.exec(line);
            if (sectionMatch) {
                switch (sectionMatch[1].toLowerCase()) {
                    case "story":
                        parseMode = PARSE_MODE.STORY;
                        break;
                    case "storygm":
                        parseMode = PARSE_MODE.STORYGM;
                        break;
                    case "definition":
                        parseMode = PARSE_MODE.DEFINITION;
                        break;
                }
            } else {
                if (parseMode === PARSE_MODE.STORY) {
                    this._story += line;
                } else if (parseMode === PARSE_MODE.STORYGM) {
                    this._storyGm += line;
                } else if (parseMode === PARSE_MODE.DEFINITION) {
                    const matches = /\s*<p>(.+)\sas\s(.+)<\/p>/i.exec(line);
                    if (matches) {
                        await this._processDefinition(matches[1], matches[2]);
                    }
                }
            }
        }
    }

    /**
     *
     * @param {*} defValue
     * @param {string} definitionName
     * @returns
     */
    async _processDefinition(defValue, definitionName) {
        // Logger.log("value ", defValue);

        const match = /{ *([^}]*?) *}/.exec(definitionName);
        if (!match) {
            Logger.error(
                `definition error, ${definitionName} is malformed. After keyword AS we expect a name in brackets {}`,
                true,
            );
            return;
        }
        const definition = match[1];
        if (foundry.utils.hasProperty(this._storyTokens, definition)) {
            Logger.log(`definition ${definition} is already defined, skipping line`);
            return;
        }

        // Logger.log("definition ", definition);
        const regexIF = /IF\s*\((.+)\)/;
        const ifMatch = regexIF.exec(defValue);
        let conditionMet = true;
        if (ifMatch) {
            const storyCondition = new StoryBoolCondition(defValue);
            conditionMet = storyCondition.evaluate();
        }

        if (!conditionMet) {
            return;
        }
        const regexTable = /\s*@(RollTable|Compendium|UUID)\[ *([^\]]*?) *\]/;
        const tableMatch = regexTable.exec(defValue);
        let valueResult;
        /** there is a table definition on the left of the AS */
        if (tableMatch) {
            /** if it's a compendium the match is 'tablename.id' if it's a rolltable the match is directly the id */

            const out = BRTUtils.separateIdComendiumName(tableMatch[2]);
            const tableId = out.nameOrId;
            const compendiumName = out.compendiumName;
            let table;
            if (tableMatch[1] === "UUID") {
                table = await fromUuid(tableMatch[2]);
            } else if (compendiumName) {
                table = await BRTUtils.findInCompendiumById(compendiumName, tableId);
            } else {
                table = RetrieveHelpers.getRollTableSync(tableId, true);
            }

            if (!table || table.documentName !== "RollTable") {
                Logger.error(
                    `table with id ${tableId} not found in the world, check the generation journal for broken links`,
                    true,
                );
                return;
            }
            let draw = await table.drawMany(1, { displayChat: false, [NATIVE_TABLE_DRAW]: true });
            if (!draw) {
                await table.resetResults();
                draw = await table.drawMany(1, { displayChat: false, [NATIVE_TABLE_DRAW]: true });
            }

            if (draw.results.length !== 1) {
                Logger.error(
                    `0 or more than 1 result was drawn from table ${table.name}, only 1 result is supported check your table config`,
                    true,
                );
                return;
            }

            const tableResult = draw.results[0];
            if (tableResult.type !== CONST.TABLE_RESULT_TYPES.TEXT && tableResult.type !== "text") {
                Logger.warn(`only text result from table are supported at the moment, check table ${table.name}`, true);
            }
            valueResult = tableResult?.description || tableResult?.text;
        } else {
            const regexRoll = /\s*\[\[ *([^\]]*?) *\]\]/;
            /** if no table match, lets check for a formula */
            const rollMatch = regexRoll.exec(defValue);
            if (rollMatch) {
                const rollFormula = rollMatch[1];
                try {
                    valueResult = (await Roll.create(rollFormula).evaluate()).total;
                } catch (e) {
                    Logger.error(e.message, false, e);
                    valueResult = 0;
                }
            } else {
                Logger.error(
                    "on the left side of the AS in a story definition a rolltable or rollformula must be provided",
                    true,
                );
            }
        }

        if (valueResult != null) {
            foundry.utils.setProperty(this._storyTokens, definition, valueResult);
        }
    }

    /** Return the player-visible text accumulated while building the story. */
    getGeneratedStory() {
        return this._generateStory(this._story);
    }

    /** Return the GM-only text accumulated while building the story. */
    getGeneratedStoryGM() {
        return this._generateStory(this._storyGm);
    }

    /**
     * @param {*} story
     * @returns {string}
     */
    _generateStory(story) {
        if (!story) {
            Logger.warn(`No story is been passed in th correct format`, true);
            return story;
        }
        const regex = /{ *([^}]*?) *}/g;
        let replacedStory = story;
        let matches;

        while ((matches = regex.exec(story)) != null) {
            const value = foundry.utils.getProperty(this._storyTokens, matches[1]);
            if (value == null) {
                Logger.error(`cannot find a value for token ${matches[1]} in #story definition`, true);
                continue;
            }
            replacedStory = replacedStory.replace(matches[0], () => String(value));
        }
        return replacedStory;
    }
}
