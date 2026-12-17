/** @import { RollTable } from "../../types.js" */

import { BRTHarvestHelpers } from "../harvest/harvest-helpers.js";
import { CONSTANTS } from "../../constants/constants.js";
import { BRTUtils } from "../../core/utils.js";
import Logger from "../../lib/logger.js";

/** Resolve table result links, quantities and available ranges for Roll+. */
export class BRTBetterHelpers {
    /**
     * when dropping a link entity on a rolltable if the drop is a tableResult, we assign the dropped entity to that result table.
     * If the drop happens in another part of the tableview we create a new table result
     * @param {event} event
     * @param {RollTable} table the rolltable the event is called on
     */
    static async dropEventOnTable(event, table) {
        // Logger.log("EVENT ", event);
        try {
            JSON.parse(event.dataTransfer.getData("text/plain"));
        } catch (err) {
            Logger.error(`no entity dropped`, false, err);
            return;
        }

        const targetName = event.target.name;

        let resultIndex = -1;
        /** dropping on a table result line the target will be results.2.type, results.2.collection, results.2.text */
        const isString = targetName && typeof targetName.startsWith === "function";

        /** brt.x.formula is the input text field added by brt to have 1 formula added per table row */
        if (isString && (targetName.startsWith("results.") || targetName.startsWith("brt."))) {
            const splitString = targetName.split(".");
            if (splitString.length > 1) {
                resultIndex = Number(splitString[1]);
            }
        }

        const resultTableData = {};
        if (resultIndex >= 0) {
            resultTableData._id = table.results[resultIndex]._id;
        }

        if (resultTableData._id) {
            table.updateEmbeddedDocuments("TableResult", [resultTableData]);
        } else {
            /** create a new embedded entity if we dropped the entity on the sheet but not on a specific result */
            const lastTableResult = table.results[table.results.length - 1];
            if (lastTableResult) {
                const rangeLenght = lastTableResult.range[1] - lastTableResult.range[0];
                resultTableData.weight = lastTableResult.weight;
                resultTableData.range = [lastTableResult.range[1], lastTableResult.range[1] + rangeLenght];
            } else {
                resultTableData.weight = 1;
                resultTableData.range = [1, 1];
            }
            table.createEmbeddedDocuments("TableResult", [resultTableData]);
        }
    }

    /** Evaluate a quantity expression and use the fallback if evaluation fails. */
    static async tryRoll(rollFormula, defaultValue = 1, additionalRolls = null) {
        if (rollFormula == null || String(rollFormula).trim() === "") return defaultValue;
        try {
            const roll = await Roll.create(String(rollFormula)).evaluate();
            if (additionalRolls && roll.dice?.length) additionalRolls.push(roll);
            return roll.total ?? defaultValue;
        } catch (error) {
            Logger.error(error.message, false, error);
            return defaultValue;
        }
    }

    /** Evaluate a synchronous quantity expression with a fallback value. */
    static tryRollSync(rollFormula, defaultValue = 1) {
        if (rollFormula == null || String(rollFormula).trim() === "") return defaultValue;
        try {
            return Roll.create(String(rollFormula)).evaluateSync().total ?? defaultValue;
        } catch (error) {
            Logger.error(error.message, false, error);
            return defaultValue;
        }
    }

    /**
     * we can provide a formula on how many times we roll on the table.
     * @deprecated maybe to remove they are all use the same flag property ?
     * @returns {Number} how many times to roll on this table
     */
    static async rollsAmount(table, additionalRolls = null) {
        const brtTypeToCheck = BRTUtils.retrieveBRTType(table);
        if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_BETTER) {
            const rollFormula = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_AMOUNT_KEY);
            return await BRTBetterHelpers.tryRoll(rollFormula, 1, additionalRolls);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_LOOT) {
            const rollFormula = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.LOOT_AMOUNT_KEY);
            return await BRTBetterHelpers.tryRoll(rollFormula, 1, additionalRolls);
        } else if (brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST) {
            const rollFormula = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.HARVEST_AMOUNT_KEY);
            return await BRTBetterHelpers.tryRoll(rollFormula, 1, additionalRolls);
        } else {
            const rollFormula = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_AMOUNT_KEY);
            return await BRTBetterHelpers.tryRoll(rollFormula, 1, additionalRolls);
        }
    }

    /** Resolve a linked result through the legacy UUID helper. */
    static async retrieveDocumentFromResultOnlyUuid(result, throwError) {
        return BRTBetterHelpers.retrieveDocumentFromResult(result, throwError);
    }

    /** Resolve a linked-name field within its chosen collection. A pasted document ID disambiguates namesakes. */
    static async findResultTarget(collectionId, target) {
        if (!collectionId || !target) return null;
        const pack = game.packs.get(collectionId);
        const index = pack ? await pack.getIndex() : game.collections.get(collectionId);
        if (!index) return null;
        let entry = index.get?.(target);
        if (!entry) {
            const matches = Array.from(index.values()).filter((candidate) => candidate.name === target);
            if (matches.length !== 1) return null;
            [entry] = matches;
        }
        return pack ? pack.getDocument(entry._id) : entry;
    }

    /** Resolve the Foundry document referenced by a table row. */
    static async retrieveDocumentFromResult(result, throwError) {
        const { document } = await BRTBetterHelpers.resolveResultLink(result);
        if (!document && throwError && result.type !== CONST.TABLE_RESULT_TYPES.TEXT && result.type !== "text") {
            throw Logger.error(`Cannot resolve table result "${result.text ?? result.name}".`);
        }
        return document;
    }

    /** Resolve the target and the fields needed to carry that same document through a draw. */
    static async resolveResultLink(result) {
        if (result.type === CONST.TABLE_RESULT_TYPES.TEXT || result.type === "text") return { document: null, changes: {} };
        const collectionId = result.documentCollection || result.collection;
        const pack = game.packs.get(collectionId);
        const collection = pack ?? game.collections.get(collectionId);
        const id = result.documentId ?? result.resultId;
        const flags = result.flags?.[CONSTANTS.MODULE_ID];
        let doc = null;
        if (result.documentUuid) {
            doc = await fromUuid(result.documentUuid);
        } else if (collection && id) {
            doc = pack ? await pack.getDocument(id) : collection.get(id);
        } else if (!collection || !result.text) {
            const uuid = flags?.[CONSTANTS.FLAGS.GENERIC_RESULT_UUID]
                ?? result.getFlag?.(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_RESULT_UUID);
            if (uuid) doc = await fromUuid(uuid);
        }
        const previous = doc;
        const originalName = flags?.[CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME];
        const linkedName = result.text?.trim();
        const alias = flags?.[CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME];
        // A missing UUID should be recovered by the source name even when the merchant label names another item.
        const documentName = linkedName === alias ? originalName : linkedName;
        const target = doc ? documentName : originalName || documentName;
        // Preserve IDs when the source document was renamed, and journal links that display a selected page name.
        const source = doc?.pack ?? doc?.documentName;
        const mayRetarget = !doc || (!result.documentUuid && (!source || source === collectionId) && (!originalName || originalName === doc.name)
            && !flags?.[CONSTANTS.FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]);
        if (collection && target && target !== doc?.name && mayRetarget) {
            doc = (await BRTBetterHelpers.findResultTarget(collectionId, target)) ?? doc;
        }
        const changes = {};
        if (doc?.id) {
            if (collectionId && doc.id !== result.documentId) changes.documentId = doc.id;
            if (Object.hasOwn(result, "resultId") && result.resultId !== doc.id) changes.resultId = doc.id;
            if (result.documentUuid && result.documentUuid !== doc.uuid) changes.documentUuid = doc.uuid;
        }
        if (previous && doc !== previous) {
            const updated = {
                ...flags,
                [CONSTANTS.FLAGS.GENERIC_RESULT_UUID]: doc.uuid,
                [CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: doc.name,
            };
            if (!alias || alias === previous.name) {
                updated[CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME] = doc.name;
            }
            changes.flags = { ...result.flags, [CONSTANTS.MODULE_ID]: updated };
        }
        return { document: doc, changes };
    }

    /** Resolve a row's document link, display overrides and changes. */
    static async updateTableResult(resultToUpdate) {
        let isUpdate = false;
        // , noFlag = false
        let result = resultToUpdate instanceof TableResult ? resultToUpdate.toObject(false) : resultToUpdate;
        result.isText = result.type === CONST.TABLE_RESULT_TYPES.TEXT;
        result.isDocument = result.type === CONST.TABLE_RESULT_TYPES.DOCUMENT;
        result.isCompendium = result.type === CONST.TABLE_RESULT_TYPES.COMPENDIUM;
        result.img = result.icon || result.img || CONFIG.RollTable.resultIcon;
        const text = "description" in result && "name" in result
            ? (result.isText ? result.description || result.name : result.name)
            : result.text;
        result.text = TextEditor.decodeHTML(text ?? "");

        result.innerText = result.text || "";
        // Remove html code base
        result.innerText = result.innerText.replaceAll("</p>", "");
        result.innerText = result.innerText.replaceAll("<p>", "");
        result.innerText = result.innerText.trim();

        result.html = result.text;
        result.textOriginal = result.text;
        result.uuid = resultToUpdate.uuid ?? "";
        const { document: resultDoc, changes: linkChanges } = await BRTBetterHelpers.resolveResultLink(result);
        Object.assign(result, linkChanges);
        result.uuidDoc = resultDoc?.uuid ?? "";
        result.isStackable = false;

        // grab the formula
        // result.qtFormula = foundry.utils.getProperty(result, `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.}`;
        const currentUuid = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_UUID}`,
        );
        const currentOriginalName = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME}`,
        );
        const currentCustomName = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME}`,
        );
        const currentOriginalIcon = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_ICON}`,
        );
        const currentCustomIcon = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_ICON}`,
        );
        const currentOriginalQuantity = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_QUANTITY}`,
        );
        const currentCustomQuantity = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
        );

        const currentCustomQuantityOLD = foundry.utils.getProperty(
            result,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA}`,
        );

        if (result.isDocument || result.isCompendium) {
            if (result.uuidDoc && (!currentUuid || currentUuid !== result.uuidDoc)) {
                foundry.utils.setProperty(
                    result,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_UUID}`,
                    result.uuidDoc,
                );
                isUpdate = true;
            }
            // Little patch for old value
            if (currentCustomQuantityOLD && !currentCustomQuantity) {
                foundry.utils.setProperty(
                    result,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
                    currentCustomQuantityOLD,
                );
                foundry.utils.setProperty(
                    result,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.RESULTS_FORMULA_KEY_FORMULA}`,
                    "",
                );
            }

            if (
                result.quantity &&
                currentOriginalQuantity !== result.quantity &&
                currentCustomQuantity &&
                currentCustomQuantity !== result.quantity
            ) {
                foundry.utils.setProperty(
                    result,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_QUANTITY}`,
                    result.quantity,
                );
                isUpdate = true;
            }
            // TODO DISABLED FOR NOW WE USE THE LOGIC 1:1 INSTEAD N:1 FOR NOW
            /*
      if (result.quantity && !currentCustomQuantity) {
        foundry.utils.setProperty(
          result,
          `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
          result.quantity
        );
        // if (noFlag) {
        //   foundry.utils.setProperty(
        //     result,
        //     `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY}`,
        //     result.quantity
        //   );
        // } else {
        //   await result.setFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY, result.quantity);
        // }
        isUpdate = true;
      }
      */
            if (result.documentCollection === "JournalEntry") {
                if (result.uuidDoc) {
                    result.isJournal = true;
                    const journalEntry = await fromUuid(result.uuidDoc);
                    if (journalEntry?.pages.size > 0) {
                        const sortedArray = journalEntry.pages.contents.sort((a, b) => a.sort - b.sort);
                        const journalPages = [];
                        journalPages.push({
                            uuid: "",
                            name: "",
                        });
                        for (const page of sortedArray) {
                            journalPages.push({
                                uuid: page.uuid,
                                name: page.name,
                            });
                        }
                        result.journalPages = journalPages;
                    } else {
                        result.journalPages = [];
                    }
                }
            }

            // Try to check if item is stackable
            if (result.uuidDoc) {
                let resultDocType = null;
                if (resultDoc?.documentName) {
                    resultDocType = resultDoc?.documentName;
                } else if (resultDoc.pack && game.packs.get(resultDoc.pack)) {
                    resultDocType = game.packs.get(resultDoc.pack)?.documentClass?.documentName;
                } else if (resultDoc.documentCollection && game.packs.get(resultDoc.documentCollection)) {
                    resultDocType = game.packs.get(resultDoc.documentCollection)?.documentClass?.documentName;
                } else if (resultDoc.documentCollection) {
                    resultDocType = resultDoc.documentCollection;
                }

                if (resultDocType === "Item" || result.uuidDoc.includes("Item.")) {
                    //  && ItemPilesHelpers.isStackable(resultDoc)
                    result.isStackable = true;
                } else if (resultDocType === "Actor" || result.uuidDoc.includes("Actor.")) {
                    result.isStackable = true;
                } else if (resultDocType === "RollTable" || result.uuidDoc.includes("RollTable.")) {
                    result.isStackable = true;
                }
            } else {
                // TODO to many problem but the logic was right ?
                // result.drawn = true;
            }
        }

        const linkedItemName = result.documentUuid && resultDoc?.documentName === "Item" ? resultDoc.name : null;
        const defaultName = linkedItemName || result.text;
        if (defaultName && currentOriginalName !== defaultName && (linkedItemName || (currentCustomName && currentCustomName !== defaultName))) {
            foundry.utils.setProperty(result, `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME}`, defaultName);
            isUpdate = true;
        }
        if (defaultName && (!currentCustomName || currentCustomName === currentOriginalName)) {
            foundry.utils.setProperty(result, `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME}`, defaultName);
            isUpdate = true;
        }

        if (result.img && currentOriginalIcon !== result.img && currentCustomIcon && currentCustomIcon !== result.img) {
            foundry.utils.setProperty(
                result,
                `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_ICON}`,
                result.img,
            );
            isUpdate = true;
        }
        if (result.img && !currentCustomIcon) {
            foundry.utils.setProperty(
                result,
                `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_ICON}`,
                result.img,
            );
            isUpdate = true;
        }

        // Try to update the original result image
        if (!result.img || result.img === CONFIG.RollTable.resultIcon) {
            result.img = currentCustomIcon || resultDoc?.img || CONFIG.RollTable.resultIcon;
        }

        return {
            result,
            linkChanges,
            isUpdate: isUpdate || Object.keys(linkChanges).length > 0,
        };
    }

    /** Return the minimum and maximum available result ranges. */
    static async retrieveAvailableRange(table) {
        // Ensure that at least one non-drawn result remains
        let available = table.results.filter((r) => !r.drawn);
        if (!available.length) {
            Logger.warn(game.i18n.localize("TABLE.NoAvailableResults"), true);
            return [null, null];
        }

        const brtTypeToCheck = BRTUtils.retrieveBRTType(table);

        const useDynamicDcOnTable = foundry.utils.getProperty(
            table,
            `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_USE_DYNAMIC_DC}`,
        );
        if (useDynamicDcOnTable && brtTypeToCheck === CONSTANTS.TABLE_TYPE_HARVEST) {
            const availableTmp = [];
            for (const a of available) {
                const dynamicDcFormula = foundry.utils.getProperty(
                    a,
                    `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE}`,
                );
                if (dynamicDcFormula) {
                    const dynamicDcValue = BRTHarvestHelpers.prepareValueDynamicDcSync(dynamicDcFormula);
                    const brtAvailable = foundry.utils.deepClone(a);
                    foundry.utils.setProperty(
                        brtAvailable,
                        `flags.${CONSTANTS.MODULE_ID}.${CONSTANTS.FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE}`,
                        dynamicDcValue,
                    );
                    availableTmp.push(brtAvailable);
                } else {
                    availableTmp.push(a);
                }
            }
            available = availableTmp;
        }

        // // Ensure that results are available within the minimum/maximum range
        // const minRoll = (await roll.reroll({ minimize: true })).total;
        // const maxRoll = (await roll.reroll({ maximize: true })).total;
        const availableRange = available.reduce(
            (range, result) => {
                const r = result.range;
                if (range[0] == null || r[0] < range[0]) range[0] = r[0];
                if (range[1] == null || r[1] > range[1]) range[1] = r[1];
                return range;
            },
            [null, null],
        );
        return availableRange;
    }
}
